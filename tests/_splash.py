import os
from playwright.sync_api import sync_playwright
ROOT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL='file://'+os.path.join(ROOT,'index.html')
for lang,loc in [('ko','ko-KR'),('en','en-US'),('ja','ja-JP'),('zh','zh-CN')]:
    with sync_playwright() as p:
        b=p.chromium.launch(args=['--allow-file-access-from-files'])
        ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, locale=loc)
        pg=ctx.new_page()
        pg.add_init_script("localStorage.setItem('tps_lang_v1','%s'); localStorage.removeItem('cmbg_save_v1');"%lang)
        pg.goto(URL); pg.wait_for_timeout(400)
        pg.screenshot(path=os.path.join(ROOT,'screenshots',f'x2-{lang}-splash.png'))
        b.close()
print('done')
