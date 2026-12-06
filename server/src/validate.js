const PLANS = new Set(['start', 'business', 'pro']);

const MESSAGES = {
  name: 'Имя должно содержать от 2 до 80 символов',
  contact: 'Укажите корректный email или номер телефона',
  plan: 'Укажите тариф: start, business или pro',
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
 * Телефон: российский (8XXXXXXXXXX, 7XXXXXXXXXX, +7XXXXXXXXXX, с пробелами,
 * скобками и дефисами) или международный в виде + и 8–15 цифр.
 */
function isPhone(value) {
  if (charLength(value) < 8 || charLength(value) > 40) return false;
  if (!/^\+?[0-9\s().-]+$/.test(value)) return false;
  const digits = value.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return false;
  if (!value.startsWith('+')) {
    return digits.length === 11 && (digits[0] === '7' || digits[0] === '8');
  }
  return digits[0] !== '0';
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
