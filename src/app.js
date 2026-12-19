'use strict';

const express = require('express');
const routes = require('./routes');
const { notFoundHandler, errorHandler } = require('./middleware/error');

/**
 * Builds the Express app and returns it, without starting a server.
 *
 * Keeping "create the app" and "listen on a port" separate is what lets the
 * tests boot the app on a random port with a throwaway database. If this file
 * called listen() itself, tests would have to guess a free port and share one
 * database, and they would interfere with each other.
 */
function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  // A tiny liveness endpoint. Useful for deployments and for a quick check
  // that the server is up before you start calling real endpoints.
  app.get('/health', (_req, res) => {
    res.json({ status: 'ok', uptime_seconds: Math.round(process.uptime()) });
  });

  app.use('/api', routes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
