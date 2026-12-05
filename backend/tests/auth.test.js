const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = 'test_suite_jwt_secret_key';
process.env.NODE_ENV = 'test';

const dbState = { users: [] };
let lastOtpMail = null;

require.cache[require.resolve('../utils/email')] = {
  id: require.resolve('../utils/email'),
  filename: require.resolve('../utils/email'),
  loaded: true,
  exports: {
    sendOTP: async (to, otp, opts) => {
      lastOtpMail = { to, otp, opts };
      return true;
    }
  }
};

require.cache[require.resolve('../utils/logger')] = {
  id: require.resolve('../utils/logger'),
  filename: require.resolve('../utils/logger'),
  loaded: true,
  exports: { logAction: async () => {} }
};

require.cache[require.resolve('@simplewebauthn/server')] = {
  id: require.resolve('@simplewebauthn/server'),
  filename: require.resolve('@simplewebauthn/server'),
  loaded: true,
  exports: {
    generateRegistrationOptions: async () => ({}),
    verifyRegistrationResponse: async () => ({ verified: false }),
    generateAuthenticationOptions: async () => ({}),
    verifyAuthenticationResponse: async ({ response }) => ({
      verified: response?.mockValid === true,
      authenticationInfo: { newCounter: 2 }
    })
  }
};

require.cache[require.resolve('../db')] = {
  id: require.resolve('../db'),
  filename: require.resolve('../db'),
  loaded: true,
  exports: {
    user: {
      findFirst: async ({ where }) => {
        if (where?.OR) {
          return dbState.users.find((u) =>
            where.OR.some(
              (cond) =>
                (cond.email !== undefined && u.email === cond.email) ||
                (cond.mobileNumber !== undefined && u.mobileNumber && u.mobileNumber === cond.mobileNumber)
            )
          ) || null;
        }
        return dbState.users.find((u) => u.email === where?.email) || null;
      },
      findUnique: async ({ where }) => dbState.users.find((u) => u.id === where.id || u.email === where.email) || null,
      update: async ({ where, data }) => {
        const u = dbState.users.find((x) => x.id === where.id);
        Object.assign(u, data);
        return u;
      }
    },
    authenticator: {
      update: async () => ({})
    },
    $disconnect: async () => {}
  }
};

const { authenticateToken } = require('../middleware/auth');
const authCtrl = require('../controllers/authController');

function mockRes() {
  const r = { statusCode: 200, body: null, cookies: {} };
  r.status = (c) => { r.statusCode = c; return r; };
  r.json = (b) => { r.body = b; return r; };
  r.cookie = (k, v, o) => { r.cookies[k] = { v, o }; return r; };
  r.clearCookie = (k) => { delete r.cookies[k]; return r; };
  return r;
}

describe('Employee Single-Device OTP Lock & Multi-Device Admin Access', () => {
  it('enforces single-device non-expiring JWT, OTP on device switch, and DEVICE_CHANGED revocation for EMPLOYEE', async () => {
    const pwdHash = await bcrypt.hash('Secret@123', 4);
    const mobileUA = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Mobile' };
    const uid = 'user-EMPLOYEE';

    dbState.users.push({
      id: uid,
      email: 'employee@test.com',
      mobileNumber: null,
      name: 'EMPLOYEE',
      role: 'EMPLOYEE',
      isActive: true,
      password: pwdHash,
      companyId: 'comp-1',
      company: { id: 'comp-1', status: 'ACTIVE', name: 'TestCo' },
      deviceId: null,
      otpCode: null,
      otpExpiry: null,
      currentChallenge: 'ch-1',
      authenticators: [{ id: 'a-emp', credentialID: 'c-emp', credentialPublicKey: 'AA==', counter: 1, transports: '["internal"]' }]
    });

    // 1. First login binds device A & issues non-expiring JWT + 10y cookie
    const res1 = mockRes();
    await authCtrl.login({ body: { email: 'employee@test.com', password: 'Secret@123', deviceId: 'dev-A' }, headers: mobileUA }, res1);
    assert.equal(res1.statusCode, 200);
    const decoded = jwt.verify(res1.body.token, process.env.JWT_SECRET);
    assert.equal(decoded.exp, undefined);
    assert.equal(decoded.deviceId, 'dev-A');
    assert.equal(res1.cookies.token.o.maxAge, 10 * 365 * 24 * 60 * 60 * 1000);

    // 2. Device B login triggers hashed Email OTP
    lastOtpMail = null;
    const res2 = mockRes();
    await authCtrl.login({ body: { email: 'employee@test.com', password: 'Secret@123', deviceId: 'dev-B' }, headers: mobileUA }, res2);
    assert.equal(res2.statusCode, 200);
    assert.equal(res2.body.status, 'REQUIRE_OTP');
    const expectedHash = crypto.createHash('sha256').update(lastOtpMail.otp).digest('hex');
    assert.equal(dbState.users.find((u) => u.id === uid).otpCode, expectedHash);

    // 3. Verify OTP binds device B and invalidates device A token with DEVICE_CHANGED
    const res3 = mockRes();
    await authCtrl.verifyOTP({ body: { email: 'employee@test.com', otp: lastOtpMail.otp, deviceId: 'dev-B' }, headers: mobileUA }, res3);
    assert.equal(res3.statusCode, 200);
    assert.ok(res3.body.token);

    const resOld = mockRes();
    let oldAllowed = false;
    await authenticateToken({ headers: { authorization: `Bearer ${res1.body.token}`, 'x-device-id': 'dev-A' }, cookies: {} }, resOld, () => { oldAllowed = true; });
    assert.equal(oldAllowed, false);
    assert.equal(resOld.statusCode, 401);
    assert.equal(resOld.body.code, 'DEVICE_CHANGED');

    // 4. Passkey login on unknown device C requires OTP for EMPLOYEE
    dbState.users.find((u) => u.id === uid).otpExpiry = null;
    const resPk = mockRes();
    await authCtrl.verifyPasskeyLogin({ body: { email: 'employee@test.com', credential: { id: 'c-emp', mockValid: true }, deviceId: 'dev-C' }, headers: mobileUA }, resPk);
    assert.equal(resPk.statusCode, 200);
    assert.equal(resPk.body.status, 'REQUIRE_OTP');

    // 5. Deactivated accounts are rejected by middleware
    dbState.users.find((u) => u.id === uid).isActive = false;
    const resDeact = mockRes();
    await authenticateToken({ headers: { authorization: `Bearer ${res3.body.token}`, 'x-device-id': 'dev-B' }, cookies: {} }, resDeact, () => {});
    assert.equal(resDeact.statusCode, 403);
    assert.equal(resDeact.body.code, 'ACCOUNT_DEACTIVATED');
  });

  it('allows ADMIN, COMPANY_ADMIN, and SUPER_ADMIN to stay logged in on multiple devices simultaneously', async () => {
    const pwdHash = await bcrypt.hash('Secret@123', 4);
    const desktopUA = { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };

    for (const role of ['ADMIN', 'COMPANY_ADMIN', 'SUPER_ADMIN']) {
      const uid = `user-${role}`;
      dbState.users.push({
        id: uid,
        email: `${role.toLowerCase()}@test.com`,
        mobileNumber: null,
        name: role,
        role,
        isActive: true,
        password: pwdHash,
        companyId: role === 'SUPER_ADMIN' ? null : 'comp-1',
        company: role === 'SUPER_ADMIN' ? null : { id: 'comp-1', status: 'ACTIVE', name: 'TestCo' },
        deviceId: 'legacy-device-id', // even if previously set in DB, multi-device must still work
        otpCode: null,
        otpExpiry: null,
        currentChallenge: 'ch-1',
        authenticators: [{ id: `a-${role}`, credentialID: `c-${role}`, credentialPublicKey: 'AA==', counter: 1, transports: '["internal"]' }]
      });

      const resA = mockRes();
      await authCtrl.login({ body: { email: `${role.toLowerCase()}@test.com`, password: 'Secret@123', deviceId: 'adm-dev-A' }, headers: desktopUA }, resA);
      assert.equal(resA.statusCode, 200);
      assert.ok(resA.body.token);

      const resB = mockRes();
      await authCtrl.login({ body: { email: `${role.toLowerCase()}@test.com`, password: 'Secret@123', deviceId: 'adm-dev-B' }, headers: desktopUA }, resB);
      assert.equal(resB.statusCode, 200);
      assert.ok(resB.body.token, `${role} logs into second device without OTP`);

      const resPkC = mockRes();
      await authCtrl.verifyPasskeyLogin({ body: { email: `${role.toLowerCase()}@test.com`, credential: { id: `c-${role}`, mockValid: true }, deviceId: 'adm-dev-C' }, headers: desktopUA }, resPkC);
      assert.equal(resPkC.statusCode, 200);
      assert.ok(resPkC.body.token, `${role} passkey on 3rd device succeeds without OTP`);

      // All concurrent admin device tokens remain valid!
      for (const [tok, dev] of [[resA.body.token, 'adm-dev-A'], [resB.body.token, 'adm-dev-B'], [resPkC.body.token, 'adm-dev-C']]) {
        const resAuth = mockRes();
        let allowed = false;
        await authenticateToken({ headers: { authorization: `Bearer ${tok}`, 'x-device-id': dev }, cookies: {} }, resAuth, () => { allowed = true; });
        assert.equal(allowed, true, `${role} remains active on ${dev}`);
      }
    }
  });

  it('supports OTP-based password reset and clears prior bound devices', async () => {
    const pwdHash = await bcrypt.hash('OldPass@1', 4);
    dbState.users.push({
      id: 'user-reset',
      email: 'reset@test.com',
      name: 'Reset User',
      role: 'ADMIN',
      isActive: true,
      password: pwdHash,
      companyId: 'comp-1',
      company: { id: 'comp-1', status: 'ACTIVE' },
      deviceId: 'old-bound-dev',
      otpCode: null,
      otpExpiry: null
    });

    lastOtpMail = null;
    const reqRes = mockRes();
    await authCtrl.requestPasswordReset({ body: { email: 'reset@test.com' }, headers: {}, ip: '127.0.0.1' }, reqRes);
    assert.equal(reqRes.statusCode, 200);
    assert.equal(lastOtpMail.opts.purpose, 'PASSWORD_RESET');

    const confRes = mockRes();
    await authCtrl.confirmPasswordReset({ body: { email: 'reset@test.com', otp: lastOtpMail.otp, newPassword: 'NewPass@123' }, ip: '127.0.0.1' }, confRes);
    assert.equal(confRes.statusCode, 200);
    assert.equal(dbState.users.find((u) => u.id === 'user-reset').deviceId, null);
  });
});

