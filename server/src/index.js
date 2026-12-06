const { loadConfig } = require('./config');
const { createApp } = require('./app');
const { isSmtpConfigured } = require('./mailer');

function main() {
  const config = loadConfig();
  const app = createApp(config);

  if (config.smtp.host && !isSmtpConfigured(config.smtp)) {
    console.warn(JSON.stringify({
      level: 'warn',
      event: 'smtp_incomplete',
      message: 'SMTP_HOST задан, но для писем нужны также SMTP_FROM и SMTP_TO. Уведомления отключены.',
    }));
  }

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(JSON.stringify({
      level: 'info',
      event: 'server_listen',
      port: config.port,
      submissionsPath: config.submissionsPath,
      smtp: isSmtpConfigured(config.smtp) ? 'on' : 'off',
    }));
  });

  function shutdown(signal) {
    console.log(JSON.stringify({ level: 'info', event: 'server_shutdown', signal }));
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  return server;
}

if (require.main === module) {
  main();
}

module.exports = { main };
