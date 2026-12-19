/* App shell: state, screens, data loading and every event handler.
 *
 * The page has three screens and one source of truth (`state`). Every change to
 * state goes through a render function, so the DOM is never patched from two
 * places at once and a reload of the data is always safe to call.
 */
(function () {
  'use strict';

  var Fmt = window.Format;
  var Api = window.Api;
  var Chart = window.CategoryChart;

  var el = function (id) { return document.getElementById(id); };

  var state = {
    user: null,
    screen: 'dashboard',
    month: Fmt.currentMonth(),
    accounts: [],
    categories: [],

    summary: null,
    summaryStatus: 'idle', // idle | loading | ready | error
    summaryError: '',

    filters: { from: '', to: '', category_id: '', type: '' },
    transactions: [],
    totals: null,
    listStatus: 'idle',
    listError: '',

    pendingDelete: null
  };

  var toastTimer = null;

  /* ------------------------------------------------------------------ */
  /* Small helpers                                                       */
  /* ------------------------------------------------------------------ */

  function isDark() {
    return document.documentElement.getAttribute('data-theme') === 'dark';
  }

  function colourFor(hex) {
    return Fmt.forTheme(hex, isDark());
  }

  function show(node, visible) {
    if (node) node.hidden = !visible;
  }

  function setLoading(button, loading) {
    if (!button) return;
    button.classList.toggle('is-loading', loading);
    button.disabled = loading;
  }

  function toast(message, isError) {
    var node = el('toast');
    node.textContent = message;
    node.classList.toggle('toast--error', Boolean(isError));
    node.hidden = false;
    // force a frame so the transition runs from the hidden state
    requestAnimationFrame(function () { node.classList.add('is-visible'); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      node.classList.remove('is-visible');
      setTimeout(function () { node.hidden = true; }, 220);
    }, 2600);
  }

  /* ------------------------------------------------------------------ */
  /* Session                                                             */
  /* ------------------------------------------------------------------ */

  function showLogin(message) {
    el('view-app').hidden = true;
    el('view-login').hidden = false;
    el('login-error').textContent = message || '';
    el('login-error').hidden = !message;
    document.title = 'Sign in · Expense Tracker';
    if (message) setTimeout(function () { el('login-email').focus(); }, 40);
  }

  function showApp() {
    el('view-login').hidden = true;
    el('view-app').hidden = false;
  }

  function signOut(message) {
    Api.clearSession();
    state.user = null;
    state.summary = null;
    state.transactions = [];
    state.totals = null;
    state.summaryStatus = 'idle';
    state.listStatus = 'idle';
    el('login-form').reset();
    el('password-toggle').setAttribute('aria-pressed', 'false');
    el('password-toggle').textContent = 'Show';
    el('login-password').type = 'password';
    showLogin(message);
  }

  async function startSession() {
    showApp();
    setScreen('dashboard', true);
    state.summaryStatus = 'loading';
    renderSummary();

    try {
      var me = await Api.me();
      state.user = me.user;
    } catch (error) {
      if (error.status === 401) return; // onUnauthorized already sent them back
      showSummaryError(error.message);
      return;
    }

    loadReference();
    loadSummary();
  }

  /* ------------------------------------------------------------------ */
  /* Reference data: accounts and categories                             */
  /* ------------------------------------------------------------------ */

  async function loadReference() {
    try {
      var results = await Promise.all([Api.accounts(), Api.categories()]);
      state.accounts = results[0].accounts || [];
      state.categories = results[1].categories || [];
      renderCategoryFilter();
      return true;
    } catch (error) {
      if (error.status !== 401) {
        toast('Could not load accounts and categories', true);
      }
      return false;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Dashboard                                                           */
  /* ------------------------------------------------------------------ */

  function setMonth(month) {
    state.month = month;
    el('month-label').textContent = Fmt.month(month);
    el('month-next').disabled = month >= Fmt.currentMonth();
    loadSummary();
  }

  async function loadSummary() {
    state.summaryStatus = 'loading';
    state.summaryError = '';
    renderSummary();

    var requested = state.month;
    try {
      var data = await Api.summary(requested);
      if (requested !== state.month) return; // the person moved on already
      state.summary = data;
      state.summaryStatus = 'ready';
    } catch (error) {
      if (error.status === 401) return;
      if (requested !== state.month) return;
      state.summaryError = error.message;
      state.summaryStatus = 'error';
    }
    renderSummary();
  }

  function showSummaryError(message) {
    state.summaryError = message;
    state.summaryStatus = 'error';
    renderSummary();
  }

  function renderSummary() {
    var summary = state.summary;
    var loading = state.summaryStatus === 'loading';
    var ready = state.summaryStatus === 'ready';
    var failed = state.summaryStatus === 'error';

    el('month-label').textContent = Fmt.month(state.month);
    el('month-next').disabled = state.month >= Fmt.currentMonth();

    el('stats').setAttribute('aria-busy', loading ? 'true' : 'false');
    el('stats').classList.toggle('is-loading', loading);

    show(el('dash-error'), failed);
    if (failed) el('dash-error-text').textContent = state.summaryError;

    if (!ready) {
      if (loading) {
        el('stat-income').textContent = 'E£0.00';
        el('stat-expense').textContent = 'E£0.00';
        el('stat-net').textContent = 'E£0.00';
        el('stat-income-meta').innerHTML = '&nbsp;';
        el('stat-expense-meta').innerHTML = '&nbsp;';
        el('stat-net-meta').innerHTML = '&nbsp;';
      }
      show(el('chart-empty'), false);
      Chart.draw(el('chart'), []);
      el('chart-wrap').hidden = true;
      return;
    }

    var income = summary.total_income || 0;
    var expense = summary.total_expense || 0;
    var net = summary.net || 0;

    el('stat-income').textContent = Fmt.money(income);
    el('stat-expense').textContent = Fmt.money(expense);
    el('stat-net').textContent = (net > 0 ? '+' : net < 0 ? '\u2212' : '') + Fmt.money(net);

    var byCategory = summary.by_category || [];
    var incomeRows = byCategory.filter(function (row) { return row.type === 'income'; });
    var expenseRows = byCategory.filter(function (row) { return row.type === 'expense'; });
    var expenseOnly = byCategory.filter(function (row) { return row.type !== 'income'; });

    el('stat-income-meta').textContent = incomeRows.length
      ? 'from ' + Fmt.plural(incomeRows.length, 'category', 'categories')
      : 'no income this month';

    el('stat-expense-meta').textContent = expenseRows.length
      ? 'across ' + Fmt.plural(expenseRows.length, 'category', 'categories')
      : 'no expenses this month';

    el('stat-net-meta').textContent = income > 0
      ? Math.round((net / income) * 100) + '% of income ' + (net >= 0 ? 'kept' : 'overspent')
      : 'income minus expenses';

    el('dash-sub').textContent = summary.transaction_count
      ? Fmt.plural(summary.transaction_count, 'transaction') + ' this month'
      : 'Nothing recorded this month';

    /* Chart: expenses only. Mixing an 8,500 salary into the same bars as a 40
       pound lunch would flatten every bar into a sliver. */
    var items = expenseOnly.map(function (row) {
      return {
        label: row.name || 'Uncategorized',
        value: row.total,
        color: colourFor(row.color || '#94a3b8'),
        formatted: Fmt.money(row.total)
      };
    });

    el('chart-sub').textContent = expense > 0
      ? Fmt.money(expense) + ' spent across ' + Fmt.plural(items.length, 'category', 'categories')
      : Fmt.month(state.month);

    var hasBars = items.length > 0;
    show(el('chart-empty'), !hasBars);
    el('chart-wrap').hidden = !hasBars;
    el('chart').setAttribute('aria-label', Chart.describe(items));
    if (hasBars) Chart.draw(el('chart'), items);

    /* Income sources: a short list, because there are rarely many. */
    show(el('income-card'), incomeRows.length > 0);
    if (incomeRows.length) {
      el('income-sub').textContent = Fmt.money(income) + ' received';
      el('income-list').innerHTML = '';
      incomeRows.forEach(function (row) {
        var li = document.createElement('li');
        li.className = 'breakdown__row';
        var dot = document.createElement('span');
        dot.className = 'breakdown__dot';
        dot.style.setProperty('--c', colourFor(row.color || '#94a3b8'));
        var name = document.createElement('span');
        name.className = 'breakdown__name';
        name.textContent = row.name || 'Uncategorized';
        var amount = document.createElement('span');
        amount.className = 'breakdown__amount';
        amount.textContent = Fmt.money(row.total);
        li.append(dot, name, amount);
        el('income-list').appendChild(li);
      });
    }

    renderGlance(expenseRows, expense, summary.transaction_count || 0);
  }

  function daysInMonth(month) {
    var parts = month.split('-');
    return new Date(Number(parts[0]), Number(parts[1]), 0).getDate();
  }

  /** How many days of the month have happened: all of a past month, today's
   *  date in the current one, none in a future one. */
  function elapsedDays(month) {
    var now = Fmt.currentMonth();
    if (month === now) return new Date().getDate();
    if (month < now) return daysInMonth(month);
    return 0;
  }

  function glanceRow(label, value, note) {
    var li = document.createElement('li');
    li.className = 'glance__row';
    var name = document.createElement('span');
    name.className = 'glance__label';
    name.textContent = label;
    var amount = document.createElement('span');
    amount.className = 'glance__value';
    amount.textContent = value;
    if (note) {
      var small = document.createElement('small');
      small.textContent = note;
      amount.appendChild(small);
    }
    li.append(name, amount);
    return li;
  }

  function renderGlance(expenseRows, expense, count) {
    var card = el('glance-card');
    var list = el('glance-list');
    show(card, count > 0);
    if (!count) return;

    list.innerHTML = '';
    el('glance-sub').textContent = Fmt.month(state.month);

    var byTotal = expenseRows.slice().sort(function (a, b) { return b.total - a.total; });
    var byCount = expenseRows.slice().sort(function (a, b) { return b.count - a.count; });
    var days = elapsedDays(state.month) || 1;

    if (byTotal.length) {
      list.appendChild(glanceRow(
        'Biggest expense',
        Fmt.money(byTotal[0].total),
        byTotal[0].name || 'Uncategorized'
      ));
    }
    if (expense > 0) {
      list.appendChild(glanceRow(
        'Average per day',
        Fmt.money(expense / days),
        'over ' + Fmt.plural(days, 'day')
      ));
    }
    if (byCount.length && byCount[0].count > 0) {
      list.appendChild(glanceRow(
        'Most frequent',
        byCount[0].name || 'Uncategorized',
        Fmt.plural(byCount[0].count, 'transaction')
      ));
    }
  }

  /* ------------------------------------------------------------------ */
  /* Transactions                                                        */
  /* ------------------------------------------------------------------ */

  function hasFilters() {
    var f = state.filters;
    return Boolean(f.from || f.to || f.category_id || f.type);
  }

  function renderCategoryFilter() {
    var select = el('filter-category');
    var current = select.value;
    select.innerHTML = '<option value="">All categories</option>';

    var groups = { expense: 'Expenses', income: 'Income' };
    ['expense', 'income'].forEach(function (type) {
      var list = state.categories.filter(function (c) { return c.type === type; });
      if (!list.length) return;
      var group = document.createElement('optgroup');
      group.label = groups[type];
      list.forEach(function (category) {
        var option = document.createElement('option');
        option.value = String(category.id);
        option.textContent = category.name;
        group.appendChild(option);
      });
      select.appendChild(group);
    });

    select.value = current;
  }

  async function loadTransactions() {
    state.listStatus = 'loading';
    state.listError = '';
    renderTransactions();

    var snapshot = JSON.stringify(state.filters);
    try {
      var data = await Api.transactions(state.filters);
      if (snapshot !== JSON.stringify(state.filters)) return; // filters changed while loading
      state.transactions = data.transactions || [];
      state.totals = data.totals || { income: 0, expense: 0, net: 0 };
      state.listStatus = 'ready';
    } catch (error) {
      if (error.status === 401) return;
      if (snapshot !== JSON.stringify(state.filters)) return;
      state.listError = error.message;
      state.listStatus = 'error';
    }
    renderTransactions();
  }

  function renderTransactions() {
    var list = el('txlist');
    var loading = state.listStatus === 'loading';
    var ready = state.listStatus === 'ready';
    var failed = state.listStatus === 'error';

    list.setAttribute('aria-busy', loading ? 'true' : 'false');
    show(el('tx-error'), failed);
    if (failed) el('tx-error-text').textContent = state.listError;

    show(el('clear-filters'), hasFilters());
    el('filter-totals').innerHTML = ready && state.totals
      ? 'In <strong>' + Fmt.money(state.totals.income) + '</strong>' +
        ' · Out <strong>' + Fmt.money(state.totals.expense) + '</strong>' +
        ' · Net <strong>' + (state.totals.net === 0 ? Fmt.money(0) : Fmt.signedMoney(state.totals.net, state.totals.net < 0 ? 'expense' : 'income')) + '</strong>'
      : '&nbsp;';

    if (loading) {
      list.innerHTML = '';
      for (var i = 0; i < 5; i += 1) {
        var skeleton = document.createElement('li');
        skeleton.className = 'tx tx--skeleton';
        list.appendChild(skeleton);
      }
      show(el('tx-empty'), false);
      show(el('txhead'), false);
      el('tx-sub').textContent = 'Loading…';
      el('tx-sub').hidden = false;
      return;
    }

    if (!ready) {
      list.innerHTML = '';
      show(el('tx-empty'), false);
      return;
    }

    var rows = state.transactions;
    var subtitle = rows.length
      ? Fmt.plural(rows.length, 'transaction') + (hasFilters() ? ' matching your filters' : '')
      : '';
    el('tx-sub').textContent = subtitle;
    el('tx-sub').hidden = !subtitle;

    list.innerHTML = '';
    rows.forEach(function (tx) {
      list.appendChild(renderRow(tx));
    });
    show(el('txhead'), rows.length > 0);

    var empty = rows.length === 0;
    show(el('tx-empty'), empty);
    if (empty) {
      var filtered = hasFilters();
      el('tx-empty-title').textContent = filtered ? 'Nothing matches those filters' : 'No transactions yet';
      el('tx-empty-text').textContent = filtered
        ? 'Try a wider date range, another category, or clear the filters.'
        : 'Add your first one to start tracking the month.';
      show(el('tx-empty-add'), !filtered);
    }
  }

  function renderRow(tx) {
    var li = document.createElement('li');
    li.className = 'tx';

    var dot = document.createElement('span');
    dot.className = 'tx__dot';
    dot.style.setProperty('--c', colourFor(tx.category_color || '#94a3b8'));

    var note = document.createElement('span');
    note.className = 'tx__note';
    note.textContent = tx.note || tx.category_name || 'Transaction';
    note.title = note.textContent;

    var meta = document.createElement('span');
    meta.className = 'tx__meta';
    var cat = document.createElement('span');
    cat.textContent = tx.category_name || 'Uncategorized';
    var account = document.createElement('span');
    account.textContent = tx.account_name || 'Account';
    meta.append(cat, account);

    var date = document.createElement('time');
    date.className = 'tx__date';
    date.dateTime = tx.occurred_on;
    date.textContent = Fmt.date(tx.occurred_on);

    var amount = document.createElement('span');
    amount.className = 'tx__amount' + (tx.type === 'income' ? ' tx__amount--income' : '');
    amount.textContent = Fmt.signedMoney(tx.amount, tx.type);

    var remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tx__del';
    remove.setAttribute('aria-label',
      'Delete ' + (tx.note || tx.category_name || 'transaction') +
      ', ' + Fmt.money(tx.amount) + ' on ' + Fmt.dateLong(tx.occurred_on));
    remove.innerHTML =
      '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12"/>' +
      '<path d="M10 11v6M14 11v6"/></svg>';
    remove.addEventListener('click', function () { askDelete(tx); });

    li.append(dot, note, meta, date, amount, remove);
    return li;
  }

  /* ------------------------------------------------------------------ */
  /* Add transaction                                                     */
  /* ------------------------------------------------------------------ */

  function selectedType() {
    var checked = document.querySelector('input[name="type"]:checked');
    return checked ? checked.value : 'expense';
  }

  function fillCategoryOptions() {
    var type = selectedType();
    var select = el('tx-category');
    var previous = select.value;
    select.innerHTML = '<option value="">No category</option>';
    state.categories
      .filter(function (c) { return c.type === type; })
      .forEach(function (category) {
        var option = document.createElement('option');
        option.value = String(category.id);
        option.textContent = category.name;
        select.appendChild(option);
      });
    if (previous && select.querySelector('option[value="' + previous + '"]')) {
      select.value = previous;
    }
  }

  function fillAccountOptions() {
    var select = el('tx-account');
    select.innerHTML = '';
    state.accounts.forEach(function (account) {
      var option = document.createElement('option');
      option.value = String(account.id);
      option.textContent = account.name;
      select.appendChild(option);
    });
    if (!state.accounts.length) {
      var option = document.createElement('option');
      option.value = '';
      option.textContent = 'No accounts yet';
      select.appendChild(option);
    }
  }

  function clearFormErrors() {
    el('tx-form-error').hidden = true;
    el('tx-form-error').textContent = '';
    Array.prototype.forEach.call(document.querySelectorAll('[data-error-for]'), function (node) {
      node.hidden = true;
      node.textContent = '';
    });
    ['tx-amount', 'tx-date', 'tx-category', 'tx-account', 'tx-note'].forEach(function (id) {
      el(id).removeAttribute('aria-invalid');
    });
  }

  function fieldError(field, message) {
    var node = document.querySelector('[data-error-for="' + field + '"]');
    var input = { amount: 'tx-amount', occurred_on: 'tx-date', category_id: 'tx-category',
      account_id: 'tx-account', note: 'tx-note' }[field];
    if (node) {
      node.textContent = message;
      node.hidden = false;
    }
    if (input) el(input).setAttribute('aria-invalid', 'true');
  }

  async function openAddDialog() {
    clearFormErrors();
    el('tx-form').reset();
    el('tx-dialog-title').textContent = 'Add transaction';
    el('tx-submit').querySelector('.btn__label').textContent = 'Add transaction';

    if (!state.accounts.length) await loadReference();

    fillAccountOptions();
    fillCategoryOptions();

    el('tx-date').value = Fmt.today();
    el('tx-date').max = Fmt.today();
    el('tx-currency').textContent = Fmt.symbol.replace('E£', 'EGP');

    if (!state.accounts.length) {
      el('tx-form-error').textContent = 'You need an account before you can add a transaction.';
      el('tx-form-error').hidden = false;
    }

    var dialog = el('tx-dialog');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    setTimeout(function () { el('tx-amount').focus(); }, 60);
  }

  function parseAmount(raw) {
    var value = String(raw || '').trim().replace(/[\s,]/g, '').replace(/^E£/, '');
    if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
    var amount = Number(value);
    return amount > 0 ? amount : null;
  }

  async function submitTransaction(event) {
    event.preventDefault();
    clearFormErrors();

    var amount = parseAmount(el('tx-amount').value);
    var occurredOn = el('tx-date').value;
    var accountId = el('tx-account').value;
    var categoryId = el('tx-category').value;
    var type = selectedType();

    var invalid = false;
    if (amount === null) {
      fieldError('amount', 'Enter an amount greater than 0, with at most 2 decimals.');
      invalid = true;
    }
    if (!occurredOn) {
      fieldError('occurred_on', 'Pick a date.');
      invalid = true;
    }
    if (!accountId) {
      fieldError('account_id', 'Choose an account.');
      invalid = true;
    }
    if (invalid) {
      var firstInvalid = document.querySelector('[aria-invalid="true"]');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    var body = {
      account_id: Number(accountId),
      type: type,
      amount: amount,
      occurred_on: occurredOn
    };
    if (categoryId) body.category_id = Number(categoryId);
    var note = el('tx-note').value.trim();
    if (note) body.note = note;

    var button = el('tx-submit');
    setLoading(button, true);
    try {
      await Api.createTransaction(body);
      el('tx-dialog').close();
      toast('Transaction added');
      loadTransactions();
      if (body.occurred_on.slice(0, 7) === state.month) loadSummary();
      else if (state.summaryStatus === 'ready') loadSummary();
    } catch (error) {
      if (error.status === 401) return;
      var unmatched = false;
      (error.details || []).forEach(function (detail) {
        var known = ['amount', 'occurred_on', 'category_id', 'account_id', 'note', 'type'].indexOf(detail.field) >= 0;
        if (known && detail.field !== 'type') fieldError(detail.field, detail.message);
        else unmatched = true;
      });
      if (unmatched || !(error.details || []).length) {
        el('tx-form-error').textContent = error.message;
        el('tx-form-error').hidden = false;
      }
    } finally {
      setLoading(button, false);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Delete                                                              */
  /* ------------------------------------------------------------------ */

  function askDelete(tx) {
    state.pendingDelete = tx;
    var text = el('confirm-text');
    text.innerHTML = '';

    var lead = document.createElement('p');
    lead.className = 'dialog__lead';
    lead.textContent = tx.note || tx.category_name || 'This transaction';

    var detail = document.createElement('p');
    detail.className = 'dialog__detail';
    detail.textContent = Fmt.signedMoney(tx.amount, tx.type) + ' · ' + Fmt.dateLong(tx.occurred_on) +
      ' · ' + (tx.account_name || 'Account');

    var warning = document.createElement('p');
    warning.textContent = 'This cannot be undone.';

    text.append(lead, detail, warning);

    var dialog = el('confirm-dialog');
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    setTimeout(function () { el('confirm-ok').focus(); }, 60);
  }

  async function confirmDelete() {
    var tx = state.pendingDelete;
    if (!tx) return;

    var button = el('confirm-ok');
    setLoading(button, true);
    try {
      await Api.deleteTransaction(tx.id);
      el('confirm-dialog').close();
      toast('Transaction deleted');
      loadTransactions();
      loadSummary();
    } catch (error) {
      if (error.status !== 401) toast(error.message, true);
    } finally {
      setLoading(button, false);
      state.pendingDelete = null;
    }
  }

  /* ------------------------------------------------------------------ */
  /* Screens                                                             */
  /* ------------------------------------------------------------------ */

  function setScreen(screen, silent) {
    state.screen = screen;

    el('screen-dashboard').hidden = screen !== 'dashboard';
    el('screen-transactions').hidden = screen !== 'transactions';

    Array.prototype.forEach.call(document.querySelectorAll('[data-screen]'), function (node) {
      if (node.getAttribute('data-screen') === screen) node.setAttribute('aria-current', 'page');
      else node.removeAttribute('aria-current');
    });

    document.title = (screen === 'dashboard' ? 'Overview' : 'Transactions') + ' · Expense Tracker';

    if (!silent) {
      el('main').focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'auto' });
    }

    if (screen === 'transactions' && state.listStatus === 'idle') {
      loadTransactions();
    }
    if (screen === 'dashboard' && state.summaryStatus === 'idle') {
      loadSummary();
    }
    if (screen === 'dashboard' && state.summaryStatus === 'ready') {
      renderSummary(); // redraw the canvas now that it is visible again
    }
  }

  /* ------------------------------------------------------------------ */
  /* Theme                                                               */
  /* ------------------------------------------------------------------ */

  function applyTheme(theme, persist) {
    document.documentElement.setAttribute('data-theme', theme);
    if (persist) {
      try { localStorage.setItem('expense.theme', theme); } catch (e) { /* ignore */ }
    }

    var toggle = el('theme-toggle');
    toggle.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');

    if (state.summaryStatus === 'ready') renderSummary();
    if (state.listStatus === 'ready') renderTransactions();
  }

  /* ------------------------------------------------------------------ */
  /* Wiring                                                              */
  /* ------------------------------------------------------------------ */

  function bindLogin() {
    el('login-form').addEventListener('submit', async function (event) {
      event.preventDefault();
      var button = el('login-submit');
      var error = el('login-error');
      var email = el('login-email').value.trim();
      var password = el('login-password').value;

      error.hidden = true;

      if (!email || !password) {
        error.textContent = 'Enter your email and password.';
        error.hidden = false;
        (!email ? el('login-email') : el('login-password')).focus();
        return;
      }

      setLoading(button, true);
      try {
        var data = await Api.login(email, password);
        Api.setSession(data);
        state.user = data.user;
        state.summaryStatus = 'idle';
        state.listStatus = 'idle';
        showApp();
        setScreen('dashboard', true);
        loadReference();
        loadSummary();
        loadTransactions();
      } catch (apiError) {
        error.textContent = apiError.status === 401
          ? 'That email and password do not match. Try again.'
          : apiError.message;
        error.hidden = false;
        el('login-password').focus();
        el('login-password').select();
      } finally {
        setLoading(button, false);
      }
    });

    el('password-toggle').addEventListener('click', function () {
      var button = el('password-toggle');
      var input = el('login-password');
      var showing = button.getAttribute('aria-pressed') === 'true';
      button.setAttribute('aria-pressed', showing ? 'false' : 'true');
      button.textContent = showing ? 'Show' : 'Hide';
      input.type = showing ? 'password' : 'text';
      input.focus();
    });

    el('fill-demo').addEventListener('click', function () {
      el('login-email').value = 'demo@expense.test';
      el('login-password').value = 'Password123!';
      el('login-password').focus();
    });
  }

  function bindShell() {
    el('theme-toggle').addEventListener('click', function () {
      applyTheme(isDark() ? 'light' : 'dark', true);
    });

    el('sign-out').addEventListener('click', function () {
      signOut('');
      toast('Signed out');
    });

    Array.prototype.forEach.call(document.querySelectorAll('[data-screen]'), function (node) {
      node.addEventListener('click', function () { setScreen(node.getAttribute('data-screen')); });
    });

    el('month-prev').addEventListener('click', function () {
      setMonth(Fmt.addMonths(state.month, -1));
    });
    el('month-next').addEventListener('click', function () {
      if (state.month >= Fmt.currentMonth()) return;
      setMonth(Fmt.addMonths(state.month, 1));
    });

    el('dash-retry').addEventListener('click', loadSummary);

    ['add-top', 'add-bottom', 'tx-empty-add'].forEach(function (id) {
      el(id).addEventListener('click', openAddDialog);
    });

    el('tx-retry').addEventListener('click', loadTransactions);

    el('filter-from').addEventListener('change', function () {
      state.filters.from = this.value;
      loadTransactions();
    });
    el('filter-to').addEventListener('change', function () {
      state.filters.to = this.value;
      loadTransactions();
    });
    el('filter-category').addEventListener('change', function () {
      state.filters.category_id = this.value;
      loadTransactions();
    });
    el('filter-type').addEventListener('change', function () {
      state.filters.type = this.value;
      loadTransactions();
    });

    el('clear-filters').addEventListener('click', function () {
      state.filters = { from: '', to: '', category_id: '', type: '' };
      el('filter-from').value = '';
      el('filter-to').value = '';
      el('filter-category').value = '';
      el('filter-type').value = '';
      loadTransactions();
    });

    // A resize can change the canvas width, so redraw what is on screen.
    var resizeTimer = null;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        if (state.screen === 'dashboard' && state.summaryStatus === 'ready') renderSummary();
      }, 140);
    });

    // Follow the operating system when the person has not chosen a theme.
    var media = window.matchMedia('(prefers-color-scheme: dark)');
    var onChange = function (event) {
      var saved = null;
      try { saved = localStorage.getItem('expense.theme'); } catch (e) { /* ignore */ }
      if (!saved) applyTheme(event.matches ? 'dark' : 'light', false);
    };
    if (typeof media.addEventListener === 'function') media.addEventListener('change', onChange);
    else if (typeof media.addListener === 'function') media.addListener(onChange);
  }

  function bindDialog() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-close]'), function (node) {
      node.addEventListener('click', function () {
        var dialog = node.closest('dialog');
        if (dialog) dialog.close();
      });
    });

    el('tx-form').addEventListener('submit', submitTransaction);

    Array.prototype.forEach.call(document.querySelectorAll('input[name="type"]'), function (radio) {
      radio.addEventListener('change', fillCategoryOptions);
    });

    el('confirm-cancel').addEventListener('click', function () {
      state.pendingDelete = null;
      el('confirm-dialog').close();
    });
    el('confirm-ok').addEventListener('click', confirmDelete);

    // Clicking the backdrop closes the dialog: the ::backdrop is not a node, so
    // compare the click target with the dialog box itself.
    ['tx-dialog', 'confirm-dialog'].forEach(function (id) {
      el(id).addEventListener('click', function (event) {
        if (event.target === event.currentTarget) event.currentTarget.close();
      });
    });
  }

  /* ------------------------------------------------------------------ */

  function init() {
    Api.onUnauthorized = function () {
      if (!Api.getToken()) return;
      signOut('Your session has expired. Please sign in again.');
    };

    el('month-label').textContent = Fmt.month(state.month);
    el('month-next').disabled = true;
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light', false);

    bindLogin();
    bindShell();
    bindDialog();

    if (Api.getToken()) startSession();
    else showLogin('');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
