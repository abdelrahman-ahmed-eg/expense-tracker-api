/* Formatting helpers: money, dates, category colours.
 *
 * Everything here is deliberately plain: no date library, no currency library.
 * Intl does the locale work, and dates are handled as the calendar dates the
 * API speaks ("YYYY-MM-DD") so nothing shifts across timezones.
 */
window.Format = (function () {
  'use strict';

  var SYMBOL = 'E\u00A3'; // E£
  var number = new Intl.NumberFormat('en-EG', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  var compact = new Intl.NumberFormat('en-EG', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  });

  var dayMonth = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' });
  var dayMonthYear = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  var monthYear = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
  var weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  /** 1234.5 -> "E£1,234.50" */
  function money(amount) {
    var value = Number(amount) || 0;
    return SYMBOL + number.format(Math.abs(value));
  }

  /** 1234.5 -> "E£1,235" (for tight spots like chart axes) */
  function moneyShort(amount) {
    return SYMBOL + compact.format(Math.abs(Number(amount) || 0));
  }

  /** A transaction amount: "−E£120.50" for an expense, "+E£8,500.00" for income. */
  function signedMoney(amount, type) {
    return (type === 'income' ? '+' : '\u2212') + money(amount);
  }

  /** "2026-12-19" -> a Date at local midnight (no UTC drift). */
  function parseDate(value) {
    var parts = String(value || '').split('-');
    if (parts.length !== 3) return null;
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return isNaN(d.getTime()) ? null : d;
  }

  function sameYear(date) {
    return date.getFullYear() === new Date().getFullYear();
  }

  /** "2026-12-19" -> "19 Dec" (with the year when it is not this year). */
  function date(value) {
    var d = parseDate(value);
    if (!d) return '—';
    return (sameYear(d) ? dayMonth : dayMonthYear).format(d);
  }

  /** "2026-12-19" -> "Sat, 19 Dec" */
  function dateLong(value) {
    var d = parseDate(value);
    return d ? weekday.format(d) : '—';
  }

  /** "2026-12" -> "December 2026" */
  function month(value) {
    var d = parseDate(value + '-01');
    return d ? monthYear.format(d) : '—';
  }

  /** "2026-12" -> "Dec 2026" */
  function monthShort(value) {
    var d = parseDate(value + '-01');
    if (!d) return '—';
    return new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' }).format(d);
  }

  /** Today as "YYYY-MM-DD" in the browser's timezone. */
  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }

  /** Current month as "YYYY-MM". */
  function currentMonth() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  /** Shift "2026-12" by a number of months, in either direction. */
  function addMonths(value, delta) {
    var parts = value.split('-');
    var d = new Date(Number(parts[0]), Number(parts[1]) - 1 + delta, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  /** "1 transaction" / "3 transactions" */
  function plural(count, singular, pluralForm) {
    return count === 1 ? '1 ' + singular : count + ' ' + (pluralForm || singular + 's');
  }

  /* ---------- Colours ---------- */

  function hexToRgb(hex) {
    var value = String(hex || '').replace('#', '');
    if (value.length === 3) {
      value = value[0] + value[0] + value[1] + value[1] + value[2] + value[2];
    }
    if (value.length !== 6 || /[^0-9a-f]/i.test(value)) return null;
    return {
      r: parseInt(value.slice(0, 2), 16),
      g: parseInt(value.slice(2, 4), 16),
      b: parseInt(value.slice(4, 6), 16)
    };
  }

  function rgbToHsl(rgb) {
    var r = rgb.r / 255, g = rgb.g / 255, b = rgb.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var l = (max + min) / 2;
    var d = max - min;
    var h = 0, s = 0;
    if (d !== 0) {
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0));
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s * 100, l: l * 100 };
  }

  function hslToHex(hsl) {
    var h = hsl.h / 360, s = hsl.s / 100, l = hsl.l / 100;
    var r, g, b;
    if (s === 0) {
      r = g = b = l;
    } else {
      var hue2rgb = function (p, q, t) {
        if (t < 0) t += 1;
        if (t > 1) t -= 1;
        if (t < 1 / 6) return p + (q - p) * 6 * t;
        if (t < 1 / 2) return q;
        if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
        return p;
      };
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
      var p = 2 * l - q;
      r = hue2rgb(p, q, h + 1 / 3);
      g = hue2rgb(p, q, h);
      b = hue2rgb(p, q, h - 1 / 3);
    }
    var toHex = function (v) {
      var hex = Math.round(v * 255).toString(16);
      return hex.length === 1 ? '0' + hex : hex;
    };
    return '#' + toHex(r) + toHex(g) + toHex(b);
  }

  /**
   * The seeded category colours are dark and saturated: perfect on white,
   * muddy on a dark background. On the dark theme each one is lifted until it
   * reads clearly, keeping its hue so the legend still matches the category.
   */
  function forTheme(hex, dark) {
    var rgb = hexToRgb(hex);
    if (!rgb) return 'var(--text-3)';
    if (!dark) return '#' + [rgb.r, rgb.g, rgb.b].map(function (v) {
      return v.toString(16).padStart(2, '0');
    }).join('');
    var hsl = rgbToHsl(rgb);
    if (hsl.l >= 58) return hslToHex(hsl);
    return hslToHex({ h: hsl.h, s: Math.min(hsl.s, 72), l: Math.max(hsl.l, 60) });
  }

  return {
    money: money,
    moneyShort: moneyShort,
    signedMoney: signedMoney,
    date: date,
    dateLong: dateLong,
    month: month,
    monthShort: monthShort,
    today: today,
    currentMonth: currentMonth,
    addMonths: addMonths,
    plural: plural,
    forTheme: forTheme,
    symbol: SYMBOL
  };
})();
