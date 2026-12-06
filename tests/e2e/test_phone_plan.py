# -*- coding: utf-8 -*-
"""Параметризованные проверки телефона и тарифов на фронте и в API."""
from __future__ import annotations

import json

import pytest
from playwright.sync_api import expect

from helpers import (
    PLANS,
    default_api_payload,
    field_errors,
    fill_form,
    phone_params,
    phone_params_form_api,
    post_contact,
    slug_in_text,
    status_text,
)


@pytest.mark.parametrize("contact,valid", phone_params(for_frontend=True))
def test_frontend_phone_agreed_rules(page, contact, valid):
    fill_form(page, contact=contact)
    page.locator("#submit-btn").click()
    if valid:
        expect(page.locator("#form-status")).to_contain_text("Заявка принята")
        assert "contact" not in field_errors(page)
    else:
        errors = field_errors(page)
        assert "contact" in errors, (errors, status_text(page))
        assert "Заявка принята" not in status_text(page)


@pytest.mark.api
@pytest.mark.parametrize("contact,valid", phone_params(for_frontend=False))
def test_api_phone_agreed_rules(api_url, contact, valid):
    status, body = post_contact(api_url, default_api_payload(contact=contact))
    if valid:
        assert status == 200, (status, body)
        assert body.get("ok") is True, body
    else:
        assert status == 400, (status, body)
        assert body.get("ok") is False
        errors = body.get("errors") or {}
        assert "contact" in errors, body


@pytest.mark.api
@pytest.mark.parametrize("plan", PLANS)
def test_api_http_accepts_plan(api_url, plan):
    status, body = post_contact(api_url, default_api_payload(plan=plan, contact=f"{plan}@example.com"))
    assert status == 200, (status, body)
    assert body.get("ok") is True, body
    blob = json.dumps(body, ensure_ascii=False)
    # Успех не обязан содержать слаг, но ошибка точно не должна.
    if not body.get("ok"):
        assert slug_in_text(blob) == [], blob


@pytest.mark.api
@pytest.mark.parametrize("contact,valid", phone_params_form_api())
def test_api_form_phone_agreed_rules(api_page, contact, valid):
    """Те же правила через UI: фронт может отсечь номер раньше сервера (bug #2)."""
    fill_form(api_page, contact=contact)
    api_page.locator("#submit-btn").click()
    if valid:
        # Если фронт ещё не принимает валидный номер — сработает xfail bug #2.
        # Если пропускает, сервер должен принять.
        contact_error = field_errors(api_page).get("contact", "")
        if contact_error and "Заявка отправлена" not in status_text(api_page):
            pytest.fail(f"валидный номер отклонён до/на сервере: {contact_error} / {status_text(api_page)}")
        expect(api_page.locator("#form-status")).to_contain_text("Заявка отправлена", timeout=5000)
    else:
        # Либо фронт сразу показывает ошибку, либо сервер отвечает 400 под полем.
        api_page.wait_for_timeout(400)
        errors = field_errors(api_page)
        assert "contact" in errors, (errors, status_text(api_page))
        assert "Заявка отправлена" not in status_text(api_page)
