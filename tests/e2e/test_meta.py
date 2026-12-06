# -*- coding: utf-8 -*-
"""Тап-зоны и мета-теги (og:image)."""
from __future__ import annotations

import pytest


MIN_TAP = 44
# Селекторы контролов, которые обязаны быть удобны для пальца.
CONTROL_SELECTOR = ", ".join(
    [
        "button",
        ".burger",
        ".plan-pick",
        ".faq__q",
        "#site-nav a",
        ".social a",
        ".header__cta",
        ".hero .button",
        ".case-card__more",
        "#submit-btn",
        "#case-dialog-close",
    ]
)


def _visible_boxes(page, selector: str):
    return page.evaluate(
        """(selector) => {
          const nodes = [...document.querySelectorAll(selector)];
          return nodes.map((el) => {
            const style = getComputedStyle(el);
            const rect = el.getBoundingClientRect();
            const hidden =
              style.display === "none" ||
              style.visibility === "hidden" ||
              style.opacity === "0" ||
              rect.width === 0 ||
              rect.height === 0;
            return {
              text: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 80),
              selector: el.className || el.id || el.tagName,
              width: Math.round(rect.width * 10) / 10,
              height: Math.round(rect.height * 10) / 10,
              hidden,
            };
          }).filter((item) => !item.hidden);
        }""",
        selector,
    )


def test_primary_controls_have_44px_tap_target(page_w):
    if page_w.width > 768:
        # На десктопе требование к тапу менее жёсткое; проверяем мобильные ширины.
        return
    boxes = _visible_boxes(page_w, CONTROL_SELECTOR)
    assert boxes, "не нашли контролы"
    small = [
        item
        for item in boxes
        if item["width"] < MIN_TAP or item["height"] < MIN_TAP
    ]
    assert small == [], small


def test_logo_and_text_links_have_44px_tap_target(page_w):
    if page_w.width > 768:
        pytest.skip("проверка тап-зон — на мобильных ширинах")
    boxes = _visible_boxes(page_w, "header .logo, footer .logo, a[href='#privacy'], a[href^='mailto:']")
    assert boxes, "не нашли логотипы или текстовые ссылки"
    small = [
        item
        for item in boxes
        if item["width"] < MIN_TAP or item["height"] < MIN_TAP
    ]
    assert small == [], small


def test_og_image_is_absolute_url(page):
    og = page.locator('meta[property="og:image"]').get_attribute("content") or ""
    twitter = page.locator('meta[name="twitter:image"]').get_attribute("content") or ""
    assert og, "нет meta og:image"
    assert twitter, "нет meta twitter:image"
    for value, name in ((og, "og:image"), (twitter, "twitter:image")):
        assert value.startswith("http://") or value.startswith("https://"), (
            f"{name} должен быть абсолютным URL, сейчас: {value!r}"
        )
