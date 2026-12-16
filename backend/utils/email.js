const axios = require('axios');

/**
 * Sends an OTP email via the Vercel Mail Bridge (primary for Render),
 * with optional direct SMTP fallback if nodemailer + SMTP_* are configured locally.
 * @param {string} email
 * @param {string} otp
 * @param {{ purpose?: 'DEVICE_VERIFY' | 'PASSWORD_RESET' }} [options]
 */
const sendOTP = async (email, otp, options = {}) => {
  const purpose = options.purpose || 'DEVICE_VERIFY';

  const primaryOrigin = (process.env.MAIL_BRIDGE_URL || process.env.FRONTEND_URL || '')
    .split(',')[0]
    .trim()
    .replace(/\/+$/, '');

  if (primaryOrigin && process.env.MAIL_BRIDGE_KEY) {
    try {
      const bridgeUrl = `${primaryOrigin}/api/send-otp`;
      const response = await axios.post(
        bridgeUrl,
        {
          email,
          otp,
          purpose,
          bridgeKey: process.env.MAIL_BRIDGE_KEY
        },
        { timeout: 10000 }
      );

      if (response.data?.success) {
        return true;
      }
      throw new Error(response.data?.error || 'Unknown Bridge Error');
    } catch (error) {
      console.error('[AUTH_SERVICE] Mail Bridge Failed:', error.response?.data || error.message);
    }
  }

  // Optional direct SMTP fallback when SMTP_HOST/USER/PASS are set and nodemailer is available
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    try {
      const nodemailer = require('nodemailer');
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT || '465', 10),
        secure: process.env.SMTP_SECURE !== 'false',
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      });

      const isReset = purpose === 'PASSWORD_RESET';
      await transporter.sendMail({
        from: `"TwishhSync Security" <${process.env.SMTP_USER}>`,
        to: email,
        subject: isReset ? 'Reset Your Password - TwishhSync' : 'Verify Your New Device - TwishhSync',
        text: `Your TwishhSync verification code is ${otp}. This code expires in 15 minutes.`
      });
      return true;
    } catch (smtpErr) {
      console.error('[AUTH_SERVICE] Direct SMTP fallback failed:', smtpErr.message);
    }
  } else {
    console.error('[AUTH_SERVICE] FRONTEND_URL or MAIL_BRIDGE_KEY missing.');
  }

  return false;
};

module.exports = { sendOTP };
