# -*- coding: utf-8 -*-
"""Форма в демо-режиме: валидация, успех, двойной сабмит."""
from __future__ import annotations

from playwright.sync_api import expect

from helpers import field_errors, fill_form, status_text


def test_form_validation_empty(page):
    page.locator("#contact").scroll_into_view_if_needed()
    page.locator("#submit-btn").click()
    errors = field_errors(page)
    for name in ("name", "contact", "plan", "message", "consent"):
        assert name in errors and errors[name], f"нет ошибки у {name}: {errors}"
    assert "ошибк" in status_text(page).lower()


def test_form_validation_short_message_and_name(page):
    fill_form(page, name="А", contact="не контакт", message="коротко", consent=False, plan="")
    page.locator("#submit-btn").click()
    errors = field_errors(page)
    assert "name" in errors
    assert "contact" in errors
    assert "plan" in errors
    assert "message" in errors
    assert "consent" in errors
    # Данные не сброшены
    assert page.locator("#name").input_value() == "А"


def test_form_demo_success(page):
    fill_form(page)
    page.locator("#submit-btn").click()
    expect(page.locator("#form-status")).to_contain_text("Заявка принята")
    assert "form-status--ok" in (page.locator("#form-status").get_attribute("class") or "")
    assert page.locator("#name").input_value() == ""
    assert field_errors(page) == {}


def test_form_demo_success_each_plan(page):
    for value in ("start", "studio", "partner"):
        fill_form(page, plan=value, contact=f"anna+{value}@example.com")
        page.locator("#submit-btn").click()
        expect(page.locator("#form-status")).to_contain_text("Заявка принята")
        assert page.locator("#name").input_value() == ""


def test_form_demo_double_submit_keeps_success(page):
    """Повторный сабмит не должен затирать успех ошибками пустой формы."""
    fill_form(page)
    page.locator("#submit-btn").evaluate("el => { el.click(); el.click(); }")
    status = status_text(page)
    assert "Заявка принята" in status, status
    assert "ошибк" not in status.lower(), status
    assert field_errors(page) == {}
    # После успеха кнопка может остаться disabled (successLock), пока пользователь
    # снова не начнёт ввод — это как раз защита от второго сабмита.
    assert page.locator("#name").input_value() == ""
