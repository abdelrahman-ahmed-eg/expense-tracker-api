'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { once } = require('events');

/**
 * Test harness.
 *
 * Each test file runs in its own process (that is how `node --test` works), and
 * each one calls setup() to get a server listening on port 0 with a brand new
 * SQLite file in a temp directory. Nothing is shared between files and nothing
 * touches your real data/app.db.
 *
 * Requests go through the real HTTP stack with fetch(), so the tests exercise
 * routing, middleware, validation and the database together. That is what makes
 * them worth having: they prove the API works, not that the functions call each
 * other.
 */

async function setup() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'expense-api-test-'));

  // These must be set before anything requires src/config.
  process.env.NODE_ENV = 'test';
  process.env.DB_PATH = path.join(dir, 'test.db');
  process.env.JWT_SECRET = 'test-secret-not-for-production';
  process.env.JWT_EXPIRES_IN = '1h';
  process.env.BCRYPT_ROUNDS = '4'; // minimum cost: fast tests, still real bcrypt

  const { createApp } = require('../src/app');
  const app = createApp();
  const server = app.listen(0);
  await once(server, 'listening');

  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  return {
    baseUrl,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(dir, { recursive: true, force: true });
    },
  };
}

/** One HTTP call. Returns { status, body } and never throws on 4xx/5xx. */
async function request(baseUrl, method, urlPath, { token, body } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const response = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await response.text();
  let parsed = null;
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = text;
    }
  }

  return { status: response.status, body: parsed };
}

let counter = 0;

/**
 * Register a user and return the token plus a few of their resources, which is
 * what almost every test needs before it can do anything interesting.
 */
async function createUser(baseUrl, overrides = {}) {
  counter += 1;
  const email = overrides.email || `user${counter}-${Date.now()}@example.com`;
  const password = overrides.password || 'Password123!';

  const registered = await request(baseUrl, 'POST', '/api/auth/register', {
    body: { name: overrides.name || 'Test User', email, password },
  });

  if (registered.status !== 201) {
    throw new Error(`Could not create test user: ${JSON.stringify(registered.body)}`);
  }

  const token = registered.body.data.token;
  const user = registered.body.data.user;

  // A new user starts with categories but no accounts, because only the user
  // knows where their money actually sits. Every test needs one, so create it
  // here rather than in each test.
  const createdAccount = await request(baseUrl, 'POST', '/api/accounts', {
    token,
    body: { name: 'Cash', type: 'cash', currency: 'EGP', opening_balance: 1000 },
  });
  if (createdAccount.status !== 201) {
    throw new Error(`Could not create test account: ${JSON.stringify(createdAccount.body)}`);
  }

  const accounts = await request(baseUrl, 'GET', '/api/accounts', { token });
  const categories = await request(baseUrl, 'GET', '/api/categories', { token });

  return {
    token,
    user,
    email,
    password,
    account: accounts.body.data.accounts[0],
    accounts: accounts.body.data.accounts,
    categories: categories.body.data.categories,
    category: (name) => categories.body.data.categories.find((c) => c.name === name),
  };
}

module.exports = { setup, request, createUser };
