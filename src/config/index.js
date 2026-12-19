'use strict';

require('dotenv').config();

const path = require('path');

/**
 * All configuration in one place.
 *
 * Nothing else in the codebase reads process.env directly. If a value is
 * missing or wrong, this file fails loudly at startup instead of letting the
 * app run half-configured and fail later in a confusing place.
 */

function readInt(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`Environment variable ${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

const env = process.env.NODE_ENV || 'development';
const isTest = env === 'test';

const jwtSecret = process.env.JWT_SECRET || (isTest ? 'test-only-secret' : null);

if (!jwtSecret) {
  throw new Error(
    'JWT_SECRET is not set. Copy .env.example to .env and set a long random value.'
  );
}

const config = {
  env,
  isTest,
  port: readInt('PORT', 3000),

  // Absolute path so the database lands in the same place no matter which
  // directory the process was started from.
  dbPath: path.resolve(process.cwd(), process.env.DB_PATH || './data/app.db'),

  jwt: {
    secret: jwtSecret,
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
    issuer: 'expense-tracker-api',
  },

  bcryptRounds: readInt('BCRYPT_ROUNDS', 10),

  // Browser origins allowed to call the API from JavaScript. The web interface
  // in web/ is served as static files, which means it lives on another origin
  // (http://localhost:5500 is not http://localhost:3000). Empty means "reflect
  // whatever origin asked", which is convenient locally; set it to a
  // comma-separated list before deploying anywhere public.
  corsOrigin: (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

module.exports = config;
