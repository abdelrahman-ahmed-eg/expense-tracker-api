'use strict';

const { db } = require('../config/database');

/**
 * The users table.
 *
 * A "model" here is just the place where SQL for one table lives. Controllers
 * never write SQL and models never know about HTTP. That separation is what
 * lets the tests call the models directly and what keeps the SQL in one place
 * when the schema changes.
 *
 * Every statement is prepared once, at module load, and reused. Preparing a
 * statement parses and plans it; doing that on every request would throw away
 * the main performance win SQLite gives you.
 */

const insertUser = db.prepare(
  'INSERT INTO users (name, email, password_hash) VALUES (@name, @email, @password_hash)'
);

const selectById = db.prepare('SELECT * FROM users WHERE id = ?');

const selectByEmail = db.prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE');

/** Strip the password hash before a user object ever leaves this layer. */
function toPublic(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    created_at: row.created_at,
  };
}

function create({ name, email, passwordHash }) {
  const info = insertUser.run({ name, email, password_hash: passwordHash });
  return findById(info.lastInsertRowid);
}

function findById(id) {
  return selectById.get(id) || null;
}

/** Used by login: needs the hash, so it returns the raw row. */
function findByEmail(email) {
  return selectByEmail.get(email) || null;
}

module.exports = { create, findById, findByEmail, toPublic };
