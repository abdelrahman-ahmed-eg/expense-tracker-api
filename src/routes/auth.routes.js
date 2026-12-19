'use strict';

const express = require('express');
const controller = require('../controllers/auth.controller');
const { validateBody } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const schemas = require('../validators/schemas');

const router = express.Router();

router.post('/register', validateBody(schemas.register), controller.register);
router.post('/login', validateBody(schemas.login), controller.login);
router.get('/me', authenticate, controller.me);

module.exports = router;
