'use strict';

/**
 * Seed script: fills the database with a demo user and three months of
 * realistic transactions, so the API has something to answer with the moment
 * you start it. Run it with `npm run seed`.
 *
 * It is idempotent: the demo user is deleted first (which cascades to their
 * accounts, categories and transactions) and then rebuilt. Running it twice
 * gives the same result, never duplicates.
 */

const bcrypt = require('bcrypt');
const config = require('../config');
const { db } = require('../config/database');
const User = require('../models/user.model');
const Account = require('../models/account.model');
const Category = require('../models/category.model');
const Transaction = require('../models/transaction.model');
const { toMinorUnits } = require('../utils/money');

const DEMO = {
  name: 'Abdelrahman Ahmed',
  email: 'demo@expense.test',
  password: 'Password123!',
};

/**
 * A seeded pseudo-random generator (mulberry32). Using a fixed seed means every
 * run produces the same data, which makes screenshots and bug reports
 * reproducible. Math.random() would give a different database each time.
 */
function makeRandom(seed) {
  let a = seed;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const random = makeRandom(20260403);

function pick(list) {
  return list[Math.floor(random() * list.length)];
}

function between(min, max) {
  return Math.round((min + random() * (max - min)) * 100) / 100;
}

function pad(n) {
  return String(n).padStart(2, '0');
}

function dateInMonth(year, month, day) {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(Math.min(day, lastDay))}`;
}

async function seed() {
  const existing = User.findByEmail(DEMO.email);
  if (existing) {
    db.prepare('DELETE FROM users WHERE id = ?').run(existing.id);
    console.log(`Removed the previous demo user (#${existing.id}) and all their data.`);
  }

  const passwordHash = await bcrypt.hash(DEMO.password, config.bcryptRounds);
  const user = User.create({ name: DEMO.name, email: DEMO.email, passwordHash });
  Category.seedDefaults(user.id);

  const cash = Account.create(user.id, {
    name: 'Cash', type: 'cash', currency: 'EGP', openingBalanceMinor: toMinorUnits(1200),
  });
  const bank = Account.create(user.id, {
    name: 'CIB Bank', type: 'bank', currency: 'EGP', openingBalanceMinor: toMinorUnits(18400.5),
  });
  const wallet = Account.create(user.id, {
    name: 'Vodafone Cash', type: 'wallet', currency: 'EGP', openingBalanceMinor: toMinorUnits(650),
  });

  const categories = Category.listForUser(user.id);
  const byName = Object.fromEntries(categories.map((c) => [c.name, c]));

  const now = new Date();
  const months = [];
  for (let offset = 2; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    months.push({ year: d.getFullYear(), month: d.getMonth() + 1, offset });
  }

  const rows = [];

  for (const { year, month, offset } of months) {
    // Fixed, predictable obligations.
    rows.push({ accountId: bank.id, categoryId: byName.Salary.id, type: 'income', amount: 8500, note: 'Monthly salary', occurredOn: dateInMonth(year, month, 1) });
    rows.push({ accountId: bank.id, categoryId: byName.Rent.id, type: 'expense', amount: 2500, note: 'Apartment rent', occurredOn: dateInMonth(year, month, 2) });
    rows.push({ accountId: bank.id, categoryId: byName.Internet.id, type: 'expense', amount: 350, note: 'Home internet', occurredOn: dateInMonth(year, month, 5) });
    rows.push({ accountId: cash.id, categoryId: byName.Utilities.id, type: 'expense', amount: between(180, 320), note: 'Electricity and water', occurredOn: dateInMonth(year, month, 8) });
    rows.push({ accountId: cash.id, categoryId: byName.Education.id, type: 'expense', amount: between(400, 700), note: 'University materials', occurredOn: dateInMonth(year, month, 10) });

    if (random() > 0.35) {
      rows.push({
        accountId: wallet.id, categoryId: byName.Freelance.id, type: 'income',
        amount: between(1200, 3000), note: 'Freelance web project',
        occurredOn: dateInMonth(year, month, Math.floor(between(12, 24))),
      });
    }

    // Everyday spending: food and transport most days, a few extras.
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    for (let day = 1; day <= days; day += 1) {
      const isFuture = offset === 0 && day > now.getDate();
      if (isFuture) break;

      if (random() > 0.25) {
        rows.push({
          accountId: random() > 0.5 ? cash.id : wallet.id,
          categoryId: byName.Food.id, type: 'expense', amount: between(35, 160),
          note: pick(['Lunch on campus', 'Groceries', 'Coffee with friends', 'Dinner', 'Bakery']),
          occurredOn: dateInMonth(year, month, day),
        });
      }
      if (random() > 0.55) {
        rows.push({
          accountId: cash.id, categoryId: byName.Transport.id, type: 'expense',
          amount: between(10, 60), note: pick(['Microbus', 'Metro', 'Careem ride', 'Fuel']),
          occurredOn: dateInMonth(year, month, day),
        });
      }
      if (random() > 0.9) {
        rows.push({
          accountId: bank.id, categoryId: byName.Shopping.id, type: 'expense',
          amount: between(150, 900), note: pick(['Clothes', 'Books', 'Headphones fund', 'Phone accessories']),
          occurredOn: dateInMonth(year, month, day),
        });
      }
      if (random() > 0.94) {
        rows.push({
          accountId: cash.id, categoryId: byName.Health.id, type: 'expense',
          amount: between(80, 400), note: pick(['Pharmacy', 'Dentist visit', 'Lab test']),
          occurredOn: dateInMonth(year, month, day),
        });
      }
      if (random() > 0.93) {
        rows.push({
          accountId: wallet.id, categoryId: byName.Entertainment.id, type: 'expense',
          amount: between(60, 250), note: pick(['Cinema', 'Football match ticket', 'Game on Steam']),
          occurredOn: dateInMonth(year, month, day),
        });
      }
    }
  }

  const insertMany = db.transaction((list) => {
    for (const row of list) {
      Transaction.create(user.id, { ...row, amountMinor: toMinorUnits(row.amount) });
    }
  });
  insertMany(rows);

  const total = db
    .prepare('SELECT COUNT(*) AS n FROM transactions WHERE user_id = ?')
    .get(user.id).n;

  console.log('Seed complete.');
  console.log(`  user:         ${DEMO.email} / ${DEMO.password}`);
  console.log(`  accounts:     3 (Cash, CIB Bank, Vodafone Cash)`);
  console.log(`  categories:   ${categories.length}`);
  console.log(`  transactions: ${total} across the last 3 months`);
  console.log('');
  console.log('Start the API with: npm start');
}

seed()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Seeding failed:', error);
    process.exit(1);
  });
