'use strict';

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const morgan = require('morgan');
const env = require('./config/env');
const apiRoutes = require('./routes');
const { apiLimiter } = require('./middlewares/rateLimiters');
const notFound = require('./middlewares/notFound');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true);
    if (env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error(`Origin ${origin} is not allowed by CORS`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'Accept-Language'],
  exposedHeaders: ['Content-Disposition'],
  maxAge: 86400,
};

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors(corsOptions));
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(morgan(env.isProduction ? 'combined' : 'dev'));

// Serve uploaded images. URLs stored in the database are relative so the
// platform can move domains without rewriting records.
app.use(
  '/uploads',
  express.static(path.resolve(process.cwd(), env.uploads.dir), {
    maxAge: '7d',
    fallthrough: true,
    index: false,
  }),
);

app.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Hidden Food Spots API is running',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Hidden Food Spots API',
    version: '1.0.0',
    documentation: 'See backend/docs/API.md',
    api_base: env.apiPrefix,
  });
});

app.use(env.apiPrefix, apiLimiter, apiRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
