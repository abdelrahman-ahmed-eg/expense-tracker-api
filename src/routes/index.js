'use strict';

const express = require('express');
const { authenticate } = require('../middleware/auth');

/**
 * The route table for the whole API.
 *
 * Auth routes are public. Everything mounted after `router.use(authenticate)`
 * requires a valid token, so a new protected resource cannot be added without
 * auth by accident: you have to put it below that line.
 */
const router = express.Router();

router.use('/auth', require('./auth.routes'));

router.use(authenticate);
router.use('/accounts', require('./accounts.routes'));
router.use('/categories', require('./categories.routes'));
router.use('/transactions', require('./transactions.routes'));
router.use('/summary', require('./summary.routes'));

module.exports = router;
