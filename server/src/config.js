const path = require('path');

function parseOrigins(value) {
  if (!value || typeof value !== 'string') return [];
  return value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function positiveInt(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) return fallback;
  return n;
}

function parsePort(value) {
  if (value === undefined || value === null || value === '') return 3000;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0 || n > 65535) return 3000;
  return n;
}

function parseTrustProxy(value) {
  if (value === undefined || value === null || value === '' || value === 'false' || value === '0') {
    return false;
  }
  if (value === 'true') return 1;
  const n = Number(value);
  if (Number.isInteger(n) && n > 0) return n;
  return false;
}

function smtpSecure(env, port) {
  if (env.SMTP_SECURE === 'true' || env.SMTP_SECURE === '1') return true;
  if (env.SMTP_SECURE === 'false' || env.SMTP_SECURE === '0') return false;
  return port === 465;
}

function loadConfig(env = process.env) {
  const smtpPort = positiveInt(env.SMTP_PORT, 587);
  const submissionsRaw = typeof env.SUBMISSIONS_PATH === 'string' ? env.SUBMISSIONS_PATH.trim() : '';
  const bodyLimitRaw = typeof env.BODY_LIMIT === 'string' ? env.BODY_LIMIT.trim() : '';

  return {
    port: parsePort(env.PORT),
    corsOrigins: parseOrigins(env.CORS_ORIGINS),
    bodyLimit: bodyLimitRaw || '32kb',
    rateLimitWindowMs: positiveInt(env.RATE_LIMIT_WINDOW_MS, 15 * 60 * 1000),
    rateLimitMax: positiveInt(env.RATE_LIMIT_MAX, 10),
    submissionsPath: submissionsRaw
      ? path.resolve(submissionsRaw)
      : path.resolve(process.cwd(), 'data', 'submissions.jsonl'),
    trustProxy: parseTrustProxy(env.TRUST_PROXY),
    smtp: {
      host: typeof env.SMTP_HOST === 'string' ? env.SMTP_HOST.trim() : '',
      port: smtpPort,
      secure: smtpSecure(env, smtpPort),
      user: typeof env.SMTP_USER === 'string' ? env.SMTP_USER : '',
      pass: typeof env.SMTP_PASS === 'string' ? env.SMTP_PASS : '',
      from: typeof env.SMTP_FROM === 'string' ? env.SMTP_FROM.trim() : '',
      to: typeof env.SMTP_TO === 'string' ? env.SMTP_TO.trim() : '',
    },
  };
}

module.exports = {
  loadConfig,
  parseOrigins,
};
