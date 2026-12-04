"""가독성 검증: 4개국어(ko/en/ja/zh) × 화면 폭 4종에서 텍스트 잘림/넘침/너무 작은 글씨를 점검한다.
실행: LD_LIBRARY_PATH=/workspace/.local/chromium-libs/usr/lib/x86_64-linux-gnu python3 tests/text_fit.py
"""
import os, sys
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "index.html")
SIZES = [(360, 640), (375, 667), (390, 844), (412, 915)]
LANGS = [("ko", "ko-KR"), ("en", "en-US"), ("ja", "ja-JP"), ("zh", "zh-CN")]

SEED = """() => {
  const S = __GAME__.S;
  localStorage.removeItem('cmbg_save_v1');
  S.stage = 13; S.bestStage = 13; S.gold = 4.2e9; S.dia = 2480;
  S.stats = {atk: 14, spd: 11, gld: 9};
  S.slotsUnlocked = 3;
  S.guns = new Array(500).fill(null);
  const put = (i, fam, grade) => { S.guns[i] = {id:'x'+i, fam, grade}; };
  put(0,'rifle',4); put(1,'shotgun',3); put(2,'laser',3); put(3,'launcher',2);
  put(4,'pistol',1); put(5,'smg',1); put(6,'pistol',0); put(7,'pistol',0);
  put(8,'rifle',1); put(9,'shotgun',1); put(10,'smg',0); put(11,'smg',0);
  put(12,'rifle',0); put(13,'laser',1); put(14,'pistol',0);
  S.skins = {owned:['rookie','scout','police','fire','desert'], slots:['scout','fire','desert'], equipped:'scout'};
  S.pets = {owned:['none','moth','crab','owl'], equipped:'moth', slots:['moth','crab','owl'], unlocked:3};
  S.treatSlots = 24; S.treats = new Array(24).fill(null);
  [0,0,1,1,2,3,4,5,6,7,8,9].forEach((gd,i)=>{ S.treats[i] = {grade:gd}; });
  S.invSlots = 500;
  S.perm = {atk:3, spd:2, gld:1}; S.prestigePts = 6; S.prestigeCount = 2;
  __GAME__.UI.syncAll(); __GAME__.autoDeploy();
}"""

# 텍스트가 넘치면 안 되는(ellipsis/클리핑) 요소
CLIP_SEL = [".stagepill b", ".slot .gname", ".slot .gdps", "#adBanner .adtxt",
            ".item .tt", ".invhead .hint", ".stat .stitle"]

MEASURE = """(sels) => {
  const out = {clipped: [], tiny: [], wide: []};
  for (const sel of sels) {
    document.querySelectorAll(sel).forEach(el => {
      if (!el.offsetParent && sel !== '#adBanner .adtxt') return;
      if (el.textContent.trim().length <= 1) return;
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible')
        out.clipped.push(sel + ' :: ' + el.textContent.trim().slice(0,30) + ' :: ' + el.scrollWidth + '>' + el.clientWidth);
    });
  }
  const skip = new Set(['SCRIPT','STYLE','svg','SVG','path','use','circle','rect','IMG']);
  document.querySelectorAll('#app *').forEach(el => {
    if (skip.has(el.tagName)) return;
    const cs = getComputedStyle(el);
    if (!el.offsetParent || cs.visibility === 'hidden' || cs.display === 'none') return;
    const own = Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim().length > 0);
    if (own) {
      const fs = parseFloat(cs.fontSize);
      if (fs < 9.5) out.tiny.push(el.className + ' [' + fs + 'px] ' + el.textContent.trim().slice(0,20));
    }
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.left < -0.5 || r.right > innerWidth + 0.5))
      out.wide.push((el.id || el.className) + ' ' + Math.round(r.left) + '~' + Math.round(r.right));
  });
  out.lv = [];
  document.querySelectorAll('.stat').forEach(st => {
    const lv = st.querySelector('.stitle .slv'), b = st.querySelector('.sval b');
    if (!lv || !b) { out.lv.push('Lv/수치 요소 없음'); return; }
    const rl = lv.getBoundingClientRect(), rb = b.getBoundingClientRect(), rs = st.getBoundingClientRect();
    if (rl.right > rs.right - 0.5) out.lv.push('Lv 오른쪽 잘림 ' + Math.round(rl.right) + '>' + Math.round(rs.right));
    if (rl.bottom > rb.top + 0.5) out.lv.push('Lv/수치 겹침');
    if (lv.scrollWidth > lv.clientWidth + 1) out.lv.push('Lv 잘림');
  });
  return out;
}"""

TABS = ["battle", "armory", "collect", "mission", "shop"]

def report(tag, res, failures):
    for k in ("clipped", "tiny", "wide", "lv"):
        if res[k]:
            failures.append(f"[{tag}] {k}: {len(res[k])}건 / " + " | ".join(res[k][:6]))
            print(f"  FAIL {tag} {k} {len(res[k])}건")
            for x in res[k][:6]:
                print("      -", x)
        else:
            print(f"  PASS {tag} {k} 0건")

with sync_playwright() as p:
    browser = p.chromium.launch()
    failures = []
    for lang, loc in LANGS:
        for w, h in SIZES:
            ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=2,
                                      is_mobile=True, has_touch=True, locale=loc)
            pg = ctx.new_page()
            errs = []
            pg.on("pageerror", lambda e: errs.append(str(e)))
            pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
            pg.add_init_script("localStorage.setItem('tps_lang_v1','%s')" % lang)
            pg.goto(URL); pg.wait_for_timeout(1200)
            pg.evaluate(SEED); pg.wait_for_timeout(900)
            print(f"\n=== [{lang}] {w}x{h} ===")
            report(f"{lang}-{w}-main", pg.evaluate(MEASURE, CLIP_SEL), failures)

            for tab in TABS:
                pg.evaluate("(t)=>__GAME__.UI.switchTab(t)", tab)
                pg.wait_for_timeout(450)
                report(f"{lang}-{w}-{tab}", pg.evaluate(MEASURE, CLIP_SEL), failures)
            # 수집 하위 탭
            for sub in ("treat", "skin", "pet"):
                pg.evaluate("(s)=>__GAME__.Panel.collect(s)", sub)
                pg.wait_for_timeout(350)
                report(f"{lang}-{w}-collect-{sub}", pg.evaluate(MEASURE, CLIP_SEL), failures)
            # 설정 · 도움말
            for sub in ("config", "help"):
                pg.evaluate("(s)=>{document.querySelector('#overlay').classList.remove('on');__GAME__.Panel.settings(s)}", sub)
                pg.wait_for_timeout(350)
                report(f"{lang}-{w}-settings-{sub}", pg.evaluate(MEASURE, CLIP_SEL), failures)
            # 환생
            pg.evaluate("()=>{document.querySelector('#overlay').classList.remove('on');__GAME__.Panel.prestige()}")
            pg.wait_for_timeout(350)
            report(f"{lang}-{w}-prestige", pg.evaluate(MEASURE, CLIP_SEL), failures)
            # 뽑기 결과
            pg.evaluate("()=>{document.querySelector('#overlay').classList.remove('on');__GAME__.doPull(10)}")
            pg.wait_for_timeout(500)
            report(f"{lang}-{w}-gacha", pg.evaluate(MEASURE, CLIP_SEL), failures)
            # 오프라인 보상
            pg.evaluate("()=>{document.querySelector('#overlay').classList.remove('on');__GAME__.S.lastSeen=Date.now()-7200000;__GAME__.settleOffline()}")
            pg.wait_for_timeout(350)
            report(f"{lang}-{w}-offline", pg.evaluate(MEASURE, CLIP_SEL), failures)
            if errs:
                failures.append(f"[{lang}-{w}] console: {errs[:2]}")
            ctx.close()
    browser.close()

print("\n==== 요약 ====")
if failures:
    print(f"{len(failures)} 문제")
    for f in failures:
        print(" -", f)
    sys.exit(1)
print("4개국어 × 4해상도 가독성/레이아웃 문제 0건")
