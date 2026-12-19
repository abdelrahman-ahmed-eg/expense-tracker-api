'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { setup, request, createUser } = require('./helpers');

/**
 * The most important test file in the project.
 *
 * Everything here is one question: can user A reach user B's data? Each test
 * sets up two independent users with their own data and then tries, from A's
 * token, to read or change B's rows. Every attempt must fail with 404 (not 403,
 * because a 403 would confirm the row exists).
 */

let api;
let alice;
let bob;
let bobAccount;
let bobCategory;
let bobTransaction;

before(async () => {
  api = await setup();

  alice = await createUser(api.baseUrl, { email: 'alice@example.com', name: 'Alice' });
  bob = await createUser(api.baseUrl, { email: 'bob@example.com', name: 'Bob' });

  bobAccount = bob.account;
  bobCategory = bob.category('Food');

  const created = await request(api.baseUrl, 'POST', '/api/transactions', {
    token: bob.token,
    body: {
      account_id: bobAccount.id,
      category_id: bobCategory.id,
      type: 'expense',
      amount: 250.75,
      note: "Bob's private lunch",
      occurred_on: '2026-11-15',
    },
  });
  assert.equal(created.status, 201);
  bobTransaction = created.body.data.transaction;
});

after(async () => {
  await api.close();
});

describe('transactions', () => {
  test("A cannot read B's transaction", async () => {
    const res = await request(api.baseUrl, 'GET', `/api/transactions/${bobTransaction.id}`, {
      token: alice.token,
    });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  test("A cannot update B's transaction", async () => {
    const res = await request(api.baseUrl, 'PATCH', `/api/transactions/${bobTransaction.id}`, {
      token: alice.token,
      body: { amount: 1 },
    });
    assert.equal(res.status, 404);

    // And the row really is untouched.
    const check = await request(api.baseUrl, 'GET', `/api/transactions/${bobTransaction.id}`, {
      token: bob.token,
    });
    assert.equal(check.body.data.transaction.amount, 250.75);
  });

  test("A cannot delete B's transaction", async () => {
    const res = await request(api.baseUrl, 'DELETE', `/api/transactions/${bobTransaction.id}`, {
      token: alice.token,
    });
    assert.equal(res.status, 404);

    const check = await request(api.baseUrl, 'GET', `/api/transactions/${bobTransaction.id}`, {
      token: bob.token,
    });
    assert.equal(check.status, 200);
  });

  test("A's list never contains B's rows", async () => {
    await request(api.baseUrl, 'POST', '/api/transactions', {
      token: alice.token,
      body: {
        account_id: alice.account.id,
        category_id: alice.category('Food').id,
        type: 'expense',
        amount: 10,
        note: 'Alice coffee',
        occurred_on: '2026-11-15',
      },
    });

    const res = await request(api.baseUrl, 'GET', '/api/transactions', { token: alice.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.transactions.length, 1);
    assert.equal(res.body.data.transactions[0].note, 'Alice coffee');
    assert.ok(!res.body.data.transactions.some((t) => t.id === bobTransaction.id));
  });

  test("A cannot book a transaction on B's account", async () => {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: alice.token,
      body: { account_id: bobAccount.id, type: 'expense', amount: 5, occurred_on: '2026-11-15' },
    });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.message, 'Account not found');

    // Nothing was written for either user.
    const bobRows = await request(api.baseUrl, 'GET', '/api/transactions', { token: bob.token });
    assert.equal(bobRows.body.data.transactions.length, 1);
  });

  test("A cannot file a transaction under B's category", async () => {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: alice.token,
      body: {
        account_id: alice.account.id,
        category_id: bobCategory.id,
        type: 'expense',
        amount: 5,
        occurred_on: '2026-11-15',
      },
    });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.message, 'Category not found');
  });

  test("A cannot move their own transaction onto B's account", async () => {
    const mine = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: alice.token,
      body: {
        account_id: alice.account.id,
        type: 'expense',
        amount: 20,
        occurred_on: '2026-11-16',
      },
    });

    const res = await request(api.baseUrl, 'PATCH', `/api/transactions/${mine.body.data.transaction.id}`, {
      token: alice.token,
      body: { account_id: bobAccount.id },
    });
    assert.equal(res.status, 404);
  });
});

describe('accounts and categories', () => {
  test("A cannot read, edit or delete B's account", async () => {
    const read = await request(api.baseUrl, 'GET', `/api/accounts/${bobAccount.id}`, { token: alice.token });
    assert.equal(read.status, 404);

    const patch = await request(api.baseUrl, 'PATCH', `/api/accounts/${bobAccount.id}`, {
      token: alice.token,
      body: { name: 'Hijacked' },
    });
    assert.equal(patch.status, 404);

    const remove = await request(api.baseUrl, 'DELETE', `/api/accounts/${bobAccount.id}`, {
      token: alice.token,
    });
    assert.equal(remove.status, 404);

    const check = await request(api.baseUrl, 'GET', `/api/accounts/${bobAccount.id}`, { token: bob.token });
    assert.equal(check.body.data.account.name, bobAccount.name);
  });

  test("A cannot edit or delete B's category", async () => {
    const patch = await request(api.baseUrl, 'PATCH', `/api/categories/${bobCategory.id}`, {
      token: alice.token,
      body: { name: 'Hijacked' },
    });
    assert.equal(patch.status, 404);

    const remove = await request(api.baseUrl, 'DELETE', `/api/categories/${bobCategory.id}`, {
      token: alice.token,
    });
    assert.equal(remove.status, 404);

    const list = await request(api.baseUrl, 'GET', '/api/categories', { token: bob.token });
    assert.ok(list.body.data.categories.some((c) => c.name === 'Food'));
  });

  test("A's account list only contains A's accounts", async () => {
    const res = await request(api.baseUrl, 'GET', '/api/accounts', { token: alice.token });
    assert.equal(res.body.data.accounts.length, 1);
    assert.ok(!res.body.data.accounts.some((a) => a.id === bobAccount.id));
  });
});

describe('summary', () => {
  test("A's monthly summary does not include B's money", async () => {
    const res = await request(api.baseUrl, 'GET', '/api/summary/monthly?month=2026-11', {
      token: alice.token,
    });

    assert.equal(res.status, 200);
    // Alice spent 10 + 20 in November; Bob's 250.75 must not appear.
    assert.equal(res.body.data.total_expense, 30);
    assert.equal(res.body.data.transaction_count, 2);
  });
});

describe('unauthenticated access', () => {
  test('every protected collection refuses a request with no token', async () => {
    const paths = ['/api/accounts', '/api/categories', '/api/transactions', '/api/summary/monthly'];
    for (const path of paths) {
      const res = await request(api.baseUrl, 'GET', path);
      assert.equal(res.status, 401, `${path} should require a token`);
    }
  });
});
