'use strict';

const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/user.model');
const { ApiError } = require('../utils/ApiError');

/**
 * Authentication middleware.
 *
 * A JWT is a signed claim, not a session: the server keeps no record of issued
 * tokens. The client sends "Authorization: Bearer <token>" and we verify the
 * signature with our secret. If someone edits the payload (say, changes the
 * user id) the signature no longer matches and verification fails.
 *
 * Verifying the token is only half of it. We then load the user from the
 * database, because a token stays valid for its whole lifetime and the account
 * behind it may have been deleted. This also gives every controller a real
 * user object instead of a number from a token.
 */
function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';

  if (!header.startsWith('Bearer ')) {
    return next(ApiError.unauthorized('Missing or malformed Authorization header'));
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return next(ApiError.unauthorized('Missing token'));
  }

  let payload;
  try {
    payload = jwt.verify(token, config.jwt.secret, {
      issuer: config.jwt.issuer,
      algorithms: ['HS256'], // pin the algorithm: never trust the token's own header
    });
  } catch (error) {
    const message =
      error.name === 'TokenExpiredError' ? 'Token has expired' : 'Token is invalid';
    return next(ApiError.unauthorized(message));
  }

  const user = User.findById(Number(payload.sub));
  if (!user) {
    return next(ApiError.unauthorized('The account for this token no longer exists'));
  }

  req.user = user;
  return next();
}

module.exports = { authenticate };
