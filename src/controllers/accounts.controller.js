'use strict';

const Account = require('../models/account.model');
const Transaction = require('../models/transaction.model');
const { toMinorUnits } = require('../utils/money');
const { ApiError } = require('../utils/ApiError');

/**
 * Accounts: cash, bank, card, wallet.
 *
 * Every handler reads req.user.id (set by the auth middleware) and passes it to
 * the model. The id in the URL is only ever used together with that user id, so
 * a valid token for user A can never reach user B's row.
 */

function list(req, res) {
  res.json({ data: { accounts: Account.listForUser(req.user.id) } });
}

function create(req, res, next) {
  try {
    const { name, type = 'cash', currency = 'EGP', opening_balance = 0 } = req.body;

    const existing = Account.listForUser(req.user.id).find(
      (account) => account.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      throw ApiError.conflict('You already have an account with that name', [
        { field: 'name', message: 'is already used by another account' },
      ]);
    }

    const account = Account.create(req.user.id, {
      name,
      type,
      currency,
      openingBalanceMinor: toMinorUnits(opening_balance),
    });

    res.status(201).json({ data: { account } });
  } catch (error) {
    next(error);
  }
}

function get(req, res, next) {
  try {
    const account = Account.findById(req.user.id, Number(req.params.id));
    if (!account) throw ApiError.notFound('Account not found');
    res.json({ data: { account } });
  } catch (error) {
    next(error);
  }
}

function update(req, res, next) {
  try {
    const id = Number(req.params.id);
    const current = Account.findById(req.user.id, id);
    if (!current) throw ApiError.notFound('Account not found');

    const account = Account.update(req.user.id, id, {
      name: req.body.name ?? current.name,
      type: req.body.type ?? current.type,
      currency: req.body.currency ?? current.currency,
    });

    res.json({ data: { account } });
  } catch (error) {
    next(error);
  }
}

function remove(req, res, next) {
  try {
    const id = Number(req.params.id);
    const account = Account.findById(req.user.id, id);
    if (!account) throw ApiError.notFound('Account not found');

    // Deleting an account cascades to its transactions. Rather than silently
    // destroying financial history, refuse and let the caller decide.
    const transactionCount = Transaction.countForAccount(req.user.id, id);
    if (transactionCount > 0) {
      throw ApiError.conflict(
        `This account has ${transactionCount} transaction(s). Move or delete them before deleting the account.`
      );
    }

    Account.remove(req.user.id, id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

module.exports = { list, create, get, update, remove };
