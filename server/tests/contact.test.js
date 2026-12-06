const fs = require('fs');
const request = require('supertest');
const { createApp } = require('../src/app');
const { testConfig, validBody, readSubmissions } = require('./helpers');

const NAME = 'Имя должно содержать от 2 до 80 символов';
const CONTACT = 'Укажите корректный email или номер телефона';
const PLAN = 'Выберите тариф из списка';
const MESSAGE = 'Сообщение должно быть строкой не длиннее 2000 символов';
const CONSENT = 'Необходимо согласие на обработку персональных данных';

function appWith(overrides) {
  const config = testConfig(overrides);
  return { app: createApp(config), config };
}

describe('POST /api/contact', () => {
  test('stores a valid email submission and returns 200', async () => {
    const { app, config } = appWith();
    const res = await request(app).post('/api/contact').send(validBody());

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toEqual({ ok: true });

    const [saved] = readSubmissions(config.submissionsPath);
    expect(saved).toMatchObject({
      name: 'Анна Иванова',
      contact: 'anna@nordstudio.test',
      plan: 'studio',
      message: 'Нужен сайт',
      consent: true,
    });
    expect(saved.id).toMatch(/^[0-9a-f-]{36}$/i);
    expect(saved.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(typeof saved.ip).toBe('string');
    expect(Object.keys(saved).sort()).toEqual(
      ['consent', 'contact', 'createdAt', 'id', 'ip', 'message', 'name', 'plan'],
    );

    const logged = console.log.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('contact_submission');
    expect(logged).toContain(saved.id);
  });

  test('trims name, contact and message and keeps a newline inside one JSON line', async () => {
    const { app, config } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({
      name: '  Анна  ',
      contact: '  anna@nordstudio.test  ',
      message: '  строка 1\nстрока "2"  ',
    }));

    expect(res.status).toBe(200);
    const raw = fs.readFileSync(config.submissionsPath, 'utf8');
    expect(raw.trim().split('\n')).toHaveLength(1);
    const [saved] = readSubmissions(config.submissionsPath);
    expect(saved.name).toBe('Анна');
    expect(saved.contact).toBe('anna@nordstudio.test');
    expect(saved.message).toBe('строка 1\nстрока "2"');
  });

  test.each([
    'hello@nordstudio.ru',
    'user.name+tag@example.com',
    'a@b.co',
    'USER@Example.COM',
  ])('accepts email %s', async (contact) => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ contact }));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  test.each([
    '9991234567',
    '8 (999) 123-45-67',
    '+7 999 123-45-67',
    '+12345678',
    '+79991234567',
    '+7 (999) 123-45-67',
    '+7-999-123-45-67',
    '89991234567',
    '8-999-123-45-67',
    '79991234567',
    '+1 202 555 0147',
    '+12025550147',
    '+44 20 7946 0958',
    '+0123456789',
  ])('accepts phone %s', async (contact) => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ contact }));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  test.each([
    'not-an-email',
    'a@b',
    '@example.com',
    'user@',
    'user@.com',
    'user@example',
    'user @example.com',
    'user@example.c',
    'user@@example.com',
    'user..name@example.com',
    '12345',
    '123456789',
    '1234567890',
    '999123456',
    '+123',
    '+1234567',
    '+1234567890123456',
    'abcdefghij',
    '++79991234567',
    '+7 999',
    '8 999',
    '+7 (999) 123-45-67a',
    '+1.202.555.0147',
    '899912345678',
    '   ',
    '',
  ])('rejects contact %j', async (contact) => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ contact }));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, errors: { contact: CONTACT } });
  });

  test.each([null, 79991234567, ['anna@nordstudio.test'], { email: 'a@b.co' }])(
    'rejects non-string contact %j',
    async (contact) => {
      const { app } = appWith();
      const res = await request(app).post('/api/contact').send(validBody({ contact }));
      expect(res.status).toBe(400);
      expect(res.body.errors.contact).toBe(CONTACT);
    },
  );

  test('rejects a missing contact', async () => {
    const { app } = appWith();
    const body = validBody();
    delete body.contact;
    const res = await request(app).post('/api/contact').send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, errors: { contact: CONTACT } });
  });

  test.each([
    ['Ан', 'Ан'],
    ['я'.repeat(80), 'я'.repeat(80)],
    ['  Анна  ', 'Анна'],
    [`${' '.repeat(3)}${'я'.repeat(80)} `, 'я'.repeat(80)],
  ])('accepts name %j', async (name, stored) => {
    const { app, config } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ name }));
    expect(res.status).toBe(200);
    expect(readSubmissions(config.submissionsPath)[0].name).toBe(stored);
  });

  test.each(['А', 'я', 'я'.repeat(81), '   ', '', '  я  '])('rejects name %j', async (name) => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ name }));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, errors: { name: NAME } });
  });

  test.each([null, 12, ['Анна'], { name: 'Анна' }])('rejects non-string name %j', async (name) => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ name }));
    expect(res.body.errors.name).toBe(NAME);
    expect(res.status).toBe(400);
  });

  test('rejects a missing name', async () => {
    const { app } = appWith();
    const body = validBody();
    delete body.name;
    const res = await request(app).post('/api/contact').send(body);
    expect(res.status).toBe(400);
    expect(res.body.errors.name).toBe(NAME);
  });

  test.each(['start', 'studio', 'partner'])('accepts plan %s', async (plan) => {
    const { app, config } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ plan }));
    expect(res.status).toBe(200);
    expect(readSubmissions(config.submissionsPath)[0].plan).toBe(plan);
  });

  test('accepts a missing plan', async () => {
    const { app, config } = appWith();
    const body = validBody();
    delete body.plan;
    const res = await request(app).post('/api/contact').send(body);
    expect(res.status).toBe(200);
    expect(readSubmissions(config.submissionsPath)[0].plan).toBeNull();
  });

  test.each(['', '   ', null])('treats empty plan %j as absent', async (plan) => {
    const { app, config } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ plan }));
    expect(res.status).toBe(200);
    expect(readSubmissions(config.submissionsPath)[0].plan).toBeNull();
  });

  test('trims a valid plan', async () => {
    const { app, config } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ plan: '  start  ' }));
    expect(res.status).toBe(200);
    expect(readSubmissions(config.submissionsPath)[0].plan).toBe('start');
  });

  test.each(['business', 'pro', 'enterprise', 'START', 'pro extra', 1, ['start'], true])(
    'rejects plan %j',
    async (plan) => {
      const { app } = appWith();
      const res = await request(app).post('/api/contact').send(validBody({ plan }));
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ ok: false, errors: { plan: PLAN } });
    },
  );

  test('accepts a missing message', async () => {
    const { app, config } = appWith();
    const body = validBody();
    delete body.message;
    const res = await request(app).post('/api/contact').send(body);
    expect(res.status).toBe(200);
    expect(readSubmissions(config.submissionsPath)[0].message).toBe('');
  });

  test.each(['', '   ', null, 'Коротко', 'я'.repeat(2000)])(
    'accepts message length case %j',
    async (message) => {
      const { app } = appWith();
      const res = await request(app).post('/api/contact').send(validBody({ message }));
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    },
  );

  test('stores a 2000-character message and rejects 2001', async () => {
    const okApp = appWith();
    const ok = await request(okApp.app)
      .post('/api/contact')
      .send(validBody({ message: `  ${'я'.repeat(2000)}  ` }));
    expect(ok.status).toBe(200);
    expect(readSubmissions(okApp.config.submissionsPath)[0].message).toBe('я'.repeat(2000));

    const { app } = appWith();
    const bad = await request(app)
      .post('/api/contact')
      .send(validBody({ message: 'я'.repeat(2001) }));
    expect(bad.status).toBe(400);
    expect(bad.body).toEqual({ ok: false, errors: { message: MESSAGE } });
  });

  test.each([1, ['текст'], { text: 'привет' }, false])('rejects non-string message %j', async (message) => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ message }));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, errors: { message: MESSAGE } });
  });

  test.each([false, 'true', 1, 0, null, 'yes', 2])('rejects consent %j', async (consent) => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send(validBody({ consent }));
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, errors: { consent: CONSENT } });
  });

  test('rejects a missing consent', async () => {
    const { app } = appWith();
    const body = validBody();
    delete body.consent;
    const res = await request(app).post('/api/contact').send(body);
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ ok: false, errors: { consent: CONSENT } });
  });

  test('returns every invalid field at once and ignores unknown fields', async () => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send({
      name: 'А',
      contact: 'нет',
      plan: 'vip',
      message: 'я'.repeat(2001),
      consent: false,
      website: 'https://spam.example',
    });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      ok: false,
      errors: {
        name: NAME,
        contact: CONTACT,
        plan: PLAN,
        message: MESSAGE,
        consent: CONSENT,
      },
    });
  });

  test('empty object reports required fields and not optional ones', async () => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact').send({});
    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      ok: false,
      errors: {
        name: NAME,
        contact: CONTACT,
        consent: CONSENT,
      },
    });
  });

  test('does not create a submissions file when validation fails', async () => {
    const { app, config } = appWith();
    const res = await request(app).post('/api/contact').send({});
    expect(res.status).toBe(400);
    expect(fs.existsSync(config.submissionsPath)).toBe(false);
  });

  test('request without a body reports field errors as JSON', async () => {
    const { app } = appWith();
    const res = await request(app).post('/api/contact');
    expect(res.status).toBe(400);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.text).not.toMatch(/<html/i);
    expect(res.body.ok).toBe(false);
    expect(res.body.errors.name).toBe(NAME);
    expect(res.body.errors.contact).toBe(CONTACT);
    expect(res.body.errors.consent).toBe(CONSENT);
  });

  test('does not call mail when SMTP is not configured', async () => {
    const send = jest.fn();
    const config = testConfig();
    const app = createApp(config, { mailer: { enabled: false, send } });
    const res = await request(app).post('/api/contact').send(validBody());
    expect(res.status).toBe(200);
    expect(send).not.toHaveBeenCalled();
  });

  test('still returns 200 when notification throws', async () => {
    const send = jest.fn().mockRejectedValue(new Error('smtp down'));
    const config = testConfig();
    const app = createApp(config, { mailer: { enabled: true, send } });
    const res = await request(app).post('/api/contact').send(validBody());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(send).toHaveBeenCalledTimes(1);
    expect(readSubmissions(config.submissionsPath)).toHaveLength(1);
    const logged = console.error.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('contact_email_failed');
    expect(logged).toContain('smtp down');
  });

  test('returns 200 when the configured SMTP port refuses the connection', async () => {
    const config = testConfig({
      smtp: {
        host: '127.0.0.1',
        port: 1,
        secure: false,
        user: '',
        pass: '',
        from: 'noreply@nordstudio.test',
        to: 'owner@nordstudio.test',
      },
    });
    const app = createApp(config);
    const res = await request(app).post('/api/contact').send(validBody());
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    expect(readSubmissions(config.submissionsPath)).toHaveLength(1);
    const logged = console.error.mock.calls.map((call) => String(call[0])).join('\n');
    expect(logged).toContain('contact_email_failed');
  });

  test('returns 500 JSON when persistence fails and does not send mail', async () => {
    const send = jest.fn();
    const config = testConfig();
    const app = createApp(config, {
      store: {
        append: async () => {
          throw new Error('disk full');
        },
      },
      mailer: { enabled: true, send },
    });
    const res = await request(app).post('/api/contact').send(validBody());
    expect(res.status).toBe(500);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body).toEqual({
      ok: false,
      errors: { server: 'Не удалось сохранить заявку' },
    });
    expect(send).not.toHaveBeenCalled();
  });

  test('appends two submissions as separate lines', async () => {
    const { app, config } = appWith();
    const first = await request(app).post('/api/contact').send(validBody({ name: 'Анна' }));
    const second = await request(app).post('/api/contact').send(validBody({
      name: 'Борис',
      contact: '+79991234567',
      plan: 'partner',
    }));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const rows = readSubmissions(config.submissionsPath);
    expect(rows.map((row) => row.name)).toEqual(['Анна', 'Борис']);
    expect(rows[1].contact).toBe('+79991234567');
    expect(rows[1].plan).toBe('partner');
  });
});
