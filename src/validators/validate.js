'use strict';

const { ApiError } = require('../utils/ApiError');
const { isValidDate, isValidMonth } = require('../utils/date');

/**
 * A tiny declarative validator.
 *
 * Why not a library like Joi or Zod? Because this project is meant to be read.
 * The rules are plain data, the engine is under a hundred lines, and there is
 * nothing here you cannot explain in an interview. Swapping in Zod later is a
 * fifteen-minute job because validation is already isolated in one layer.
 *
 * A schema is an object mapping field name -> rules:
 *
 *   {
 *     email:    { type: 'string', required: true, email: true },
 *     password: { type: 'string', required: true, minLength: 8, maxLength: 72 },
 *   }
 *
 * validate() returns a clean object containing only the declared fields, with
 * values already coerced (strings trimmed, numbers parsed). Every problem is
 * collected before throwing, so the client sees all of them at once instead of
 * fixing them one request at a time.
 */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function isPresent(value) {
  return value !== undefined && value !== null && value !== '';
}

function coerceString(name, raw, rules, errors) {
  if (typeof raw !== 'string') {
    errors.push({ field: name, message: 'must be a string' });
    return undefined;
  }
  const value = rules.trim === false ? raw : raw.trim();

  if (rules.minLength && value.length < rules.minLength) {
    errors.push({ field: name, message: `must be at least ${rules.minLength} characters` });
    return undefined;
  }
  if (rules.maxLength && value.length > rules.maxLength) {
    errors.push({ field: name, message: `must be at most ${rules.maxLength} characters` });
    return undefined;
  }
  if (rules.email && !EMAIL_RE.test(value)) {
    errors.push({ field: name, message: 'must be a valid email address' });
    return undefined;
  }
  if (rules.hexColor && !HEX_COLOR_RE.test(value)) {
    errors.push({ field: name, message: 'must be a hex colour like #FF8800' });
    return undefined;
  }
  if (rules.date && !isValidDate(value)) {
    errors.push({ field: name, message: 'must be a real date in the format YYYY-MM-DD' });
    return undefined;
  }
  if (rules.month && !isValidMonth(value)) {
    errors.push({ field: name, message: 'must be a month in the format YYYY-MM' });
    return undefined;
  }
  if (rules.enum && !rules.enum.includes(value)) {
    errors.push({ field: name, message: `must be one of: ${rules.enum.join(', ')}` });
    return undefined;
  }
  return value;
}

function coerceNumber(name, raw, rules, errors) {
  const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    errors.push({ field: name, message: 'must be a number' });
    return undefined;
  }
  if (rules.type === 'integer' && !Number.isInteger(value)) {
    errors.push({ field: name, message: 'must be a whole number' });
    return undefined;
  }
  if (rules.min !== undefined && value < rules.min) {
    errors.push({ field: name, message: `must be greater than or equal to ${rules.min}` });
    return undefined;
  }
  if (rules.max !== undefined && value > rules.max) {
    errors.push({ field: name, message: `must be less than or equal to ${rules.max}` });
    return undefined;
  }
  if (rules.decimals !== undefined) {
    const factor = 10 ** rules.decimals;
    if (Math.round(value * factor) !== Number((value * factor).toFixed(6))) {
      errors.push({ field: name, message: `must have at most ${rules.decimals} decimal places` });
      return undefined;
    }
  }
  return value;
}

function coerceBoolean(name, raw, errors) {
  if (typeof raw === 'boolean') return raw;
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  errors.push({ field: name, message: 'must be true or false' });
  return undefined;
}

/**
 * @param {object} schema  field -> rules
 * @param {object} input   raw body or query object
 * @param {object} options { partial } - partial allows missing fields (PATCH)
 * @returns {object} cleaned values
 */
function validate(schema, input, options = {}) {
  const { partial = false } = options;
  const source = input && typeof input === 'object' ? input : {};
  const errors = [];
  const output = {};

  for (const [name, rules] of Object.entries(schema)) {
    const raw = source[name];

    if (!isPresent(raw)) {
      if (rules.required && !partial) {
        errors.push({ field: name, message: 'is required' });
        continue;
      }
      if (raw === null && rules.nullable) {
        output[name] = null;
      } else if (raw === null && !rules.required) {
        // A non-nullable optional field sent as null is a client mistake.
        errors.push({ field: name, message: 'cannot be null' });
      }
      continue;
    }

    let value;
    if (rules.type === 'string') value = coerceString(name, raw, rules, errors);
    else if (rules.type === 'number' || rules.type === 'integer') {
      value = coerceNumber(name, raw, rules, errors);
    } else if (rules.type === 'boolean') value = coerceBoolean(name, raw, errors);
    else {
      errors.push({ field: name, message: 'has an unsupported type in the schema' });
      continue;
    }

    if (value === undefined) continue;

    if (rules.custom) {
      const problem = rules.custom(value);
      if (problem) {
        errors.push({ field: name, message: problem });
        continue;
      }
    }

    output[name] = value;
  }

  if (errors.length > 0) {
    throw ApiError.badRequest('The request contains invalid fields', errors);
  }

  return output;
}

module.exports = { validate };
