const express = require('express');
const router = express.Router();
const {
  getAttendanceSummary,
  getAllAttendance,
  addEmployee,
  getEmployees,
  updateEmployee,
  deleteEmployee,
  getAnalytics,
  downloadAttendanceReport,
  updateCompany,
  createTicket,
  getCompanyTickets,
  getSpatialDensity,
  resetStrikes,
  resetEmployeePassword,
  resetEmployeeDevice,
  toggleEmployeeActive,
  bulkImportEmployees,
  adjustAttendanceLog,
  getStatusEmployees
} = require('../controllers/adminController');
const { getPendingRequests, processRequest } = require('../controllers/outLocationController');
const { getOffices, addOffice, deleteOffice, updateOffice } = require('../controllers/officeController');
const { getAllLeaveRequests, processLeaveRequest } = require('../controllers/leaveController');
const { getAllRegularizations, processRegularization } = require('../controllers/regularizationController');
const { adminActionLimiter } = require('../middleware/rateLimiters');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const {
  validate,
  addEmployeeSchema,
  updateEmployeeSchema,
  bulkImportEmployeesSchema,
  adjustAttendanceLogSchema,
  createOfficeSchema,
  updateOfficeSchema,
  createNoticeSchema,
  processDecisionSchema
} = require('../utils/validators');

const { getNotices, createNotice, deleteNotice } = require('../controllers/noticeController');

// All admin routes are protected by JWT and role authorization
router.use(authenticateToken);
router.use(authorizeRoles('ADMIN', 'COMPANY_ADMIN', 'SUPER_ADMIN'));
router.use(adminActionLimiter);

router.get('/summary', getAttendanceSummary);
router.get('/logs', getAllAttendance);
router.post('/logs/manual', validate(adjustAttendanceLogSchema), adjustAttendanceLog);
router.put('/logs/:id', validate(adjustAttendanceLogSchema), adjustAttendanceLog);
router.post('/employees', validate(addEmployeeSchema), addEmployee);
router.post('/employees/bulk', validate(bulkImportEmployeesSchema), bulkImportEmployees);
router.get('/employees', getEmployees);
router.put('/employees/:id', validate(updateEmployeeSchema), updateEmployee);
router.delete('/employees/:id', deleteEmployee);
router.post('/employees/:id/reset-password', resetEmployeePassword);
router.post('/employees/:id/reset-device', resetEmployeeDevice);
router.post('/employees/:id/toggle-active', toggleEmployeeActive);
router.post('/employees/:id/reset-strikes', resetStrikes);
router.get('/analytics', getAnalytics);
router.get('/status-employees/:status', getStatusEmployees);
router.get('/reports/attendance', downloadAttendanceReport);
router.get('/requests/out-location', getPendingRequests);
router.post('/requests/out-location/:id/process', validate(processDecisionSchema), processRequest);
router.get('/requests/leave', getAllLeaveRequests);
router.post('/requests/leave/:id/process', validate(processDecisionSchema), processLeaveRequest);
router.get('/requests/regularization', getAllRegularizations);
router.post('/requests/regularization/:id/process', validate(processDecisionSchema), processRegularization);
router.use('/sectors', require('./sectors'));

router.get('/offices', getOffices);
router.post('/offices', validate(createOfficeSchema), addOffice);
router.put('/offices/:id', validate(updateOfficeSchema), updateOffice);
router.delete('/offices/:id', deleteOffice);

router.put('/company', updateCompany);

// Support Ticket Routes (Private Company Hub)
router.post('/tickets', createTicket);
router.get('/tickets', getCompanyTickets);
router.get('/spatial-density', getSpatialDensity);

// Notice & Holiday Management
router.get('/notices', getNotices);
router.post('/notices', validate(createNoticeSchema), createNotice);
router.delete('/notices/:id', deleteNotice);

module.exports = router;
