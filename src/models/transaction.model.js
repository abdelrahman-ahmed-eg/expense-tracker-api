'use strict';

const { db } = require('../config/database');
const { toDecimal } = require('../utils/money');

/**
 * Transactions: the heart of the app.
 *
 * Every statement filters on user_id. Two of them (findById, update, remove)
 * do it in the WHERE clause itself, which means a request for someone else's
 * row simply matches nothing. There is no "fetch then check the owner"
 * pattern anywhere, because that pattern is where authorization bugs live.
 */

const SELECT_WITH_NAMES = `
  SELECT t.*,
         c.name AS category_name,
         c.color AS category_color,
         a.name AS account_name
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN accounts   a ON a.id = t.account_id
`;

const insert = db.prepare(`
  INSERT INTO transactions (user_id, account_id, category_id, type, amount, note, occurred_on)
  VALUES (@user_id, @account_id, @category_id, @type, @amount, @note, @occurred_on)
`);

const selectOne = db.prepare(`${SELECT_WITH_NAMES} WHERE t.id = ? AND t.user_id = ?`);

const updateOne = db.prepare(`
  UPDATE transactions
     SET account_id  = @account_id,
         category_id = @category_id,
         type        = @type,
         amount      = @amount,
         note        = @note,
         occurred_on = @occurred_on,
         updated_at  = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
   WHERE id = @id AND user_id = @user_id
`);

const deleteOne = db.prepare('DELETE FROM transactions WHERE id = ? AND user_id = ?');

const sumByType = db.prepare(`
  SELECT type, SUM(amount) AS total, COUNT(*) AS count
    FROM transactions
   WHERE user_id = @user_id AND occurred_on >= @start AND occurred_on < @end
   GROUP BY type
`);

const sumByCategory = db.prepare(`
  SELECT t.category_id                         AS category_id,
         COALESCE(c.name, 'Uncategorized')     AS name,
         COALESCE(c.color, '#9E9E9E')          AS color,
         t.type                                AS type,
         SUM(t.amount)                         AS total,
         COUNT(*)                              AS count
    FROM transactions t
    LEFT JOIN categories c ON c.id = t.category_id
   WHERE t.user_id = @user_id AND t.occurred_on >= @start AND t.occurred_on < @end
   GROUP BY t.category_id, t.type
   ORDER BY total DESC
`);

function toPublic(row) {
  if (!row) return null;
  return {
    id: row.id,
    account_id: row.account_id,
    account_name: row.account_name || null,
    category_id: row.category_id,
    category_name: row.category_name || null,
    category_color: row.category_color || null,
    type: row.type,
    amount: toDecimal(row.amount),
    note: row.note,
    occurred_on: row.occurred_on,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function create(userId, data) {
  const info = insert.run({
    user_id: userId,
    account_id: data.accountId,
    category_id: data.categoryId,
    type: data.type,
    amount: data.amountMinor,
    note: data.note,
    occurred_on: data.occurredOn,
  });
  return findById(userId, info.lastInsertRowid);
}

function findById(userId, id) {
  return toPublic(selectOne.get(id, userId));
}

/**
 * Listing needs optional filters, so the SQL is assembled here.
 *
 * The filter names are a fixed list we wrote, and every value goes in as a
 * bound parameter. Nothing the client sends is ever pasted into the SQL
 * string, which is what makes SQL injection impossible here.
 */
function list(userId, filters) {
  const where = ['t.user_id = @user_id'];
  const params = { user_id: userId };

  if (filters.from) {
    where.push('t.occurred_on >= @from');
    params.from = filters.from;
  }
  if (filters.to) {
    where.push('t.occurred_on <= @to');
    params.to = filters.to;
  }
  if (filters.accountId) {
    where.push('t.account_id = @account_id');
    params.account_id = filters.accountId;
  }
  if (filters.categoryId) {
    where.push('t.category_id = @category_id');
    params.category_id = filters.categoryId;
  }
  if (filters.type) {
    where.push('t.type = @type');
    params.type = filters.type;
  }

  const sql = `${SELECT_WITH_NAMES}
    WHERE ${where.join(' AND ')}
    ORDER BY t.occurred_on DESC, t.id DESC`;

  return db.prepare(sql).all(params).map(toPublic);
}

function update(userId, id, data) {
  const info = updateOne.run({
    id,
    user_id: userId,
    account_id: data.accountId,
    category_id: data.categoryId,
    type: data.type,
    amount: data.amountMinor,
    note: data.note,
    occurred_on: data.occurredOn,
  });
  if (info.changes === 0) return null;
  return findById(userId, id);
}

function remove(userId, id) {
  return deleteOne.run(id, userId).changes > 0;
}

/**
 * Monthly totals for one user.
 *
 * The range is half-open: occurred_on >= start AND occurred_on < end, where
 * end is the first day of the next month. That includes every day of the month
 * without needing to know whether it has 28, 30 or 31 days.
 */
function monthlySummary(userId, start, end) {
  const rows = sumByType.all({ user_id: userId, start, end });

  let totalIncome = 0;
  let totalExpense = 0;
  let count = 0;

  for (const row of rows) {
    count += row.count;
    if (row.type === 'income') totalIncome += row.total;
    else totalExpense += row.total;
  }

  const byCategory = sumByCategory.all({ user_id: userId, start, end }).map((row) => ({
    category_id: row.category_id,
    name: row.name,
    color: row.color,
    type: row.type,
    total: toDecimal(row.total),
    count: row.count,
  }));

  return {
    total_income: toDecimal(totalIncome),
    total_expense: toDecimal(totalExpense),
    net: toDecimal(totalIncome - totalExpense),
    transaction_count: count,
    by_category: byCategory,
  };
}

module.exports = { create, findById, list, update, remove, monthlySummary, toPublic };

module.exports.countForAccount = function countForAccount(userId, accountId) {
  return db
    .prepare('SELECT COUNT(*) AS total FROM transactions WHERE user_id = ? AND account_id = ?')
    .get(userId, accountId).total;
};
