from __future__ import annotations

import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = "http://127.0.0.1:8788"
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "audit" / "downloads"
OUT.mkdir(exist_ok=True)
SCREENS = ROOT / "audit" / "screens"
evidence: dict = {}

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(
        viewport={"width": 1440, "height": 1000},
        locale="en-US",
        timezone_id="America/New_York",
        accept_downloads=True,
    )
    page = ctx.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("console", lambda m: errors.append(f"console:{m.type}:{m.text}") if m.type == "error" else None)

    # A. Concrete calculation and project save
    page.goto(BASE + "/calculators/concrete-calculator?region=us", wait_until="networkidle")
    page.wait_for_timeout(700)
    initial = page.locator("body").inner_text()
    page.get_by_label("Length", exact=True).fill("20 ft")
    page.get_by_label("Thickness", exact=True).click()
    page.wait_for_timeout(400)
    updated = page.locator("body").inner_text()
    evidence["concrete"] = {
        "initial_has_3yd": "3.00 yd³" in initial,
        "initial_has_495": "$495" in initial,
        "after_20ft_has_3_5yd": "3.50 yd³" in updated,
        "after_20ft_order_line": [line for line in updated.splitlines() if "Order volume" in line or "yd³" in line][:6],
    }
    page.get_by_role("button", name="Save to project").click()
    page.wait_for_timeout(500)
    saved_text = page.locator("body").inner_text()
    evidence["concrete"]["saved_to_project"] = "Saved to project" in saved_text
    page.get_by_role("button", name="Open Project BOM drawer").click()
    page.wait_for_timeout(700)
    drawer_text = page.locator("body").inner_text()
    evidence["concrete"]["drawer_has_ready_mix"] = "Ready-Mix Concrete" in drawer_text
    evidence["concrete"]["drawer_rows"] = [line for line in drawer_text.splitlines() if "Ready-Mix" in line or "3.5" in line][:8]
    page.get_by_role("button", name="Close BOM drawer").last.click()
    page.wait_for_timeout(300)

    # PDF download
    with page.expect_download(timeout=30000) as dl_info:
        page.get_by_role("button", name="PDF", exact=True).first.click()
    dl = dl_info.value
    pdf_path = OUT / "concrete.pdf"
    dl.save_as(str(pdf_path))
    evidence["concrete"]["pdf_name"] = dl.suggested_filename
    evidence["concrete"]["pdf_bytes"] = pdf_path.stat().st_size

    # B. International hub -> calculator language/region behavior
    page.goto(BASE + "/de", wait_until="networkidle")
    page.wait_for_timeout(700)
    hub = page.evaluate(
        """() => ({
          lang: document.documentElement.lang,
          headerText: document.querySelector('header')?.innerText,
          h1: document.querySelector('h1')?.innerText,
          cards: document.querySelectorAll('main a.surface-card').length,
          cardTitles: [...document.querySelectorAll('main a.surface-card h3')].map(e => e.innerText),
          hreflang: [...document.querySelectorAll('link[rel=alternate][hreflang]')].map(e => [e.hreflang, e.getAttribute('href')]),
          linksWithRegion: [...document.querySelectorAll('main a.surface-card')].filter(a => (a.getAttribute('href')||'').includes('region=eu')).length,
          englishFallbackCards: [...document.querySelectorAll('main a.surface-card h3')].filter(e => e.innerText === 'Board Foot Calculator').length,
          headerLocale: document.querySelector('.pour-region')?.innerText,
        })"""
    )
    evidence["hub_de"] = hub
    page.screenshot(path=str(SCREENS / "de-hub-verified.png"), full_page=False)
    concrete_link = page.locator('main a.surface-card[href^="/calculators/concrete-calculator?region=eu"]')
    concrete_link.click()
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(800)
    localized_calc = page.evaluate(
        """() => ({
          lang: document.documentElement.lang,
          h1: document.querySelector('h1')?.innerText,
          headerLocale: document.querySelector('.pour-region')?.innerText,
          title: document.title,
          visible: document.body.innerText.slice(0, 500),
          usesEuro: document.body.innerText.includes('€'),
        })"""
    )
    evidence["hub_click_concrete"] = localized_calc
    page.screenshot(path=str(SCREENS / "de-to-concrete.png"), full_page=False)

    # C. Region query for EU on concrete
    page2 = ctx.new_page()
    page2.goto(BASE + "/calculators/concrete-calculator?region=eu", wait_until="networkidle")
    page2.wait_for_timeout(600)
    evidence["region_query_eu"] = page2.evaluate(
        """() => ({
          lang: document.documentElement.lang,
          headerRegion: document.querySelector('.pour-region')?.innerText,
          h1: document.querySelector('h1')?.innerText,
          title: document.title,
          text: document.body.innerText.slice(0, 400),
        })"""
    )
    page2.close()

    # D. AI page cloud status
    page.goto(BASE + "/tools/ai-takeoff", wait_until="networkidle")
    page.wait_for_timeout(600)
    page.get_by_role("button", name="Run Cloudflare AI Gateway Analysis").click()
    page.wait_for_timeout(1200)
    ai_text = page.locator("body").inner_text()
    evidence["ai"] = {
        "status_preview_message": "currently in preview" in ai_text,
        "has_estimated": "Est." in ai_text,
        "body_snippet": ai_text[:800],
    }
    page.screenshot(path=str(SCREENS / "ai-preview.png"), full_page=False)

    # E. Projects: unicode data + PDF export
    page.goto(BASE + "/projects", wait_until="networkidle")
    page.wait_for_timeout(700)
    page.get_by_placeholder("New project name...").fill("Łódź — Москва — 東京")
    page.get_by_role("button", name="Create", exact=True).click()
    page.wait_for_timeout(500)
    page.get_by_role("textbox", name="Custom line item name").fill("München façade – Москва 東京")
    page.get_by_role("spinbutton", name="Custom item quantity").fill("2")
    page.get_by_role("textbox", name="Custom item unit").fill("шт")
    price_input = page.get_by_role("spinbutton", name="Custom item unit price")
    price_input.fill("12.5")
    price_validity = price_input.evaluate(
        "(e) => ({valid: e.checkValidity(), message: e.validationMessage, step: e.step})"
    )
    page.get_by_role("button", name="Add Item").click()
    page.wait_for_timeout(500)
    evidence["custom_item_price_validation"] = {
        **price_validity,
        "still_empty_after_submit": "Your project BOM is empty" in page.locator("body").inner_text(),
    }
    # Use a step-valid integer price so the flow can proceed.
    price_input.fill("12")
    page.get_by_role("button", name="Add Item").click()
    page.wait_for_timeout(600)
    page.get_by_role("button", name="Client Quote & Proposal").click()
    page.wait_for_timeout(400)
    page.get_by_label("Your Business / Name").fill("Łódź Building — Москва")
    page.get_by_label("Client Name").fill("François Łukasz 東京")
    page.wait_for_timeout(400)
    project_text = page.locator("body").inner_text()
    evidence["project_unicode"] = {
        "app_shows_project": "Łódź — Москва — 東京" in project_text,
        "app_shows_item": "München façade – Москва 東京" in project_text,
        "app_shows_total": "€" in project_text or "$" in project_text,
    }
    page.screenshot(path=str(SCREENS / "project-unicode.png"), full_page=False)
    with page.expect_download(timeout=30000) as dl_info2:
        page.get_by_role("button", name="Export Client Quote PDF").click()
    dl2 = dl_info2.value
    quote_path = OUT / "quote-unicode.pdf"
    dl2.save_as(str(quote_path))
    evidence["project_unicode"]["pdf_name"] = dl2.suggested_filename
    evidence["project_unicode"]["pdf_bytes"] = quote_path.stat().st_size

    # F. Command palette focus containment
    page.keyboard.press("Control+K")
    page.wait_for_timeout(400)
    palette_open = page.get_by_role("dialog", name="Command palette and calculator search").is_visible()
    focus_log = []
    for _ in range(35):
        page.keyboard.press("Tab")
        info = page.evaluate(
            """() => ({
              tag: document.activeElement?.tagName,
              text: (document.activeElement?.innerText || document.activeElement?.getAttribute('aria-label') || '').trim().replace(/\\s+/g,' ').slice(0,80),
              inDialog: Boolean(document.activeElement?.closest('[role=dialog]')),
            })"""
        )
        focus_log.append(info)
    evidence["command_palette"] = {
        "opens": palette_open,
        "focus_escaped_dialog": any(not x["inDialog"] for x in focus_log),
        "escaped_at": next((i + 1 for i, x in enumerate(focus_log) if not x["inDialog"]), None),
        "example_escape_focus": next((x for x in focus_log if not x["inDialog"]), None),
    }
    page.keyboard.press("Escape")
    page.wait_for_timeout(200)

    # G. BOM drawer focus on open
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_timeout(500)
    page.get_by_role("button", name="Open Project BOM drawer").click()
    page.wait_for_timeout(500)
    drawer_focus = page.evaluate(
        """() => ({
          activeTag: document.activeElement?.tagName,
          activeText: (document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText || '').trim().slice(0,100),
          inDialog: Boolean(document.activeElement?.closest('[role=dialog]')),
        })"""
    )
    evidence["bom_drawer_focus"] = drawer_focus
    drawer_log = []
    for _ in range(20):
        page.keyboard.press("Tab")
        info = page.evaluate(
            """() => ({ inDialog: Boolean(document.activeElement?.closest('[role=dialog]')), text: (document.activeElement?.getAttribute('aria-label') || document.activeElement?.innerText || '').trim().slice(0,60)})"""
        )
        drawer_log.append(info)
    evidence["bom_drawer_focus"]["focus_escaped"] = any(not x["inDialog"] for x in drawer_log)
    evidence["bom_drawer_focus"]["escaped_at"] = next((i + 1 for i, x in enumerate(drawer_log) if not x["inDialog"]), None)

    evidence["page_errors"] = errors
    browser.close()

(ROOT / "audit" / "functional-evidence.json").write_text(
    json.dumps(evidence, indent=2, ensure_ascii=False), encoding="utf-8"
)
print(json.dumps(evidence, indent=2, ensure_ascii=False)[:16000])
