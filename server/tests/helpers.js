const fs = require('fs');
const os = require('os');
const path = require('path');

const tempDirs = [];

function tempSubmissionsPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nord-contact-'));
  tempDirs.push(dir);
  return path.join(dir, 'submissions.jsonl');
}

function cleanupTemps() {
  while (tempDirs.length) {
    fs.rmSync(tempDirs.pop(), { recursive: true, force: true });
  }
}

function validBody(overrides = {}) {
  return {
    name: 'Анна Иванова',
    contact: 'anna@nordstudio.test',
    plan: 'business',
    message: 'Нужен сайт',
    consent: true,
    ...overrides,
  };
}

function testConfig(overrides = {}) {
  const { smtp, submissionsPath, ...rest } = overrides;
  return {
    port: 0,
    corsOrigins: ['http://localhost:5173'],
    bodyLimit: '32kb',
    rateLimitWindowMs: 60_000,
    rateLimitMax: 100,
    submissionsPath: submissionsPath || tempSubmissionsPath(),
    trustProxy: false,
    smtp: smtp || {
      host: '',
      port: 587,
      secure: false,
      user: '',
      pass: '',
      from: '',
      to: '',
    },
    ...rest,
  };
}

function readSubmissions(filePath) {
  const text = fs.readFileSync(filePath, 'utf8');
  return text
    .split('\n')
    .filter((line) => line.length > 0)
    .map((line) => JSON.parse(line));
}

module.exports = {
  tempSubmissionsPath,
  cleanupTemps,
  validBody,
  testConfig,
  readSubmissions,
};
