import os
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1440, "height": 900})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8080")
    page.screenshot(path="preview-login.png", full_page=True)
    page.get_by_label("Nama pengguna").fill("admin")
    page.get_by_label("Password", exact=True).fill(os.environ["ADMIN_PASSWORD"])
    page.get_by_role("button",name="Masuk").click()
    expect(page.get_by_text("Ringkasan jaringan")).to_be_visible()
    expect(page.get_by_text("edge-01",exact=True)).to_be_visible()
    expect(page.locator("td .up")).to_have_count(1)
    page.screenshot(path="preview-dashboard.png", full_page=True)
    page.get_by_role("button", name="Edit edge-01").click()
    page.get_by_label("Jeda monitoring").check()
    page.get_by_role("button",name="Simpan").click()
    expect(page.locator("td .paused")).to_have_count(1)
    page.get_by_role("button",name="edge-01",exact=True).click()
    expect(page.get_by_text("Polling dijeda oleh admin.")).to_be_visible()
    page.keyboard.press("Escape")
    page.set_viewport_size({"width":390,"height":844})
    assert page.locator(".scroll").evaluate("node => node.scrollWidth <= node.clientWidth")
    page.screenshot(path="preview-mobile.png", full_page=True)
    page.get_by_label("Cari perangkat").fill("edge-01")
    expect(page.locator("tbody tr")).to_have_count(1)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button",name="Keluar").click()
    expect(page.get_by_text("Masuk ke konsol")).to_be_visible()
    assert not errors, errors
    browser.close()
