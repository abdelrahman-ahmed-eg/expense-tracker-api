'use strict';

/**
 * Dates are handled as plain calendar dates in the format YYYY-MM-DD.
 *
 * Why not a JavaScript Date? A transaction on "2026-12-01" is a calendar fact,
 * not an instant in time. Turning it into a Date drags in timezones, and a
 * transaction made late at night in Cairo can slide into the previous day.
 * Keeping the string means the date the user typed is the date we store.
 */

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

function pad(n) {
  return String(n).padStart(2, '0');
}

/** True only for a real calendar date, so 2026-02-30 is rejected. */
function isValidDate(value) {
  if (typeof value !== 'string') return false;
  const match = DATE_RE.exec(value);
  if (!match) return false;
  const [, y, m, d] = match.map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y &&
    date.getUTCMonth() === m - 1 &&
    date.getUTCDate() === d
  );
}

function isValidMonth(value) {
  if (typeof value !== 'string') return false;
  const match = MONTH_RE.exec(value);
  if (!match) return false;
  const month = Number(match[2]);
  return month >= 1 && month <= 12;
}

/** Today in the server's local timezone, as YYYY-MM-DD. */
function today() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Current month as YYYY-MM. */
function currentMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
}

/**
 * Turn "2026-12" into the half-open range ["2026-12-01", "2027-01-01").
 * A half-open range is used everywhere so the last day of the month is
 * included without any special case.
 */
function monthRange(month) {
  const [year, mon] = month.split('-').map(Number);
  const start = `${year}-${pad(mon)}-01`;
  const nextYear = mon === 12 ? year + 1 : year;
  const nextMon = mon === 12 ? 1 : mon + 1;
  const end = `${nextYear}-${pad(nextMon)}-01`;
  return { start, end };
}

module.exports = { isValidDate, isValidMonth, today, currentMonth, monthRange };
