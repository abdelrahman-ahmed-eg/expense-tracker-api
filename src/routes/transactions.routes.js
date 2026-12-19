'use strict';

const express = require('express');
const controller = require('../controllers/transactions.controller');
const { validateBody, validateQuery } = require('../middleware/validate');
const schemas = require('../validators/schemas');

const router = express.Router();

router.get('/', validateQuery(schemas.listTransactionsQuery), controller.list);
router.post('/', validateBody(schemas.createTransaction), controller.create);
router.get('/:id', controller.get);
router.patch('/:id', validateBody(schemas.updateTransaction, { partial: true }), controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
