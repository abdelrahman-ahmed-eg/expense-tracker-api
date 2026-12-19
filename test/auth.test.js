'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { setup, request, createUser } = require('./helpers');

let api;

before(async () => {
  api = await setup();
});

after(async () => {
  await api.close();
});

describe('POST /api/auth/register', () => {
  test('creates a user, returns a token, and seeds default categories', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/auth/register', {
      body: { name: 'Abdelrahman', email: 'abdelrahman@example.com', password: 'Password123!' },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.user.email, 'abdelrahman@example.com');
    assert.equal(res.body.data.user.name, 'Abdelrahman');
    assert.ok(res.body.data.token, 'a token should come back');
    assert.equal(res.body.data.token_type, 'Bearer');

    // The hash must never leave the server.
    assert.equal(res.body.data.user.password_hash, undefined);
    assert.equal(res.body.data.user.password, undefined);

    const categories = await request(api.baseUrl, 'GET', '/api/categories', {
      token: res.body.data.token,
    });
    assert.equal(categories.status, 200);
    assert.equal(categories.body.data.categories.length, 12);
    assert.ok(categories.body.data.categories.every((c) => c.is_default === true));
    assert.ok(categories.body.data.categories.some((c) => c.name === 'Food' && c.type === 'expense'));
    assert.ok(categories.body.data.categories.some((c) => c.name === 'Salary' && c.type === 'income'));
  });

  test('rejects a duplicate email with 409', async () => {
    const body = { name: 'Copy Cat', email: 'duplicate@example.com', password: 'Password123!' };
    const first = await request(api.baseUrl, 'POST', '/api/auth/register', { body });
    assert.equal(first.status, 201);

    const second = await request(api.baseUrl, 'POST', '/api/auth/register', { body });
    assert.equal(second.status, 409);
    assert.equal(second.body.error.code, 'CONFLICT');
    assert.ok(second.body.error.message.includes('already exists'));
  });

  test('treats emails case-insensitively', async () => {
    const first = await request(api.baseUrl, 'POST', '/api/auth/register', {
      body: { name: 'Case Test', email: 'Mixed@Example.com', password: 'Password123!' },
    });
    assert.equal(first.status, 201);

    const second = await request(api.baseUrl, 'POST', '/api/auth/register', {
      body: { name: 'Case Test', email: 'mixed@example.com', password: 'Password123!' },
    });
    assert.equal(second.status, 409);
  });

  test('rejects invalid input with 400 and lists every problem at once', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/auth/register', {
      body: { name: 'A', email: 'not-an-email', password: 'short' },
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, 'VALIDATION_ERROR');

    const fields = res.body.error.details.map((d) => d.field).sort();
    assert.deepEqual(fields, ['email', 'name', 'password']);
  });

  test('rejects a missing body field', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/auth/register', {
      body: { email: 'nobody@example.com', password: 'Password123!' },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.details[0].field, 'name');
  });

  test('rejects malformed JSON with a clear error', async () => {
    const response = await fetch(`${api.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{"name": "broken"',
    });
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(body.error.code, 'INVALID_JSON');
  });
});

describe('POST /api/auth/login', () => {
  test('returns a token for correct credentials', async () => {
    const user = await createUser(api.baseUrl, { email: 'login@example.com' });

    const res = await request(api.baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'login@example.com', password: user.password },
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.data.token);
    assert.equal(res.body.data.user.email, 'login@example.com');
  });

  test('rejects a wrong password with 401', async () => {
    await createUser(api.baseUrl, { email: 'wrongpass@example.com' });

    const res = await request(api.baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'wrongpass@example.com', password: 'NotMyPassword1!' },
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Invalid email or password');
  });

  test('gives the same answer for an unknown email, so accounts cannot be enumerated', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/auth/login', {
      body: { email: 'ghost@example.com', password: 'Password123!' },
    });

    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Invalid email or password');
  });
});

describe('GET /api/auth/me', () => {
  test('returns the user behind the token', async () => {
    const user = await createUser(api.baseUrl, { email: 'me@example.com' });

    const res = await request(api.baseUrl, 'GET', '/api/auth/me', { token: user.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.user.email, 'me@example.com');
    assert.equal(res.body.data.user.password_hash, undefined);
  });

  test('rejects a request with no token', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/auth/me');
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'UNAUTHORIZED');
  });

  test('rejects a malformed Authorization header', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/auth/me', { token: '' });
    assert.equal(res.status, 401);
  });

  test('rejects a tampered token', async () => {
    const user = await createUser(api.baseUrl, { email: 'tamper@example.com' });
    const parts = user.token.split('.');
    // Flip one character of the payload: the signature no longer matches.
    const payload = Buffer.from(parts[1], 'base64url').toString();
    const forged = Buffer.from(payload.replace(/"sub":"\d+"/, '"sub":"1"')).toString('base64url');
    const token = `${parts[0]}.${forged}.${parts[2]}`;

    const res = await request(api.baseUrl, 'GET', '/api/auth/me', { token });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Token is invalid');
  });

  test('rejects a token signed with a different secret', async () => {
    const jwt = require('jsonwebtoken');
    const forged = jwt.sign({ sub: '1', email: 'x@example.com' }, 'some-other-secret', {
      issuer: 'expense-tracker-api',
    });

    const res = await request(api.baseUrl, 'GET', '/api/auth/me', { token: forged });
    assert.equal(res.status, 401);
  });

  test('rejects an expired token', async () => {
    const jwt = require('jsonwebtoken');
    const user = await createUser(api.baseUrl, { email: 'expired@example.com' });
    const expired = jwt.sign({ sub: String(user.user.id) }, 'test-secret-not-for-production', {
      expiresIn: -10,
      issuer: 'expense-tracker-api',
    });

    const res = await request(api.baseUrl, 'GET', '/api/auth/me', { token: expired });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.message, 'Token has expired');
  });
});
