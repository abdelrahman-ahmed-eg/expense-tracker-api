'use strict';

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const config = require('./index');

/**
 * A single shared database connection.
 *
 * SQLite is a local file, so one process opening it once and reusing the
 * connection is exactly right. better-sqlite3 is synchronous, which sounds
 * wrong for a web server but is actually simpler and faster here: a query on a
 * local file takes microseconds, and a synchronous call means no callback
 * chains and no chance of two queries interleaving on the same statement.
 */

fs.mkdirSync(path.dirname(config.dbPath), { recursive: true });

const db = new Database(config.dbPath);

// Foreign keys are OFF by default in SQLite for backwards compatibility.
// Without this, deleting a user would leave their transactions behind.
db.pragma('foreign_keys = ON');

// Write-ahead logging: readers do not block writers and vice versa.
db.pragma('journal_mode = WAL');

// Wait instead of failing if another connection holds a write lock.
db.pragma('busy_timeout = 5000');

function migrate() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT    NOT NULL,
      email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT    NOT NULL,
      created_at    TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name            TEXT    NOT NULL,
      type            TEXT    NOT NULL DEFAULT 'cash'
                        CHECK (type IN ('cash', 'bank', 'card', 'wallet')),
      currency        TEXT    NOT NULL DEFAULT 'EGP',
      opening_balance INTEGER NOT NULL DEFAULT 0,
      created_at      TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (user_id, name)
    );

    CREATE TABLE IF NOT EXISTS categories (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name       TEXT    NOT NULL,
      type       TEXT    NOT NULL CHECK (type IN ('income', 'expense')),
      color      TEXT,
      is_default INTEGER NOT NULL DEFAULT 0,
      created_at TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      UNIQUE (user_id, name, type)
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      account_id  INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
      category_id INTEGER          REFERENCES categories(id) ON DELETE SET NULL,
      type        TEXT    NOT NULL CHECK (type IN ('income', 'expense')),
      amount      INTEGER NOT NULL CHECK (amount > 0),
      note        TEXT,
      occurred_on TEXT    NOT NULL,
      created_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
      updated_at  TEXT    NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    );

    CREATE INDEX IF NOT EXISTS idx_accounts_user      ON accounts (user_id);
    CREATE INDEX IF NOT EXISTS idx_categories_user    ON categories (user_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_user  ON transactions (user_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_month ON transactions (user_id, occurred_on);
    CREATE INDEX IF NOT EXISTS idx_transactions_acct  ON transactions (user_id, account_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_cat   ON transactions (user_id, category_id);
  `);
}

migrate();

module.exports = { db, migrate };
