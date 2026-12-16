const xss = require('xss');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} = require('@simplewebauthn/server');
const { sendOTP } = require('../utils/email');
const { logAction } = require('../utils/logger');
const prisma = require('../db');

const TEN_YEARS_MS = 10 * 365 * 24 * 60 * 60 * 1000;
const OTP_EXPIRY_MS = 15 * 60 * 1000;
const OTP_COOLDOWN_MS = 2 * 60 * 1000;

function hashOtp(otp) {
  return crypto.createHash('sha256').update(String(otp)).digest('hex');
}

function safeEqualHex(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

async function findUserByIdentifier(identifier, include = {}) {
  const clean = String(identifier || '').trim().toLowerCase();
  if (!clean) return null;

  const isEmailInput = clean.includes('@');
  const digitsOnly = clean.replace(/\D/g, '');
  const orConditions = [{ email: clean }];

  if (!isEmailInput && digitsOnly.length >= 6) {
    orConditions.push({ mobileNumber: clean }, { mobileNumber: digitsOnly });
    if (digitsOnly.length >= 10) {
      orConditions.push({ mobileNumber: { endsWith: digitsOnly.slice(-10) } });
    }
  }

  return prisma.user.findFirst({
    where: { OR: orConditions },
    include
  });
}

function getAllowedOrigins() {
  const raw = process.env.ORIGIN || process.env.FRONTEND_URL || 'http://localhost:5173';
  const list = raw
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  return list.length === 1 ? list[0] : list;
}

function getCookieValue(req, name) {
  const header = req.headers.cookie || '';
  const match = header.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${name}=`));
  if (!match) return '';
  try {
    return decodeURIComponent(match.slice(name.length + 1));
  } catch {
    return '';
  }
}

const SESSION_EXPIRY_MS = 30 * 24 * 60 * 60 * 1000;

function issueDeviceSession(res, user, boundDeviceId) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET_MISSING');
  }

  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      companyId: user.companyId,
      deviceId: boundDeviceId || null
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '30d' }
  );

  const isProd = process.env.NODE_ENV === 'production';
  res.cookie('token', token, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
    maxAge: SESSION_EXPIRY_MS
  });

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      mobileNumber: user.mobileNumber || null,
      role: user.role,
      companyId: user.companyId,
      deviceId: boundDeviceId || null,
      forgotCheckoutCount: user.forgotCheckoutCount || 0,
      hasPasskey: Array.isArray(user.authenticators) ? user.authenticators.length > 0 : Boolean(user.hasPasskey)
    }
  };
}

async function handleDeviceBindingOrOtp({ user, clientDeviceId, req }) {
  // Admins (ADMIN, COMPANY_ADMIN, SUPER_ADMIN) can stay logged in across multiple devices simultaneously
  if (user.role !== 'EMPLOYEE') {
    return { boundDeviceId: null };
  }

  if (process.env.DISABLE_DEVICE_BINDING === 'true') {
    return { boundDeviceId: user.deviceId || clientDeviceId || null };
  }

  if (!clientDeviceId || typeof clientDeviceId !== 'string' || !clientDeviceId.trim()) {
    return { errorStatus: 400, error: 'Device identifier is required to establish a bound session.' };
  }

  const trimmedDeviceId = clientDeviceId.trim();

  // New/changed device -> enforce Email OTP verification for EMPLOYEE accounts
  if (user.deviceId && user.deviceId !== trimmedDeviceId) {
    if (user.otpExpiry) {
      const generatedAt = user.otpExpiry.getTime() - OTP_EXPIRY_MS;
      const cooldownEnd = generatedAt + OTP_COOLDOWN_MS;
      if (Date.now() < cooldownEnd) {
        const secondsLeft = Math.ceil((cooldownEnd - Date.now()) / 1000);
        return {
          errorStatus: 429,
          error: `Security Protocol: Please wait ${secondsLeft} seconds before requesting a new verification code.`
        };
      }
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);

    await prisma.user.update({
      where: { id: user.id },
      data: { otpCode: hashOtp(otp), otpExpiry }
    });

    const sent = await sendOTP(user.email, otp);
    if (!sent) {
      return { errorStatus: 500, error: 'Verification Service Unstable. Please try again later.' };
    }

    await logAction({
      companyId: user.companyId,
      userId: user.id,
      action: 'OTP_GENERATED',
      details: `OTP generated for new device switch (${trimmedDeviceId})`,
      ip: req.ip
    });

    return {
      requireOtp: true,
      body: {
        status: 'REQUIRE_OTP',
        message: 'New device detected. Please enter the verification code sent to your email.'
      }
    };
  }

  // First login on any device -> bind silently
  if (!user.deviceId) {
    await prisma.user.update({
      where: { id: user.id },
      data: { deviceId: trimmedDeviceId }
    });

    await logAction({
      companyId: user.companyId,
      userId: user.id,
      action: 'DEVICE_BOUND_INITIAL',
      details: `Initial device hardware binding established (${trimmedDeviceId})`,
      ip: req.ip
    });
  }

  return { boundDeviceId: trimmedDeviceId };
}

const login = async (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const password = req.body.password?.trim();
  const clientDeviceId = req.body.deviceId || req.headers['x-device-id'];

  if (!email || !password) {
    return res.status(400).json({ error: 'Email/Mobile and password are required' });
  }

  try {
    const user = await findUserByIdentifier(email, {
      company: true,
      authenticators: { select: { id: true } }
    });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const ua = req.headers['user-agent'] || '';
    const isMobile = /mobile|iphone|ipad|android/i.test(ua);
    if (user.role === 'EMPLOYEE' && !isMobile && process.env.SECURITY_DISABLED !== 'true') {
      return res.status(403).json({
        error: 'Security Protocol: Employee access is restricted to mobile devices only. Please log in from your phone.'
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({ error: 'Your account has been deactivated. Contact your administrator.' });
    }

    if (user.company?.status === 'SUSPENDED' && user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Your company access has been suspended by the platform administrator.' });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) return res.status(401).json({ error: 'Invalid credentials' });

    const bindingResult = await handleDeviceBindingOrOtp({ user, clientDeviceId, req });
    if (bindingResult.errorStatus) {
      return res.status(bindingResult.errorStatus).json({ error: bindingResult.error });
    }
    if (bindingResult.requireOtp) {
      return res.json(bindingResult.body);
    }

    const session = issueDeviceSession(res, user, bindingResult.boundDeviceId);
    res.json(session);
  } catch (err) {
    if (err.message === 'JWT_SECRET_MISSING') {
      return res.status(500).json({ error: 'Authentication service misconfigured' });
    }
    console.error('Login Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const getProfile = async (req, res) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: {
        id: true,
        name: true,
        email: true,
        mobileNumber: true,
        role: true,
        sector: true,
        companyId: true,
        company: true,
        deviceId: true,
        isActive: true,
        forgotCheckoutCount: true,
        authenticators: {
          select: {
            id: true,
            createdAt: true
          }
        }
      }
    });
    if (!user) {
      return res.status(404).json({ error: 'User profile not found' });
    }
    res.json(user);
  } catch (err) {
    console.error('Get Profile Error:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

const updateProfile = async (req, res) => {
  const { name, email, password } = req.body || {};
  const userId = req.user.id;

  try {
    const normalizedEmail = email ? email.trim().toLowerCase() : undefined;
    if (normalizedEmail) {
      const existing = await prisma.user.findFirst({
        where: { email: normalizedEmail, NOT: { id: userId } }
      });
      if (existing) {
        return res.status(400).json({ error: 'This email address is already registered.' });
      }
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: {
        name: name ? xss(name.trim()) : undefined,
        email: normalizedEmail ? xss(normalizedEmail) : undefined,
        password: password ? await bcrypt.hash(password, 10) : undefined
      },
      select: {
        id: true,
        name: true,
        email: true,
        mobileNumber: true,
        role: true,
        sector: true,
        companyId: true,
        company: true,
        deviceId: true,
        isActive: true,
        forgotCheckoutCount: true,
        authenticators: {
          select: {
            id: true,
            createdAt: true
          }
        }
      }
    });

    res.json(updated);
  } catch (err) {
    console.error('Update Profile Error:', err);
    res.status(500).json({ error: 'Failed to update profile' });
  }
};

const registerCompany = async (req, res) => {
  const companyName = req.body.companyName?.trim();
  const adminName = req.body.adminName?.trim();
  const email = req.body.email?.trim().toLowerCase();
  const password = req.body.password;
  const clientDeviceId = (req.body.deviceId || req.headers['x-device-id'] || '').trim() || null;

  if (!companyName || !adminName || !email || !password) {
    return res.status(400).json({ error: 'All fields are required for registration.' });
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Invalid email format' });
  }

  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters long' });
  }

  try {
    const cleanCompany = xss(companyName);
    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      return res.status(400).json({ error: 'Email already registered.' });
    }

    const existingCompany = await prisma.company.findUnique({ where: { name: cleanCompany } });
    if (existingCompany) {
      return res.status(400).json({ error: 'Company name already in use.' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await prisma.$transaction(async (tx) => {
      const company = await tx.company.create({
        data: { name: cleanCompany }
      });

      const user = await tx.user.create({
        data: {
          name: xss(adminName),
          email: xss(email),
          password: hashedPassword,
          role: 'COMPANY_ADMIN',
          companyId: company.id,
          deviceId: null
        }
      });

      return { company, user };
    });

    const session = issueDeviceSession(res, result.user, null);
    res.status(201).json({
      message: 'Company Hub Initialized. Welcome to TwishhSync.',
      ...session
    });
  } catch (err) {
    if (err.message === 'JWT_SECRET_MISSING') {
      return res.status(500).json({ error: 'Authentication service misconfigured' });
    }
    console.error('[CRITICAL] REGISTER COMPANY FAILURE:', err);
    res.status(500).json({ error: 'Company provisioning failed. Please try again.' });
  }
};

const verifyOTP = async (req, res) => {
  const email = req.body.email?.trim().toLowerCase();
  const otp = req.body.otp;
  const deviceId = (req.body.deviceId || req.headers['x-device-id'] || '').trim();

  if (!email || !otp || !deviceId) {
    return res.status(400).json({ error: 'Verification data incomplete' });
  }

  try {
    const user = await findUserByIdentifier(email, {
      company: true,
      authenticators: { select: { id: true } }
    });
    if (!user) return res.status(401).json({ error: 'Invalid session' });

    const ua = req.headers['user-agent'] || '';
    const isMobile = /mobile|iphone|ipad|android/i.test(ua);
    if (user.role === 'EMPLOYEE' && !isMobile && process.env.SECURITY_DISABLED !== 'true') {
      return res.status(403).json({
        error: 'Security Protocol: Employee access is restricted to mobile devices only. Please log in from your phone.'
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({ error: 'Your account has been deactivated. Contact your administrator.' });
    }

    if (user.company?.status === 'SUSPENDED' && user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Your company access has been suspended by the platform administrator.' });
    }

    const inputOtp = otp?.toString().replace(/\D/g, '');
    if (!user.otpCode || !user.otpExpiry || !inputOtp) {
      return res.status(401).json({ error: 'No active verification code found. Please log in again.' });
    }

    if (new Date() > user.otpExpiry) {
      await prisma.user.update({
        where: { id: user.id },
        data: { otpCode: null, otpExpiry: null }
      });
      return res.status(401).json({ error: 'Verification code expired' });
    }

    const inputHash = hashOtp(inputOtp);
    if (!safeEqualHex(user.otpCode, inputHash)) {
      return res.status(401).json({ error: 'Invalid verification code' });
    }

    // Bind new device (revoking all previously bound device sessions on next request)
    await prisma.user.update({
      where: { id: user.id },
      data: {
        deviceId,
        otpCode: null,
        otpExpiry: null
      }
    });

    await logAction({
      companyId: user.companyId,
      userId: user.id,
      action: 'DEVICE_BOUND_UPDATED',
      details: `User verified OTP and bound new active device (${deviceId})`,
      ip: req.ip
    });

    const session = issueDeviceSession(res, user, deviceId);
    res.json(session);
  } catch (err) {
    if (err.message === 'JWT_SECRET_MISSING') {
      return res.status(500).json({ error: 'Authentication service misconfigured' });
    }
    console.error('OTP Verification Error:', err);
    res.status(500).json({ error: 'Verification failed' });
  }
};

const reportBug = async (req, res) => {
  const { category, message } = req.body || {};
  if (!message || !String(message).trim()) {
    return res.status(400).json({ error: 'Feedback content is required' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      include: { company: true }
    });

    if (!user) return res.status(401).json({ error: 'User context not found' });

    let targetCompanyId = user.companyId;
    if (!targetCompanyId) {
      const systemCompany = await prisma.company.upsert({
        where: { name: 'TwishhSync Global' },
        update: {},
        create: { name: 'TwishhSync Global', status: 'ACTIVE' }
      });
      targetCompanyId = systemCompany.id;
    }

    const ticket = await prisma.supportTicket.create({
      data: {
        companyId: targetCompanyId,
        userId: user.id,
        subject: `[GLOBAL_REPORT] ${xss(category || 'System bug')}`,
        description: xss(String(message).trim()),
        priority: 'URGENT',
        status: 'OPEN'
      }
    });

    res.status(201).json({ message: 'Strategic report received. Master Control has been notified.', data: ticket });
  } catch (err) {
    console.error('Bug Report Error:', err);
    res.status(500).json({ error: 'Failed to transmit report.' });
  }
};

const logout = async (_req, res) => {
  const isProd = process.env.NODE_ENV === 'production';
  res.clearCookie('token', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/'
  });
  res.json({ message: 'Session terminated' });
};

const getRegistrationOptions = async (req, res) => {
  const userId = req.user.id;
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { authenticators: true }
    });

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const rpName = 'TwishhSync Attendance';
    const rpID = process.env.RP_ID || 'localhost';

    const options = await generateRegistrationOptions({
      rpName,
      rpID,
      userID: Buffer.from(user.id),
      userName: user.email,
      userDisplayName: user.name,
      excludeCredentials: user.authenticators
        .filter((auth) => auth && typeof auth.credentialID === 'string')
        .map((auth) => ({
          id: auth.credentialID,
          transports: ['internal']
        })),
      authenticatorSelection: {
        residentKey: 'preferred',
        userVerification: 'required',
        authenticatorAttachment: 'platform'
      }
    });
    options.hints = ['client-device'];

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ error: 'Server authentication key not configured' });
    }
    const challengeToken = jwt.sign(
      { uid: user.id, challenge: options.challenge },
      process.env.JWT_SECRET,
      { expiresIn: '5m' }
    );
    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('webauthn_challenge', challengeToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      path: '/',
      maxAge: 5 * 60 * 1000
    });

    res.json(options);
  } catch (err) {
    console.error('Registration Options Error:', err);
    res.status(500).json({ error: 'Failed to generate registration options' });
  }
};

const verifyPasskeyRegistration = async (req, res) => {
  const userId = req.user.id;
  const body = req.body;

  try {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const challengeToken = req.cookies?.webauthn_challenge;
    let expectedChallenge = null;
    if (challengeToken && process.env.JWT_SECRET) {
      try {
        const decoded = jwt.verify(challengeToken, process.env.JWT_SECRET);
        if (String(decoded.uid) === String(userId)) {
          expectedChallenge = decoded.challenge;
        }
      } catch {}
    }
    if (!expectedChallenge) {
      expectedChallenge = user.currentChallenge;
    }
    if (!expectedChallenge) {
      return res.status(400).json({ error: 'No active registration challenge found' });
    }
    res.clearCookie('webauthn_challenge', { path: '/' });

    const expectedOrigin = getAllowedOrigins();
    const expectedRPID = process.env.RP_ID || 'localhost';

    const verification = await verifyRegistrationResponse({
      response: body,
      expectedChallenge,
      expectedOrigin,
      expectedRPID,
      requireUserVerification: true
    });

    const { verified, registrationInfo } = verification;
    if (verified && registrationInfo) {
      const { credential, credentialDeviceType, credentialBackedUp } = registrationInfo;
      const { id: credentialID, publicKey: credentialPublicKey, counter } = credential;
      const rawTransports = Array.isArray(body?.response?.transports) ? body.response.transports : [];
      const internalOnly = rawTransports.filter((t) => t === 'internal');
      const transports = internalOnly.length > 0 ? internalOnly.join(',') : 'internal';

      await prisma.authenticator.create({
        data: {
          credentialID,
          credentialPublicKey: Buffer.from(credentialPublicKey).toString('base64'),
          counter,
          credentialDeviceType,
          credentialBackedUp,
          transports,
          userId: user.id
        }
      });

      await prisma.user.update({
        where: { id: user.id },
        data: { currentChallenge: null }
      });

      return res.json({ verified: true });
    }

    res.status(400).json({ error: 'Passkey registration verification failed' });
  } catch (err) {
    console.error('Passkey Registration Verification Error:', err);
    res.status(500).json({ error: 'Internal server error during verification' });
  }
};

const getLoginOptions = async (req, res) => {
  const { email, localCredentialIds } = req.query;
  if (!email) {
    return res.status(400).json({ error: 'Email is required to retrieve passkey login options' });
  }

  try {
    const user = await findUserByIdentifier(email, { authenticators: true });
    if (!user || !user.authenticators || user.authenticators.length === 0) {
      return res.status(400).json({
        error: 'No biometric credentials available for this account. Sign in with your password first and register fingerprint biometrics in Settings.'
      });
    }

    const validAuths = user.authenticators.filter((auth) => auth && typeof auth.credentialID === 'string');
    const localIdsSet = new Set(
      typeof localCredentialIds === 'string' && localCredentialIds.trim()
        ? localCredentialIds.split(',').map((s) => s.trim()).filter(Boolean)
        : []
    );
    const localMatches =
      localIdsSet.size > 0 ? validAuths.filter((auth) => localIdsSet.has(auth.credentialID)) : [];
    const targetAuths = localMatches.length > 0 ? localMatches : validAuths;

    const rpID = process.env.RP_ID || 'localhost';
    const options = await generateAuthenticationOptions({
      rpID,
      allowCredentials: targetAuths.map((auth) => ({
        id: auth.credentialID,
        transports: ['internal']
      })),
      userVerification: 'required'
    });
    options.hints = ['client-device'];

    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ error: 'Server authentication key not configured' });
    }
    const challengeToken = jwt.sign(
      { uid: user.id, challenge: options.challenge },
      process.env.JWT_SECRET,
      { expiresIn: '5m' }
    );
    const isProd = process.env.NODE_ENV === 'production';
    res.cookie('webauthn_challenge', challengeToken, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      path: '/',
      maxAge: 5 * 60 * 1000
    });

    res.json(options);
  } catch (err) {
    console.error('Login Options Error:', err);
    res.status(500).json({ error: 'Failed to generate login options' });
  }
};

const verifyPasskeyLogin = async (req, res) => {
  const { email, credential } = req.body || {};
  const clientDeviceId = req.body?.deviceId || req.headers['x-device-id'];

  if (!email || !credential) {
    return res.status(400).json({ error: 'Missing email or credential body' });
  }

  try {
    const user = await findUserByIdentifier(email, {
      company: true,
      authenticators: true
    });
    if (!user) return res.status(401).json({ error: 'Invalid credentials or unregistered passkey' });

    const ua = req.headers['user-agent'] || '';
    const isMobile = /mobile|iphone|ipad|android/i.test(ua);
    if (user.role === 'EMPLOYEE' && !isMobile && process.env.SECURITY_DISABLED !== 'true') {
      return res.status(403).json({
        error: 'Security Protocol: Employee access is restricted to mobile devices only. Please log in from your phone.'
      });
    }

    if (user.isActive === false) {
      return res.status(403).json({ error: 'Your account has been deactivated. Contact your administrator.' });
    }

    if (user.company?.status === 'SUSPENDED' && user.role !== 'SUPER_ADMIN') {
      return res.status(403).json({ error: 'Your company access has been suspended by the platform administrator.' });
    }

    let expectedChallenge = null;
    const challengeToken = getCookieValue(req, 'webauthn_challenge');
    if (challengeToken && process.env.JWT_SECRET) {
      try {
        const decoded = jwt.verify(challengeToken, process.env.JWT_SECRET);
        if (decoded && decoded.uid === user.id && decoded.challenge) {
          expectedChallenge = decoded.challenge;
        }
      } catch {
        expectedChallenge = null;
      }
    }
    res.clearCookie('webauthn_challenge', { path: '/' });

    if (!expectedChallenge) {
      return res.status(400).json({ error: 'No active or valid biometric challenge found' });
    }

    const expectedOrigin = getAllowedOrigins();
    const expectedRPID = process.env.RP_ID || 'localhost';

    const matchingAuth = user.authenticators.find((auth) => auth.credentialID === credential.id);
    if (!matchingAuth) {
      return res.status(400).json({ error: 'No registered credential matches the signature' });
    }

    const verification = await verifyAuthenticationResponse({
      response: credential,
      expectedChallenge,
      expectedOrigin,
      expectedRPID,
      requireUserVerification: true,
      credential: {
        id: matchingAuth.credentialID,
        publicKey: Buffer.from(matchingAuth.credentialPublicKey, 'base64'),
        counter: matchingAuth.counter
      }
    });

    const { verified, authenticationInfo } = verification;
    if (verified && authenticationInfo) {
      await prisma.authenticator.update({
        where: { id: matchingAuth.id },
        data: { counter: authenticationInfo.newCounter }
      });

      const bindingResult = await handleDeviceBindingOrOtp({ user, clientDeviceId, req });
      if (bindingResult.errorStatus) {
        return res.status(bindingResult.errorStatus).json({ error: bindingResult.error });
      }
      if (bindingResult.requireOtp) {
        return res.json(bindingResult.body);
      }

      await logAction({
        companyId: user.companyId,
        userId: user.id,
        action: 'PASSKEY_LOGIN_SUCCESS',
        details: 'Biometric passkey sign-in handshake completed successfully.',
        ip: req.ip
      });

      const session = issueDeviceSession(res, user, bindingResult.boundDeviceId);
      return res.json({ verified: true, ...session });
    }

    res.status(400).json({ error: 'Passkey verification failed' });
  } catch (err) {
    if (err.message === 'JWT_SECRET_MISSING') {
      return res.status(500).json({ error: 'Authentication service misconfigured' });
    }
    console.error('Passkey Login Verification Error:', err);
    res.status(500).json({ error: 'Internal server error during passkey sign-in' });
  }
};

const clearPasskeys = async (req, res) => {
  const userId = req.user.id;
  try {
    await prisma.authenticator.deleteMany({ where: { userId } });
    res.json({ message: 'All biometric passkeys removed successfully' });
  } catch (err) {
    console.error('Clear Passkeys Error:', err);
    res.status(500).json({ error: 'Failed to clear passkeys' });
  }
};

const resendOTP = async (req, res) => {
  const identifier = req.body?.email?.trim().toLowerCase();
  const deviceId = (req.body?.deviceId || req.headers['x-device-id'] || '').trim();
  if (!identifier || !deviceId) {
    return res.status(400).json({ error: 'Account identifier and device ID are required.' });
  }

  try {
    const user = await findUserByIdentifier(identifier, { company: true });
    if (!user) return res.status(404).json({ error: 'Account not found.' });
    if (user.isActive === false) {
      return res.status(403).json({ error: 'Your account has been deactivated. Contact your administrator.' });
    }

    if (user.otpExpiry) {
      const generatedAt = user.otpExpiry.getTime() - OTP_EXPIRY_MS;
      const cooldownEnd = generatedAt + OTP_COOLDOWN_MS;
      if (Date.now() < cooldownEnd) {
        const secondsLeft = Math.ceil((cooldownEnd - Date.now()) / 1000);
        return res.status(429).json({
          error: `Please wait ${secondsLeft} seconds before requesting another verification code.`,
          retryAfter: secondsLeft
        });
      }
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);
    await prisma.user.update({
      where: { id: user.id },
      data: { otpCode: hashOtp(otp), otpExpiry }
    });

    const sent = await sendOTP(user.email, otp, { purpose: 'DEVICE_VERIFY' });
    if (!sent) {
      return res.status(500).json({ error: 'Verification Service Unstable. Please try again later.' });
    }

    await logAction({
      companyId: user.companyId,
      userId: user.id,
      action: 'OTP_RESENT',
      details: `Device verification OTP resent (${deviceId})`,
      ip: req.ip
    });

    res.json({ message: 'A new verification code has been sent to your email.', cooldownSeconds: OTP_COOLDOWN_MS / 1000 });
  } catch (err) {
    console.error('Resend OTP Error:', err);
    res.status(500).json({ error: 'Failed to resend verification code.' });
  }
};

const requestPasswordReset = async (req, res) => {
  const identifier = req.body?.email?.trim().toLowerCase();
  if (!identifier) {
    return res.status(400).json({ error: 'Email or mobile number is required.' });
  }

  try {
    const user = await findUserByIdentifier(identifier, { company: true });
    if (user && user.isActive !== false && !(user.company?.status === 'SUSPENDED' && user.role !== 'SUPER_ADMIN')) {
      if (user.otpExpiry) {
        const generatedAt = user.otpExpiry.getTime() - OTP_EXPIRY_MS;
        const cooldownEnd = generatedAt + OTP_COOLDOWN_MS;
        if (Date.now() < cooldownEnd) {
          const secondsLeft = Math.ceil((cooldownEnd - Date.now()) / 1000);
          return res.status(429).json({
            error: `Please wait ${secondsLeft} seconds before requesting another reset code.`,
            retryAfter: secondsLeft
          });
        }
      }

      const otp = crypto.randomInt(100000, 1000000).toString();
      const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);
      await prisma.user.update({
        where: { id: user.id },
        data: { otpCode: hashOtp(otp), otpExpiry }
      });

      const sent = await sendOTP(user.email, otp, { purpose: 'PASSWORD_RESET' });
      if (!sent) {
        return res.status(500).json({ error: 'Mail service temporarily unavailable. Please try again later.' });
      }

      await logAction({
        companyId: user.companyId,
        userId: user.id,
        action: 'PASSWORD_RESET_OTP_SENT',
        details: 'Password reset verification code sent to registered email',
        ip: req.ip
      });
    }

    res.json({
      message: 'If an active account matches that identifier, a 6-digit reset code has been sent to its registered email.'
    });
  } catch (err) {
    console.error('Password Reset Request Error:', err);
    res.status(500).json({ error: 'Failed to initiate password reset.' });
  }
};

const confirmPasswordReset = async (req, res) => {
  const identifier = req.body?.email?.trim().toLowerCase();
  const inputOtp = req.body?.otp?.toString().replace(/\D/g, '');
  const newPassword = String(req.body?.newPassword || '');

  if (!identifier || !inputOtp || newPassword.length < 6) {
    return res.status(400).json({ error: 'Identifier, 6-digit code, and new password (min 6 chars) are required.' });
  }

  try {
    const user = await findUserByIdentifier(identifier, { company: true });
    if (!user || user.isActive === false || !user.otpCode || !user.otpExpiry) {
      return res.status(400).json({ error: 'Invalid or expired reset request.' });
    }

    if (new Date() > user.otpExpiry) {
      await prisma.user.update({ where: { id: user.id }, data: { otpCode: null, otpExpiry: null } });
      return res.status(400).json({ error: 'Verification code has expired. Please request a new one.' });
    }

    const inputHash = hashOtp(inputOtp);
    if (!safeEqualHex(user.otpCode, inputHash)) {
      return res.status(401).json({ error: 'Invalid verification code.' });
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    // Clear deviceId so active tokens are revoked until user signs in on this or a verified device
    await prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        otpCode: null,
        otpExpiry: null,
        deviceId: null
      }
    });

    await logAction({
      companyId: user.companyId,
      userId: user.id,
      action: 'PASSWORD_RESET_COMPLETED',
      details: 'Password reset via email OTP; existing device bindings cleared',
      ip: req.ip
    });

    res.json({ message: 'Password updated successfully. You can now sign in with your new password.' });
  } catch (err) {
    console.error('Password Reset Confirm Error:', err);
    res.status(500).json({ error: 'Failed to reset password.' });
  }
};

module.exports = {
  login,
  getProfile,
  updateProfile,
  registerCompany,
  verifyOTP,
  resendOTP,
  requestPasswordReset,
  confirmPasswordReset,
  reportBug,
  logout,
  getRegistrationOptions,
  verifyPasskeyRegistration,
  getLoginOptions,
  verifyPasskeyLogin,
  clearPasskeys
};
