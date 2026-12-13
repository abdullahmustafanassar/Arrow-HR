"""Capture real screens from the local synthetic pilot. Requires Playwright and Pillow."""
from io import BytesIO
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
import os, sys

base=(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000').rstrip('/')
media=Path(__file__).resolve().parents[1]/'public/media'
media.mkdir(exist_ok=True)
screens={'employees':'employees','clock':'attendance','attendance':'reports','payroll':'payroll','salary':'salary','leave':'leave','vacations':'vacations','academy':'academy','events':'events','lifecycle':'lifecycle','projects':'projects','skills':'skills'}
with sync_playwright() as p:
    path=os.environ.get('CHROMIUM_PATH')
    browser=p.chromium.launch(**({'executable_path':path} if path else {}),headless=True,args=['--no-sandbox','--disable-dev-shm-usage'])
    anon=browser.new_page(viewport={'width':1360,'height':840},reduced_motion='reduce')
    assert anon.goto(base+'/portal/').ok
    anon.wait_for_selector('input[type=password]',timeout=12000)
    assert not anon.locator('aside.rail').count(), 'Unauthenticated pass exposed portal'
    page=browser.new_page(viewport={'width':1360,'height':840},reduced_motion='reduce')
    assert page.goto(base+'/portal/').ok
    page.locator('input[type=email]').fill('demo@arrowhr.example')
    page.locator('input[type=password]').fill('ArrowHR-Demo!2026')
    page.locator('input[type=password]').press('Enter')
    page.wait_for_selector('aside.rail',state='attached',timeout=15000)
    for file,route in screens.items():
        assert page.goto(f'{base}/portal/?module={route}',wait_until='domcontentloaded').ok
        page.wait_for_selector('aside.rail',state='attached',timeout=15000)
        page.evaluate('document.fonts.ready')
        page.locator('main h1').first.wait_for(timeout=8000)
        title=page.locator('main h1').first.inner_text()
        assert title and title.lower() not in ('dashboard','overview','opening arrow hr…','opening arrow hr'),(route,title)
        im=Image.open(BytesIO(page.screenshot(animations='disabled'))).convert('RGB')
        im.save(media/f'{file}.webp',quality=83,method=6)
        print(file,title,flush=True)
    assert page.goto(base+'/ar/',wait_until='domcontentloaded').ok
    page.wait_for_function("document.documentElement.dir==='rtl'")
    assert page.locator('.module').count()==12 and page.locator('.plan').count()==4
    page.locator('.media').first.scroll_into_view_if_needed()
    page.wait_for_selector('.media:not([disabled])',timeout=12000)
    page.locator('.media').first.click()
    assert page.locator('dialog[open]').is_visible()
    page.locator('#previewClose').click()
    page.locator('#theme').click()
    assert page.locator('html').get_attribute('data-theme')=='light'
    page.set_viewport_size({'width':390,'height':844})
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.goto(base+'/portal/ar/?module=employees',wait_until='domcontentloaded').ok
    page.wait_for_selector('aside.rail',state='attached',timeout=15000)
    assert page.locator('html').get_attribute('dir')=='rtl'
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('Arabic mobile, landing themes, gallery modal and authenticated module routing verified.',flush=True)
    browser.close()
