"""최종 스토어용 스크린샷 생성 (큐레이션된 플레이 상태)"""
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "index.html")
SHOT = os.path.join(ROOT, "screenshots")

with sync_playwright() as p:
    b = p.chromium.launch()
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                        is_mobile=True, has_touch=True, locale="ko-KR")
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.goto(URL)
    pg.wait_for_timeout(1200)

    # ---- 큐레이션: 진행된 플레이어 ----
    pg.evaluate("""() => {
      const S = __GAME__.S;
      localStorage.removeItem('cmbg_save_v1');
      S.stage = 13; S.bestStage = 13; S.gold = 4.2e9; S.dia = 2480;
      S.stats = {atk: 14, spd: 11, gld: 9};
      S.slotsUnlocked = 3;
      S.guns = new Array(18).fill(null);
      const put = (i, fam, grade) => { S.guns[i] = {id:'x'+i, fam, grade}; };
      put(0,'rifle',4); put(1,'shotgun',3); put(2,'laser',3); put(3,'launcher',2);
      put(4,'pistol',1); put(5,'smg',1); put(6,'pistol',0); put(7,'pistol',0);
      put(8,'rifle',1); put(9,'shotgun',1); put(10,'smg',0); put(11,'smg',0);
      put(12,'rifle',0); put(13,'laser',1); put(14,'pistol',0);
      S.skins = {owned:['scout','ghost','tundra'], equipped:'ghost'};
      S.pets = {owned:['none','moth'], equipped:'moth'};
      S.fish = [{grade:0},{grade:0},{grade:1},{grade:1},{grade:2},{grade:3},null,null];
      S.perm = {atk:3, spd:2, gld:1}; S.prestigePts = 6; S.prestigeCount = 2;
      __GAME__.UI.syncAll(); __GAME__.autoDeploy();
      __GAME__.Battle.mode='stage'; __GAME__.Battle.resetStage();
    }""")
    pg.wait_for_timeout(2600)
    # 전장에 장애물이 2기 이상 있는 순간을 잡는다
    for _ in range(12):
        n = pg.evaluate("() => __GAME__.Battle.enemies.length + (__GAME__.Battle.boss?1:0)")
        if n >= 2: break
        pg.evaluate("() => { __GAME__.Battle.spawnTree(); }")
        pg.wait_for_timeout(500)
    pg.wait_for_timeout(500)
    pg.evaluate("() => { document.querySelector('#toastWrap').innerHTML=''; }")
    pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(SHOT, "01-main.png"))

    # ---- 무기고(도감) ----
    pg.evaluate("() => __GAME__.UI.switchTab('armory')")
    pg.wait_for_timeout(600)
    pg.screenshot(path=os.path.join(SHOT, "02-armory.png"))
    pg.evaluate("() => __GAME__.UI.switchTab('battle')")
    pg.wait_for_timeout(300)

    # ---- 뽑기 결과 ----
    pg.evaluate("() => { __GAME__.S.dia = 2400; }")
    pg.evaluate("""() => {
      const S=__GAME__.S; for(let i=6;i<16;i++) S.guns[i]=null;
      __GAME__.UI.syncGrid();
    }""")
    pg.evaluate("() => __GAME__.doPull(10)")
    pg.wait_for_timeout(900)
    pg.screenshot(path=os.path.join(SHOT, "03-gacha.png"))
    pg.evaluate("() => __GAME__.UI.switchTab('battle')")
    pg.wait_for_timeout(300)

    # ---- 수집(어항) ----
    pg.evaluate("() => __GAME__.UI.switchTab('collect')")
    pg.wait_for_timeout(600)
    pg.screenshot(path=os.path.join(SHOT, "04-collection.png"))
    pg.evaluate("() => __GAME__.UI.switchTab('battle')")

    # ---- 임무 ----
    pg.evaluate("""() => { const S=__GAME__.S;
      S.missions.daily = {kill: 150, stage: 3, merge: 6, pull: 1, ad: 0};
      __GAME__.S.mine.last = Date.now() - 5.5*3600*1000; }""")
    pg.evaluate("() => __GAME__.UI.switchTab('mission')")
    pg.wait_for_timeout(700)
    pg.evaluate("() => { document.querySelector('#toastWrap').innerHTML=''; }")
    pg.screenshot(path=os.path.join(SHOT, "05-missions.png"))

    # ---- 환생 ----
    pg.evaluate("() => __GAME__.UI.switchTab('battle')")
    pg.click("#btnPrestige")
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(SHOT, "06-prestige.png"))
    pg.evaluate("() => __GAME__.UI.switchTab('battle')")

    # ---- 상점 ----
    pg.evaluate("() => __GAME__.UI.switchTab('shop')")
    pg.wait_for_timeout(600)
    pg.screenshot(path=os.path.join(SHOT, "07-shop.png"))

    # ---- 모의 보상형 광고 (3초 시점) ----
    pg.evaluate("() => __GAME__.UI.switchTab('battle')")
    pg.evaluate("() => __GAME__.Ads.show('atk', () => {})")
    pg.wait_for_timeout(2600)
    pg.screenshot(path=os.path.join(SHOT, "08-ad.png"))

    # ---- 보스전 ----
    pg.evaluate("() => { document.querySelector('#overlay').classList.remove('on'); document.querySelector('#overlay').innerHTML=''; }")
    pg.evaluate("() => { __GAME__.FIX.setStage(15); __GAME__.Battle.startTimed('boss', 60, r => __GAME__.Panel.result(r)); }")
    pg.wait_for_timeout(3200)
    pg.evaluate("() => { document.querySelector('#toastWrap').innerHTML=''; }")
    pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(SHOT, "09-boss.png"))

    print("errors:", errs[:5])
    b.close()
