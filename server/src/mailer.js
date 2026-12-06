const nodemailer = require('nodemailer');

function isSmtpConfigured(smtp) {
  if (!smtp) return false;
  const host = typeof smtp.host === 'string' ? smtp.host.trim() : '';
  const from = typeof smtp.from === 'string' ? smtp.from.trim() : '';
  const to = typeof smtp.to === 'string' ? smtp.to.trim() : '';
  return Boolean(host && from && to);
}

function createMailer(smtp) {
  if (!isSmtpConfigured(smtp)) {
    return {
      enabled: false,
      async send() {},
    };
  }

  const transporter = nodemailer.createTransport({
    host: smtp.host.trim(),
    port: smtp.port,
    secure: Boolean(smtp.secure),
    auth: smtp.user
      ? {
          user: smtp.user,
          pass: smtp.pass || '',
        }
      : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
  });

  return {
    enabled: true,
    async send(submission) {
      const plan = submission.plan || '—';
      const message = submission.message ? submission.message : '—';
      const safeName = String(submission.name).replace(/[\r\n]+/g, ' ');
      await transporter.sendMail({
        from: smtp.from.trim(),
        to: smtp.to.trim(),
        subject: `Nord Studio: новая заявка от ${safeName}`,
        text: [
          `Имя: ${submission.name}`,
          `Контакт: ${submission.contact}`,
          `Тариф: ${plan}`,
          'Сообщение:',
          message,
          '',
          `ID: ${submission.id}`,
          `Время: ${submission.createdAt}`,
        ].join('\n'),
      });
    },
  };
}

module.exports = {
  isSmtpConfigured,
  createMailer,
};
