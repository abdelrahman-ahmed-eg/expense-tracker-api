/* A very small wrapper around fetch for this one API.
 *
 * It does three things the screens would otherwise repeat:
 *   - attaches the bearer token,
 *   - turns the API's error envelope into a real Error with the field details,
 *   - calls onUnauthorized when the token has expired, so the app can send the
 *     person back to the sign-in screen instead of showing a broken page.
 */
window.Api = (function () {
  'use strict';

  var TOKEN_KEY = 'expense.token';
  var USER_KEY = 'expense.user';
  var base = window.EXPENSE_CONFIG.apiBase;

  function ApiError(message, status, code, details) {
    this.name = 'ApiError';
    this.message = message;
    this.status = status || 0;
    this.code = code || '';
    this.details = details || [];
  }
  ApiError.prototype = Object.create(Error.prototype);

  function readStorage(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStorage(key, value) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch (e) { /* private mode: the session just will not survive a reload */ }
  }

  function getToken() { return readStorage(TOKEN_KEY); }
  function getUser() {
    try { return JSON.parse(readStorage(USER_KEY) || 'null'); } catch (e) { return null; }
  }

  function setSession(data) {
    writeStorage(TOKEN_KEY, data.token);
    writeStorage(USER_KEY, JSON.stringify(data.user || null));
  }

  function clearSession() {
    writeStorage(TOKEN_KEY, null);
    writeStorage(USER_KEY, null);
  }

  function request(path, options) {
    var opts = options || {};
    var headers = { Accept: 'application/json' };
    var token = getToken();

    if (opts.auth !== false && token) headers.Authorization = 'Bearer ' + token;
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

    return fetch(base + path, {
      method: opts.method || 'GET',
      headers: headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body)
    }).then(function (response) {
      if (response.status === 204) return null;

      return response.json().catch(function () { return null; }).then(function (payload) {
        if (response.ok) return payload ? payload.data : null;

        var error = (payload && payload.error) || {};
        var message = error.message || 'The request failed (' + response.status + ')';

        if (response.status === 401 && opts.auth !== false && api.onUnauthorized) {
          api.onUnauthorized(message);
        }
        throw new ApiError(message, response.status, error.code, error.details);
      });
    }, function () {
      throw new ApiError(
        'Cannot reach the API at ' + base + '. Is it running?',
        0,
        'NETWORK'
      );
    });
  }

  var api = {
    ApiError: ApiError,
    base: base,
    getToken: getToken,
    getUser: getUser,
    setSession: setSession,
    clearSession: clearSession,
    onUnauthorized: null,

    login: function (email, password) {
      return request('/api/auth/login', {
        method: 'POST',
        auth: false,
        body: { email: email, password: password }
      });
    },

    me: function () { return request('/api/auth/me'); },
    accounts: function () { return request('/api/accounts'); },
    categories: function () { return request('/api/categories'); },
    summary: function (month) {
      return request('/api/summary/monthly?month=' + encodeURIComponent(month));
    },
    transactions: function (query) {
      var qs = new URLSearchParams();
      Object.keys(query || {}).forEach(function (key) {
        if (query[key] !== '' && query[key] !== null && query[key] !== undefined) {
          qs.set(key, query[key]);
        }
      });
      var suffix = qs.toString();
      return request('/api/transactions' + (suffix ? '?' + suffix : ''));
    },
    createTransaction: function (body) {
      return request('/api/transactions', { method: 'POST', body: body });
    },
    deleteTransaction: function (id) {
      return request('/api/transactions/' + encodeURIComponent(id), { method: 'DELETE' });
    }
  };

  return api;
})();
