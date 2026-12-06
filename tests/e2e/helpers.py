# -*- coding: utf-8 -*-
"""Общие хелперы и согласованные правила телефона/тарифов для e2e."""
from __future__ import annotations

import json
import re
import urllib.error
import urllib.request
from typing import Any

import pytest

PLANS = ("start", "studio", "partner")
LEGACY_PLAN_SLUGS = ("business", "pro")
ENGLISH_PLAN_SLUGS = PLANS + LEGACY_PLAN_SLUGS

# Разделители по согласованному правилу (как в API): пробел, скобки, дефис.
SEPARATORS_RE = re.compile(r"[ ()-]")

BUG2 = pytest.mark.xfail(
    strict=False,
    reason=(
        "bug #2: клиентская проверка телефона (js/main.js) не совпадает "
        "с согласованными правилами: 10 цифр с 9, 11 с 7/8, либо + и 8–15 цифр"
    ),
)
BUG3 = pytest.mark.xfail(
    strict=False,
    reason=(
        "bug #3: в демо-режиме быстрый двойной сабмит сбрасывает форму "
        "и показывает ошибки пустых полей поверх «Заявка принята»"
    ),
)
BUG4 = pytest.mark.xfail(
    strict=False,
    reason=(
        "bug #4: логотип в шапке/футере и текстовые ссылки "
        "(#privacy, mailto) ниже рекомендуемых 44 px"
    ),
)
BUG5 = pytest.mark.xfail(
    strict=False,
    reason="bug #5: og:image и twitter:image заданы относительным путём og-image.svg, нужен абсолютный URL",
)


def normalize_phone(value: str) -> str:
    return SEPARATORS_RE.sub("", value)


def agreed_is_phone(value: str) -> bool:
    """Телефон верен по правилам, согласованным с тимлидом."""
    normalized = normalize_phone(value)
    if re.fullmatch(r"\+\d{8,15}", normalized):
        return True
    if re.fullmatch(r"9\d{9}", normalized):
        return True
    if re.fullmatch(r"[78]\d{10}", normalized):
        return True
    return False


# (значение, ожидаемая валидность по согласованным правилам, id, xfail-на-фронте)
PHONE_CASES: list[tuple[str, bool, str, bool]] = [
    # позитивные
    ("9123456789", True, "10-digits-from-9", False),
    ("9 123 456 789", True, "10-digits-from-9-spaces", False),
    ("(912) 345-67-89", True, "10-digits-from-9-separators", False),
    ("79123456789", True, "11-digits-from-7", False),
    ("89123456789", True, "11-digits-from-8", False),
    ("8 (912) 345-67-89", True, "11-digits-from-8-separators", False),
    ("+79123456789", True, "plus-11-ru", False),
    ("+7 (912) 345-67-89", True, "plus-11-ru-separators", False),
    ("+12345678", True, "plus-8-digits-min", True),  # фронт требует ≥10 цифр
    ("+123456789", True, "plus-9-digits", True),
    ("+1234567890", True, "plus-10-digits", False),
    ("+123456789012345", True, "plus-15-digits-max", False),
    ("+44 7911 123456", True, "plus-12-intl-spaces", False),
    # негативные
    ("8123456789", False, "10-digits-from-8", True),  # фронт принимает любые 10–15
    ("7123456789", False, "10-digits-from-7", True),
    ("1123456789", False, "10-digits-from-1", True),
    ("912345678", False, "9-digits-from-9", False),
    ("91234567890", False, "11-digits-from-9", True),
    ("59123456789", False, "11-digits-from-5", True),
    ("12345678901", False, "11-digits-from-1", True),
    ("123456789012", False, "12-digits-no-plus", True),
    ("+1234567", False, "plus-7-digits-short", False),
    ("+1234567890123456", False, "plus-16-digits-long", False),
    ("447911123456", False, "12-digits-intl-no-plus", True),
    ("", False, "empty", False),
    ("abc", False, "letters", False),
    ("+", False, "plus-only", False),
]


def phone_params(for_frontend: bool):
    """Параметры pytest для фронта (с xfail по bug #2) или для API (без)."""
    params = []
    for value, valid, case_id, diverges in PHONE_CASES:
        # marks оставляем пустыми: расхождение фронта (bug #2) исправлено в feat/landing (fb54a65).
        params.append(pytest.param(value, valid, id=case_id))
    return params


def slug_in_text(text: str) -> list[str]:
    found = []
    lower = text.lower()
    for slug in ENGLISH_PLAN_SLUGS:
        if re.search(rf"\b{re.escape(slug)}\b", lower):
            found.append(slug)
    return found


def fill_form(
    page,
    *,
    name: str = "Анна",
    contact: str = "anna@example.com",
    plan: str = "start",
    message: str = "Нормальное сообщение о задаче",
    consent: bool = True,
) -> None:
    page.locator("#name").fill(name)
    page.locator("#contact-field").fill(contact)
    if plan:
        page.locator("#plan").select_option(plan)
    else:
        page.locator("#plan").select_option("")
    page.locator("#message").fill(message)
    page.locator("#consent").set_checked(consent)


def field_errors(page) -> dict[str, str]:
    errors = {}
    for name in ("name", "contact", "plan", "message", "consent"):
        text = page.locator(f"#{name}-error").inner_text().strip()
        if text:
            errors[name] = text
    return errors


def status_text(page) -> str:
    return page.locator("#form-status").inner_text().strip()


def open_menu_if_burger(page) -> None:
    burger = page.locator(".burger")
    if burger.is_visible() and burger.get_attribute("aria-expanded") != "true":
        burger.click()
        page.wait_for_timeout(300)


def default_api_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "name": "Анна",
        "contact": "anna@example.com",
        "plan": "start",
        "message": "Нормальное сообщение о задаче",
        "consent": True,
    }
    payload.update(overrides)
    return payload


def post_contact(api_url: str, payload: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    url = api_url.rstrip("/") + "/api/contact"
    data = json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        url,
        data=data,
        headers={"Content-Type": "application/json", "Accept": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=5) as response:
            body = response.read().decode("utf-8")
            return response.status, json.loads(body) if body else {}
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8")
        try:
            parsed = json.loads(body) if body else {}
        except json.JSONDecodeError:
            parsed = {"raw": body}
        return exc.code, parsed


def phone_params_form_api():
    """Те же кейсы телефона через форму + API (без xfail: bug #2 закрыт)."""
    return phone_params(for_frontend=False)
