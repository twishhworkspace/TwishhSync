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

const safeHttpUrl = z.string().url().refine((u) => /^https?:\/\//i.test(u), 'URL must use http or https protocol');

const checkInSchema = z.object({
  location: coordString,
  accuracy: z.number().min(0).max(5000).optional(),
  photoUrl: safeHttpUrl.optional(),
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

const missedCheckoutReasonSchema = z.object({
  attendanceId: z.string().trim().min(1, 'Attendance record ID is required'),
  reason: z.string().trim().min(2, 'Please provide a brief reason').max(500, 'Reason too long'),
});

const timeHHMM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM format');

const addEmployeeSchema = z.object({
  name: z.string().trim().min(2, 'Employee name is required').max(100),
  email: z.string().trim().email('Invalid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  sectorId: z.string().trim().nullable().optional(),
  mobileNumber: z.string().trim().max(20).nullable().optional(),
  weeklyOff: z.string().trim().max(40).optional(),
});

const updateEmployeeSchema = z.object({
  name: z.string().trim().min(2, 'Employee name must be at least 2 characters').max(100).optional(),
  email: z.string().trim().email('Invalid email address').optional(),
  sectorId: z.string().trim().nullable().optional(),
  mobileNumber: z.string().trim().max(20).nullable().optional(),
  weeklyOff: z.string().trim().max(40).optional(),
});

const bulkImportEmployeesSchema = z.object({
  employees: z
    .array(
      z.object({
        name: z.string().trim().optional(),
        email: z.string().trim().optional(),
        password: z.string().optional(),
        sector: z.string().trim().nullable().optional(),
        mobileNumber: z.string().trim().nullable().optional(),
        weeklyOff: z.string().trim().optional(),
      })
    )
    .min(1, 'Provide at least 1 employee record')
    .max(50, 'Maximum 50 employees per import batch'),
});

const adjustAttendanceLogSchema = z.object({
  userId: z.string().trim().min(1).optional(),
  checkIn: z.string().datetime({ offset: true }).optional(),
  checkOut: z.string().datetime({ offset: true }).nullable().optional(),
  status: z.enum(['PRESENT', 'LATE', 'ABSENT', 'LEAVE', 'WEEKLY_OFF', 'HOLIDAY']).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

const createOfficeSchema = z.object({
  name: z.string().trim().min(2, 'Office name is required').max(120),
  address: z.string().trim().min(2, 'Office address is required').max(250),
  location: coordString,
  radius: z.coerce.number().min(10, 'Radius must be at least 10m').max(50000, 'Radius cannot exceed 50km').optional(),
  startTime: timeHHMM.optional(),
  endTime: timeHHMM.optional(),
});

const updateOfficeSchema = createOfficeSchema.partial();

const createNoticeSchema = z.object({
  title: z.string().trim().min(2, 'Title is required').max(200),
  message: z.string().trim().min(2, 'Message is required').max(2000),
  type: z.enum(['NOTICE', 'HOLIDAY']).optional(),
  scheduledDate: z.string().trim().nullable().optional(),
});

const processDecisionSchema = z.object({
  action: z.enum(['APPROVE', 'APPROVED', 'REJECT', 'REJECTED']),
  adminNotes: z.string().trim().max(500).nullable().optional(),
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
  missedCheckoutReasonSchema,
  addEmployeeSchema,
  updateEmployeeSchema,
  bulkImportEmployeesSchema,
  adjustAttendanceLogSchema,
  createOfficeSchema,
  updateOfficeSchema,
  createNoticeSchema,
  processDecisionSchema,
  coordString,
  validate
};
