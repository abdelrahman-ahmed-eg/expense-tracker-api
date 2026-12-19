'use strict';

const Transaction = require('../models/transaction.model');
const Account = require('../models/account.model');
const Category = require('../models/category.model');
const { toMinorUnits } = require('../utils/money');
const { today } = require('../utils/date');
const { ApiError } = require('../utils/ApiError');

/**
 * Transactions.
 *
 * The interesting part of this file is not the CRUD, it is the ownership
 * checks. A transaction references an account and a category by id, and ids are
 * guessable. So before writing, we confirm the account and the category both
 * belong to the caller. Without that check, user A could file a transaction
 * against user B's account: the row would have A's user_id but B's account_id,
 * and B's account balance would move.
 *
 * We answer "not found" rather than "forbidden" for someone else's id, because
 * a 403 confirms the row exists.
 */

function assertAccount(req, accountId) {
  if (!Account.belongsToUser(req.user.id, accountId)) {
    throw ApiError.notFound('Account not found');
  }
}

function assertCategory(req, categoryId, type) {
  if (categoryId === null || categoryId === undefined) return;

  const category = Category.findById(req.user.id, categoryId);
  if (!category) {
    throw ApiError.notFound('Category not found');
  }
  if (category.type !== type) {
    throw ApiError.badRequest('The category type does not match the transaction type', [
      { field: 'category_id', message: `this category is for ${category.type}s, not ${type}s` },
    ]);
  }
}

function create(req, res, next) {
  try {
    const { account_id: accountId, category_id: categoryId = null, type, amount, note = null } = req.body;
    const occurredOn = req.body.occurred_on || today();

    assertAccount(req, accountId);
    assertCategory(req, categoryId, type);

    const transaction = Transaction.create(req.user.id, {
      accountId,
      categoryId,
      type,
      amountMinor: toMinorUnits(amount),
      note,
      occurredOn,
    });

    res.status(201).json({ data: { transaction } });
  } catch (error) {
    next(error);
  }
}

function list(req, res, next) {
  try {
    const filters = req.validatedQuery || {};

    if (filters.from && filters.to && filters.from > filters.to) {
      throw ApiError.badRequest('"from" must be on or before "to"', [
        { field: 'from', message: 'must be on or before "to"' },
      ]);
    }

    const transactions = Transaction.list(req.user.id, {
      from: filters.from,
      to: filters.to,
      accountId: filters.account_id,
      categoryId: filters.category_id,
      type: filters.type,
    });

    const totals = transactions.reduce(
      (acc, transaction) => {
        if (transaction.type === 'income') acc.income += transaction.amount;
        else acc.expense += transaction.amount;
        return acc;
      },
      { income: 0, expense: 0 }
    );

    res.json({
      data: {
        transactions,
        count: transactions.length,
        totals: {
          income: Math.round(totals.income * 100) / 100,
          expense: Math.round(totals.expense * 100) / 100,
          net: Math.round((totals.income - totals.expense) * 100) / 100,
        },
      },
    });
  } catch (error) {
    next(error);
  }
}

function get(req, res, next) {
  try {
    const transaction = Transaction.findById(req.user.id, Number(req.params.id));
    if (!transaction) throw ApiError.notFound('Transaction not found');
    res.json({ data: { transaction } });
  } catch (error) {
    next(error);
  }
}

function update(req, res, next) {
  try {
    const id = Number(req.params.id);
    const current = Transaction.findById(req.user.id, id);
    if (!current) throw ApiError.notFound('Transaction not found');

    // PATCH means "change what I sent", so we merge the request over the
    // current row and then re-check the result as a whole. That catches the
    // case where the type changes but the category is left as it was.
    const merged = {
      accountId: req.body.account_id ?? current.account_id,
      categoryId: req.body.category_id === undefined ? current.category_id : req.body.category_id,
      type: req.body.type ?? current.type,
      amount: req.body.amount ?? current.amount,
      note: req.body.note === undefined ? current.note : req.body.note,
      occurredOn: req.body.occurred_on ?? current.occurred_on,
    };

    assertAccount(req, merged.accountId);
    assertCategory(req, merged.categoryId, merged.type);

    const transaction = Transaction.update(req.user.id, id, {
      accountId: merged.accountId,
      categoryId: merged.categoryId,
      type: merged.type,
      amountMinor: toMinorUnits(merged.amount),
      note: merged.note,
      occurredOn: merged.occurredOn,
    });

    res.json({ data: { transaction } });
  } catch (error) {
    next(error);
  }
}

function remove(req, res, next) {
  try {
    const removed = Transaction.remove(req.user.id, Number(req.params.id));
    if (!removed) throw ApiError.notFound('Transaction not found');
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = { create, list, get, update, remove };
