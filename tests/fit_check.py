"""레이아웃 피트 검사 — 4개국어 × 4해상도에서 화면이 뷰포트를 넘지 않는지 확인한다.
실행: LD_LIBRARY_PATH=/workspace/.local/chromium-libs/usr/lib/x86_64-linux-gnu python3 tests/fit_check.py
"""
import sys
from playwright.sync_api import sync_playwright

url = "file:///workspace/cat-gunner-game/index.html"
sizes = [(360, 640), (375, 667), (390, 844), (412, 915)]
langs = [("ko", "ko-KR"), ("en", "en-US"), ("ja", "ja-JP"), ("zh", "zh-CN")]

MEASURE = """() => {
  const app=document.querySelector('#app'), cv=document.querySelector('#cv'), grid=document.querySelector('#grid');
  const tabs=document.querySelector('#tabs').getBoundingClientRect();
  const wide=[];
  document.querySelectorAll('#app *').forEach(el=>{
    const cs=getComputedStyle(el);
    if(cs.display==='none'||cs.visibility==='hidden'||!el.offsetParent) return;
    const r=el.getBoundingClientRect();
    if(r.width>0&&(r.right>innerWidth+1||r.left<-1)) wide.push((el.id||el.className)+' '+Math.round(r.left)+'~'+Math.round(r.right));
  });
  return {vw:innerWidth, vh:innerHeight, scrollW:document.documentElement.scrollWidth,
          scrollH:document.documentElement.scrollHeight,
          canvasH:Math.round(cv.getBoundingClientRect().height),
          gridH:Math.round(grid.getBoundingClientRect().height),
          tabsB:Math.round(tabs.bottom),
          appH:Math.round(app.getBoundingClientRect().height),
          wide: wide.slice(0,5)};
}"""

bad = 0
with sync_playwright() as p:
    b = p.chromium.launch()
    for lang, loc in langs:
        for w, h in sizes:
            ctx = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, locale=loc)
            pg = ctx.new_page()
            pg.add_init_script("localStorage.setItem('tps_lang_v1','%s')" % lang)
            pg.goto(url); pg.wait_for_timeout(1500)
            m = pg.evaluate(MEASURE)
            ok = (m["scrollW"] <= w + 1 and m["scrollH"] <= h + 1 and m["tabsB"] <= h + 1 and not m["wide"])
            if not ok:
                bad += 1
            print(f"{lang} {w}x{h} {'PASS' if ok else 'FAIL'}", m)
            pg.screenshot(path=f"/workspace/cat-gunner-game/screenshots/fit-{lang}-{w}x{h}.png")
            ctx.close()
    b.close()

print("\n==== 요약 ====")
print(f"{bad} 문제 / {len(langs)*len(sizes)} 조합")
sys.exit(1 if bad else 0)
