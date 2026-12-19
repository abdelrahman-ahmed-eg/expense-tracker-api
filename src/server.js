'use strict';

const config = require('./config');
const { createApp } = require('./app');

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`Expense Tracker API listening on http://localhost:${config.port}`);
  console.log(`Environment: ${config.env}`);
  console.log(`Database:    ${config.dbPath}`);
});

/**
 * Shut down cleanly: stop accepting connections, finish the requests already
 * in flight, then exit. Without this, a restart can cut a response in half.
 */
function shutdown(signal) {
  console.log(`\n${signal} received, shutting down`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = server;
