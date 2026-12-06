jest.mock('nodemailer', () => {
  const sendMail = jest.fn().mockResolvedValue({ messageId: 'm1' });
  return {
    createTransport: jest.fn(() => ({ sendMail })),
  };
});

const nodemailer = require('nodemailer');
const { createMailer, isSmtpConfigured } = require('../src/mailer');

const base = {
  host: '',
  port: 587,
  secure: false,
  user: '',
  pass: '',
  from: '',
  to: '',
};

describe('mailer', () => {
  test('stays disabled until host, from and to are set', async () => {
    expect(isSmtpConfigured(base)).toBe(false);
    expect(isSmtpConfigured({ ...base, host: 'smtp.test', from: 'a@b.co' })).toBe(false);

    const mailer = createMailer({ ...base, host: 'smtp.test' });
    expect(mailer.enabled).toBe(false);
    await mailer.send({ name: 'Анна' });
    expect(nodemailer.createTransport).not.toHaveBeenCalled();
  });

  test('sends a text notification when SMTP is configured', async () => {
    const mailer = createMailer({
      ...base,
      host: 'smtp.test',
      port: 587,
      user: 'user',
      pass: 'secret',
      from: 'from@test',
      to: 'to@test',
    });
    expect(mailer.enabled).toBe(true);

    await mailer.send({
      id: '11111111-1111-1111-1111-111111111111',
      name: 'Анна',
      contact: 'anna@nordstudio.test',
      plan: 'start',
      message: 'Привет',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({
      host: 'smtp.test',
      port: 587,
      secure: false,
      auth: { user: 'user', pass: 'secret' },
    }));

    const transport = nodemailer.createTransport.mock.results[0].value;
    expect(transport.sendMail).toHaveBeenCalledTimes(1);
    const payload = transport.sendMail.mock.calls[0][0];
    expect(payload.from).toBe('from@test');
    expect(payload.to).toBe('to@test');
    expect(payload.subject).toContain('Анна');
    expect(payload.text).toContain('anna@nordstudio.test');
    expect(payload.text).toContain('Привет');
    expect(payload.text).toContain('start');
  });

  test('removes line breaks from the subject', async () => {
    const mailer = createMailer({
      ...base,
      host: 'smtp.test',
      from: 'from@test',
      to: 'to@test',
    });
    await mailer.send({
      id: '22222222-2222-2222-2222-222222222222',
      name: 'Анна\r\nBcc: evil@example.com',
      contact: 'anna@nordstudio.test',
      plan: null,
      message: '',
      createdAt: '2026-01-01T00:00:00.000Z',
    });
    const transport = nodemailer.createTransport.mock.results.at(-1).value;
    const payload = transport.sendMail.mock.calls.at(-1)[0];
    expect(payload.subject).toBe('Nord Studio: новая заявка от Анна Bcc: evil@example.com');
    expect(payload.subject).not.toMatch(/[\r\n]/);
  });
});
