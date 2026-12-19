'use strict';

const { db } = require('../config/database');
const { toDecimal } = require('../utils/money');

/**
 * The accounts table: where money sits (cash, a bank account, a card).
 *
 * Notice that every query below takes user_id as its first parameter. That is
 * the whole authorization model in one sentence: there is no code path that
 * can read an account row without naming the owner.
 */

const insert = db.prepare(`
  INSERT INTO accounts (user_id, name, type, currency, opening_balance)
  VALUES (@user_id, @name, @type, @currency, @opening_balance)
`);

const selectAllForUser = db.prepare(
  'SELECT * FROM accounts WHERE user_id = ? ORDER BY id ASC'
);

const selectOne = db.prepare('SELECT * FROM accounts WHERE id = ? AND user_id = ?');

const updateOne = db.prepare(`
  UPDATE accounts
     SET name = @name, type = @type, currency = @currency
   WHERE id = @id AND user_id = @user_id
`);

const deleteOne = db.prepare('DELETE FROM accounts WHERE id = ? AND user_id = ?');

function toPublic(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    currency: row.currency,
    opening_balance: toDecimal(row.opening_balance),
    created_at: row.created_at,
  };
}

function create(userId, data) {
  const info = insert.run({
    user_id: userId,
    name: data.name,
    type: data.type,
    currency: data.currency,
    opening_balance: data.openingBalanceMinor,
  });
  return findById(userId, info.lastInsertRowid);
}

function listForUser(userId) {
  return selectAllForUser.all(userId).map(toPublic);
}

function findById(userId, id) {
  return toPublic(selectOne.get(id, userId));
}

/** True/false only. Used to validate a transaction's account_id. */
function belongsToUser(userId, id) {
  return Boolean(selectOne.get(id, userId));
}

function update(userId, id, data) {
  const info = updateOne.run({
    id,
    user_id: userId,
    name: data.name,
    type: data.type,
    currency: data.currency,
  });
  if (info.changes === 0) return null;
  return findById(userId, id);
}

function remove(userId, id) {
  return deleteOne.run(id, userId).changes > 0;
}

module.exports = { create, listForUser, findById, belongsToUser, update, remove, toPublic };
