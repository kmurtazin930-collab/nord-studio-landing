# -*- coding: utf-8 -*-
"""Форма с настоящим API и моками 4xx/5xx через page.route."""
from __future__ import annotations

import json

import pytest
from playwright.sync_api import expect

from helpers import (
    PLANS,
    field_errors,
    fill_form,
    slug_in_text,
    status_text,
)

pytestmark = pytest.mark.api

def _pass_preflight(route) -> bool:
    """CORS preflight не должен попадать в мок ответа POST."""
    if route.request.method == "OPTIONS":
        route.fulfill(
            status=204,
            headers={
                "access-control-allow-origin": "*",
                "access-control-allow-methods": "POST, OPTIONS",
                "access-control-allow-headers": "Content-Type",
            },
        )
        return True
    return False



def test_api_accepts_all_ui_plans(api_page):
    for plan in PLANS:
        fill_form(api_page, plan=plan, contact=f"anna.{plan}@example.com")
        api_page.locator("#submit-btn").click()
        expect(api_page.locator("#form-status")).to_contain_text("Заявка отправлена", timeout=5000)
        assert field_errors(api_page) == {}
        assert api_page.locator("#name").input_value() == ""


def test_api_plan_error_has_no_english_slugs(api_url):
    """Невалидный тариф даёт 400, текст ошибки без английских слагов."""
    from helpers import default_api_payload, post_contact

    status, body = post_contact(api_url, default_api_payload(plan="business"))
    assert status == 400, (status, body)
    assert body.get("ok") is False
    errors = body.get("errors") or {}
    assert "plan" in errors, body
    blob = json.dumps(body, ensure_ascii=False)
    found = slug_in_text(blob)
    assert found == [], f"в ошибке API есть английские слаги: {found} / {blob}"

    status, body = post_contact(api_url, default_api_payload(plan="pro"))
    assert status == 400, (status, body)
    found = slug_in_text(json.dumps(body, ensure_ascii=False))
    assert found == [], found


def test_api_400_errors_shown_under_fields(api_page):
    def tamper(route):
        if _pass_preflight(route):
            return
        route.continue_(
            post_data=json.dumps(
                {
                    "name": "А",
                    "contact": "нет",
                    "plan": "vip",
                    "message": "я" * 2001,
                    "consent": False,
                }
            )
        )

    api_page.route("**/api/contact", tamper)
    fill_form(api_page)
    api_page.locator("#submit-btn").click()
    api_page.wait_for_function(
        "() => document.querySelector('#name-error')?.textContent.trim() !== ''",
        timeout=5000,
    )
    errors = field_errors(api_page)
    assert set(errors) == {"name", "contact", "plan", "message", "consent"}, errors
    # Текст ошибок пользователю — без английских слагов тарифов
    blob = " ".join(errors.values()) + " " + status_text(api_page)
    assert slug_in_text(blob) == [], blob
    assert "Сервер не принял" in status_text(api_page) or "ошибк" in status_text(api_page).lower()
    focused = api_page.evaluate("document.activeElement && document.activeElement.id")
    assert focused == "name", focused
    assert api_page.locator("#submit-btn").is_enabled()
    assert api_page.locator("#submit-btn").inner_text() == "Отправить заявку"
    api_page.locator("#name").fill("Анна")
    assert "name" not in field_errors(api_page)


@pytest.mark.parametrize(
    "title,status,content_type,body,expect_in_status,expect_field",
    [
        (
            "500-json",
            500,
            "application/json",
            '{"ok":false,"errors":{"server":"Внутренняя ошибка сервера"}}',
            "Внутренняя ошибка",
            None,
        ),
        ("500-empty", 500, "text/plain", "", "Не удалось отправить", None),
        (
            "502-html",
            502,
            "text/html",
            "<html>Bad gateway</html>",
            "непонятный ответ",
            None,
        ),
        (
            "200-html",
            200,
            "text/html",
            "<html>ok</html>",
            "непонятный ответ",
            None,
        ),
        (
            "200-ok-false",
            200,
            "application/json",
            '{"ok":false}',
            "Не удалось отправить",
            None,
        ),
        (
            "429",
            429,
            "application/json",
            '{"ok":false,"errors":{"request":"Слишком много запросов, попробуйте позже"}}',
            "Слишком много",
            None,
        ),
        (
            "413",
            413,
            "application/json",
            '{"ok":false,"errors":{"body":"Слишком большой размер запроса"}}',
            "Слишком большой",
            None,
        ),
        (
            "400-array-errors",
            400,
            "application/json",
            '{"ok":false,"errors":{"contact":["a","b"]}}',
            None,
            ("contact", "a b"),
        ),
    ],
)
def test_api_mocked_status_messages(
    api_page, title, status, content_type, body, expect_in_status, expect_field
):
    def fulfill(route):
        if _pass_preflight(route):
            return
        route.fulfill(
            status=int(status),
            headers={
                "content-type": content_type,
                "access-control-allow-origin": "*",
            },
            body=body or "",
        )

    api_page.route("**/api/contact", fulfill)
    fill_form(api_page)
    api_page.locator("#submit-btn").click()
    api_page.wait_for_function(
        "() => document.querySelector('#form-status')?.textContent.trim() !== ''"
        " || document.querySelector('#contact-error')?.textContent.trim() !== ''",
        timeout=5000,
    )
    assert api_page.locator("#submit-btn").is_enabled()
    assert api_page.locator("#name").input_value() == "Анна"
    if expect_in_status:
        assert expect_in_status in status_text(api_page), status_text(api_page)
        assert "form-status--err" in (api_page.locator("#form-status").get_attribute("class") or "")
    if expect_field:
        name, text = expect_field
        assert text in field_errors(api_page).get(name, ""), field_errors(api_page)


def test_api_offline_shows_connection_message(api_page):
    api_page.route("**/api/contact", lambda route: route.abort("connectionrefused") if not _pass_preflight(route) else None)
    fill_form(api_page)
    api_page.locator("#submit-btn").click()
    api_page.wait_for_function(
        "() => document.querySelector('#form-status')?.textContent.trim() !== ''",
        timeout=5000,
    )
    assert "Проверьте соединение" in status_text(api_page), status_text(api_page)
    assert api_page.locator("#submit-btn").is_enabled()


def test_api_double_click_sends_one_request(api_page):
    hits = []

    def count_and_continue(route):
        if route.request.method == "POST":
            hits.append(route.request.url)
        route.continue_()

    api_page.route("**/api/contact", count_and_continue)
    fill_form(api_page)
    api_page.locator("#submit-btn").dblclick()
    expect(api_page.locator("#form-status")).to_contain_text("Заявка отправлена", timeout=5000)
    assert len(hits) == 1, hits
