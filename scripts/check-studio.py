"""Optional acceptance run. Install Playwright + Chromium separately. Use only a synthetic preview."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, sys, os

site, out = [Path(p).resolve() for p in sys.argv[1:]]
out.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"))
    for width,height in [(1440,960),(390,844),(320,740)]:
        page = browser.new_page(viewport=dict(width=width,height=height),offline=True)
        page.set_default_timeout(3500)
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.on("request",lambda r: errors.append(r.url) if r.url.startswith("http") else None)
        def click(action):
            page.locator('[data-do="'+action+'"]').first.click()
        def tab(name):
            page.locator('[data-do=tab][data-i="'+name+'"]').click()
        def shot(name):
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),name
            if width>320:
                page.screenshot(path=out/(name+'-'+str(width)+'.png'))
        page.goto((site/'index.html').as_uri())
        shot('Website')
        page.get_by_role('button',name='Evidence').click()
        assert 'Tuesday' in page.locator('#note').inner_text()
        page.locator('.cta').click()
        page.wait_for_selector('#rail button',state='attached')
        if width<850: tab('Review')
        shot('Studio')
        page.locator('[data-do=next]').focus()
        for i in range(2):
            page.keyboard.press('Enter')
            assert page.evaluate('document.activeElement.dataset.do')=='next'
        assert 'CANON REVIEW' in page.locator('#inspector').inner_text().upper()
        click('next')
        assert page.locator('[data-do=approve]').is_visible()
        click('next')
        click('approve')
        assert 'STALE' in page.locator('#inspector').inner_text().upper()
        shot('Stale')
        for action in ['project','markdown']:
            click('export')
            with page.expect_download() as save: click(action)
            target=out/('approved.json' if action=='project' else 'approved.md')
            save.value.save_as(target)
        assert target.read_bytes()==(Path(__file__).resolve().parents[1]/'templates/bell-register/after.md').read_bytes()
        tab('History')
        click('undo')
        click('open')
        page.locator('#file').set_input_files(out/'approved.json')
        page.wait_for_selector('#modal',state='hidden')
        assert 'STALE' in page.locator('#inspector').inner_text().upper()
        for name in ['Canon','People','Timeline']:
            tab(name)
            if name=='Canon':
                page.select_option('#scope','belief')
                assert 'Nell' in page.locator('#inspector').inner_text()
            if width==1440: shot(name)
        page.goto((site/'partner.html').as_uri())
        page.fill('[name=minutes]','9')
        page.fill('[name=kept]','Synthetic QA')
        page.fill('[name=friction]','Sample only')
        with page.expect_download() as saved: page.locator('button').click()
        assert json.loads(saved.value.path().read_text())['minutes']=='9'
        assert not errors,errors
        print(width,browser.version,'PASS offline site, evidence, conflict, approval, stale, export, undo, reopen, notebook, trial')
        page.close()
    browser.close()
