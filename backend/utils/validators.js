const { z } = require('zod');

const coordString = z.string().regex(/^-?\d+(\.\d+)?,\s*-?\d+(\.\d+)?$/, 'Invalid coordinates format (lat,lng)');

const loginSchema = z.object({
  email: z.string().trim().min(3, 'Identifier too short'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  deviceId: z.string().trim().optional(),
});

const registerCompanySchema = z.object({
  companyName: z.string().trim().min(2, 'Company name is required'),
  adminName: z.string().trim().min(2, 'Admin name is required'),
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  deviceId: z.string().trim().optional(),
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').optional(),
  email: z.string().trim().email('Invalid email address').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').optional(),
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().min(3, 'Identifier too short'),
});

const resetPasswordOtpSchema = z.object({
  email: z.string().trim().min(3, 'Identifier too short'),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  newPassword: z.string().min(6, 'Password must be at least 6 characters'),
});

const checkInSchema = z.object({
  location: coordString,
  accuracy: z.number().min(0).max(5000).optional(),
  photoUrl: z.string().url().optional(),
  offlineTimestamp: z.string().datetime().optional(),
});

const checkOutSchema = z.object({
  location: coordString,
  accuracy: z.number().min(0).max(5000).optional(),
  offlineTimestamp: z.string().datetime().optional(),
});

const verifyLocationSchema = z.object({
  location: coordString,
  accuracy: z.number().min(0).max(5000).optional(),
});

const validate = (schema) => (req, res, next) => {
  try {
    req.body = schema.parse(req.body);
    next();
  } catch (err) {
    return res.status(400).json({
      error: 'Validation Failed',
      details: err.errors ? err.errors.map((e) => ({ path: e.path, message: e.message })) : [{ message: err.message }]
    });
  }
};

module.exports = {
  loginSchema,
  registerCompanySchema,
  updateProfileSchema,
  forgotPasswordSchema,
  resetPasswordOtpSchema,
  checkInSchema,
  checkOutSchema,
  verifyLocationSchema,
  coordString,
  validate
};
