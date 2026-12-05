import crypto from 'node:crypto';
import nodemailer from 'nodemailer';

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeCompare(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { email, otp, bridgeKey, purpose } = req.body || {};

  if (!safeCompare(bridgeKey, process.env.MAIL_BRIDGE_KEY)) {
    return res.status(401).json({ error: 'Unauthorized: Invalid Bridge Key' });
  }

  const cleanEmail = String(email || '').trim();
  const cleanOtp = String(otp || '').trim();
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: 'Valid recipient email is required' });
  }
  if (!/^\d{6}$/.test(cleanOtp)) {
    return res.status(400).json({ error: 'Valid 6-digit OTP is required' });
  }

  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
    return res.status(500).json({ error: 'Mail transport is not configured' });
  }

  const isPasswordReset = purpose === 'PASSWORD_RESET';
  const subject = isPasswordReset
    ? 'Reset Your Password - TwishhSync'
    : 'Verify Your New Device - TwishhSync';
  const introText = isPasswordReset
    ? 'A password reset was requested for your TwishhSync account. Use the verification code below to set a new password:'
    : 'A new device was detected attempting to access your account. Enter this verification code to authorize it:';

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS
    }
  });

  try {
    console.log(`[MAIL_BRIDGE] Sending ${isPasswordReset ? 'password-reset' : 'device-verify'} OTP to ${cleanEmail}`);

    await transporter.sendMail({
      from: `"TwishhSync Security" <${process.env.SMTP_USER}>`,
      to: cleanEmail,
      subject,
      html: `
        <div style="font-family: sans-serif; padding: 20px; border: 1px solid #eee; border-radius: 10px; max-width: 500px;">
          <h2 style="color: #6366f1; margin-bottom: 20px;">TwishhSync Security</h2>
          <p>${escapeHtml(introText)}</p>
          <div style="background: #f4f4f5; padding: 15px; text-align: center; border-radius: 8px; margin: 20px 0;">
            <span style="font-size: 32px; font-weight: bold; letter-spacing: 5px; color: #18181b;">${escapeHtml(cleanOtp)}</span>
          </div>
          <p style="color: #71717a; font-size: 12px;">If this wasn't you, secure your account immediately. This code expires in 15 minutes.</p>
        </div>
      `
    });

    return res.status(200).json({ success: true, message: 'Email sent via Vercel Bridge' });
  } catch (error) {
    console.error('[MAIL_BRIDGE] Error:', error);
    return res.status(500).json({ error: 'Failed to send verification email' });
  }
}
