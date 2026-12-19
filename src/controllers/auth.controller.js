'use strict';

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/user.model');
const Category = require('../models/category.model');
const { ApiError } = require('../utils/ApiError');

/**
 * Authentication.
 *
 * Three things matter here and they are worth understanding properly, because
 * they come up in almost every backend interview:
 *
 * 1. Passwords are hashed with bcrypt, never stored or logged in plain text.
 *    bcrypt is deliberately slow and salts every hash, so a stolen database
 *    cannot be turned back into passwords and two users with the same password
 *    still get different hashes.
 *
 * 2. Login answers the same way whether the email is unknown or the password
 *    is wrong. Different messages would let anyone enumerate which emails have
 *    accounts.
 *
 * 3. The JWT holds only an id and an expiry. It is signed, so the client cannot
 *    change the id without invalidating the signature. It is not encrypted:
 *    never put secrets in a token.
 */

function signToken(user) {
  return jwt.sign(
    { sub: String(user.id), email: user.email },
    config.jwt.secret,
    { expiresIn: config.jwt.expiresIn, issuer: config.jwt.issuer, algorithm: 'HS256' }
  );
}

async function register(req, res, next) {
  try {
    const { name, email, password } = req.body;

    if (User.findByEmail(email)) {
      throw ApiError.conflict('An account with this email already exists', [
        { field: 'email', message: 'is already registered' },
      ]);
    }

    const passwordHash = await bcrypt.hash(password, config.bcryptRounds);
    const user = User.create({ name, email, passwordHash });

    // A new user starts with a usable set of categories.
    Category.seedDefaults(user.id);

    res.status(201).json({
      data: {
        user: User.toPublic(user),
        token: signToken(user),
        token_type: 'Bearer',
        expires_in: config.jwt.expiresIn,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = User.findByEmail(email);

    // Always run a comparison, even when the user does not exist, so the
    // response time does not reveal whether an email is registered.
    const hash = user ? user.password_hash : '$2b$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvalidinv';
    const matches = await bcrypt.compare(password, hash);

    if (!user || !matches) {
      throw ApiError.unauthorized('Invalid email or password');
    }

    res.json({
      data: {
        user: User.toPublic(user),
        token: signToken(user),
        token_type: 'Bearer',
        expires_in: config.jwt.expiresIn,
      },
    });
  } catch (error) {
    next(error);
  }
}

function me(req, res) {
  res.json({ data: { user: User.toPublic(req.user) } });
}

module.exports = { register, login, me };
