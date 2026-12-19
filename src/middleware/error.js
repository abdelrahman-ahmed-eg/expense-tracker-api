'use strict';

const { ApiError } = require('../utils/ApiError');

/**
 * Two handlers that turn anything that went wrong into the same JSON shape:
 *
 *   { "error": { "code": "VALIDATION_ERROR",
 *                "message": "The request contains invalid fields",
 *                "details": [ { "field": "email", "message": "must be a valid email address" } ] } }
 *
 * A predictable error shape is what makes an API pleasant to build against:
 * the client writes one error handler, not one per endpoint.
 */

function notFoundHandler(req, _res, next) {
  next(ApiError.notFound(`No route matches ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(error, req, res, _next) {
  // Body parser errors (malformed JSON) arrive as SyntaxError with a status.
  if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
    return res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' },
    });
  }

  if (error instanceof ApiError) {
    const body = { error: { code: error.code, message: error.message } };
    if (error.details) body.error.details = error.details;
    return res.status(error.status).json(body);
  }

  // SQLite constraint violations that the models did not already translate.
  if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
    return res.status(409).json({
      error: { code: 'CONFLICT', message: 'That record already exists' },
    });
  }

  // Anything else is a bug. Log the whole thing, tell the client nothing.
  console.error('[unhandled]', error);
  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Something went wrong on the server',
    },
  });
}

module.exports = { notFoundHandler, errorHandler };
