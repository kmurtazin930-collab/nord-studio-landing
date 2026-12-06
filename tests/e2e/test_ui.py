# -*- coding: utf-8 -*-
"""Навигация, ссылки, бургер, модалки кейсов, тарифы, FAQ, соцсети, скролл, консоль."""
from __future__ import annotations

import pytest
from playwright.sync_api import expect

from helpers import open_menu_if_burger

NAV_ANCHORS = ("services", "cases", "process", "pricing", "reviews", "faq", "contact")
PLANS = ("start", "studio", "partner")


@pytest.mark.widths
def test_no_console_or_network_problems_on_load(page_w):
    problems = [item for item in page_w.problems if not item.startswith("console:warning:")]
    assert problems == [], problems


@pytest.mark.widths
def test_no_horizontal_scroll(page_w):
    overflow = page_w.evaluate(
        """() => {
          const doc = document.documentElement;
          return { scroll: doc.scrollWidth, client: doc.clientWidth };
        }"""
    )
    assert overflow["scroll"] <= overflow["client"] + 1, overflow


@pytest.mark.widths
def test_no_dead_links(page_w):
    ids = set(page_w.evaluate("[...document.querySelectorAll('[id]')].map((el) => el.id)"))
    hrefs = page_w.evaluate("[...document.querySelectorAll('a')].map((a) => a.getAttribute('href'))")
    assert hrefs, "на странице нет ссылок"
    for href in hrefs:
        assert href, "пустой href"
        assert href != "#", "мёртвый href=# "
        assert not href.lower().startswith("javascript:"), href
        if href.startswith("#"):
            assert href[1:] in ids, f"якорь {href} не найден"

    unique_external = sorted(
        {href for href in hrefs if href.startswith("http://") or href.startswith("https://")}
    )
    for href in unique_external:
        response = page_w.request.get(href, max_redirects=5)
        assert response.status < 400, f"{href} → {response.status}"


@pytest.mark.widths
@pytest.mark.parametrize("anchor", NAV_ANCHORS)
def test_nav_anchor_not_under_header(page_w, anchor):
    open_menu_if_burger(page_w)
    page_w.locator(f"#site-nav a[href='#{anchor}']:not(.button)").click()
    page_w.wait_for_function(
        """(id) => {
          const heading = document.querySelector(`#${id} h2`) || document.querySelector(`#${id} h1`);
          const header = document.querySelector(".header");
          if (!heading || !header) return false;
          const top = heading.getBoundingClientRect().top;
          return header.getBoundingClientRect().bottom <= top + 2 && top < window.innerHeight;
        }""",
        arg=anchor,
        timeout=4000,
    )
    burger = page_w.locator(".burger")
    if burger.is_visible():
        assert burger.get_attribute("aria-expanded") == "false"


@pytest.mark.widths
def test_burger_esc_and_scroll_lock(page_w):
    burger = page_w.locator(".burger")
    if not burger.is_visible():
        pytest.skip("бургер скрыт на этой ширине")
    burger.click()
    expect(burger).to_have_attribute("aria-expanded", "true")
    assert page_w.evaluate("getComputedStyle(document.body).overflow") == "hidden"
    page_w.keyboard.press("Escape")
    expect(burger).to_have_attribute("aria-expanded", "false")


@pytest.mark.widths
def test_burger_toggle_and_link_closes(page_w):
    burger = page_w.locator(".burger")
    if not burger.is_visible():
        pytest.skip("бургер скрыт на этой ширине")
    burger.click()
    expect(burger).to_have_attribute("aria-expanded", "true")
    burger.click()
    expect(burger).to_have_attribute("aria-expanded", "false")
    burger.click()
    page_w.locator("#site-nav a[href='#faq']").click()
    expect(burger).to_have_attribute("aria-expanded", "false")


@pytest.mark.widths
@pytest.mark.parametrize("index", [0, 1, 2])
def test_case_modal_opens_and_closes_with_escape(page_w, index):
    card = page_w.locator(".case-card").nth(index)
    title = card.locator(".case-card__title").inner_text()
    card.locator(".case-card__more").click()
    dialog = page_w.locator("#case-dialog")
    expect(dialog).to_have_js_property("open", True)
    assert page_w.locator("#case-dialog-title").inner_text() == title
    page_w.keyboard.press("Escape")
    expect(dialog).to_have_js_property("open", False)


def test_case_modal_close_button_and_discuss_link(page):
    card = page.locator(".case-card").first
    card.locator(".case-card__more").click()
    expect(page.locator("#case-dialog")).to_have_js_property("open", True)
    page.locator("#case-dialog-close").click()
    expect(page.locator("#case-dialog")).to_have_js_property("open", False)

    card.locator(".case-card__more").click()
    page.locator("#case-dialog a[href='#contact']").click()
    expect(page.locator("#case-dialog")).to_have_js_property("open", False)
    page.wait_for_function(
        """() => {
          const heading = document.querySelector("#contact h2");
          const header = document.querySelector(".header");
          return heading.getBoundingClientRect().top >= header.getBoundingClientRect().bottom - 2;
        }""",
        timeout=4000,
    )


@pytest.mark.widths
@pytest.mark.parametrize("plan", PLANS)
def test_plan_pick_prefills_form(page_w, plan):
    page_w.locator(f".plan-pick[data-plan='{plan}']").click()
    page_w.wait_for_function(
        "(plan) => document.querySelector('#plan').value === plan",
        arg=plan,
        timeout=4000,
    )
    assert page_w.locator("#plan").input_value() == plan
    selected = page_w.locator(".price.is-selected")
    expect(selected).to_have_attribute("data-plan", plan)
    note = page_w.locator("#plan-note").inner_text()
    assert "В форме выбран тариф" in note


def test_faq_toggle(page):
    questions = page.locator(".faq__q")
    assert questions.count() >= 1
    for index in range(questions.count()):
        question = questions.nth(index)
        panel_id = question.get_attribute("aria-controls")
        assert panel_id
        panel = page.locator(f"#{panel_id}")
        question.click()
        expect(panel).to_be_visible()
        expect(question).to_have_attribute("aria-expanded", "true")
        question.click()
        expect(panel).not_to_be_visible()
        expect(question).to_have_attribute("aria-expanded", "false")


@pytest.mark.widths
def test_social_links(page_w):
    links = page_w.locator(".social a")
    assert links.count() >= 1
    for index in range(links.count()):
        link = links.nth(index)
        href = link.get_attribute("href") or ""
        rel = link.get_attribute("rel") or ""
        assert href.startswith("https://"), href
        assert link.get_attribute("target") == "_blank"
        assert "noopener" in rel
        response = page_w.request.get(href, max_redirects=5)
        assert response.status < 400, f"{href} → {response.status}"


def test_cta_and_logo_buttons_go_to_sections(page):
    page.locator(".hero a.button[href='#contact']").click()
    page.wait_for_function(
        """() => {
          const heading = document.querySelector("#contact h2");
          const header = document.querySelector(".header");
          return heading.getBoundingClientRect().top >= header.getBoundingClientRect().bottom - 2;
        }""",
        timeout=4000,
    )
    page.locator("header .logo").click()
    page.wait_for_function(
        """() => {
          const hero = document.querySelector("#hero");
          return hero.getBoundingClientRect().top >= -2 && hero.getBoundingClientRect().top < window.innerHeight;
        }""",
        timeout=4000,
    )
