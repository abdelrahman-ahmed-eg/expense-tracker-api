'use strict';

const { db } = require('../config/database');

/**
 * Categories, plus the defaults every new user starts with.
 *
 * Seeding defaults at signup is a product decision: an empty category list
 * makes the first transaction awkward, and most people's spending fits a
 * handful of obvious buckets. They are ordinary rows owned by the user, so
 * they can be renamed or deleted like any other category.
 */

const DEFAULT_CATEGORIES = [
  { name: 'Salary', type: 'income', color: '#2E7D32' },
  { name: 'Freelance', type: 'income', color: '#388E3C' },
  { name: 'Gifts', type: 'income', color: '#43A047' },
  { name: 'Food', type: 'expense', color: '#EF6C00' },
  { name: 'Transport', type: 'expense', color: '#1565C0' },
  { name: 'Rent', type: 'expense', color: '#6A1B9A' },
  { name: 'Utilities', type: 'expense', color: '#00838F' },
  { name: 'Internet', type: 'expense', color: '#0277BD' },
  { name: 'Education', type: 'expense', color: '#4527A0' },
  { name: 'Health', type: 'expense', color: '#C62828' },
  { name: 'Shopping', type: 'expense', color: '#AD1457' },
  { name: 'Entertainment', type: 'expense', color: '#F9A825' },
];

const insert = db.prepare(`
  INSERT INTO categories (user_id, name, type, color, is_default)
  VALUES (@user_id, @name, @type, @color, @is_default)
`);

const selectAllForUser = db.prepare(
  'SELECT * FROM categories WHERE user_id = ? ORDER BY type ASC, name ASC'
);

const selectOne = db.prepare('SELECT * FROM categories WHERE id = ? AND user_id = ?');

const updateOne = db.prepare(`
  UPDATE categories SET name = @name, type = @type, color = @color
   WHERE id = @id AND user_id = @user_id
`);

const deleteOne = db.prepare('DELETE FROM categories WHERE id = ? AND user_id = ?');

function toPublic(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    type: row.type,
    color: row.color,
    is_default: Boolean(row.is_default),
    created_at: row.created_at,
  };
}

/**
 * Runs inside a transaction so a signup either gets all twelve categories or
 * none. A half-seeded user would be a bug that only shows up later.
 */
const seedDefaults = db.transaction((userId) => {
  for (const category of DEFAULT_CATEGORIES) {
    insert.run({
      user_id: userId,
      name: category.name,
      type: category.type,
      color: category.color,
      is_default: 1,
    });
  }
});

function create(userId, data) {
  const info = insert.run({
    user_id: userId,
    name: data.name,
    type: data.type,
    color: data.color || null,
    is_default: 0,
  });
  return findById(userId, info.lastInsertRowid);
}

function listForUser(userId) {
  return selectAllForUser.all(userId).map(toPublic);
}

function findById(userId, id) {
  return toPublic(selectOne.get(id, userId));
}

function belongsToUser(userId, id) {
  return Boolean(selectOne.get(id, userId));
}

function update(userId, id, data) {
  const info = updateOne.run({
    id,
    user_id: userId,
    name: data.name,
    type: data.type,
    color: data.color || null,
  });
  if (info.changes === 0) return null;
  return findById(userId, id);
}

function remove(userId, id) {
  return deleteOne.run(id, userId).changes > 0;
}

module.exports = {
  DEFAULT_CATEGORIES,
  create,
  listForUser,
  findById,
  belongsToUser,
  update,
  remove,
  seedDefaults,
  toPublic,
};
