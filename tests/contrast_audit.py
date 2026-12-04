"""핵심 UI 요소의 명도 대비(WCAG) 측정 — 배색 개선 근거 기록용."""
import os, sys, json
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 사용: python3 tests/contrast_audit.py [대상 html 경로]
URL = "file://" + os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else "file://" + os.path.join(ROOT, "index.html")

JS = r"""() => {
  const lum = (rgb) => {
    const v = rgb.map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  };
  const parse = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const bgOf = (el) => {
    let n = el;
    while (n) {
      const cs = getComputedStyle(n);
      const bg = cs.backgroundColor;
      const a = (bg.match(/[\d.]+/g) || [])[3];
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && (a === undefined || Number(a) > 0.5)) return parse(bg);
      if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) {
        const cols = (cs.backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(parse).filter(c => c.length === 3);
        if (cols.length) return [0,1,2].map(i => Math.round(cols.reduce((s,c)=>s+c[i],0)/cols.length));
      }
      n = n.parentElement;
    }
    return [11, 18, 24];
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10; };
  const targets = ['.stagepill b', '.cur.gold span', '.cur.dia span', '.stat .stitle', '.stat .sval b', '.stat .sval small',
                   '.stat .scost', '.slot .gname', '.slot .gdps', '.invhead .ttl', '.invhead .hint', '.pullbtn',
                   '#adBanner .adtxt', '.tab.active', '.tab', '#stageTop .stagelabel', '.minibtn.hot'];
  return targets.map(sel => {
    const el = document.querySelector(sel); if (!el) return {sel, missing: true};
    const cs = getComputedStyle(el);
    return { sel, text: el.textContent.trim().slice(0, 12), fs: cs.fontSize, fw: cs.fontWeight,
             fg: cs.color, bg: bgOf(el).join(','), cr: ratio(parse(cs.color), bgOf(el)) };
  });
}"""

SHEET_JS = r"""() => {
  const lum = (rgb) => { const v = rgb.map(c => { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const parse = (s) => (s.match(/[\d.]+/g) || []).slice(0, 3).map(Number);
  const bgOf = (el) => {
    let n = el;
    while (n) {
      const cs = getComputedStyle(n);
      const bg = cs.backgroundColor;
      const a = (bg.match(/[\d.]+/g) || [])[3];
      if (bg && bg !== 'rgba(0, 0, 0, 0)' && (a === undefined || Number(a) > 0.5)) return parse(bg);
      if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) {
        const cols = cs.backgroundImage.match(/rgba?\([^)]+\)/g) || [];
        const solid = cols.map(parse).filter(c => c.length === 3);
        (cs.backgroundImage.match(/#[0-9a-fA-F]{6}/g) || []).forEach(h => {
          solid.push([parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)]);
        });
        if (solid.length) {
          const avg = [0, 1, 2].map(i => Math.round(solid.reduce((s, c) => s + c[i], 0) / solid.length));
          return avg;
        }
      }
      n = n.parentElement;
    }
    return [11, 18, 24];
  };
  const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); const hi = Math.max(l1, l2), lo = Math.min(l1, l2); return Math.round(((hi + 0.05) / (lo + 0.05)) * 10) / 10; };
  const out = [];
  ['.shead h3', '.shead .sub', '.item .tt', '.item .ss', '.item .rew', '.btn.primary', '.mini.pri', '.sectiontitle', '.tiny', '.kv'].forEach(sel => {
    const el = document.querySelector('#overlay ' + sel); if (!el) return;
    const cs = getComputedStyle(el);
    out.push({sel, text: el.textContent.trim().slice(0,12), fs: cs.fontSize, fg: cs.color, cr: ratio(parse(cs.color), bgOf(el))});
  });
  return out;
}"""

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True)
    pg = ctx.new_page(); pg.goto(URL); pg.wait_for_timeout(1200)
    pg.evaluate("""()=>{const S=__GAME__.S;S.gold=4.2e9;S.dia=2480;S.stats={atk:14,spd:11,gld:9};S.slotsUnlocked=3;
      S.guns[0]={id:'a',fam:'rifle',grade:4};__GAME__.UI.syncAll();__GAME__.autoDeploy();}""")
    pg.wait_for_timeout(400)
    rows = pg.evaluate(JS)
    pg.evaluate("()=>__GAME__.UI.switchTab('shop')"); pg.wait_for_timeout(400)
    rows += pg.evaluate(SHEET_JS)
    for r in rows:
        if r.get('missing'):
            print(f"  -- {r['sel']} 없음"); continue
        mark = "OK " if r['cr'] >= 4.5 else ("AA " if r['cr'] >= 3 else "LOW")
        print(f"  {mark} {r['cr']:>5}  {r['sel']:<22} {r.get('fs',''):>7}  {r['text']}")
    b.close()
