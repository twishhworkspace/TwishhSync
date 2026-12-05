const express = require('express');
const router = express.Router();
const { submitRequest, getMyRequests } = require('../controllers/outLocationController');
const { authenticateToken } = require('../middleware/auth');
const { dataSubmissionLimiter } = require('../middleware/rateLimiters');

router.use(authenticateToken);

router.post('/submit', dataSubmissionLimiter, submitRequest);
router.get('/my', getMyRequests);

module.exports = router;
