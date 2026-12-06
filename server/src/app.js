const crypto = require('crypto');
const express = require('express');
const cors = require('cors');
const { validateContact } = require('./validate');
const { createJsonlStore } = require('./store');
const { createMailer } = require('./mailer');
const { createRateLimiter } = require('./rateLimit');

function buildCors(origins) {
  const allow = Array.isArray(origins) ? origins : [];
  return cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      if (allow.includes('*') || allow.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    optionsSuccessStatus: 204,
    maxAge: 86400,
  });
}

function isJsonParseError(err) {
  const status = err.status || err.statusCode;
  return err.type === 'entity.parse.failed' || (err instanceof SyntaxError && status === 400);
}

function isTooLarge(err) {
  const status = err.status || err.statusCode;
  return err.type === 'entity.too.large' || status === 413;
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (isTooLarge(err)) {
    return res.status(413).json({
      ok: false,
      errors: { body: 'Слишком большой размер запроса' },
    });
  }

  if (isJsonParseError(err)) {
    return res.status(400).json({
      ok: false,
      errors: { body: 'Некорректный JSON' },
    });
  }

  console.error(JSON.stringify({
    level: 'error',
    event: 'unhandled_error',
    message: err && err.message ? err.message : String(err),
  }));

  return res.status(500).json({
    ok: false,
    errors: { server: 'Внутренняя ошибка сервера' },
  });
}

function createApp(config, deps = {}) {
  if (!config || typeof config.submissionsPath !== 'string') {
    throw new Error('createApp requires config.submissionsPath');
  }

  const store = deps.store || createJsonlStore(config.submissionsPath);
  const mailer = deps.mailer || createMailer(config.smtp);
  const app = express();

  app.disable('x-powered-by');
  if (config.trustProxy) {
    app.set('trust proxy', config.trustProxy === true ? 1 : config.trustProxy);
  }

  app.use(buildCors(config.corsOrigins));

  const limiter = createRateLimiter({
    windowMs: config.rateLimitWindowMs,
    max: config.rateLimitMax,
    now: config.now,
  });

  app.use((req, res, next) => {
    if (req.method === 'POST' && req.path === '/api/contact') return limiter(req, res, next);
    return next();
  });

  app.use(express.json({
    limit: config.bodyLimit || '32kb',
    strict: true,
  }));

  app.get('/api/health', (req, res) => {
    res.status(200).json({ ok: true });
  });

  app.post('/api/contact', async (req, res, next) => {
    try {
      const payload = req.body === undefined ? {} : req.body;
      const result = validateContact(payload);
      if (!result.ok) {
        return res.status(400).json({ ok: false, errors: result.errors });
      }

      const record = {
        id: crypto.randomUUID(),
        ...result.value,
        createdAt: new Date().toISOString(),
        ip: req.ip || null,
      };

      try {
        await store.append(record);
      } catch (err) {
        console.error(JSON.stringify({
          level: 'error',
          event: 'contact_store_failed',
          id: record.id,
          error: err && err.message ? err.message : String(err),
        }));
        return res.status(500).json({
          ok: false,
          errors: { server: 'Не удалось сохранить заявку' },
        });
      }

      console.log(JSON.stringify({
        level: 'info',
        event: 'contact_submission',
        ...record,
      }));

      if (mailer.enabled) {
        try {
          await mailer.send(record);
        } catch (err) {
          console.error(JSON.stringify({
            level: 'error',
            event: 'contact_email_failed',
            id: record.id,
            error: err && err.message ? err.message : String(err),
          }));
        }
      }

      return res.status(200).json({ ok: true });
    } catch (err) {
      return next(err);
    }
  });

  app.use((req, res) => {
    res.status(404).json({
      ok: false,
      errors: { path: 'Маршрут не найден' },
    });
  });

  app.use(errorHandler);
  return app;
}

module.exports = {
  createApp,
  errorHandler,
  buildCors,
};
