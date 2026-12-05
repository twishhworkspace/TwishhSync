const express = require('express');
const router = express.Router();
const { submitLeaveRequest, getMyLeaveRequests, getAllLeaveRequests, processLeaveRequest } = require('../controllers/leaveController');
const { authenticateToken, authorizeRoles } = require('../middleware/auth');
const { dataSubmissionLimiter, adminActionLimiter } = require('../middleware/rateLimiters');

router.use(authenticateToken);

// Employee routes
router.post('/submit', dataSubmissionLimiter, submitLeaveRequest);
router.get('/my', getMyLeaveRequests);

// Admin routes
router.get('/all', authorizeRoles('ADMIN', 'COMPANY_ADMIN', 'SUPER_ADMIN'), adminActionLimiter, getAllLeaveRequests);
router.post('/:id/process', authorizeRoles('ADMIN', 'COMPANY_ADMIN', 'SUPER_ADMIN'), adminActionLimiter, processLeaveRequest);

module.exports = router;
