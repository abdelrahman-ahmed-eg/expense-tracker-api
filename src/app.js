'use strict';

const express = require('express');
const cors = require('cors');
const config = require('./config');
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

  /**
   * CORS, before anything else.
   *
   * A browser will not let a page on one origin call an API on another unless
   * the API says so. The web interface is served as plain static files, so it
   * runs on a different port from the API and every request it makes is
   * cross-origin: without these headers the browser blocks the response before
   * any of our code sees it.
   *
   * `origin: true` reflects the calling origin instead of answering with `*`.
   * That keeps the headers useful when a token is involved and still lets the
   * page run from file://, a phone on the same Wi-Fi, or any dev port. When
   * CORS_ORIGIN is set, only those origins are allowed - do that before
   * deploying anywhere public. Credentials are not used: auth is a bearer
   * token, so there are no cookies for another site to ride on.
   */
  app.use(
    cors({
      origin: config.corsOrigin.length ? config.corsOrigin : true,
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      maxAge: 86400,
    })
  );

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
