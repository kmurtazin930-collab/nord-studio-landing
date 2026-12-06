const request = require('supertest');
const { createApp, errorHandler } = require('../src/app');
const { testConfig, validBody } = require('./helpers');

describe('GET /api/health', () => {
  test('returns ok', async () => {
    const app = createApp(testConfig());
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toEqual({ ok: true });
  });
});

describe('unknown routes', () => {
  test('returns JSON 404', async () => {
    const app = createApp(testConfig());
    const res = await request(app).get('/api/missing');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ ok: false, errors: { path: 'Маршрут не найден' } });
    expect(res.text).not.toMatch(/<html/i);
  });
});

describe('malformed JSON', () => {
  test.each(['{"name":', 'not json', '{', '[', '   '])(
    'returns 400 JSON for %j',
    async (raw) => {
      const app = createApp(testConfig());
      const res = await request(app)
        .post('/api/contact')
        .set('Content-Type', 'application/json')
        .send(raw);
      expect(res.status).toBe(400);
      expect(res.headers['content-type']).toMatch(/application\/json/);
      expect(res.text).not.toMatch(/<html/i);
      expect(res.body).toEqual({ ok: false, errors: { body: 'Некорректный JSON' } });
    },
  );

  test.each(['null', 'true', '"hello"', '42'])('rejects JSON primitive %s', async (raw) => {
    const app = createApp(testConfig());
    const res = await request(app)
      .post('/api/contact')
      .set('Content-Type', 'application/json')
      .send(raw);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, errors: { body: 'Некорректный JSON' } });
  });

  test('rejects a JSON array', async () => {
    const app = createApp(testConfig());
    const res = await request(app)
      .post('/api/contact')
      .set('Content-Type', 'application/json')
      .send('[]');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, errors: { body: 'Ожидается JSON-объект' } });
  });
});

describe('body size', () => {
  test('returns 413 JSON when the body exceeds the limit', async () => {
    const app = createApp(testConfig({ bodyLimit: 80 }));
    const res = await request(app)
      .post('/api/contact')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify(validBody({ message: 'x'.repeat(500) })));
    expect(res.status).toBe(413);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.text).not.toMatch(/<html/i);
    expect(res.body).toEqual({
      ok: false,
      errors: { body: 'Слишком большой размер запроса' },
    });
  });
});

describe('CORS', () => {
  test('reflects an allowed origin on health and contact', async () => {
    const app = createApp(testConfig({
      corsOrigins: ['http://localhost:5173', 'https://nordstudio.example'],
    }));

    const health = await request(app).get('/api/health').set('Origin', 'http://localhost:5173');
    expect(health.status).toBe(200);
    expect(health.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(health.headers.vary).toMatch(/Origin/i);

    const contact = await request(app)
      .post('/api/contact')
      .set('Origin', 'https://nordstudio.example')
      .send(validBody());
    expect(contact.status).toBe(200);
    expect(contact.headers['access-control-allow-origin']).toBe('https://nordstudio.example');
  });

  test('does not allow a foreign origin', async () => {
    const app = createApp(testConfig({ corsOrigins: ['http://localhost:5173'] }));
    const res = await request(app).get('/api/health').set('Origin', 'https://evil.example');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('allows any origin when the list contains *', async () => {
    const app = createApp(testConfig({ corsOrigins: ['*'] }));
    const res = await request(app).get('/api/health').set('Origin', 'https://any.example');
    expect(res.status).toBe(200);
    expect(res.headers['access-control-allow-origin']).toBe('https://any.example');
  });

  test('answers an allowed preflight', async () => {
    const app = createApp(testConfig());
    const res = await request(app)
      .options('/api/contact')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'Content-Type');
    expect(res.status).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-methods']).toMatch(/POST/);
    expect(res.headers['access-control-allow-headers']).toMatch(/Content-Type/i);
  });

  test('preflight from a foreign origin has no allow-origin header', async () => {
    const app = createApp(testConfig());
    const res = await request(app)
      .options('/api/contact')
      .set('Origin', 'https://evil.example')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  test('same-origin request without an Origin header still works', async () => {
    const app = createApp(testConfig({ corsOrigins: [] }));
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});

describe('rate limit', () => {
  test('returns 429 JSON after the limit and does not limit health', async () => {
    let now = 1_000_000;
    const app = createApp(testConfig({
      rateLimitMax: 2,
      rateLimitWindowMs: 60_000,
      now: () => now,
    }));

    const send = () => request(app).post('/api/contact').send(validBody());
    expect((await send()).status).toBe(200);
    expect((await send()).status).toBe(200);

    const limited = await send();
    expect(limited.status).toBe(429);
    expect(limited.headers['content-type']).toMatch(/application\/json/);
    expect(limited.headers['retry-after']).toBeDefined();
    expect(limited.text).not.toMatch(/<html/i);
    expect(limited.body).toEqual({
      ok: false,
      errors: { request: 'Слишком много запросов, попробуйте позже' },
    });

    const health = await request(app).get('/api/health');
    expect(health.status).toBe(200);
    expect(health.body).toEqual({ ok: true });

    now += 60_000;
    expect((await send()).status).toBe(200);
  });

  test('counts invalid submissions toward the limit', async () => {
    const app = createApp(testConfig({ rateLimitMax: 1, rateLimitWindowMs: 60_000 }));
    const first = await request(app).post('/api/contact').send({});
    const second = await request(app).post('/api/contact').send(validBody());
    expect(first.status).toBe(400);
    expect(second.status).toBe(429);
  });

  test('counts malformed JSON toward the limit', async () => {
    const app = createApp(testConfig({ rateLimitMax: 1, rateLimitWindowMs: 60_000 }));
    const first = await request(app)
      .post('/api/contact')
      .set('Content-Type', 'application/json')
      .send('{');
    const second = await request(app).post('/api/contact').send(validBody());
    expect(first.status).toBe(400);
    expect(first.body).toEqual({ ok: false, errors: { body: 'Некорректный JSON' } });
    expect(second.status).toBe(429);
  });

  test('trust proxy separates buckets by X-Forwarded-For', async () => {
    const app = createApp(testConfig({
      trustProxy: true,
      rateLimitMax: 1,
      rateLimitWindowMs: 60_000,
    }));
    const send = (ip) => request(app)
      .post('/api/contact')
      .set('X-Forwarded-For', ip)
      .send(validBody());

    expect((await send('203.0.113.1')).status).toBe(200);
    expect((await send('203.0.113.2')).status).toBe(200);
    expect((await send('203.0.113.1')).status).toBe(429);
  });

  test('without trust proxy a forwarded header does not bypass the limit', async () => {
    const app = createApp(testConfig({
      trustProxy: false,
      rateLimitMax: 1,
      rateLimitWindowMs: 60_000,
    }));
    const send = (ip) => request(app)
      .post('/api/contact')
      .set('X-Forwarded-For', ip)
      .send(validBody());

    expect((await send('203.0.113.1')).status).toBe(200);
    expect((await send('203.0.113.2')).status).toBe(429);
  });
});

describe('error handler', () => {
  test('hides unexpected failures behind JSON 500', () => {
    const res = {
      headersSent: false,
      statusCode: 0,
      body: null,
      status(code) {
        this.statusCode = code;
        return this;
      },
      json(payload) {
        this.body = payload;
        return this;
      },
    };
    errorHandler(new Error('boom'), {}, res, () => {
      throw new Error('next should not run');
    });
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({
      ok: false,
      errors: { server: 'Внутренняя ошибка сервера' },
    });
  });
});
