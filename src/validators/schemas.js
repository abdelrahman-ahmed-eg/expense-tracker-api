'use strict';

/**
 * Every request schema in one file, so you can see the whole input surface of
 * the API at a glance. Rules are plain objects; the engine is in validate.js.
 */

const ACCOUNT_TYPES = ['cash', 'bank', 'card', 'wallet'];
const TRANSACTION_TYPES = ['income', 'expense'];
const CATEGORY_TYPES = ['income', 'expense'];

const register = {
  name: { type: 'string', required: true, minLength: 2, maxLength: 80 },
  email: { type: 'string', required: true, maxLength: 254, email: true },
  // 72 bytes is bcrypt's limit: everything past it is silently ignored, so we
  // reject long passwords instead of pretending they add security.
  password: { type: 'string', required: true, minLength: 8, maxLength: 72 },
};

const login = {
  email: { type: 'string', required: true, maxLength: 254, email: true },
  password: { type: 'string', required: true, minLength: 1, maxLength: 72 },
};

const createAccount = {
  name: { type: 'string', required: true, minLength: 1, maxLength: 60 },
  type: { type: 'string', enum: ACCOUNT_TYPES },
  currency: {
    type: 'string',
    minLength: 3,
    maxLength: 3,
    custom: (value) => (/^[A-Z]{3}$/.test(value) ? null : 'must be a 3-letter currency code like EGP'),
  },
  opening_balance: { type: 'number', min: -1000000000, max: 1000000000, decimals: 2 },
};

const updateAccount = {
  name: { type: 'string', minLength: 1, maxLength: 60 },
  type: { type: 'string', enum: ACCOUNT_TYPES },
  currency: {
    type: 'string',
    minLength: 3,
    maxLength: 3,
    custom: (value) => (/^[A-Z]{3}$/.test(value) ? null : 'must be a 3-letter currency code like EGP'),
  },
};

const createCategory = {
  name: { type: 'string', required: true, minLength: 1, maxLength: 40 },
  type: { type: 'string', required: true, enum: CATEGORY_TYPES },
  color: { type: 'string', hexColor: true },
};

const updateCategory = {
  name: { type: 'string', minLength: 1, maxLength: 40 },
  type: { type: 'string', enum: CATEGORY_TYPES },
  color: { type: 'string', hexColor: true, nullable: true },
};

const createTransaction = {
  account_id: { type: 'integer', required: true, min: 1 },
  category_id: { type: 'integer', min: 1, nullable: true },
  type: { type: 'string', required: true, enum: TRANSACTION_TYPES },
  amount: { type: 'number', required: true, min: 0.01, max: 1000000000, decimals: 2 },
  note: { type: 'string', maxLength: 500 },
  occurred_on: { type: 'string', date: true },
};

const updateTransaction = {
  account_id: { type: 'integer', min: 1 },
  category_id: { type: 'integer', min: 1, nullable: true },
  type: { type: 'string', enum: TRANSACTION_TYPES },
  amount: { type: 'number', min: 0.01, max: 1000000000, decimals: 2 },
  note: { type: 'string', maxLength: 500, nullable: true },
  occurred_on: { type: 'string', date: true },
};

const listTransactionsQuery = {
  from: { type: 'string', date: true },
  to: { type: 'string', date: true },
  account_id: { type: 'integer', min: 1 },
  category_id: { type: 'integer', min: 1 },
  type: { type: 'string', enum: TRANSACTION_TYPES },
};

const monthlySummaryQuery = {
  month: { type: 'string', month: true },
};

module.exports = {
  ACCOUNT_TYPES,
  TRANSACTION_TYPES,
  CATEGORY_TYPES,
  register,
  login,
  createAccount,
  updateAccount,
  createCategory,
  updateCategory,
  createTransaction,
  updateTransaction,
  listTransactionsQuery,
  monthlySummaryQuery,
};
