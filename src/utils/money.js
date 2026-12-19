'use strict';

/**
 * Money is stored as an INTEGER number of minor units (piastres / cents).
 *
 * Why: floating point numbers cannot represent 0.10 exactly, so summing
 * 0.1 + 0.2 gives 0.30000000000000004. Over a month of transactions those
 * errors pile up and the totals stop matching the bank statement. Storing
 * whole piastres makes every addition exact.
 *
 * The API still speaks in normal decimal amounts (12.50), and these two
 * helpers convert at the boundary.
 */

const MAX_MINOR_UNITS = 1000000000000; // 10 billion EGP, a sanity ceiling

/** "12.50" or 12.5 -> 1250 */
function toMinorUnits(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value)) {
    throw new TypeError('Amount is not a finite number');
  }
  const minor = Math.round(value * 100);
  if (Math.abs(minor) > MAX_MINOR_UNITS) {
    throw new RangeError('Amount is out of the supported range');
  }
  return minor;
}

/** 1250 -> 12.5 */
function toDecimal(minorUnits) {
  return Math.round(Number(minorUnits)) / 100;
}

module.exports = { toMinorUnits, toDecimal };
