import os
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+os.path.join(ROOT,'index.html')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':390,'height':844}, device_scale_factor=2)
    errs=[]
    pg.on('pageerror', lambda e: errs.append(('pageerror', str(e))))
    pg.on('console', lambda m: errs.append(('console:'+m.type, m.text)) if m.type=='error' else None)
    pg.goto(URL); pg.wait_for_timeout(3500)
    print('ready=',pg.evaluate("document.documentElement.dataset.ready"))
    print('errors:', errs[:10])
    print('title=',pg.title())
    pg.screenshot(path=os.path.join(ROOT,'screenshots','smoke-main.png'))
    b.close()
