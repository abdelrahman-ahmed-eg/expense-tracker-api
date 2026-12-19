'use strict';

const express = require('express');
const controller = require('../controllers/accounts.controller');
const { validateBody } = require('../middleware/validate');
const schemas = require('../validators/schemas');

const router = express.Router();

router.get('/', controller.list);
router.post('/', validateBody(schemas.createAccount), controller.create);
router.get('/:id', controller.get);
router.patch('/:id', validateBody(schemas.updateAccount, { partial: true }), controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
