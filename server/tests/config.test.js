const path = require('path');
const { loadConfig } = require('../src/config');

describe('loadConfig', () => {
  test('uses safe defaults when env is empty', () => {
    const cfg = loadConfig({});
    expect(cfg.port).toBe(3000);
    expect(cfg.corsOrigins).toEqual([]);
    expect(cfg.bodyLimit).toBe('32kb');
    expect(cfg.rateLimitWindowMs).toBe(15 * 60 * 1000);
    expect(cfg.rateLimitMax).toBe(10);
    expect(cfg.trustProxy).toBe(false);
    expect(cfg.submissionsPath).toBe(path.resolve(process.cwd(), 'data', 'submissions.jsonl'));
    expect(cfg.smtp).toEqual({
      host: '',
      port: 587,
      secure: false,
      user: '',
      pass: '',
      from: '',
      to: '',
    });
  });

  test('parses origins, limits, proxy and smtp', () => {
    const cfg = loadConfig({
      PORT: '8080',
      CORS_ORIGINS: ' http://a.test , http://b.test ',
      BODY_LIMIT: '16kb',
      RATE_LIMIT_WINDOW_MS: '1000',
      RATE_LIMIT_MAX: '3',
      SUBMISSIONS_PATH: 'data/x.jsonl',
      TRUST_PROXY: '1',
      SMTP_HOST: ' smtp.test ',
      SMTP_PORT: '2525',
      SMTP_SECURE: 'true',
      SMTP_USER: 'user',
      SMTP_PASS: 'secret',
      SMTP_FROM: ' from@test ',
      SMTP_TO: ' to@test ',
    });

    expect(cfg.port).toBe(8080);
    expect(cfg.corsOrigins).toEqual(['http://a.test', 'http://b.test']);
    expect(cfg.bodyLimit).toBe('16kb');
    expect(cfg.rateLimitWindowMs).toBe(1000);
    expect(cfg.rateLimitMax).toBe(3);
    expect(cfg.submissionsPath).toBe(path.resolve('data/x.jsonl'));
    expect(cfg.trustProxy).toBe(1);
    expect(cfg.smtp).toEqual({
      host: 'smtp.test',
      port: 2525,
      secure: true,
      user: 'user',
      pass: 'secret',
      from: 'from@test',
      to: 'to@test',
    });
  });

  test('falls back on invalid numbers and incomplete origin lists', () => {
    const cfg = loadConfig({
      PORT: 'nope',
      RATE_LIMIT_MAX: '0',
      RATE_LIMIT_WINDOW_MS: '-5',
      CORS_ORIGINS: ', ,',
      TRUST_PROXY: 'false',
      SMTP_PORT: '465',
      SMTP_SECURE: 'false',
    });
    expect(cfg.port).toBe(3000);
    expect(cfg.rateLimitMax).toBe(10);
    expect(cfg.rateLimitWindowMs).toBe(15 * 60 * 1000);
    expect(cfg.corsOrigins).toEqual([]);
    expect(cfg.trustProxy).toBe(false);
    expect(cfg.smtp.port).toBe(465);
    expect(cfg.smtp.secure).toBe(false);
  });

  test('treats port 465 as implicit TLS when SMTP_SECURE is unset', () => {
    expect(loadConfig({ SMTP_PORT: '465' }).smtp.secure).toBe(true);
    expect(loadConfig({ TRUST_PROXY: 'true' }).trustProxy).toBe(1);
  });
});
