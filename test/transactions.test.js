'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { setup, request, createUser } = require('./helpers');
const { today } = require('../src/utils/date');

let api;
let user;

before(async () => {
  api = await setup();
  user = await createUser(api.baseUrl, { email: 'tx@example.com' });

  // A small, known dataset. Every test below reads from it or adds to it, so
  // the numbers stay easy to reason about.
  const food = user.category('Food');
  const transport = user.category('Transport');
  const salary = user.category('Salary');

  const rows = [
    { category_id: salary.id, type: 'income', amount: 8000, occurred_on: '2026-11-01', note: 'November salary' },
    { category_id: food.id, type: 'expense', amount: 120.5, occurred_on: '2026-11-03', note: 'Groceries' },
    { category_id: transport.id, type: 'expense', amount: 45, occurred_on: '2026-11-07', note: 'Metro card' },
    { category_id: food.id, type: 'expense', amount: 80.25, occurred_on: '2026-11-20', note: 'Dinner' },
    { category_id: salary.id, type: 'income', amount: 2000, occurred_on: '2026-12-01', note: 'Freelance payment' },
  ];

  for (const row of rows) {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: { account_id: user.account.id, ...row },
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
  }
});

after(async () => {
  await api.close();
});

describe('POST /api/transactions', () => {
  test('creates a transaction and returns the joined names', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: {
        account_id: user.account.id,
        category_id: user.category('Health').id,
        type: 'expense',
        amount: 99.99,
        note: 'Pharmacy',
        occurred_on: '2026-11-22',
      },
    });

    assert.equal(res.status, 201);
    const tx = res.body.data.transaction;
    assert.equal(tx.amount, 99.99);
    assert.equal(tx.type, 'expense');
    assert.equal(tx.note, 'Pharmacy');
    assert.equal(tx.occurred_on, '2026-11-22');
    assert.equal(tx.category_name, 'Health');
    assert.equal(tx.account_name, user.account.name);
  });

  test('defaults occurred_on to today', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: { account_id: user.account.id, type: 'expense', amount: 15 },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.transaction.occurred_on, today());
  });

  test('allows a transaction with no category', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: { account_id: user.account.id, type: 'expense', amount: 7.5, occurred_on: '2026-11-25' },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.transaction.category_id, null);
    assert.equal(res.body.data.transaction.category_name, null);
  });

  test('rejects a category whose type does not match the transaction type', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: {
        account_id: user.account.id,
        category_id: user.category('Food').id,
        type: 'income',
        amount: 50,
        occurred_on: '2026-11-22',
      },
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.details[0].field, 'category_id');
  });

  test('rejects invalid amounts', async () => {
    const cases = [
      { amount: 0, why: 'zero' },
      { amount: -5, why: 'negative' },
      { amount: 10.555, why: 'more than two decimals' },
      { amount: 'abc', why: 'not a number' },
    ];

    for (const { amount, why } of cases) {
      const res = await request(api.baseUrl, 'POST', '/api/transactions', {
        token: user.token,
        body: { account_id: user.account.id, type: 'expense', amount, occurred_on: '2026-11-22' },
      });
      assert.equal(res.status, 400, `amount ${amount} (${why}) should be rejected`);
      assert.ok(
        res.body.error.details.some((d) => d.field === 'amount'),
        `error for ${why} should name the amount field`
      );
    }
  });

  test('rejects an impossible date', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: {
        account_id: user.account.id,
        type: 'expense',
        amount: 10,
        occurred_on: '2026-02-30',
      },
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.details[0].field, 'occurred_on');
  });

  test('rejects an account that does not exist', async () => {
    const res = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: { account_id: 999999, type: 'expense', amount: 10, occurred_on: '2026-11-22' },
    });
    assert.equal(res.status, 404);
    assert.equal(res.body.error.message, 'Account not found');
  });

  test('rejects a missing account_id and an unknown type', async () => {
    const missing = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: { type: 'expense', amount: 10, occurred_on: '2026-11-22' },
    });
    assert.equal(missing.status, 400);
    assert.ok(missing.body.error.details.some((d) => d.field === 'account_id'));

    const badType = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: { account_id: user.account.id, type: 'transfer', amount: 10 },
    });
    assert.equal(badType.status, 400);
    assert.ok(badType.body.error.details.some((d) => d.field === 'type'));
  });
});

describe('GET /api/transactions', () => {
  test('lists newest first with totals', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/transactions', { token: user.token });
    assert.equal(res.status, 200);

    const dates = res.body.data.transactions.map((t) => t.occurred_on);
    const sorted = [...dates].sort().reverse();
    assert.deepEqual(dates, sorted, 'transactions should be newest first');

    assert.equal(typeof res.body.data.totals.income, 'number');
    assert.equal(typeof res.body.data.totals.expense, 'number');
    assert.equal(
      res.body.data.totals.net,
      Math.round((res.body.data.totals.income - res.body.data.totals.expense) * 100) / 100
    );
  });

  test('filters by date range', async () => {
    const res = await request(
      api.baseUrl,
      'GET',
      '/api/transactions?from=2026-11-01&to=2026-11-30',
      { token: user.token }
    );

    assert.equal(res.status, 200);
    assert.ok(res.body.data.transactions.length >= 3);
    assert.ok(res.body.data.transactions.every((t) => t.occurred_on.startsWith('2026-11')));
  });

  test('filters by category', async () => {
    const foodId = user.category('Food').id;
    const res = await request(api.baseUrl, 'GET', `/api/transactions?category_id=${foodId}`, {
      token: user.token,
    });

    assert.equal(res.status, 200);
    assert.ok(res.body.data.transactions.length >= 2);
    assert.ok(res.body.data.transactions.every((t) => t.category_id === foodId));
  });

  test('filters by account and type together', async () => {
    const res = await request(
      api.baseUrl,
      'GET',
      `/api/transactions?account_id=${user.account.id}&type=income`,
      { token: user.token }
    );

    assert.equal(res.status, 200);
    assert.ok(res.body.data.transactions.length >= 2);
    assert.ok(res.body.data.transactions.every((t) => t.type === 'income'));
    assert.ok(res.body.data.transactions.every((t) => t.account_id === user.account.id));
  });

  test('rejects a backwards date range', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/transactions?from=2026-12-01&to=2026-11-01', {
      token: user.token,
    });
    assert.equal(res.status, 400);
  });

  test('rejects an invalid filter value', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/transactions?type=transfer', {
      token: user.token,
    });
    assert.equal(res.status, 400);
  });

  test('returns an empty list for a range with no data', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/transactions?from=2020-01-01&to=2020-01-31', {
      token: user.token,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.transactions.length, 0);
    assert.equal(res.body.data.totals.income, 0);
  });
});

describe('GET /api/transactions/:id', () => {
  test('returns one transaction', async () => {
    const list = await request(api.baseUrl, 'GET', '/api/transactions', { token: user.token });
    const id = list.body.data.transactions[0].id;

    const res = await request(api.baseUrl, 'GET', `/api/transactions/${id}`, { token: user.token });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.transaction.id, id);
  });

  test('404 for an id that does not exist', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/transactions/999999', { token: user.token });
    assert.equal(res.status, 404);
  });

  test('404 for a non-numeric id, because it matches no row', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/transactions/abc', { token: user.token });
    assert.equal(res.status, 404);
  });
});

describe('PATCH /api/transactions/:id', () => {
  test('updates only the fields that were sent', async () => {
    const created = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: {
        account_id: user.account.id,
        category_id: user.category('Food').id,
        type: 'expense',
        amount: 30,
        note: 'Original note',
        occurred_on: '2026-11-28',
      },
    });
    const id = created.body.data.transaction.id;

    const res = await request(api.baseUrl, 'PATCH', `/api/transactions/${id}`, {
      token: user.token,
      body: { amount: 42.5 },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.transaction.amount, 42.5);
    assert.equal(res.body.data.transaction.note, 'Original note');
    assert.equal(res.body.data.transaction.occurred_on, '2026-11-28');
  });

  test('clears a note when null is sent', async () => {
    const created = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: {
        account_id: user.account.id, type: 'expense', amount: 12, note: 'temp', occurred_on: '2026-11-29',
      },
    });

    const res = await request(api.baseUrl, 'PATCH', `/api/transactions/${created.body.data.transaction.id}`, {
      token: user.token,
      body: { note: null },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.transaction.note, null);
  });

  test('refuses a type change that leaves the category mismatched', async () => {
    const created = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: {
        account_id: user.account.id,
        category_id: user.category('Food').id,
        type: 'expense',
        amount: 25,
        occurred_on: '2026-11-29',
      },
    });

    const res = await request(api.baseUrl, 'PATCH', `/api/transactions/${created.body.data.transaction.id}`, {
      token: user.token,
      body: { type: 'income' },
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.error.details[0].field, 'category_id');
  });

  test('404 for a transaction that does not exist', async () => {
    const res = await request(api.baseUrl, 'PATCH', '/api/transactions/999999', {
      token: user.token,
      body: { amount: 1 },
    });
    assert.equal(res.status, 404);
  });
});

describe('DELETE /api/transactions/:id', () => {
  test('deletes a transaction, then it is gone', async () => {
    const created = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: { account_id: user.account.id, type: 'expense', amount: 3, occurred_on: '2026-11-30' },
    });
    const id = created.body.data.transaction.id;

    const del = await request(api.baseUrl, 'DELETE', `/api/transactions/${id}`, { token: user.token });
    assert.equal(del.status, 204);

    const check = await request(api.baseUrl, 'GET', `/api/transactions/${id}`, { token: user.token });
    assert.equal(check.status, 404);
  });

  test('404 when deleting the same transaction twice', async () => {
    const created = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: user.token,
      body: { account_id: user.account.id, type: 'expense', amount: 4, occurred_on: '2026-11-30' },
    });
    const id = created.body.data.transaction.id;

    const first = await request(api.baseUrl, 'DELETE', `/api/transactions/${id}`, { token: user.token });
    const second = await request(api.baseUrl, 'DELETE', `/api/transactions/${id}`, { token: user.token });

    assert.equal(first.status, 204);
    assert.equal(second.status, 404);
  });
});
