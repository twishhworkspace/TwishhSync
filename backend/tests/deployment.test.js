const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

describe('Production Deployment & Migration Safety Checks (Vercel + Neon + Render)', () => {
  it('excludes expense routes and configures CORS for X-Device-Id', () => {
    const idx = fs.readFileSync(path.join(__dirname, '..', 'index.js'), 'utf8');
    assert.ok(!idx.includes('expense'));
    assert.ok(idx.includes('X-Device-Id'));
    assert.ok(idx.includes('/api/regularization'));
  });

  it('uses idempotent DDL in the additive Neon PostgreSQL migration without dropping legacy tables', () => {
    const sqlPath = path.join(
      __dirname,
      '..',
      '..',
      'database',
      'migrations',
      '20261204160000_hardening_indexes_regularization',
      'migration.sql'
    );
    const sql = fs.readFileSync(sqlPath, 'utf8');
    assert.ok(sql.includes('ADD COLUMN IF NOT EXISTS "isActive"'));
    assert.ok(sql.includes('CREATE TABLE IF NOT EXISTS "RegularizationRequest"'));
    assert.ok(sql.includes('CREATE INDEX IF NOT EXISTS'));
    assert.ok(!/DROP TABLE/i.test(sql));
  });

  it('keeps Vercel send-otp serverless rewrite intact and matches 15-minute OTP expiry', () => {
    const vercelCfg = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'vercel.json'), 'utf8');
    assert.ok(vercelCfg.includes('/((?!api/).*)'));
    const sendOtp = fs.readFileSync(path.join(__dirname, '..', '..', 'frontend', 'api', 'send-otp.js'), 'utf8');
    assert.ok(sendOtp.includes('timingSafeEqual'));
    assert.ok(sendOtp.includes('15 minutes'));
  });
});

