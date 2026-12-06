# -*- coding: utf-8 -*-
"""Фикстуры e2e: локальный статичный сервер, браузер, ширины, API_URL."""
from __future__ import annotations

import os
import socket
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer


class _QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        return
from pathlib import Path

import pytest
from playwright.sync_api import Browser, BrowserContext, Page, Playwright, sync_playwright

WIDTHS = (360, 768, 1440)
SITE_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_API_ENV = "API_URL"
DEFAULT_BASE_ENV = "BASE_URL"


def pytest_configure(config):
    config.addinivalue_line(
        "markers",
        "api: нужен запущенный API и переменная API_URL; иначе тест пропускается",
    )


def pytest_collection_modifyitems(config, items):
    if os.environ.get(DEFAULT_API_ENV, "").strip():
        return
    skip = pytest.mark.skip(reason="API_URL не задан — API-сценарии пропущены")
    for item in items:
        if item.get_closest_marker("api"):
            item.add_marker(skip)



def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _normalize_base(url: str) -> str:
    url = url.strip()
    if not url.endswith("/"):
        url += "/"
    return url


@pytest.fixture(scope="session")
def api_url() -> str | None:
    value = os.environ.get(DEFAULT_API_ENV, "").strip()
    return value.rstrip("/") if value else None


@pytest.fixture(scope="session")
def static_server():
    """Поднимает сервер корня репозитория, только если BASE_URL не задан."""
    if os.environ.get(DEFAULT_BASE_ENV, "").strip():
        yield None
        return

    port = _free_port()
    handler = partial(_QuietHandler, directory=str(SITE_ROOT))
    server = ThreadingHTTPServer(("127.0.0.1", port), handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{port}/"
    finally:
        server.shutdown()
        thread.join(timeout=5)


@pytest.fixture(scope="session")
def base_url(static_server) -> str:
    env = os.environ.get(DEFAULT_BASE_ENV, "").strip()
    if env:
        return _normalize_base(env)
    assert static_server, "локальный сервер не поднялся"
    return static_server


@pytest.fixture(scope="session")
def playwright_session():
    with sync_playwright() as pw:
        yield pw


@pytest.fixture(scope="session")
def browser(playwright_session: Playwright) -> Browser:
    # Сначала системный Chrome (как в QA-прогоне), иначе bundled Chromium.
    for kwargs in ({"channel": "chrome"}, {}):
        try:
            instance = playwright_session.chromium.launch(headless=True, **kwargs)
            break
        except Exception:
            instance = None
    if instance is None:
        pytest.fail("не удалось запустить Chromium/Chrome")
    try:
        yield instance
    finally:
        instance.close()


def _attach_problem_listeners(page: Page) -> None:
    page.problems = []

    def on_console(message):
        if message.type in ("error", "warning"):
            page.problems.append(f"console:{message.type}:{message.text}")

    def on_pageerror(error):
        page.problems.append(f"pageerror:{error}")

    def on_response(response):
        # На стартовой загрузке любой 4xx/5xx — проблема.
        # Поздние ответы /api/contact в API-сценариях сами проверяются тестами.
        if response.status >= 400 and "/api/contact" not in response.url:
            page.problems.append(f"network:{response.status} {response.url}")

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("response", on_response)


def _inject_api_config(context: BrowserContext, api_url: str) -> None:
    script = f'export const API_URL = "{api_url}";\n'

    def handle(route):
        route.fulfill(status=200, content_type="text/javascript; charset=utf-8", body=script)

    context.route("**/js/config.js", handle)


def _new_page(browser: Browser, base_url: str, width: int, api_url: str | None) -> tuple[BrowserContext, Page]:
    mobile = width <= 768
    context = browser.new_context(
        viewport={"width": width, "height": 800},
        is_mobile=mobile,
        has_touch=mobile,
        locale="ru-RU",
    )
    if api_url:
        _inject_api_config(context, api_url)
    page = context.new_page()
    _attach_problem_listeners(page)
    page.goto(base_url, wait_until="networkidle")
    page.width = width
    return context, page


@pytest.fixture
def page_factory(browser, base_url):
    opened: list[BrowserContext] = []

    def factory(width: int = 1440, *, use_api: bool = False, api_url: str | None = None):
        context, page = _new_page(browser, base_url, width, api_url if use_api else None)
        opened.append(context)
        return page

    yield factory
    for context in opened:
        context.close()


@pytest.fixture(params=WIDTHS, ids=lambda w: f"w{w}")
def width(request) -> int:
    return request.param


@pytest.fixture
def page_w(page_factory, width) -> Page:
    """Страница в демо-режиме на каждой из ширин 360/768/1440."""
    return page_factory(width, use_api=False)


@pytest.fixture
def page(page_factory) -> Page:
    """Страница в демо-режиме на десктопе (1440). Для логики, которой достаточно одной ширины."""
    return page_factory(1440, use_api=False)


@pytest.fixture
def api_page_factory(page_factory, api_url):
    if not api_url:
        pytest.skip("API_URL не задан — API-сценарии пропущены")

    def factory(width: int = 1440):
        return page_factory(width, use_api=True, api_url=api_url)

    return factory


@pytest.fixture
def api_page(api_page_factory) -> Page:
    return api_page_factory(1440)
