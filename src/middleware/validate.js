'use strict';

const { validate } = require('../validators/validate');

/**
 * Validation as middleware, so controllers receive data they can trust.
 *
 * The cleaned object replaces req.body / req.query, which also means unknown
 * fields are dropped: a client cannot sneak `user_id` or `id` into a body and
 * have it reach the model.
 */
function validateBody(schema, options = {}) {
  return function validateBodyMiddleware(req, _res, next) {
    req.body = validate(schema, req.body, options);
    next();
  };
}

function validateQuery(schema) {
  return function validateQueryMiddleware(req, _res, next) {
    req.validatedQuery = validate(schema, req.query);
    next();
  };
}

module.exports = { validateBody, validateQuery };
