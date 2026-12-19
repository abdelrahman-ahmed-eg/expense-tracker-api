'use strict';

const Transaction = require('../models/transaction.model');
const { currentMonth, monthRange } = require('../utils/date');

/**
 * Monthly summary: the report the whole app exists to produce.
 *
 * The arithmetic lives in the database (SUM in SQL) rather than in JavaScript,
 * because SQLite can use the (user_id, occurred_on) index and because summing
 * integers there is exact. We only convert to decimals at the very end.
 */
function monthly(req, res) {
  const month = (req.validatedQuery && req.validatedQuery.month) || currentMonth();
  const { start, end } = monthRange(month);

  const summary = Transaction.monthlySummary(req.user.id, start, end);

  res.json({ data: { month, ...summary } });
}

module.exports = { monthly };
