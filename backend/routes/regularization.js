const express = require('express');
const router = express.Router();
const { submitRegularization, getMyRegularizations } = require('../controllers/regularizationController');
const { authenticateToken } = require('../middleware/auth');
const { dataSubmissionLimiter } = require('../middleware/rateLimiters');

router.use(authenticateToken);

router.post('/submit', dataSubmissionLimiter, submitRegularization);
router.get('/my', getMyRegularizations);

module.exports = router;

