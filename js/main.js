import { API_URL } from "./config.js";

const FIELD_NAMES = ["name", "contact", "plan", "message", "consent"];
const PLAN_SLUGS = ["start", "studio", "partner"];
const PLAN_LABELS = {
  start: "Старт",
  studio: "Студия",
  partner: "Партнёр",
};

const NAV_BREAKPOINT = "(max-width: 1140px)";

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function initNav() {
  const burger = document.querySelector(".burger");
  const nav = document.getElementById("site-nav");
  if (!burger || !nav) return;

  const mql = window.matchMedia(NAV_BREAKPOINT);

  function setMenu(open) {
    const mobile = mql.matches;
    const shouldOpen = mobile && open;
    nav.classList.toggle("is-open", shouldOpen);
    burger.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
    burger.setAttribute("aria-label", shouldOpen ? "Закрыть меню" : "Открыть меню");
    document.body.classList.toggle("menu-open", shouldOpen);

    if (mobile && !shouldOpen) {
      if (nav.contains(document.activeElement)) burger.focus();
      nav.setAttribute("inert", "");
    } else {
      nav.removeAttribute("inert");
    }
  }

  burger.addEventListener("click", () => {
    const willOpen = burger.getAttribute("aria-expanded") !== "true";
    setMenu(willOpen);
    if (willOpen) {
      const first = nav.querySelector("a");
      if (first) first.focus();
    }
  });

  nav.addEventListener("click", (event) => {
    const link = event.target.closest("a");
    if (!link || !mql.matches) return;
    const href = link.getAttribute("href") || "";
    const target = href.startsWith("#") ? document.querySelector(href) : null;
    const heading = target ? target.querySelector("h1, h2") || target : null;
    if (heading) {
      if (!heading.hasAttribute("tabindex")) heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
    setMenu(false);
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const dialog = document.getElementById("case-dialog");
    if (dialog && dialog.open) return;
    if (burger.getAttribute("aria-expanded") !== "true") return;
    setMenu(false);
    burger.focus();
  });

  document.addEventListener("click", (event) => {
    if (burger.getAttribute("aria-expanded") !== "true") return;
    if (nav.contains(event.target) || burger.contains(event.target)) return;
    setMenu(false);
  });

  mql.addEventListener("change", () => {
    setMenu(false);
  });

  setMenu(false);
}

function initReveal() {
  if (prefersReducedMotion()) return;
  if (!("IntersectionObserver" in window)) return;

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      });
    },
    { threshold: 0.14, rootMargin: "0px 0px -8% 0px" }
  );

  document.querySelectorAll(".reveal").forEach((el) => {
    const rect = el.getBoundingClientRect();
    const inView = rect.top < window.innerHeight * 0.92 && rect.bottom > 0;
    if (inView) {
      el.classList.add("is-in");
      return;
    }
    el.classList.add("reveal-wait");
    io.observe(el);
  });
}

function initCases() {
  const dialog = document.getElementById("case-dialog");
  const titleEl = document.getElementById("case-dialog-title");
  const bodyEl = document.getElementById("case-dialog-body");
  const closeBtn = document.getElementById("case-dialog-close");
  if (!dialog || !titleEl || !bodyEl || !closeBtn) return;

  let lastFocus = null;
  let restoreFocus = true;

  function openFrom(button) {
    const card = button.closest(".case-card");
    if (!card) return;
    const heading = card.querySelector(".case-card__title");
    const detail = card.querySelector(".case-detail");
    if (!heading || !detail) return;

    titleEl.textContent = heading.textContent.trim();
    const clone = detail.cloneNode(true);
    clone.hidden = false;
    bodyEl.replaceChildren(clone);
    lastFocus = button;
    if (!dialog.open) dialog.showModal();
    closeBtn.focus();
  }

  document.querySelectorAll(".case-card__more").forEach((button) => {
    button.addEventListener("click", () => openFrom(button));
  });

  closeBtn.addEventListener("click", () => {
    dialog.close();
  });

  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });

  bodyEl.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (!link) return;
    restoreFocus = false;
    window.setTimeout(() => {
      if (dialog.open) dialog.close();
    }, 0);
  });

  dialog.addEventListener("close", () => {
    const returnTo = lastFocus;
    lastFocus = null;
    if (restoreFocus && returnTo && typeof returnTo.focus === "function") {
      returnTo.focus();
    }
    restoreFocus = true;
    bodyEl.replaceChildren();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || !dialog.open) return;
    const focusable = dialog.querySelectorAll(
      'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])'
    );
    const list = Array.from(focusable).filter((el) => !el.hidden && el.offsetParent !== null);
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}

function initFaq() {
  document.querySelectorAll(".faq__q").forEach((button) => {
    button.addEventListener("click", () => {
      const panel = document.getElementById(button.getAttribute("aria-controls") || "");
      if (!panel) return;
      const expanded = button.getAttribute("aria-expanded") === "true";
      button.setAttribute("aria-expanded", expanded ? "false" : "true");
      panel.hidden = expanded;
    });
  });
}

function initForm() {
  const form = document.getElementById("contact-form");
  if (!form) return;

  const status = document.getElementById("form-status");
  const submitBtn = document.getElementById("submit-btn");
  const planSelect = document.getElementById("plan");
  const planNote = document.getElementById("plan-note");

  function fieldErrorEl(name) {
    return document.getElementById(`${name}-error`);
  }

  function setFieldError(name, text) {
    const input = form.elements.namedItem(name);
    const error = fieldErrorEl(name);
    if (error) error.textContent = text;
    if (input && "setAttribute" in input) input.setAttribute("aria-invalid", "true");
  }

  function clearFieldError(name) {
    const input = form.elements.namedItem(name);
    const error = fieldErrorEl(name);
    if (error) error.textContent = "";
    if (input && "removeAttribute" in input) input.removeAttribute("aria-invalid");
  }

  function clearErrors() {
    FIELD_NAMES.forEach(clearFieldError);
    if (status) {
      status.textContent = "";
      status.className = "form-status";
    }
  }

  function showStatus(text, kind) {
    if (!status) return;
    status.textContent = text;
    status.className =
      kind === "ok" ? "form-status form-status--ok" : "form-status form-status--err";
  }

  function markPlan(value) {
    document.querySelectorAll(".price").forEach((card) => {
      card.classList.toggle("is-selected", Boolean(value) && card.dataset.plan === value);
    });
  }

  function readPayload() {
    const data = new FormData(form);
    return {
      name: String(data.get("name") || "").trim(),
      contact: String(data.get("contact") || "").trim(),
      plan: String(data.get("plan") || "").trim(),
      message: String(data.get("message") || "").trim(),
      consent: form.elements.namedItem("consent")?.checked === true,
    };
  }

  function validate(payload) {
    const errors = {};
    if (payload.name.length < 2) errors.name = "Укажите имя — хотя бы 2 символа.";
    else if (payload.name.length > 80) errors.name = "Имя слишком длинное.";

    if (!isEmail(payload.contact) && !isPhone(payload.contact)) {
      errors.contact = "Укажите email или телефон.";
    }

    if (!PLAN_SLUGS.includes(payload.plan)) {
      errors.plan = "Выберите тариф.";
    }

    if (payload.message.length < 10) {
      errors.message = "Напишите коротко о задаче — от 10 символов.";
    } else if (payload.message.length > 2000) {
      errors.message = "Сообщение слишком длинное.";
    }

    if (!payload.consent) errors.consent = "Нужно согласие на обработку данных.";
    return errors;
  }

  function applyErrors(errors) {
    let first = null;
    FIELD_NAMES.forEach((name) => {
      if (!errors[name]) return;
      setFieldError(name, errors[name]);
      if (!first) first = form.elements.namedItem(name);
    });
    showStatus("Проверьте поля: в форме есть ошибки.", "err");
    if (first && typeof first.focus === "function") first.focus();
  }

  function applyServerErrors(errors) {
    if (!errors || typeof errors !== "object") {
      showStatus("Сервер отклонил заявку.", "err");
      return;
    }
    let first = null;
    const extra = [];
    Object.keys(errors).forEach((key) => {
      const value = errors[key];
      const text = Array.isArray(value) ? value.map(String).join(" ") : String(value ?? "");
      if (!text.trim()) return;
      if (FIELD_NAMES.includes(key)) {
        setFieldError(key, text);
        if (!first) first = form.elements.namedItem(key);
      } else {
        extra.push(text);
      }
    });
    if (extra.length) showStatus(extra.join(" "), "err");
    else if (first) showStatus("Сервер не принял некоторые поля.", "err");
    else showStatus("Сервер отклонил заявку.", "err");
    if (first && typeof first.focus === "function") first.focus();
  }

  FIELD_NAMES.forEach((name) => {
    const input = form.elements.namedItem(name);
    if (!input || !input.addEventListener) return;
    const eventName = input.type === "checkbox" || input.tagName === "SELECT" ? "change" : "input";
    input.addEventListener(eventName, () => clearFieldError(name));
  });

  planSelect?.addEventListener("change", () => {
    markPlan(planSelect.value);
    if (planNote && PLAN_LABELS[planSelect.value]) {
      planNote.textContent = `В форме выбран тариф «${PLAN_LABELS[planSelect.value]}».`;
    } else if (planNote) {
      planNote.textContent = "";
    }
  });

  document.querySelectorAll(".plan-pick").forEach((button) => {
    button.addEventListener("click", () => {
      const plan = button.getAttribute("data-plan") || "";
      if (!planSelect || !PLAN_SLUGS.includes(plan)) return;
      planSelect.value = plan;
      planSelect.dispatchEvent(new Event("change", { bubbles: true }));
      clearFieldError("plan");
      const behavior = prefersReducedMotion() ? "auto" : "smooth";
      planSelect.focus({ preventScroll: true });
      planSelect.scrollIntoView({ behavior, block: "center" });
    });
  });

  let successLock = false;
  let accepting = false;

  function releaseSubmitButton() {
    if (!submitBtn) return;
    submitBtn.disabled = false;
    submitBtn.textContent = "Отправить заявку";
    submitBtn.removeAttribute("aria-busy");
  }

  function unlockAfterSuccess() {
    if (accepting || !successLock) return;
    successLock = false;
    if (status?.classList.contains("form-status--ok")) {
      status.textContent = "";
      status.className = "form-status";
    }
    releaseSubmitButton();
  }

  form.addEventListener("input", unlockAfterSuccess);
  form.addEventListener("change", unlockAfterSuccess);

  function showAccepted(text) {
    accepting = true;
    showStatus(text, "ok");
    form.reset();
    markPlan("");
    if (planNote) planNote.textContent = "";
    successLock = true;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = "Отправить заявку";
      submitBtn.removeAttribute("aria-busy");
    }
    status?.focus();
    accepting = false;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!submitBtn || submitBtn.disabled || successLock) return;

    submitBtn.disabled = true;

    clearErrors();
    const payload = readPayload();
    const errors = validate(payload);
    if (Object.keys(errors).length) {
      applyErrors(errors);
      releaseSubmitButton();
      return;
    }

    const plan = PLAN_SLUGS.includes(payload.plan) ? payload.plan : "";
    if (!plan) {
      setFieldError("plan", "Выберите тариф.");
      showStatus("Проверьте поля: в форме есть ошибки.", "err");
      releaseSubmitButton();
      return;
    }

    submitBtn.textContent = "Отправляем…";
    submitBtn.setAttribute("aria-busy", "true");

    const base = String(API_URL ?? "").trim().replace(/\/+$/, "");
    if (!base) {
      showAccepted("Заявка принята (демо-режим превью)");
      return;
    }

    try {
      const response = await fetch(`${base}/api/contact`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          name: payload.name,
          contact: payload.contact,
          plan,
          message: payload.message,
          consent: true,
        }),
      });

      const parsed = await readJson(response);
      if (parsed.badJson) {
        showStatus("Сервер вернул непонятный ответ. Попробуйте ещё раз позже.", "err");
        return;
      }

      const data = parsed.data;
      if (response.ok && data && data.ok === true) {
        showAccepted("Заявка отправлена. Мы ответим в рабочий день.");
        return;
      }

      if (data && data.ok === false && data.errors) {
        applyServerErrors(data.errors);
        return;
      }

      showStatus("Не удалось отправить заявку. Попробуйте ещё раз позже.", "err");
    } catch {
      showStatus("Не удалось отправить заявку. Проверьте соединение и попробуйте ещё раз.", "err");
    } finally {
      if (!successLock) releaseSubmitButton();
    }
  });
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

function isPhone(value) {
  const compact = String(value).replace(/[\s()-]/g, "");
  if (/^9\d{9}$/.test(compact)) return true;
  if (/^[78]\d{10}$/.test(compact)) return true;
  return /^\+\d{8,15}$/.test(compact);
}

async function readJson(response) {
  const text = await response.text();
  if (!text.trim()) return { data: null, badJson: false };
  try {
    return { data: JSON.parse(text), badJson: false };
  } catch {
    return { data: null, badJson: true };
  }
}

initNav();
initReveal();
initCases();
initFaq();
initForm();
