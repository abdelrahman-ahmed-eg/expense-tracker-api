'use strict';

const express = require('express');
const controller = require('../controllers/categories.controller');
const { validateBody } = require('../middleware/validate');
const schemas = require('../validators/schemas');

const router = express.Router();

router.get('/', controller.list);
router.post('/', validateBody(schemas.createCategory), controller.create);
router.patch('/:id', validateBody(schemas.updateCategory, { partial: true }), controller.update);
router.delete('/:id', controller.remove);

module.exports = router;
