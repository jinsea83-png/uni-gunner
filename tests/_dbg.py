import os
from playwright.sync_api import sync_playwright
ROOT='/workspace/cat-gunner-game'
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':390,'height':844}, locale='ko-KR')
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script("localStorage.setItem('tps_lang_v1','ko');")
    pg.goto('file://'+ROOT+'/index.html'); pg.wait_for_timeout(2500)
    pg.evaluate("__GAME__.S.dia=3000; __GAME__.UI.syncAll();")
    pg.click('#btnExpandInv'); pg.wait_for_timeout(500)
    print('overlay:', pg.evaluate("document.querySelector('#overlay').innerText")[:300])
    print('errs:', errs)
    b.close()
