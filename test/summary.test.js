'use strict';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const { setup, request, createUser } = require('./helpers');
const { currentMonth, today } = require('../src/utils/date');

let api;
let user;

async function addTransaction(token, accountId, categoryId, type, amount, occurredOn) {
  const res = await request(api.baseUrl, 'POST', '/api/transactions', {
    token,
    body: {
      account_id: accountId,
      category_id: categoryId,
      type,
      amount,
      occurred_on: occurredOn,
    },
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.data.transaction;
}

before(async () => {
  api = await setup();
  user = await createUser(api.baseUrl, { email: 'summary@example.com' });

  await addTransaction(user.token, user.account.id, user.category('Salary').id, 'income', 8000, '2026-11-01');
  await addTransaction(user.token, user.account.id, user.category('Food').id, 'expense', 120.5, '2026-11-03');
  await addTransaction(user.token, user.account.id, user.category('Transport').id, 'expense', 45, '2026-11-07');
  await addTransaction(user.token, user.account.id, user.category('Food').id, 'expense', 80.25, '2026-11-20');

  // Next month, to prove the range is respected.
  await addTransaction(user.token, user.account.id, user.category('Salary').id, 'income', 2000, '2026-12-01');
  await addTransaction(user.token, user.account.id, user.category('Rent').id, 'expense', 300, '2026-12-02');
});

after(async () => {
  await api.close();
});

describe('GET /api/summary/monthly', () => {
  test('returns totals and a per-category breakdown for the requested month', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/summary/monthly?month=2026-11', {
      token: user.token,
    });

    assert.equal(res.status, 200);
    const data = res.body.data;

    assert.equal(data.month, '2026-11');
    assert.equal(data.total_income, 8000);
    assert.equal(data.total_expense, 245.75);
    assert.equal(data.net, 7754.25);
    assert.equal(data.transaction_count, 4);

    assert.equal(data.by_category.length, 3);

    const food = data.by_category.find((c) => c.name === 'Food');
    assert.equal(food.type, 'expense');
    assert.equal(food.total, 200.75);
    assert.equal(food.count, 2);

    const transport = data.by_category.find((c) => c.name === 'Transport');
    assert.equal(transport.total, 45);

    const salary = data.by_category.find((c) => c.name === 'Salary');
    assert.equal(salary.type, 'income');
    assert.equal(salary.total, 8000);

    // Ordered by total, biggest first.
    assert.equal(data.by_category[0].name, 'Salary');
  });

  test('does not include transactions from other months', async () => {
    const november = await request(api.baseUrl, 'GET', '/api/summary/monthly?month=2026-11', {
      token: user.token,
    });
    const december = await request(api.baseUrl, 'GET', '/api/summary/monthly?month=2026-12', {
      token: user.token,
    });

    assert.equal(november.body.data.total_income, 8000);
    assert.equal(december.body.data.total_income, 2000);
    assert.equal(december.body.data.total_expense, 300);
    assert.equal(december.body.data.net, 1700);
  });

  test('returns zeros for a month with no activity', async () => {
    const res = await request(api.baseUrl, 'GET', '/api/summary/monthly?month=2026-01', {
      token: user.token,
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.total_income, 0);
    assert.equal(res.body.data.total_expense, 0);
    assert.equal(res.body.data.net, 0);
    assert.equal(res.body.data.transaction_count, 0);
    assert.deepEqual(res.body.data.by_category, []);
  });

  test('rejects a month in the wrong format', async () => {
    for (const month of ['2026-13', '11-2026', 'November', '2026-1']) {
      const res = await request(api.baseUrl, 'GET', `/api/summary/monthly?month=${month}`, {
        token: user.token,
      });
      assert.equal(res.status, 400, `${month} should be rejected`);
    }
  });

  test('defaults to the current month', async () => {
    const fresh = await createUser(api.baseUrl, { email: 'currentmonth@example.com' });
    await addTransaction(fresh.token, fresh.account.id, fresh.category('Food').id, 'expense', 60, today());

    const res = await request(api.baseUrl, 'GET', '/api/summary/monthly', { token: fresh.token });

    assert.equal(res.status, 200);
    assert.equal(res.body.data.month, currentMonth());
    assert.equal(res.body.data.total_expense, 60);
  });

  test('adds decimal amounts exactly, with no floating point drift', async () => {
    const fresh = await createUser(api.baseUrl, { email: 'decimals@example.com' });
    await addTransaction(fresh.token, fresh.account.id, fresh.category('Food').id, 'expense', 0.1, '2026-11-10');
    await addTransaction(fresh.token, fresh.account.id, fresh.category('Food').id, 'expense', 0.2, '2026-11-11');

    const res = await request(api.baseUrl, 'GET', '/api/summary/monthly?month=2026-11', {
      token: fresh.token,
    });

    // 0.1 + 0.2 in floating point is 0.30000000000000004. Storing piastres
    // as integers makes this exactly 0.3.
    assert.equal(res.body.data.total_expense, 0.3);
    assert.equal(res.body.data.by_category[0].total, 0.3);
  });

  test('counts uncategorised transactions in a separate bucket', async () => {
    const fresh = await createUser(api.baseUrl, { email: 'nocat@example.com' });
    const created = await request(api.baseUrl, 'POST', '/api/transactions', {
      token: fresh.token,
      body: { account_id: fresh.account.id, type: 'expense', amount: 55, occurred_on: '2026-11-09' },
    });
    assert.equal(created.status, 201);

    const res = await request(api.baseUrl, 'GET', '/api/summary/monthly?month=2026-11', {
      token: fresh.token,
    });

    const bucket = res.body.data.by_category[0];
    assert.equal(bucket.category_id, null);
    assert.equal(bucket.name, 'Uncategorized');
    assert.equal(bucket.total, 55);
  });
});
