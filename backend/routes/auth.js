const express = require('express');
const router = express.Router();
const {
  login,
  getProfile,
  updateProfile,
  registerCompany,
  reportBug,
  logout,
  verifyOTP,
  resendOTP,
  requestPasswordReset,
  confirmPasswordReset,
  getRegistrationOptions,
  verifyPasskeyRegistration,
  getLoginOptions,
  verifyPasskeyLogin,
  clearPasskeys
} = require('../controllers/authController');
const { strictAuthLimiter, dataSubmissionLimiter } = require('../middleware/rateLimiters');
const { authenticateToken } = require('../middleware/auth');
const {
  validate,
  loginSchema,
  registerCompanySchema,
  updateProfileSchema,
  forgotPasswordSchema,
  resetPasswordOtpSchema
} = require('../utils/validators');

router.post('/login', strictAuthLimiter, validate(loginSchema), login);
router.post('/verify-otp', strictAuthLimiter, verifyOTP);
router.post('/resend-otp', strictAuthLimiter, resendOTP);
router.post('/forgot-password', strictAuthLimiter, validate(forgotPasswordSchema), requestPasswordReset);
router.post('/reset-password-otp', strictAuthLimiter, validate(resetPasswordOtpSchema), confirmPasswordReset);
router.post('/register-company', strictAuthLimiter, validate(registerCompanySchema), registerCompany);

router.get('/profile', authenticateToken, getProfile);
router.put('/profile', authenticateToken, dataSubmissionLimiter, validate(updateProfileSchema), updateProfile);
router.post('/logout', logout);
router.post('/report-bug', authenticateToken, dataSubmissionLimiter, reportBug);

// Passkey Biometrics
router.get('/passkey/register-options', authenticateToken, getRegistrationOptions);
router.post('/passkey/register-verify', authenticateToken, verifyPasskeyRegistration);
router.get('/passkey/login-options', strictAuthLimiter, getLoginOptions);
router.post('/passkey/login-verify', strictAuthLimiter, verifyPasskeyLogin);
router.delete('/passkey/clear', authenticateToken, clearPasskeys);

module.exports = router;
