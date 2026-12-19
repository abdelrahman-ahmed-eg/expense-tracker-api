'use strict';

const express = require('express');
const controller = require('../controllers/summary.controller');
const { validateQuery } = require('../middleware/validate');
const schemas = require('../validators/schemas');

const router = express.Router();

router.get('/monthly', validateQuery(schemas.monthlySummaryQuery), controller.monthly);

module.exports = router;
