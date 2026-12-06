const PLANS = new Set(['start', 'studio', 'partner']);

const MESSAGES = {
  name: 'Имя должно содержать от 2 до 80 символов',
  contact: 'Укажите корректный email или номер телефона',
  plan: 'Выберите тариф из списка',
  message: 'Сообщение должно быть строкой не длиннее 2000 символов',
  consent: 'Необходимо согласие на обработку персональных данных',
  body: 'Ожидается JSON-объект',
};

function charLength(value) {
  return Array.from(value).length;
}

function isEmail(value) {
  if (charLength(value) > 254 || value.includes('..')) return false;
  const at = value.indexOf('@');
  if (at <= 0 || at !== value.lastIndexOf('@')) return false;
  const local = value.slice(0, at);
  if (local.startsWith('.') || local.endsWith('.')) return false;
  return /^[A-Za-z0-9._%+-]+@(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,}$/.test(value);
}

/**
 * Телефон: убрать пробелы, скобки и дефисы. Дальше номер верен, если это
 * ровно 10 цифр с 9, ровно 11 цифр с 7 или 8, либо «+» и 8–15 цифр.
 */
function isPhone(value) {
  const normalized = value.replace(/[ ()-]/g, '');
  if (/^\+\d{8,15}$/.test(normalized)) return true;
  if (/^9\d{9}$/.test(normalized)) return true;
  if (/^[78]\d{10}$/.test(normalized)) return true;
  return false;
}

function isEmailOrPhone(value) {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.includes('@')) return isEmail(trimmed);
  return isPhone(trimmed);
}

function validateContact(body) {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, errors: { body: MESSAGES.body } };
  }

  const errors = {};

  if (typeof body.name !== 'string' || charLength(body.name.trim()) < 2 || charLength(body.name.trim()) > 80) {
    errors.name = MESSAGES.name;
  }

  if (typeof body.contact !== 'string' || !isEmailOrPhone(body.contact)) {
    errors.contact = MESSAGES.contact;
  }

  if (body.plan !== undefined && body.plan !== null) {
    if (typeof body.plan !== 'string') {
      errors.plan = MESSAGES.plan;
    } else {
      const plan = body.plan.trim();
      if (plan !== '' && !PLANS.has(plan)) errors.plan = MESSAGES.plan;
    }
  }

  if (body.message !== undefined && body.message !== null) {
    if (typeof body.message !== 'string' || charLength(body.message.trim()) > 2000) {
      errors.message = MESSAGES.message;
    }
  }

  if (body.consent !== true) {
    errors.consent = MESSAGES.consent;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  const plan = typeof body.plan === 'string' && body.plan.trim() ? body.plan.trim() : null;
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  return {
    ok: true,
    value: {
      name: body.name.trim(),
      contact: body.contact.trim(),
      plan,
      message,
      consent: true,
    },
  };
}

module.exports = {
  PLANS,
  MESSAGES,
  validateContact,
  isEmail,
  isPhone,
};
