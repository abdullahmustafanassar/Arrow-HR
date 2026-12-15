"""Verify the synthetic academy workflow with Chromium. No production account."""
import os
from playwright.sync_api import expect, sync_playwright

base = os.environ.get("ARROW_HR_TEST_URL", "http://127.0.0.1:43381").rstrip("/")
name = "Fictional Cairo orientation"
instructions = "Read the fictional scenarios and write a completion summary."
evidence = "أتممت مراجعة سيناريوهات التدريب الوهمية."

with sync_playwright() as p:
    path = os.environ.get("CHROMIUM_PATH")
    browser = p.chromium.launch(**({"executable_path": path} if path else {}),
                                headless=True, args=["--no-sandbox", "--disable-dev-shm-usage"])

    def login(email, arabic=False):
        page = browser.new_page(viewport={"width": 390 if arabic else 1360, "height": 840},
                                reduced_motion="reduce")
        page.goto(base + ("/portal/ar/" if arabic else "/portal/") + "?module=academy")
        page.locator("input[type=email]").fill(email)
        page.locator("input[type=password]").fill("ArrowHR-Demo!2026")
        page.locator("input[type=password]").press("Enter")
        expect(page.locator("aside.rail")).to_be_attached()
        return page

    hr = login("demo@arrowhr.example")
    hr.get_by_role("button", name="Add course", exact=True).click()
    modal = hr.get_by_role("dialog")
    modal.get_by_label("Course title").fill(name)
    modal.get_by_label("Course instructions (plain text)", exact=True).fill(instructions)
    modal.locator("select[name=status]").select_option("active")
    modal.get_by_role("button", name="Save", exact=True).click()
    expect(modal).to_be_hidden()
    hr.locator("select[name=courseId]").select_option(label=name)
    hr.locator("select[name=employeeId]").select_option(label="Maya Faris")
    hr.get_by_role("button", name="Assign course", exact=True).click()
    expect(hr.get_by_text("Assigned", exact=True)).to_be_visible()

    learner = login("employee@arrowhr.example", arabic=True)
    expect(learner.locator("html")).to_have_attribute("dir", "rtl")
    assert learner.evaluate("document.documentElement.scrollWidth<=innerWidth")
    expect(learner.get_by_text(instructions, exact=False)).to_have_count(0)
    learner.get_by_role("button", name="فتح الدورة", exact=True).click()
    expect(learner.get_by_text(instructions, exact=False)).to_be_visible()
    learner.get_by_label("ما الذي أكملته؟ استخدم النص فقط.", exact=True).fill(evidence)
    learner.get_by_role("button", name="إرسال إثبات الإكمال", exact=True).click()
    expect(learner.get_by_text("تم تقديم إثبات الإكمال", exact=True)).to_be_visible()

    hr.reload()
    expect(hr.get_by_text(evidence, exact=False)).to_be_visible()
    hr.get_by_role("button", name="Verify completion", exact=True).click()
    expect(hr.get_by_text("Completion verified", exact=True)).to_be_visible()

    learner.reload()
    expect(learner.get_by_text("تم التحقق من الإكمال", exact=True)).to_be_visible()
    expect(learner.get_by_text(evidence, exact=False)).to_be_visible()
    expect(learner.get_by_role("button", name="تأكيد الإكمال", exact=True)).to_have_count(0)
    browser.close()
print("English HR assignment, Arabic mobile learner submission, and verified completion persisted.")
