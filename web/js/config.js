/* Where the API lives.
 *
 * The web folder is served as plain static files, so the page and the API are
 * on different origins during development (for example :5500 and :3000). Three
 * ways to point it at the right place, in order of priority:
 *
 *   1. index.html?api=http://192.168.1.20:3000   (also remembered)
 *   2. a previous ?api= value, kept in localStorage
 *   3. http://localhost:3000
 *
 * If the page itself is served from port 3000 the API is assumed to be the same
 * origin, which is handy if you ever put both behind one server.
 */
window.EXPENSE_CONFIG = (function () {
  'use strict';

  var STORE_KEY = 'expense.apiBase';

  // Served from GitHub Pages there is no local API to fall back to, so the
  // published site points at the deployed API. Local development is unchanged.
  var DEFAULT_BASE = /\.github\.io$/.test(window.location.hostname)
    ? 'https://expense-tracker-api-fxz9.onrender.com'
    : 'http://localhost:3000';

  function clean(value) {
    return String(value || '').trim().replace(/\/+$/, '');
  }

  function resolve() {
    var fromQuery = null;
    try {
      fromQuery = new URLSearchParams(window.location.search).get('api');
    } catch (e) { /* very old browser, ignore */ }

    if (fromQuery) {
      var cleaned = clean(fromQuery);
      try { localStorage.setItem(STORE_KEY, cleaned); } catch (e) { /* private mode */ }
      return cleaned;
    }

    try {
      var saved = localStorage.getItem(STORE_KEY);
      if (saved) return saved;
    } catch (e) { /* private mode */ }

    if (window.location.port === '3000') return window.location.origin;
    return DEFAULT_BASE;
  }

  return {
    apiBase: resolve(),
    currency: 'EGP'
  };
})();
