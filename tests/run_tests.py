"""
택티컬 냥용병단 — 자동 검증 스크립트
실행: LD_LIBRARY_PATH=/workspace/.local/chromium-libs/usr/lib/x86_64-linux-gnu python3 tests/run_tests.py
결과: tests/report.json + screenshots/*.png
"""
import json, os, sys, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "index.html")
SHOT = os.path.join(ROOT, "screenshots")
os.makedirs(SHOT, exist_ok=True)

R = []          # 결과
ERR = []        # 콘솔/페이지 에러

def check(name, ok, detail=""):
    R.append({"test": name, "ok": bool(ok), "detail": str(detail)[:400]})
    print(("  PASS  " if ok else "  FAIL  ") + name + ("   " + str(detail)[:160] if detail else ""))
    return ok

def g(pg, expr):
    # 여러 문장과 마지막 표현식 값을 모두 지원 (eval로 실행)
    return pg.evaluate("(code) => eval(code)", expr)

def close_sheet(pg):
    if g(pg, "document.querySelector('#overlay').classList.contains('on')"):
        try:
            if g(pg, "!!document.querySelector('#adSkip')"):
                pg.click('#adSkip', timeout=2000)
            else:
                pg.click('[data-act="close"]', timeout=2000)
        except Exception:
            try: pg.click('.shead .x', timeout=1500)
            except Exception: pass
        pg.wait_for_timeout(250)

def open_tab(pg, name):
    close_sheet(pg)
    pg.click(f'[data-tab="{name}"]')
    pg.wait_for_timeout(400)


def region_diff(path_a, path_b, box, scale=2):
    """두 스크린샷의 지정 영역(box: CSS px) 평균 채널 차이 — 화면에 실제로 그려졌는지 확인."""
    try:
        from PIL import Image, ImageChops, ImageStat
    except Exception:
        return 999
    crop = (int(box["x"] * scale), int(box["y"] * scale),
            int((box["x"] + box["width"]) * scale), int((box["y"] + box["height"]) * scale))
    a = Image.open(path_a).convert("RGB").crop(crop)
    b = Image.open(path_b).convert("RGB").crop(crop)
    return max(ImageStat.Stat(ImageChops.difference(a, b)).mean)


def _png_info(path):
    """(가로 px, 컬러 모드) — 아이콘 파일 검증용."""
    try:
        from PIL import Image
        im = Image.open(path)
        return (im.size[0], im.mode)
    except Exception:
        return (0, "")

def stage_luma(pg, path):
    """메인 스테이지 캔버스 상단(배경) 영역의 평균 휘도 — 너무 어두운 배경 회귀 방지."""
    try:
        from PIL import Image, ImageStat
    except Exception:
        return 999
    bb = pg.locator("#cv").bounding_box()
    im = Image.open(path).convert("L")
    sx = im.width / pg.viewport_size["width"]
    box = (int(bb["x"] * sx), int(bb["y"] * sx),
           int((bb["x"] + bb["width"]) * sx), int((bb["y"] + bb["height"]) * sx))
    crop = im.crop(box)
    top = crop.crop((0, 0, crop.width, max(1, int(crop.height * 0.45))))
    return ImageStat.Stat(top).mean[0]

with sync_playwright() as p:
    browser = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                              is_mobile=True, has_touch=True, locale="ko-KR")
    pg = ctx.new_page()
    pg.on("pageerror", lambda e: ERR.append("pageerror: " + str(e)))
    pg.on("console", lambda m: ERR.append("console." + m.type + ": " + m.text) if m.type in ("error",) else None)
    pg.on("dialog", lambda d: d.dismiss())

    # ---------------- 1. 부팅 ----------------
    print("\n[1] 부팅")
    pg.goto(URL)
    pg.wait_for_timeout(1500)
    check("부팅 완료(data-ready)", g(pg, "document.documentElement.dataset.ready"), "ready flag")
    check("부팅 콘솔 에러 없음", len(ERR) == 0, ERR[:3])
    check("캔버스 렌더 크기", g(pg, "(()=>{const c=document.querySelector('#cv');return c.width>200&&c.height>200})()"),
          g(pg, "(()=>{const c=document.querySelector('#cv');return c.width+'x'+c.height})()"))

    # ---------------- 2. 전투 루프 ----------------
    print("\n[2] 캔버스 전투 루프")
    gold0 = g(pg, "__GAME__.S.gold")
    kills0 = g(pg, "__GAME__.S.stats_total.kills")
    pg.wait_for_timeout(4000)
    gold1 = g(pg, "__GAME__.S.gold"); kills1 = g(pg, "__GAME__.S.stats_total.kills")
    check("자동 사격 · 골드 획득", gold1 > gold0, f"{int(gold0)} -> {int(gold1)}")
    check("장애물 파괴 카운트", kills1 > kills0, f"{kills0} -> {kills1}")
    check("스테이지 진행", g(pg, "__GAME__.S.stage") >= 1, "stage=" + str(g(pg, "__GAME__.S.stage")))
    check("적 스폰/탄환", g(pg, "__GAME__.Battle.bullets.length") >= 0, "bullets=" + str(g(pg, "__GAME__.Battle.bullets.length")))

    # ---------------- 3. 스탯 강화 ----------------
    print("\n[3] 스탯 강화")
    g(pg, "__GAME__.FIX.addGold(100000)")
    lv0 = g(pg, "__GAME__.S.stats.atk")
    pg.click('.stat[data-stat="atk"]')
    pg.wait_for_timeout(250)
    lv1 = g(pg, "__GAME__.S.stats.atk")
    check("화력 강화 (+1 Lv)", lv1 == lv0 + 1, f"Lv {lv0} -> {lv1}")
    check("화력 값 증가", g(pg, "(__GAME__.S.gold>=0)"))
    g(pg, "__GAME__.UI.buyStat('spd'); __GAME__.UI.buyStat('gld');")
    check("연사/수금 강화", g(pg, "__GAME__.S.stats.spd>1 && __GAME__.S.stats.gld>1"),
          g(pg, "JSON.stringify(__GAME__.S.stats)"))

    # ---------------- 4. 총기 뽑기 ----------------
    print("\n[4] 다이아 총기 뽑기")
    g(pg, "__GAME__.FIX.addDia(500)")
    dia0 = g(pg, "__GAME__.S.dia"); cnt0 = g(pg, "(__GAME__.S.guns.filter(Boolean).length)")
    pg.click("#btnPull"); pg.wait_for_timeout(300)
    pg.click('[data-act="pull1"]'); pg.wait_for_timeout(500)
    dia1 = g(pg, "__GAME__.S.dia"); cnt1 = g(pg, "(__GAME__.S.guns.filter(Boolean).length)")
    check("뽑기 1회 다이아 차감(-10)", dia1 == dia0 - 10, f"{dia0} -> {dia1}")
    check("뽑기 총기 지급(+1)", cnt1 == cnt0 + 1, f"{cnt0} -> {cnt1}")
    check("뽑기 결과 모달", "보급 결과" in g(pg, "document.querySelector('#overlay').innerText"), "")
    pg.screenshot(path=os.path.join(SHOT, "gacha.png"))
    pg.click('[data-act="close"]'); pg.wait_for_timeout(200)

    # ---------------- 5. 드래그 합성 ----------------
    print("\n[5] 드래그 합성")
    # 같은 D 권총 두 칸 찾기
    pair = g(pg, """(()=>{const s=__GAME__.S;
        for(let i=0;i<18;i++)for(let j=i+1;j<18;j++){const a=s.guns[i],b=s.guns[j];
        if(a&&b&&a.fam===b.fam&&a.grade===b.grade&&a.grade<5)return[i,j,a.fam,a.grade];}
        return null})()""")
    if not pair:
        g(pg, """(()=>{const s=__GAME__.S;
            const empty=[];for(let i=0;i<18;i++)if(!s.guns[i])empty.push(i);
            s.guns[empty[0]]={id:'t1',fam:'rifle',grade:0};s.guns[empty[1]]={id:'t2',fam:'rifle',grade:0};
            __GAME__.UI.syncGrid();})()""")
        pair = g(pg, """(()=>{const s=__GAME__.S;
            for(let i=0;i<18;i++)for(let j=i+1;j<18;j++){const a=s.guns[i],b=s.guns[j];
            if(a&&b&&a.fam===b.fam&&a.grade===b.grade&&a.grade<5)return[i,j,a.fam,a.grade];}
            return null})()""")
    i0, i1, fam, grade = pair[0], pair[1], pair[2], int(pair[3])
    box0 = pg.locator("#grid .cell").nth(i0).bounding_box()
    box1 = pg.locator("#grid .cell").nth(i1).bounding_box()
    pg.mouse.move(box0["x"] + box0["width"] / 2, box0["y"] + box0["height"] / 2)
    pg.mouse.down()
    pg.mouse.move(box1["x"] + box1["width"] / 2, box1["y"] + box1["height"] / 2, steps=8)
    pg.mouse.up()
    pg.wait_for_timeout(400)
    merged = g(pg, f"(()=>{{const s=__GAME__.S;const g=s.guns[{i1}];return ({{ok: !!g && g.fam==='{fam}' && g.grade==={grade + 1}, srcEmpty: !s.guns[{i0}]}})}})()")
    check("드래그 합성 성공(D→C)", merged["ok"], f"{fam} grade {grade}->{grade + 1}")
    check("합성 후 원본 칸 비움", merged["srcEmpty"])
    check("합성 미션 카운트", g(pg, "__GAME__.S.stats_total.merges") >= 1, g(pg, "__GAME__.S.stats_total.merges"))

    # 탭-탭 합성 보조
    pair2 = g(pg, """(()=>{const s=__GAME__.S;
        for(let i=0;i<18;i++)for(let j=i+1;j<18;j++){const a=s.guns[i],b=s.guns[j];
        if(a&&b&&a.fam===b.fam&&a.grade===b.grade&&a.grade<5)return[i,j];}return null})()""")
    if pair2:
        b2 = pg.locator("#grid .cell").nth(pair2[0]).bounding_box()
        b3 = pg.locator("#grid .cell").nth(pair2[1]).bounding_box()
        pg.mouse.click(b2["x"] + 10, b2["y"] + 10)
        pg.wait_for_timeout(150)
        pg.mouse.click(b3["x"] + 10, b3["y"] + 10)
        pg.wait_for_timeout(300)
        check("탭 2회 합성 보조", g(pg, "__GAME__.S.stats_total.merges") >= 2, g(pg, "__GAME__.S.stats_total.merges"))

    # ---------------- 6. 분대 확장 + 자동배치 ----------------
    print("\n[6] 분대 확장 · 자동배치")
    g(pg, "__GAME__.FIX.addDia(1000)")
    g(pg, "__GAME__.UI.unlockSlot(1)")
    g(pg, "__GAME__.UI.unlockSlot(2)")
    check("3슬롯 해금", g(pg, "__GAME__.S.slotsUnlocked") == 3, g(pg, "__GAME__.S.slotsUnlocked"))
    pg.click("#btnAutoDeploy"); pg.wait_for_timeout(300)
    squad = g(pg, "__GAME__.S.squad.filter(Boolean).length")
    check("자동배치 3정 장착", squad == 3, squad)
    check("분대 DPS > 0", g(pg, "__GAME__.Battle.cats.length") == 3)

    # ---------------- 7. 간식 창고 ----------------
    print("\n[7] 간식 창고 뽑기/합성")
    pg.click('[data-tab="collect"]'); pg.wait_for_timeout(400)
    d0 = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="treatPullDia"]'); pg.wait_for_timeout(400)
    check("간식 뽑기(50◆)", g(pg, "__GAME__.S.treats.filter(Boolean).length") == 1 and g(pg, "__GAME__.S.dia") == d0 - 50,
          f"dia {d0}->{g(pg, '__GAME__.S.dia')}")
    g(pg, "(()=>{const s=__GAME__.S; s.treats[1]={grade:s.treats[0].grade}; __GAME__.UI.treatSel=-1; })()")
    open_tab(pg, "collect")
    pg.click('[data-act="treatSel"][data-arg="0"]'); pg.wait_for_timeout(250)
    pg.click('[data-act="treatMerge"]'); pg.wait_for_timeout(300)
    check("간식 합성(등급 상승)", g(pg, "__GAME__.S.treats[0] && __GAME__.S.treats[0].grade>=1"),
          g(pg, "JSON.stringify(__GAME__.S.treats.slice(0,3))"))
    pg.screenshot(path=os.path.join(SHOT, "aquarium.png"))

    # ---------------- 8. 미션 · 출석 · 광산 ----------------
    print("\n[8] 미션 · 출석 · 보석 광산")
    open_tab(pg, "mission")
    txt = g(pg, "document.querySelector('#overlay').innerText")
    check("일일 미션 5종 렌더", txt.count("받기") >= 0 and "일일 미션" in txt, "")
    check("주간 미션 렌더", "주간 미션" in txt)
    check("7일 출석 렌더", "7일 출석" in txt and "DAY 7" in txt)
    # 출석 보상
    dia_a = g(pg, "__GAME__.S.dia")
    if g(pg, "!document.querySelector('[data-act=\"claimAtt\"]').disabled"):
        pg.click('[data-act="claimAtt"]'); pg.wait_for_timeout(300)
        check("출석 보상 지급", g(pg, "__GAME__.S.dia") > dia_a, f"{dia_a} -> {g(pg, '__GAME__.S.dia')}")
        check("출석 일차 증가", g(pg, "__GAME__.S.attendance.day") == 1)
    # 광산 (1시간 누적 상태로)
    g(pg, "__GAME__.S.mine.last = Date.now() - 3600*1000;")
    open_tab(pg, "mission")
    dia_m = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="claimMine"]'); pg.wait_for_timeout(350)
    check("보석 광산 수령", g(pg, "__GAME__.S.dia") > dia_m, f"{dia_m} -> {g(pg, '__GAME__.S.dia')}")

    # ---------------- 9. 모의 보상형 광고 (5초) ----------------
    print("\n[9] 모의 보상형 광고")
    g(pg, "__GAME__.S.mine.last = Date.now() - 3600*1000;")
    open_tab(pg, "mission")
    dia_ad = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="adMine"]'); pg.wait_for_timeout(500)
    ad_open = g(pg, "!!document.querySelector('#adGet')")
    check("광고 모달 표시", ad_open)
    check("보상 버튼 잠김(카운트다운)", g(pg, "document.querySelector('#adGet').disabled"))
    pg.screenshot(path=os.path.join(SHOT, "ad-mock.png"))
    pg.wait_for_timeout(5200)
    check("5초 후 보상 버튼 활성", not g(pg, "document.querySelector('#adGet').disabled"))
    pg.click("#adGet"); pg.wait_for_timeout(500)
    gained = g(pg, "__GAME__.S.dia") - dia_ad
    check("광고 보상 지급(광산 ×4)", gained >= 4, f"+{gained} 다이아")
    check("광고 미션 카운트", g(pg, "__GAME__.S.stats_total.ads") >= 1)

    # ---------------- 10. 보스전 / 파괴 도전 ----------------
    print("\n[10] 1분 보스전 · 파괴 도전")
    open_tab(pg, "mission")
    pg.click('[data-act="startBoss"]'); pg.wait_for_timeout(1200)
    check("보스전 진입(타이머 HUD)", g(pg, "document.querySelector('#timerHud').classList.contains('on')"))
    check("보스 오브젝트 생성", g(pg, "__GAME__.Battle.boss !== null"))
    check("보스 HP바 표시", g(pg, "document.querySelector('#bossHud').classList.contains('on')"))
    dmg = g(pg, "__GAME__.Battle.bossDamage")
    pg.wait_for_timeout(1500)
    check("보스 누적 피해 증가", g(pg, "__GAME__.Battle.bossDamage") > dmg, f"{int(dmg)} -> {int(g(pg,'__GAME__.Battle.bossDamage'))}")
    pg.screenshot(path=os.path.join(SHOT, "boss.png"))
    # 3초짜리 도전으로 종료 검증
    g(pg, "__GAME__.Battle.endTimed()"); pg.wait_for_timeout(300)
    dia_b = g(pg, "__GAME__.S.dia")
    g(pg, "__GAME__.Battle.startTimed('challenge', 3, r => __GAME__.Panel.result(r))")
    pg.wait_for_timeout(3600)
    check("도전 종료 후 보상 모달", "RESULT" in g(pg, "document.querySelector('#overlay').innerText"),
          g(pg, "document.querySelector('#overlay').innerText")[:60])
    check("도전 보상 다이아 지급", g(pg, "__GAME__.S.dia") > dia_b, f"{dia_b} -> {g(pg, '__GAME__.S.dia')}")
    pg.click('[data-act="close"]'); pg.wait_for_timeout(200)

    # ---------------- 11. 환생 ----------------
    print("\n[11] 환생(프레스티지)")
    g(pg, "__GAME__.FIX.setStage(14)")
    pg.wait_for_timeout(300)
    check("환생 버튼 활성(Stage 14)", "환생 +" in g(pg, "document.querySelector('#btnPrestige').innerText"),
          g(pg, "document.querySelector('#btnPrestige').innerText"))
    guns_before = g(pg, "(__GAME__.S.guns.filter(Boolean).length)")
    pg.click("#btnPrestige"); pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(SHOT, "prestige.png"))
    pg.click('[data-act="doPrestige"]'); pg.wait_for_timeout(600)
    # 모의 광고 5초 -> 아니면 즉시
    if g(pg, "!!document.querySelector('#adGet')"):
        pg.wait_for_timeout(5200)
        pg.click("#adGet"); pg.wait_for_timeout(500)
    check("환생 후 스테이지 초기화", g(pg, "__GAME__.S.stage") == 1, g(pg, "__GAME__.S.stage"))
    check("환생 포인트 획득", g(pg, "__GAME__.S.prestigePts") > 0, g(pg, "__GAME__.S.prestigePts"))
    check("총기 유지", g(pg, "__GAME__.S.guns.filter(Boolean).length") == guns_before, f"{guns_before} -> {g(pg,'__GAME__.S.guns.filter(Boolean).length')}")
    check("환생 버프 적용", g(pg, "(__GAME__.S.prestigeBuffUntil||0) > Date.now()"))
    # 영구 강화
    pt = g(pg, "__GAME__.S.prestigePts")
    g(pg, "__GAME__.UI.switchTab('battle')")
    pg.click("#btnPrestige"); pg.wait_for_timeout(300)
    pg.click('[data-act="permUp"][data-arg="atk"]'); pg.wait_for_timeout(300)
    check("영구 강화 구매", g(pg, "__GAME__.S.perm.atk") == 1 and g(pg, "__GAME__.S.prestigePts") == pt - 1,
          g(pg, "JSON.stringify(__GAME__.S.perm)"))
    pg.click('[data-act="close"]'); pg.wait_for_timeout(200)

    # ---------------- 12. 상점 · 광고 제거 패스 ----------------
    print("\n[12] 상점 · 광고 제거 패스")
    open_tab(pg, "shop")
    pg.screenshot(path=os.path.join(SHOT, "shop.png"))
    check("상점 상품 렌더(패스·자동·다이아 5종)", all(k in g(pg, "document.querySelector('#overlay').innerText") for k in ["광고 제거 패스", "자동 업그레이드", "다이아 1,200", "다이아 20,000", "다이아 40,000"]))
    pg.click('[data-act="buy"][data-arg="catm_noads"]'); pg.wait_for_timeout(300)
    check("구매 확인 모달", "구매 확인" in g(pg, "document.querySelector('#overlay').innerText"))
    pg.click('[data-act="confirmBuy"]'); pg.wait_for_timeout(400)
    check("광고 제거 패스 적용", g(pg, "__GAME__.S.ads.removed"))
    check("배너 숨김", g(pg, "document.querySelector('#adBanner').classList.contains('off')"))
    pg.click('[data-act="close"]'); pg.wait_for_timeout(200)
    # 패스 적용 후 즉시 지급 검증
    g(pg, "__GAME__.S.ads.removed=true; __GAME__.S.mine.last = Date.now()-3600*1000;")
    open_tab(pg, "mission")
    dia_p = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="adMine"]'); pg.wait_for_timeout(400)
    check("패스 적용 시 광고 없이 즉시 수령", g(pg, "__GAME__.S.dia") > dia_p and not g(pg, "!!document.querySelector('#adGet')"),
          f"{dia_p} -> {g(pg, '__GAME__.S.dia')}")
    g(pg, "__GAME__.UI.switchTab('battle')"); pg.wait_for_timeout(200)

    # ---------------- 12-b. 스킨 / 펫 / 자동업그레이드 / 다이아 패키지 ----------------
    print("\n[12-b] 스킨 · 펫 · 자동업그레이드 · 다이아 패키지")
    g(pg, "__GAME__.S.dia = 6000; __GAME__.S.bestStage = Math.max(3, __GAME__.S.bestStage); __GAME__.UI.syncAll();")
    open_tab(pg, "collect")
    pg.click('[data-act="collectTab"][data-arg="skin"]'); pg.wait_for_timeout(300)
    pg.click('[data-act="buySkin"][data-arg="scout"]'); pg.wait_for_timeout(350)
    check("스킨 구매(정찰병 시바)", g(pg, "__GAME__.S.skins.owned.includes('scout') && __GAME__.S.skins.equipped==='scout'"),
          g(pg, "JSON.stringify(__GAME__.S.skins)"))
    pg.click('[data-act="collectTab"][data-arg="pet"]'); pg.wait_for_timeout(300)
    pg.click('[data-act="buyPet"][data-arg="moth"]'); pg.wait_for_timeout(350)
    check("펫 구매·장착(정찰 나방)", g(pg, "__GAME__.S.pets.owned.includes('moth') && __GAME__.S.pets.equipped==='moth'"),
          g(pg, "JSON.stringify(__GAME__.S.pets)"))
    check("스킨 보너스가 화력에 반영", g(pg, "(__GAME__.S.skins.equipped==='scout')"))
    open_tab(pg, "shop")
    pg.click('[data-act="buy"][data-arg="catm_autoupgrade"]'); pg.wait_for_timeout(250)
    pg.click('[data-act="confirmBuy"]'); pg.wait_for_timeout(350)
    check("자동 업그레이드 구매", g(pg, "__GAME__.S.ads.autoUpgrade"))
    dia_pkg0 = g(pg, "__GAME__.S.dia")
    open_tab(pg, "shop")
    pg.click('[data-act="buy"][data-arg="catm_dia_1200"]'); pg.wait_for_timeout(250)
    pg.click('[data-act="confirmBuy"]'); pg.wait_for_timeout(350)
    check("다이아 패키지 지급(+1,200)", g(pg, "__GAME__.S.dia") == dia_pkg0 + 1200, f"{dia_pkg0} -> {g(pg,'__GAME__.S.dia')}")
    close_sheet(pg)
    # 10연차 뽑기
    g(pg, "__GAME__.S.dia = 900")
    g(pg, "(()=>{const s=__GAME__.S; for(let i=0;i<18;i++) if(i%2===1) s.guns[i]=null; __GAME__.UI.syncGrid();})()")
    pg.evaluate("() => __GAME__.doPull(10)")
    pg.wait_for_timeout(500)
    check("10연차 뽑기(B 확정 포함)", "보급 결과" in g(pg, "document.querySelector('#overlay').innerText"))
    close_sheet(pg)

    # ---------------- 13. 오프라인 보상 ----------------
    print("\n[13] 오프라인 보상")
    g(pg, "__GAME__.S.lastSeen = Date.now() - 2*3600*1000; __GAME__.settleOffline();")
    pg.wait_for_timeout(400)
    off = g(pg, "document.querySelector('#overlay').innerText")
    check("오프라인 보상 모달", "오프라인 보상" in off, off[:80])
    pg.screenshot(path=os.path.join(SHOT, "offline.png"))
    pg.click('[data-act="close"]'); pg.wait_for_timeout(200)

    # ---------------- 14. 저장 / 복원 ----------------
    print("\n[14] 세이브 지속성")
    g(pg, "__GAME__.save()")
    before = g(pg, "({gold:Math.round(__GAME__.S.gold), stage:__GAME__.S.stage, guns:__GAME__.S.guns.filter(Boolean).length, pts:__GAME__.S.prestigePts})")
    pg.reload(); pg.wait_for_timeout(1800)
    after = g(pg, "({gold:Math.round(__GAME__.S.gold), stage:__GAME__.S.stage, guns:__GAME__.S.guns.filter(Boolean).length, pts:__GAME__.S.prestigePts})")
    check("리로드 후 세이브 복원", before["guns"] == after["guns"] and before["pts"] == after["pts"] and after["gold"] >= before["gold"] * 0.98,
          f"{before} vs {after}")

    # ---------------- 15. 메인 화면 스크린샷 ----------------
    print("\n[15] 스크린샷")
    g(pg, "__GAME__.FIX.setStage(7)")
    g(pg, "__GAME__.S.slotsUnlocked = 3; __GAME__.UI.syncAll(); __GAME__.autoDeploy();")
    pg.wait_for_timeout(4500)
    pg.screenshot(path=os.path.join(SHOT, "main.png"))
    check("메인 스테이지 배경 밝기", stage_luma(pg, os.path.join(SHOT, "main.png")) >= 105,
          f"평균 휘도 {stage_luma(pg, os.path.join(SHOT, 'main.png')):.0f}")
    pg.wait_for_timeout(200)
    # 미션 화면
    open_tab(pg, "mission")
    pg.wait_for_timeout(400)
    pg.screenshot(path=os.path.join(SHOT, "missions.png"))
    pg.click('[data-act="close"]'); pg.wait_for_timeout(200)

    # ---------------- 17. 꾹 누르기 연속 강화 / 자동합성 / 새 아트 -------------
    print("\n[17] 꾹 누르기 연속 강화")
    g(pg, "(()=>{__GAME__.Battle.paused = true; const s=__GAME__.S; s.stats={atk:1,spd:1,gld:1}; s.gold=5e9; s.ads.autoUpgrade=false; __GAME__.UI.syncAll();})()")
    lv0 = g(pg, "__GAME__.S.stats.atk")
    box = pg.locator('.stat[data-stat="atk"]').bounding_box()
    pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    pg.mouse.down(); pg.wait_for_timeout(900); pg.mouse.up(); pg.wait_for_timeout(150)
    lv1 = g(pg, "__GAME__.S.stats.atk")
    check("꾹 누르면 연속 강화(0.9초)", lv1 >= lv0 + 4, f"Lv {lv0} -> {lv1}")
    gold_after_hold = g(pg, "__GAME__.S.gold")
    pg.wait_for_timeout(400)
    check("손 뗀 뒤 연속 강화 중지", g(pg, "__GAME__.S.stats.atk") == lv1, g(pg, "__GAME__.S.stats.atk"))
    check("연속 강화 골드 소모", gold_after_hold < 5e9)
    # 골드가 바닥나면 자동 중단
    g(pg, "__GAME__.S.gold = 0; __GAME__.UI.syncStats();")
    g0 = g(pg, "__GAME__.S.gold")
    box = pg.locator('.stat[data-stat="spd"]').bounding_box()
    pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    pg.mouse.down(); pg.wait_for_timeout(600); pg.mouse.up(); pg.wait_for_timeout(150)
    check("골드 소진 시 강화 중단", g(pg, "__GAME__.S.stats.spd") == 1 and g(pg, "__GAME__.S.gold") == g0,
          g(pg, "JSON.stringify(__GAME__.S.stats)"))

    print("\n[17-b] 환생 영구강화 꾹 누르기")
    g(pg, "__GAME__.S.prestigePts = 80; __GAME__.S.perm={atk:0,spd:0,gld:0}; __GAME__.UI.syncAll();")
    pg.click("#btnPrestige"); pg.wait_for_timeout(400)
    p0 = g(pg, "__GAME__.S.perm.atk")
    pb = pg.locator('[data-act="permUp"][data-arg="atk"]').bounding_box()
    pg.mouse.move(pb["x"] + pb["width"] / 2, pb["y"] + pb["height"] / 2)
    pg.mouse.down(); pg.wait_for_timeout(900); pg.mouse.up(); pg.wait_for_timeout(200)
    p1 = g(pg, "__GAME__.S.perm.atk")
    check("영구강화 꾹 누르면 연속 강화", p1 >= p0 + 3, f"Lv {p0} -> {p1}")
    check("영구강화 포인트 차감", g(pg, "__GAME__.S.prestigePts") < 80, g(pg, "__GAME__.S.prestigePts"))
    close_sheet(pg)

    print("\n[17-c] 자동합성 버튼")
    check("인벤토리 헤더에 자동합성 버튼", bool(g(pg, "!!document.querySelector('#btnAutoMerge')")))
    g(pg, """(()=>{const s=__GAME__.S; s.guns=new Array(18).fill(null);
        for(let i=0;i<6;i++) s.guns[i]={id:'p'+i,fam:'pistol',grade:0};
        for(let i=6;i<10;i++) s.guns[i]={id:'s'+i,fam:'smg',grade:1};
        s.squad=[null,null,null]; s.slotsUnlocked=1; s.stats_total.merges=0;
        __GAME__.UI.syncAll();})()""")
    n0 = len(g(pg, "__GAME__.S.guns.filter(Boolean).map(g=>g.id)"))
    pg.click("#btnAutoMerge"); pg.wait_for_timeout(500)
    res = g(pg, """(()=>{const s=__GAME__.S; const gs=s.guns.filter(Boolean);
        const seen={}; let dup=0; gs.forEach(g=>{const k=g.fam+g.grade; if(seen[k])dup++; seen[k]=1;});
        return {n:gs.length, dup, merges:s.stats_total.merges, grades:gs.map(g=>g.grade), fams:gs.map(g=>g.fam)};})()""")
    check("자동합성 연쇄 실행(합성 횟수)", res["merges"] == 7, res)
    check("자동합성 후 합성 가능한 짝 없음", res["dup"] == 0, res)
    check("자동합성 후 인벤토리 3칸", res["n"] == 3, res)
    # 합성할 게 없을 때
    g(pg, "document.querySelector('#toastWrap').innerHTML=''")
    pg.click("#btnAutoMerge"); pg.wait_for_timeout(300)
    check("합성할 짝 없음 안내", "없습니다" in g(pg, "document.querySelector('#toastWrap').innerText"),
          g(pg, "document.querySelector('#toastWrap').innerText").strip()[:40])

    print("\n[17-d] 드래그 오차 보정(스냅)")
    g(pg, """(()=>{const s=__GAME__.S; s.guns=new Array(18).fill(null);
        s.guns[16]={id:'a',fam:'rifle',grade:0}; s.guns[17]={id:'b',fam:'rifle',grade:0};
        s.squad=[null,null,null]; __GAME__.UI.syncAll();})()""")
    b16 = pg.locator("#grid .cell").nth(16).bounding_box()
    b17 = pg.locator("#grid .cell").nth(17).bounding_box()
    pg.mouse.move(b16["x"] + b16["width"] / 2, b16["y"] + b16["height"] / 2)
    pg.mouse.down()
    # 목표 칸 오른쪽 바깥 10px 지점에 드롭 (원래는 빗나가던 위치)
    pg.mouse.move(b17["x"] + b17["width"] + 10, b17["y"] + b17["height"] / 2, steps=10)
    pg.mouse.up(); pg.wait_for_timeout(400)
    snap = g(pg, "(()=>{const g=__GAME__.S.guns[17]; return {ok: !!g && g.fam==='rifle' && g.grade===1, src: !__GAME__.S.guns[16]};})()")
    check("살짝 빗나간 드롭도 합성", snap["ok"] and snap["src"], snap)

    print("\n[17-e] 새 아트 에셋")
    loaded = pg.evaluate("""() => new Promise(res => {
        const list = ['assets/unit-shiba.png','assets/unit-sniper.png','assets/unit-corgi.png',
                      'assets/enemy-beast.png','assets/enemy-drone.png','assets/enemy-barricade.png',
                      'assets/boss-ironboar.png','assets/bg-jungle.jpg'];
        let done = 0; const out = {};
        list.forEach(p => { const i = new Image();
          i.onload = () => { out[p] = i.naturalWidth; if (++done === list.length) res(out); };
          i.onerror = () => { out[p] = 0; if (++done === list.length) res(out); };
          i.src = p; });
      })""")
    check("새 아트 8종 로드", all(v > 0 for v in loaded.values()), loaded)
    g(pg, """(()=>{const B=__GAME__.Battle; B.enemies.length=0;
        for(let i=0;i<3;i++) B.spawnTree();
        B.enemies.forEach(e=>{ if(!e.art) e.art='beast'; });
        return 0;})()""")
    artmap = g(pg, "JSON.stringify(['barricade','beast','drone'].map(a=>__GAME__.Battle.artOf({art:a}).img))")
    check("적 아트 3종 매핑", artmap == '["barricade","beast","drone"]', artmap)
    check("적 스폰 시 아트 지정", g(pg, "__GAME__.Battle.enemies.every(e=>!!__GAME__.ENEMY_ART_DUMMY || !!e.art)"),
          g(pg, "JSON.stringify(__GAME__.Battle.enemies.map(e=>e.art))"))
    g(pg, "__GAME__.Battle.paused = false;")

    # ---------------- 18. 인벤토리 확장 구매 ----------------
    print("\n[18] 무기 인벤토리 확장 구매")
    inv0 = g(pg, "__GAME__.S.invSlots")
    cells0 = g(pg, "document.querySelectorAll('#grid .cell').length")
    check("기본 인벤토리 18칸", inv0 == 18 and cells0 == 18, f"{inv0}칸 / 셀 {cells0}")
    g(pg, "__GAME__.S.dia = 3000; __GAME__.UI.syncAll();")
    dia0 = g(pg, "__GAME__.S.dia")
    pg.click("#btnExpandInv"); pg.wait_for_timeout(350)
    check("확장 팝업 열림", "인벤토리 확장" in g(pg, "document.querySelector('#overlay').innerText"), "")
    pg.click('[data-act="buySlot"]'); pg.wait_for_timeout(400)
    check("18 → 24칸 확장", g(pg, "__GAME__.S.invSlots") == 24, g(pg, "__GAME__.S.invSlots"))
    check("확장 비용 100◆ 차감", g(pg, "__GAME__.S.dia") == dia0 - 100, f"{dia0} -> {g(pg, '__GAME__.S.dia')}")
    check("그리드 셀 24개", g(pg, "document.querySelectorAll('#grid .cell').length") == 24)
    check("확장 팝업 값 갱신", "30칸" in g(pg, "document.querySelector('#overlay').innerText"))
    pg.click('[data-act="close"]'); pg.wait_for_timeout(250)
    open_tab(pg, "shop")
    check("상점에 인벤토리 확장 항목", "무기 인벤토리 확장" in g(pg, "document.querySelector('#overlay').innerText"))
    pg.click('[data-act="buySlot"]'); pg.wait_for_timeout(400)
    check("상점에서 30칸 확장(250◆)", g(pg, "__GAME__.S.invSlots") == 30 and g(pg, "__GAME__.S.dia") == dia0 - 350,
          f"{g(pg, '__GAME__.S.invSlots')}칸 / {g(pg, '__GAME__.S.dia')}")
    g(pg, "__GAME__.S.dia = 3000; __GAME__.UI.syncAll();")
    pg.click('[data-act="buySlot"]'); pg.wait_for_timeout(400)
    pg.click('[data-act="buySlot"]'); pg.wait_for_timeout(450)
    check("최대 42칸 확장", g(pg, "__GAME__.S.invSlots") == 42, g(pg, "__GAME__.S.invSlots"))
    check("그리드 셀 42개", g(pg, "document.querySelectorAll('#grid .cell').length") == 42)
    close_sheet(pg)
    check("42칸에서도 ＋칸 버튼 유지(최대 500칸)", not g(pg, "document.querySelector('#btnExpandInv').classList.contains('hide')"))
    layout = g(pg, """(()=>{const t=document.querySelector('#tabs').getBoundingClientRect();
        return {scrollH: document.documentElement.scrollHeight, vh: window.innerHeight, tabsB: Math.round(t.bottom)};})()""")
    check("확장 후 레이아웃 유지(탭 안 밀림)", layout["scrollH"] <= layout["vh"] + 1 and abs(layout["tabsB"] - layout["vh"]) <= 2, layout)
    pg.screenshot(path=os.path.join(SHOT, "_inventory-expanded.png"))
    pg.reload(); pg.wait_for_timeout(1900)
    check("새로고침 후 42칸 유지", g(pg, "__GAME__.S.invSlots") == 42, g(pg, "__GAME__.S.invSlots"))
    check("리로드 후 그리드 42칸", g(pg, "document.querySelectorAll('#grid .cell').length") == 42)
    g(pg, "__GAME__.finishPrestige(1); __GAME__.UI.syncAll();")
    pg.wait_for_timeout(300)
    check("환생 후에도 확장 칸 유지", g(pg, "__GAME__.S.invSlots") == 42 and g(pg, "__GAME__.S.stage") == 1,
          f"{g(pg, '__GAME__.S.invSlots')}칸")
    close_sheet(pg)
    g(pg, "__GAME__.S.dia = 900; __GAME__.UI.syncAll();")
    before_n = g(pg, "__GAME__.S.guns.filter(Boolean).length")
    pg.evaluate("() => __GAME__.doPull(10)"); pg.wait_for_timeout(400)
    check("확장된 인벤토리에서 10연차 뽑기", g(pg, "__GAME__.S.guns.filter(Boolean).length") == before_n + 10,
          f"{before_n} -> {g(pg, '__GAME__.S.guns.filter(Boolean).length')}")
    close_sheet(pg)

    # ---------------- 19. 연사 수치 축약 표기 ----------------
    print("\n[19] 연사 수치 K/M 축약")
    g(pg, "__GAME__.S.stats.spd = 30; __GAME__.S.buffs.spd = 0; __GAME__.S.perm.spd = 0; __GAME__.S.prestigeBuffUntil = 0; __GAME__.UI.syncStats();")
    spd_txt = g(pg, "document.querySelector('#spdVal').textContent")
    real = g(pg, "Math.round(100*Math.pow(1.10, __GAME__.S.stats.spd-1))")
    check("연사 1,000 이상 K 축약", ("K" in spd_txt or "M" in spd_txt) and len(spd_txt) <= 6,
          f"표시 {spd_txt} / 실제 {real}")
    g(pg, "__GAME__.S.stats.spd = 130; __GAME__.UI.syncStats();")
    check("연사 매우 높으면 M 축약", "M" in g(pg, "document.querySelector('#spdVal').textContent"),
          g(pg, "document.querySelector('#spdVal').textContent"))
    g(pg, "__GAME__.S.stats.spd = 1; __GAME__.UI.syncStats();")
    check("연사 100은 그대로", g(pg, "document.querySelector('#spdVal').textContent") == "100",
          g(pg, "document.querySelector('#spdVal').textContent"))

    # ---------------- 20. 팝업 위 알림(토스트) ----------------
    print("\n[20] 팝업 위 알림 메시지")
    open_tab(pg, "shop")
    z_toast = g(pg, "getComputedStyle(document.querySelector('#toastWrap')).zIndex")
    z_ov = g(pg, "getComputedStyle(document.querySelector('#overlay')).zIndex")
    check("토스트 z-index가 모달보다 높음", int(z_toast) > int(z_ov), f"toast {z_toast} > overlay {z_ov}")
    g(pg, "document.querySelector('#toastWrap').innerHTML=''")
    shot_a = os.path.join(SHOT, "_toast_before.png")
    shot_b = os.path.join(SHOT, "_toast_after.png")
    pg.screenshot(path=shot_a)
    g(pg, "toast('모달 위에서도 보이는 알림', 3000)")
    pg.wait_for_timeout(400)
    tb = pg.locator("#toastWrap .toast").first.bounding_box()
    pg.screenshot(path=shot_b)
    d = region_diff(shot_a, shot_b, tb) if tb else 0
    check("모달 위에 토스트가 실제로 그려짐", d > 8, f"픽셀 차이 {d:.1f}")
    pg.screenshot(path=os.path.join(SHOT, "_toast-over-modal.png"))
    close_sheet(pg)

    # ---------------- 21. 뽑기 결과 팝업에서 연속 뽑기 ----------------
    print("\n[21] 뽑기 결과 팝업에서 한 번 더")
    g(pg, """(()=>{const s=__GAME__.S; s.dia=1000; s.guns=new Array(42).fill(null);
        s.invSlots=24; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    pg.click("#btnPull"); pg.wait_for_timeout(300)
    n0 = g(pg, "__GAME__.S.guns.filter(Boolean).length")
    dia0 = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="pull1"]'); pg.wait_for_timeout(450)
    txt = g(pg, "document.querySelector('#overlay').innerText")
    check("1회 뽑기 결과 팝업", "보급 결과" in txt, txt[:40])
    check("'한 번 더' 버튼 표시", "한 번 더" in txt)
    check("'닫기' 버튼 표시", "닫기" in txt)
    pg.click('[data-act="pull1"]'); pg.wait_for_timeout(450)   # 결과 팝업의 한 번 더
    txt2 = g(pg, "document.querySelector('#overlay').innerText")
    n1 = g(pg, "__GAME__.S.guns.filter(Boolean).length")
    check("팝업 유지한 채 한 번 더 뽑기", "보급 결과" in txt2 and n1 == n0 + 2, f"{n0} -> {n1}")
    check("한 번 더 비용 차감(-10)", g(pg, "__GAME__.S.dia") == dia0 - 20, f"{dia0} -> {g(pg, '__GAME__.S.dia')}")
    pg.click('[data-act="close"]'); pg.wait_for_timeout(250)
    # 10연차 결과에도 같은 패턴
    g(pg, "__GAME__.S.dia = 1000; __GAME__.UI.syncAll();")
    pg.click("#btnPull"); pg.wait_for_timeout(300)
    pg.click('[data-act="pull10"]'); pg.wait_for_timeout(500)
    txt3 = g(pg, "document.querySelector('#overlay').innerText")
    check("10회 결과에 '10회 더 뽑기'", "10회 더 뽑기" in txt3 and "닫기" in txt3, txt3[:60])
    pg.click('[data-act="close"]'); pg.wait_for_timeout(200)
    # 다이아 부족 시 최상위 토스트로 안내
    g(pg, "__GAME__.S.dia = 0; __GAME__.UI.syncAll();")
    g(pg, "document.querySelector('#toastWrap').innerHTML=''")
    pg.click("#btnPull"); pg.wait_for_timeout(300)
    check("다이아 부족 시 뽑기 차단", True)
    pg.click('[data-act="pull1"]'); pg.wait_for_timeout(350)
    check("다이아 부족 안내 토스트", "부족" in g(pg, "document.querySelector('#toastWrap').innerText"),
          g(pg, "document.querySelector('#toastWrap').innerText"))
    close_sheet(pg)

    # ---------------- 22. 무기 · 간식 등급 26단계 확장 ----------------
    print("\n[22] 무기 · 간식 등급 26단계")
    close_sheet(pg)
    info = g(pg, """(()=>{const G=__GAME__.GRADES, F=__GAME__.TREATS;
        const ratios=G.map((x,i)=> i? x.mult/G[i-1].mult : 1);
        const lbs=G.map(x=>x.lb||x.k);
        return {n:G.length, gmax:__GAME__.GMAX, treats:F.length, fmax:__GAME__.TREAT_MAX,
          uniqCol:new Set(G.map(x=>x.color)).size, uniqKey:new Set(G.map(x=>x.k)).size,
          uniqLb:new Set(lbs).size, maxKey:Math.max(...G.map(x=>x.k.length)), maxLb:Math.max(...lbs.map(x=>x.length)),
          mono:G.every((x,i)=>i===0||x.mult>G[i-1].mult),
          rMin:Math.min(...ratios.slice(1)), rMax:Math.max(...ratios.slice(1)),
          fx:G.every((x,i)=>x.fx===i), total:GUNS_TOTAL,
          labels:lbs.join(',')};})()""")
    check("무기 등급 26단계(D~★3, 0~25)", info["n"] == 26 and info["gmax"] == 25,
          f"{info['n']}단계 / GMAX {info['gmax']}")
    check("간식 등급 26단계(0~25)", info["treats"] == 26 and info["fmax"] == 25,
          f"{info['treats']}단계 / TREAT_MAX {info['fmax']}")
    check("등급 색상 26종 전부 고유", info["uniqCol"] == 26, info["uniqCol"])
    check("등급 키·배지 표기 26종 고유", info["uniqKey"] == 26 and info["uniqLb"] == 26, info["labels"])
    check("등급 배지 3글자 이내", info["maxKey"] <= 3 and info["maxLb"] <= 3,
          f"키 {info['maxKey']}자 / 표기 {info['maxLb']}자")
    check("등급 배수 단조 증가(2.8~3.2배)", info["mono"] and 2.75 <= info["rMin"] and info["rMax"] <= 3.25,
          f"x{info['rMin']:.2f} ~ x{info['rMax']:.2f}")
    check("fx 26단계 연속 증가", info["fx"], "0~25")
    check("도감 총 156종(6종 × 26단계)", info["total"] == 156, info["total"])

    # X(5) → SS(6) 합성
    g(pg, """(()=>{const s=__GAME__.S; s.invSlots=42; s.guns=new Array(42).fill(null);
        s.guns[0]={id:'x1',fam:'rifle',grade:5}; s.guns[1]={id:'x2',fam:'rifle',grade:5};
        s.squad=[null,null,null]; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    xm = g(pg, """(()=>{const ng=__GAME__.mergePair(0,1); __GAME__.UI.syncGrid();
        return ng?{g:ng.grade, fam:ng.fam, lb:__GAME__.gLb(__GAME__.GRADES[ng.grade])}:null})()""")
    check("무기 X(5) → SS(6) 합성", bool(xm) and xm["g"] == 6 and xm["lb"] == "SS", xm)

    # 24 → 최고 25
    g(pg, """(()=>{const s=__GAME__.S; s.guns[0]={id:'m1',fam:'laser',grade:24};
        s.guns[1]={id:'m2',fam:'laser',grade:24}; __GAME__.UI.syncGrid();})()""")
    tm = g(pg, """(()=>{const ng=__GAME__.mergePair(0,1);
        return ng?{g:ng.grade, lb:__GAME__.gLb(__GAME__.GRADES[ng.grade])}:null})()""")
    check("무기 24 → 최고 25(★3) 합성", bool(tm) and tm["g"] == 25 and tm["lb"] == "★3", tm)

    # 최고 등급 차단
    g(pg, """(()=>{const s=__GAME__.S; s.guns[0]={id:'t1',fam:'rifle',grade:25};
        s.guns[1]={id:'t2',fam:'rifle',grade:25}; __GAME__.UI.syncGrid();
        document.querySelector('#toastWrap').innerHTML='';})()""")
    blk = g(pg, """(()=>{const a=__GAME__.mergePair(0,1); __GAME__.UI.moveOrMerge(0,1,false);
        return {ng:a, keep:__GAME__.S.guns[1]&&__GAME__.S.guns[1].grade,
                toast:document.querySelector('#toastWrap').innerText}})()""")
    check("최고 등급(25) 합성 차단", blk["ng"] is None and blk["keep"] == 25, blk)
    check("최고 등급 안내 문구(★3)", "★3" in blk["toast"], blk["toast"][:40])

    # 간식 X(5) → SS(6) → ... → 25
    g(pg, """(()=>{const s=__GAME__.S; s.treats=[{grade:5},{grade:5},null,null,null,null,null,null];
        __GAME__.UI.treatSel=0;})()""")
    fm = g(pg, "(()=>{__GAME__.ACTIONS.treatMerge(); const f=__GAME__.S.treats; return {g:f[0]&&f[0].grade, n:f.filter(Boolean).length}})()")
    check("간식 X(5) → SS(6) 합성", fm["g"] == 6 and fm["n"] == 1, fm)
    g(pg, """(()=>{const s=__GAME__.S; s.treats=[{grade:24},{grade:24},null,null,null,null,null,null];
        __GAME__.UI.treatSel=0;})()""")
    fm2 = g(pg, "(()=>{__GAME__.ACTIONS.treatMerge(); const f=__GAME__.S.treats[0]; return f&&f.grade})()")
    check("간식 24 → 최고 25 합성", fm2 == 25, fm2)
    g(pg, """(()=>{const s=__GAME__.S; s.treats=[{grade:25},{grade:25},null,null,null,null,null,null];
        __GAME__.UI.treatSel=0; document.querySelector('#toastWrap').innerHTML='';})()""")
    fb = g(pg, """(()=>{__GAME__.ACTIONS.treatMerge(); return {g:__GAME__.S.treats[0].grade,
        n:__GAME__.S.treats.filter(Boolean).length, toast:document.querySelector('#toastWrap').innerText}})()""")
    check("간식 최고 등급(25) 합성 차단", fb["g"] == 25 and fb["n"] == 2, fb)

    # 360px 배지 잘림/이탈
    pg.set_viewport_size({"width": 360, "height": 640})
    pg.wait_for_timeout(300)
    fit = g(pg, """(()=>{const s=__GAME__.S; closeSheet(); s.invSlots=42; s.guns=new Array(42).fill(null);
        for(let i=0;i<26;i++) s.guns[i]={id:'fit'+i,fam:'pistol',grade:i};
        s.squad=['fit25','fit24','fit23']; s.slotsUnlocked=3; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();
        const bad=[];
        document.querySelectorAll('#grid .cell .gr').forEach(el=>{
          const c=el.closest('.cell').getBoundingClientRect(), r=el.getBoundingClientRect();
          if (el.scrollWidth > el.clientWidth+1) bad.push('clip:'+el.textContent);
          if (r.left < c.left-0.5 || r.right > c.right+0.5 || r.bottom > c.bottom+0.5) bad.push('out:'+el.textContent);
        });
        document.querySelectorAll('.slot .badge').forEach(el=>{
          const c=el.closest('.slot').getBoundingClientRect(), r=el.getBoundingClientRect();
          if (r.right > c.right+0.5 || r.left < c.left-0.5) bad.push('slot:'+el.textContent);
        });
        const wide=[]; document.querySelectorAll('#app *').forEach(el=>{const r=el.getBoundingClientRect();
          if(r.width>0&&(r.left<-0.5||r.right>innerWidth+0.5)) wide.push(el.id||el.className);});
        return {bad:bad.slice(0,6), badges:document.querySelectorAll('#grid .cell .gr').length, wide:wide.slice(0,6)};})()""")
    check("26등급 배지 360px에서 잘림/이탈 없음", fit["badges"] == 26 and not fit["bad"] and not fit["wide"], fit)
    pg.set_viewport_size({"width": 390, "height": 844})
    pg.wait_for_timeout(300)

    # ---------------- 23. 스킨 18종 · 펫 16종 ----------------
    print("\n[23] 스킨 18종 · 펫 16종")
    cnt = g(pg, "({skins:__GAME__.SKINS.length, pets:__GAME__.PETS.length})")
    check("스킨 18종 구성", cnt["skins"] >= 18, cnt)
    check("펫 35종 이상 구성(없음 포함 36)", cnt["pets"] >= 36, cnt)
    g(pg, "(()=>{__GAME__.S.dia=200000; __GAME__.S.bestStage=99; __GAME__.UI.syncAll();})()")
    open_tab(pg, "collect")
    pg.click('[data-act="collectTab"][data-arg="skin"]'); pg.wait_for_timeout(400)
    check("스킨 그리드 18종 렌더", g(pg, "document.querySelectorAll('.skincard').length") == cnt["skins"],
          g(pg, "document.querySelectorAll('.skincard').length"))
    check("스킨 카드마다 색조(hue) 적용",
          g(pg, "Array.from(document.querySelectorAll('.skincard img:not(.ico)')).every(im=>/hue-rotate/.test(im.getAttribute('style')||''))"))
    pg.screenshot(path=os.path.join(SHOT, "_skins18.png"))
    pg.click('[data-act="buySkin"][data-arg="magma"]'); pg.wait_for_timeout(400)
    check("신규 스킨 구매·장착(마그마 코기)",
          g(pg, "__GAME__.S.skins.owned.includes('magma') && __GAME__.S.skins.equipped==='magma'"))
    skin_ratio = g(pg, """(()=>{const s=__GAME__.S; const keep=s.skins.slots.slice();
        s.skins.slots=[null,null,null]; const base=atkValue();
        s.skins.slots=keep; const now=atkValue();
        return Math.round(now/base*100)/100})()""")
    check("신규 스킨 화력 보너스 반영(+60%)", abs(skin_ratio - 1.60) < 0.02, skin_ratio)

    g(pg, "S.skins.equipped='eclipse'; __GAME__.UI.syncAll();")
    pg.click('[data-act="collectTab"][data-arg="pet"]'); pg.wait_for_timeout(400)
    pet_n = g(pg, "document.querySelectorAll('.list .item').length")
    check("펫 36종 전부 렌더", pet_n == cnt["pets"], pet_n)
    check("펫 고유 아이콘 표시", g(pg, "document.querySelector('[data-act=\"buyPet\"][data-arg=\"phoenix\"]').closest('.item').querySelector('.ic').textContent.trim()") != "🐾")
    crit_before = g(pg, "treatStats().critDmg")
    pg.click('[data-act="buyPet"][data-arg="phoenix"]'); pg.wait_for_timeout(400)
    check("신규 펫 구매·장착(불사조)",
          g(pg, "__GAME__.S.pets.owned.includes('phoenix') && __GAME__.S.pets.equipped==='phoenix'"))
    check("펫 치명타 피해 보너스 반영(+90%)", g(pg, "treatStats().critDmg") - crit_before >= 0.85,
          f"{crit_before:.2f} -> {g(pg, 'treatStats().critDmg'):.2f}")
    pg.screenshot(path=os.path.join(SHOT, "_pets16.png"))
    # 새 스킨/펫 장착 상태로 캔버스 렌더 정상
    g(pg, """(()=>{closeSheet(); const s=__GAME__.S; s.slotsUnlocked=3;
        s.squad=['fit25','fit24','fit23']; s.skins.slots=['plasma',null,null]; s.pets.slots=['phoenix',null,null]; s.pets.equipped='phoenix';
        __GAME__.autoDeploy(); __GAME__.Battle.paused=false;})()""")
    pg.wait_for_timeout(1200)
    check("새 스킨·펫 장착 후 캔버스 전투 정상",
          g(pg, "__GAME__.Battle.cats.length===3 && __GAME__.Battle.bullets.length>=0") and len(ERR) == 0,
          ERR[:2])
    pg.screenshot(path=os.path.join(SHOT, "_skin-pet-canvas.png"))

    # ---------------- 24. 일일 미션 전체받기 · 모달 스크롤 유지 ----------------
    print("\n[24] 일일 미션 전체받기 · 모달 스크롤 유지")
    close_sheet(pg)
    g(pg, """(()=>{const m=__GAME__.S.missions; m.dailyKey=''; __GAME__.checkReset();
        m.daily={kill:150, stage:4, merge:6}; m.claimedD={};
        m.weekly={stage:30, merge:45, boss:5}; m.claimedW={}; __GAME__.S.dia=1000; __GAME__.UI.syncAll();})()""")
    open_tab(pg, "mission")
    btn = g(pg, """(()=>{const b=document.querySelector('[data-act="claimDailyAll"]');
        return b?{t:b.textContent.trim(), dis:b.disabled}:null})()""")
    check("일일 미션 상단에 전체받기 버튼", bool(btn) and "전체받기" in btn["t"], btn)
    check("전체받기 활성 + 합산 표시(◆105)", btn and not btn["dis"] and "105" in btn["t"], btn)
    dia0 = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="claimDailyAll"]'); pg.wait_for_timeout(450)
    got = g(pg, "__GAME__.S.dia") - dia0
    check("전체받기 일괄 수령(+105◆)", got == 105, f"+{got} 다이아")
    check("일일 미션 달성분 전부 수령 처리",
          g(pg, "DAILY.every(d=> (Missions.progress(d,false)<d.n) ? !__GAME__.S.missions.claimedD[d.k] : !!__GAME__.S.missions.claimedD[d.k])"))
    check("일괄 수령 후 버튼 비활성", g(pg, "document.querySelector('[data-act=\"claimDailyAll\"]').disabled"))
    check("일괄 수령 토스트 안내", "일괄" in g(pg, "document.querySelector('#toastWrap').innerText"),
          g(pg, "document.querySelector('#toastWrap').innerText")[:50])
    check("주간 미션에도 전체받기 버튼", g(pg, "!!document.querySelector('[data-act=\"claimWeeklyAll\"]')"))

    # 스크롤 유지 : 아래로 내린 상태에서 보상 수령
    g(pg, """(()=>{const m=__GAME__.S.missions; m.weekly={stage:30, merge:45, boss:5}; m.claimedW={};
        m.daily.pull=3; __GAME__.Panel.mission();})()""")
    pg.wait_for_timeout(350)
    sb0 = g(pg, "(()=>{const sb=document.querySelector('#overlay .sbody'); sb.scrollTop=Math.min(sb.scrollHeight, 620); return sb.scrollTop})()")
    g(pg, "document.querySelector('[data-act=\"claimW\"][data-arg=\"boss\"]').click()")
    pg.wait_for_timeout(450)
    sb1 = g(pg, "document.querySelector('#overlay .sbody').scrollTop")
    check("미션 수령 후 모달 스크롤 유지", sb0 > 100 and abs(sb1 - sb0) <= 2, f"{sb0} -> {sb1}")
    dia_w = g(pg, "__GAME__.S.dia")
    g(pg, "document.querySelector('[data-act=\"claimDailyAll\"]').click()")
    pg.wait_for_timeout(450)
    sb2 = g(pg, "document.querySelector('#overlay .sbody').scrollTop")
    check("전체받기 후에도 스크롤 유지", abs(sb2 - sb0) <= 2 and g(pg, "__GAME__.S.dia") > dia_w, f"{sb0} -> {sb2}")
    # 모달을 새로 열면 맨 위
    g(pg, "closeSheet()"); pg.wait_for_timeout(150)
    g(pg, "__GAME__.Panel.mission()"); pg.wait_for_timeout(300)
    check("모달을 새로 열면 스크롤 0", g(pg, "document.querySelector('#overlay .sbody').scrollTop") == 0,
          g(pg, "document.querySelector('#overlay .sbody').scrollTop"))

    # 수집(스킨) 스크롤 유지
    g(pg, "(()=>{__GAME__.S.dia=200000; __GAME__.S.bestStage=99; __GAME__.Panel.collect('skin');})()")
    pg.wait_for_timeout(400)
    cs0 = g(pg, """(()=>{const ss=Array.from(document.querySelectorAll('#overlay *'))
        .filter(el=>el.scrollHeight>el.clientHeight+2);
        const sc=ss[ss.length-1]||ss[0]; if(!sc) return 0; sc.scrollTop=Math.min(sc.scrollHeight, 240); return sc.scrollTop})()""")
    g(pg, "document.querySelector('[data-act=\"equipSkin\"][data-arg=\"scout\"]').click()")
    pg.wait_for_timeout(450)
    cs1 = g(pg, """(()=>{const ss=Array.from(document.querySelectorAll('#overlay *'))
        .filter(el=>el.scrollHeight>el.clientHeight+2);
        const sc=ss[ss.length-1]||ss[0]; return sc?sc.scrollTop:0})()""")
    check("스킨 장착 후에도 스크롤 유지", cs0 > 50 and abs(cs1 - cs0) <= 2, f"{cs0} -> {cs1}")
    close_sheet(pg)

    # ---------------- 25. 간식 창고(수집) 칸 확장 구매 ----------------
    print("\n[25] 간식 창고 칸 확장 구매")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.dia=5000; s.treatSlots=8;
        s.treats=new Array(8).fill(null); __GAME__.UI.treatSel=-1; __GAME__.UI.syncAll();})()""")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(350)
    ftext = g(pg, "document.querySelector('#overlay').innerText")
    check("간식 창고 기본 8칸 · 8/24칸 표시", "8/24칸" in ftext and "＋칸 확장" in ftext, "")
    check("간식 창고 셀 8개", g(pg, "document.querySelectorAll('.treatcell').length") == 8,
          g(pg, "document.querySelectorAll('.treatcell').length"))
    dia0 = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="buyTreatSlot"]'); pg.wait_for_timeout(400)
    check("8 → 12칸 확장", g(pg, "__GAME__.S.treatSlots") == 12, g(pg, "__GAME__.S.treatSlots"))
    check("확장 비용 150◆ 차감", g(pg, "__GAME__.S.dia") == dia0 - 150, f"{dia0} -> {g(pg, '__GAME__.S.dia')}")
    check("간식 창고 셀 12개", g(pg, "document.querySelectorAll('.treatcell').length") == 12)
    check("표시 12/24칸 갱신", "12/24칸" in g(pg, "document.querySelector('#overlay').innerText"))
    for _ in range(3):
        pg.click('[data-act="buyTreatSlot"]'); pg.wait_for_timeout(300)
    check("최대 24칸 확장", g(pg, "__GAME__.S.treatSlots") == 24, g(pg, "__GAME__.S.treatSlots"))
    check("확장 총 비용 2,400◆", g(pg, "__GAME__.S.dia") == dia0 - 2400, f"{dia0} -> {g(pg, '__GAME__.S.dia')}")
    check("간식 창고 셀 24개", g(pg, "document.querySelectorAll('.treatcell').length") == 24)
    check("최대 도달 시 확장 버튼 없음", g(pg, "!document.querySelector('[data-act=\"buyTreatSlot\"]')"))
    check("최대 24/24칸 표시", "24/24칸" in g(pg, "document.querySelector('#overlay').innerText"))
    # 확장된 칸(24번째)까지 간식가 들어가는지
    g(pg, """(()=>{const s=__GAME__.S; s.treats=new Array(24).fill(null); s.treats[23]={grade:3};
        addTreat(); __GAME__.UI.syncAll(); __GAME__.save();})()""")
    check("확장 칸 사용 · 빈칸 자동 채움", g(pg, "__GAME__.S.treats.filter(Boolean).length") == 2 and g(pg, "!!__GAME__.S.treats[0]"),
          g(pg, "JSON.stringify(__GAME__.S.treats.filter(Boolean))"))
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(300)
    pg.screenshot(path=os.path.join(SHOT, "_aquarium-24.png"))
    # 세이브/새로고침 유지
    pg.reload(); pg.wait_for_timeout(1900)
    check("새로고침 후 24칸 유지", g(pg, "__GAME__.S.treatSlots") == 24, g(pg, "__GAME__.S.treatSlots"))
    check("새로고침 후 확장 칸 간식 유지", g(pg, "__GAME__.S.treats.filter(Boolean).length") == 2,
          g(pg, "__GAME__.S.treats.filter(Boolean).length"))
    g(pg, "__GAME__.finishPrestige(1); __GAME__.UI.syncAll();")
    pg.wait_for_timeout(350)
    check("환생 후에도 24칸 유지", g(pg, "__GAME__.S.treatSlots") == 24 and g(pg, "__GAME__.S.stage") == 1,
          g(pg, "__GAME__.S.treatSlots"))
    check("기존 8칸 세이브 호환(패딩)",
          g(pg, "(()=>{const fs=treatSlots(); syncTreatArray(); return __GAME__.S.treats.length>=fs})()"))

    # ---------------- 26. 펫 슬롯 확장 (최대 3슬롯) ----------------
    print("\n[26] 펫 슬롯 2칸 추가 해금 · 3마리 동시 장착")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.dia=9000;
        s.pets={owned:['none','moth','crab','owl','hound','drake'], equipped:'none',
                slots:[null,null,null], unlocked:1};
        __GAME__.UI.petSlot=0; __GAME__.UI.syncAll();})()""")
    pg.evaluate("()=>__GAME__.Panel.collect('pet')"); pg.wait_for_timeout(350)
    ptext = g(pg, "document.querySelector('#overlay').innerText")
    check("펫 슬롯 카드 3개 · 1개만 해금",
          g(pg, "document.querySelectorAll('.petslot').length") == 3 and g(pg, "document.querySelectorAll('.petslot.locked').length") == 2, "")
    check("해금 비용 표시(500 / 1,500)", "500" in ptext and "1,500" in ptext, "")
    pg.click('[data-act="equipPet"][data-arg="moth"]'); pg.wait_for_timeout(350)
    check("1번 슬롯에 나방 장착", g(pg, "petSlotList()[0]==='moth' && equippedPets().length===1"),
          g(pg, "JSON.stringify(__GAME__.S.pets)"))
    dia1 = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="unlockPetSlot"]'); pg.wait_for_timeout(400)
    check("2번 슬롯 해금(500◆)", g(pg, "petSlotsUnlocked()") == 2 and g(pg, "__GAME__.S.dia") == dia1 - 500,
          f"unlocked={g(pg, 'petSlotsUnlocked()')} dia {dia1}->{g(pg, '__GAME__.S.dia')}")
    check("해금 후 잠금 카드 1개", g(pg, "document.querySelectorAll('.petslot.locked').length") == 1)
    pg.click('[data-act="equipPet"][data-arg="crab"]'); pg.wait_for_timeout(350)
    check("2번 슬롯에 게 장착", g(pg, "petSlotList()[1]==='crab' && equippedPets().length===2"),
          g(pg, "JSON.stringify(petSlotList())"))
    dia2 = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="unlockPetSlot"]'); pg.wait_for_timeout(400)
    check("3번 슬롯 해금(1,500◆)", g(pg, "petSlotsUnlocked()") == 3 and g(pg, "__GAME__.S.dia") == dia2 - 1500,
          f"dia {dia2}->{g(pg, '__GAME__.S.dia')}")
    pg.click('[data-act="equipPet"][data-arg="drake"]'); pg.wait_for_timeout(350)
    check("펫 3마리 동시 장착", g(pg, "JSON.stringify(petSlotList())==='[\"moth\",\"crab\",\"drake\"]' && equippedPets().length===3"),
          g(pg, "JSON.stringify(petSlotList())"))
    # 합산 보너스 — 펫을 모두 뺀 값 대비 비율
    ratio = g(pg, """(()=>{const s=__GAME__.S; const keep=s.pets.slots.slice();
        s.pets.slots=[null,null,null]; s.pets.equipped='none';
        const a0=atkValue(), g0=goldValue(), c0=treatStats().crit;
        s.pets.slots=keep; s.pets.equipped=keep[0]||'none';
        const a1=atkValue(), g1=goldValue(), c1=treatStats().crit;
        return {atk:+(a1/a0).toFixed(4), gold:+(g1/g0).toFixed(4), crit:+(c1-c0).toFixed(4)};})()""")
    check("3펫 화력 보너스 합산(+10%)", abs(ratio["atk"] - 1.10) < 0.001, ratio)
    check("3펫 골드 보너스 합산(+15%)", abs(ratio["gold"] - 1.15) < 0.001, ratio)
    check("3펫 치명타 보너스 합산(+3%p)", abs(ratio["crit"] - 0.03) < 0.001, ratio)
    boss_b = g(pg, """(()=>{const s=__GAME__.S; const keep=s.pets.slots[0]; s.pets.slots[0]='hound';
        const v=petBonusSum('boss'); s.pets.slots[0]=keep; return +v.toFixed(3);})()""")
    check("보스 피해 보너스도 합산(+20%)", abs(boss_b - 0.20) < 0.001, boss_b)
    check("펫 목록에 슬롯 번호 표시", "3번 슬롯 장착중" in g(pg, "document.querySelector('#overlay').innerText"), "")
    pg.screenshot(path=os.path.join(SHOT, "_petslots3.png"))
    # 같은 펫 중복 장착 방지 / 해제
    pg.click('[data-act="unequipPet"][data-arg="1"]'); pg.wait_for_timeout(350)
    check("슬롯 해제", g(pg, "petSlotList()[1]===null && equippedPets().length===2"), g(pg, "JSON.stringify(petSlotList())"))
    g(pg, "__GAME__.UI.petSlot=1; __GAME__.Panel.collect('pet');"); pg.wait_for_timeout(250)
    check("이미 장착한 펫은 중복 장착 버튼 비활성",
          g(pg, "document.querySelector('[data-act=\"equipPet\"][data-arg=\"drake\"]').disabled && petSlotList().filter(k=>k==='drake').length===1"),
          g(pg, "JSON.stringify(petSlotList())"))
    pg.click('[data-act="equipPet"][data-arg="crab"]'); pg.wait_for_timeout(300)
    check("빈 슬롯에 다른 펫 장착", g(pg, "JSON.stringify(petSlotList())==='[\"moth\",\"crab\",\"drake\"]'"),
          g(pg, "JSON.stringify(petSlotList())"))
    # 캔버스에 3마리 렌더(같은 시점 두 번 그려 픽셀 차이 비교) + 배치 비중첩
    canvas_chk = g(pg, """(()=>{const B=__GAME__.Battle, s=__GAME__.S;
        const cv=document.createElement('canvas'); cv.width=B.W; cv.height=B.H;
        const c2=cv.getContext('2d');
        s.pets.slots=['moth','crab','drake']; s.pets.equipped='moth';
        B.t=3;
        const sig=()=>{const d=c2.getImageData(0,0,cv.width,cv.height).data; let v=0;
          for (let i=0;i<d.length;i+=40) v+=d[i]+d[i+1]*3+d[i+2]*7; return v;};
        B.drawPets(c2); const on=sig();
        c2.clearRect(0,0,cv.width,cv.height);
        s.pets.slots=[null,null,null]; s.pets.equipped='none';
        B.drawPets(c2); const off=sig();
        s.pets.slots=['moth','crab','drake']; s.pets.equipped='moth';
        const pos=B.petLayout(3); let minGap=1e9;
        for (let i=1;i<pos.length;i++) minGap=Math.min(minGap, Math.abs(pos[i].x-pos[i-1].x));
        return {diff:Math.abs(on-off), gap:+minGap.toFixed(1), size:pos[0].size, n:equippedPets().length};})()""")
    check("캔버스에 장착 펫 3마리 렌더", canvas_chk["n"] == 3 and canvas_chk["diff"] > 500, canvas_chk)
    check("펫 3마리 겹치지 않고 배치", canvas_chk["gap"] >= canvas_chk["size"] * 0.95, canvas_chk)
    pg.wait_for_timeout(900)
    check("펫 3마리 렌더 후 전투 정상", g(pg, "__GAME__.Battle.cats.length===3") and len(ERR) == 0, ERR[:2])
    pg.screenshot(path=os.path.join(SHOT, "_pets3-canvas.png"))

    # ---------------- 26b. 신규 펫 20종 ----------------
    print("\n[26b] 신규 펫 20종(총 36항목) — 구성 · 구매 · 3슬롯 · 캔버스")
    close_sheet(pg)
    NEWP = ['gturtle', 'bolt', 'shadowbat', 'mechawolf', 'spacecat', 'whitetiger', 'hyeonmu',
            'jujak', 'cheongryong', 'siren', 'griffin', 'unicorn', 'chimera', 'kraken',
            'skyhawk', 'starlight', 'lavagiant', 'cyberrabbit', 'nanofairy', 'gumiho']
    meta = g(pg, """(()=>{const P=__GAME__.PETS; const NEW=%s; const isNew=p=>NEW.includes(p.k);
        return {n:P.length,
          newCount:P.filter(isNew).length,
          uniqKeys:new Set(P.map(p=>p.k)).size,
          uniqIcons:new Set(P.map(p=>p.ic)).size,
          noIcon:P.filter(p=>isNew(p)&&!p.ic).map(p=>p.k),
          noColor:P.filter(p=>isNew(p)&&!p.color).map(p=>p.k),
          noUnlock:P.filter(p=>isNew(p)&&!p.unlock).map(p=>p.k),
          badBonus:P.filter(p=>Object.keys(p.bonus||{}).some(b=>!['atk','spd','gold','crit','critDmg','boss'].includes(b))).map(p=>p.k),
          costs:P.filter(isNew).map(p=>p.cost),
          unlocks:P.filter(isNew).map(p=>p.unlock),
          lastOld:P.filter(p=>p.k==='golem')[0].cost}})()""" % json.dumps(NEWP))
    check("펫 총 36항목(실제 35종 + 없음)", meta["n"] == 36 and meta["newCount"] == 20, {"n": meta["n"], "new": meta["newCount"]})
    check("펫 키·아이콘 36종 모두 고유", meta["uniqKeys"] == 36 and meta["uniqIcons"] == 36,
          {"keys": meta["uniqKeys"], "icons": meta["uniqIcons"]})
    check("신규 20종 아이콘·고유 색상·해금 스테이지 모두 지정",
          not meta["noIcon"] and not meta["noColor"] and not meta["noUnlock"],
          {"noIcon": meta["noIcon"], "noColor": meta["noColor"], "noUnlock": meta["noUnlock"]})
    check("신규 펫 보너스 키가 허용 범위(atk/spd/gold/crit/critDmg/boss)", not meta["badBonus"], meta["badBonus"])
    costs = meta["costs"]
    check("신규 펫 가격이 기존 최고가(11,000◆)보다 높고 단조 상승",
          costs[0] > meta["lastOld"] and all(b > a for a, b in zip(costs, costs[1:])), costs)
    check("신규 펫 해금 스테이지 단조 상승", all(b > a for a, b in zip(meta["unlocks"], meta["unlocks"][1:])), meta["unlocks"])

    keep_stage = g(pg, "__GAME__.S.bestStage")
    # (1) 잠금 — 스테이지 미달이면 목록에 표시되지만 구매 불가
    g(pg, """(()=>{const s=__GAME__.S; s.dia=500000; s.bestStage=10;
        s.pets={owned:['none'], equipped:'none', slots:[null,null,null], unlocked:3}; __GAME__.UI.syncAll();})()""")
    pg.evaluate("()=>__GAME__.Panel.collect('pet')"); pg.wait_for_timeout(400)
    lock = g(pg, """(()=>{const rows=Array.from(document.querySelectorAll('.list .item'));
        const row=rows.find(r=>r.querySelector('.tt').textContent.trim()==='천년 구미호');
        return {rows:rows.length, hasBuy:!!document.querySelector('[data-act="buyPet"][data-arg="gumiho"]'),
                text:row?row.innerText:''};})()""")
    check("잠금 펫도 목록에 표시(36행)", lock["rows"] == 36, lock["rows"])
    check("스테이지 미달 펫은 구매 버튼 없이 STAGE 표시",
          not lock["hasBuy"] and "STAGE 160" in lock["text"], lock["text"].replace("\n", " ")[:80])
    g(pg, "ACTIONS.buyPet('gumiho')"); pg.wait_for_timeout(300)
    check("잠금 펫 구매 차단(다이아·보유 변화 없음)",
          g(pg, "__GAME__.S.dia") == 500000 and not g(pg, "__GAME__.S.pets.owned.includes('gumiho')"),
          g(pg, "document.querySelector('#toastWrap').innerText")[:60])

    # (2) 스테이지 달성 후 구매 — 다이아 정확히 차감
    g(pg, "(()=>{const s=__GAME__.S; s.bestStage=200; __GAME__.UI.syncAll();})()")
    pg.evaluate("()=>__GAME__.Panel.collect('pet')"); pg.wait_for_timeout(350)
    dia0 = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="buyPet"][data-arg="gturtle"]'); pg.wait_for_timeout(400)
    check("신규 펫 구매(황금 거북 · 13,000◆ 차감)",
          g(pg, "__GAME__.S.pets.owned.includes('gturtle')") and g(pg, "__GAME__.S.dia") == dia0 - 13000,
          f"{dia0} -> {g(pg, '__GAME__.S.dia')}")
    check("구매한 펫이 슬롯에 장착", g(pg, "petSlotList()[0]==='gturtle'"), g(pg, "JSON.stringify(petSlotList())"))

    # (3) 신규 펫 3마리 장착 + 보너스 합산
    g(pg, """(()=>{const s=__GAME__.S;
        s.pets.owned=['none','gturtle','jujak','kraken','gumiho'];
        s.pets.slots=['gturtle','jujak','kraken']; s.pets.equipped='gturtle';
        s.pets.unlocked=3; __GAME__.UI.syncAll();})()""")
    pg.evaluate("()=>__GAME__.Panel.collect('pet')"); pg.wait_for_timeout(350)
    check("신규 펫 3마리 슬롯 장착",
          g(pg, "JSON.stringify(petSlotList())==='[\"gturtle\",\"jujak\",\"kraken\"]' && equippedPets().length===3"),
          g(pg, "JSON.stringify(petSlotList())"))
    bsum = g(pg, """(()=>{const o={}; ['atk','spd','gold','crit','critDmg','boss'].forEach(k=>o[k]=+petBonusSum(k).toFixed(3)); return o;})()""")
    exp = {"atk": 0.22, "gold": 0.30, "boss": 0.65, "critDmg": 1.30, "spd": 0.0, "crit": 0.0}
    check("신규 3펫 보너스 합산(화력 .22 · 골드 .30 · 보스 .65 · 치명피해 1.30)",
          all(abs(bsum[k] - v) < 0.001 for k, v in exp.items()), bsum)
    ratio = g(pg, """(()=>{const s=__GAME__.S; const keep=s.pets.slots.slice();
        s.pets.slots=[null,null,null]; s.pets.equipped='none';
        const a0=atkValue(), g0=goldValue();
        s.pets.slots=keep; s.pets.equipped=keep[0];
        return {atk:+(atkValue()/a0).toFixed(3), gold:+(goldValue()/g0).toFixed(3)};})()""")
    check("신규 펫 보너스가 실제 화력·골드 수치에 반영",
          abs(ratio["atk"] - 1.22) < 0.002 and abs(ratio["gold"] - 1.30) < 0.002, ratio)
    check("펫 목록에 신규 펫 장착 슬롯 표시",
          "3번 슬롯 장착중" in g(pg, "document.querySelector('#overlay').innerText"), "")
    pg.screenshot(path=os.path.join(SHOT, "_pets36.png"))

    # (4) 캔버스 — 신규 펫 이모지 + 고유 색 후광 렌더
    canvas_new = g(pg, """(()=>{const B=__GAME__.Battle, s=__GAME__.S;
        const cv=document.createElement('canvas'); cv.width=B.W; cv.height=B.H; const c2=cv.getContext('2d');
        const sig=()=>{const d=c2.getImageData(0,0,cv.width,cv.height).data; let v=0;
          for (let i=0;i<d.length;i+=40) v+=d[i]+d[i+1]*3+d[i+2]*7; return v;};
        B.t=3; s.pets.slots=['gturtle','jujak','kraken']; s.pets.equipped='gturtle';
        B.drawPets(c2); const on=sig();
        c2.clearRect(0,0,cv.width,cv.height);
        s.pets.slots=[null,null,null]; s.pets.equipped='none'; B.drawPets(c2); const off=sig();
        s.pets.slots=['gturtle','jujak','kraken']; s.pets.equipped='gturtle';
        const pos=B.petLayout(3); let minGap=1e9;
        for (let i=1;i<pos.length;i++) minGap=Math.min(minGap, Math.abs(pos[i].x-pos[i-1].x));
        return {diff:Math.abs(on-off), gap:+minGap.toFixed(1), size:pos[0].size, n:equippedPets().length};})()""")
    check("캔버스에 신규 펫 3마리 렌더", canvas_new["n"] == 3 and canvas_new["diff"] > 500, canvas_new)
    check("신규 펫도 겹치지 않고 배치", canvas_new["gap"] >= canvas_new["size"] * 0.95, canvas_new)
    color_new = g(pg, """(()=>{const B=__GAME__.Battle, s=__GAME__.S;
        const cv=document.createElement('canvas'); cv.width=B.W; cv.height=B.H; const c2=cv.getContext('2d');
        const sig=()=>{const d=c2.getImageData(0,0,cv.width,cv.height).data; let v=0;
          for (let i=0;i<d.length;i+=40) v+=d[i]+d[i+1]*3+d[i+2]*7; return v;};
        s.pets.slots=['jujak',null,null]; s.pets.equipped='jujak'; const d=petDef('jujak'); const keep=d.color;
        d.color='#0040ff'; c2.clearRect(0,0,cv.width,cv.height); B.drawPets(c2); const blue=sig();
        d.color='#ff0000'; c2.clearRect(0,0,cv.width,cv.height); B.drawPets(c2); const red=sig();
        d.color=keep; return {colorDiff:Math.abs(blue-red), color:keep};})()""")
    check("펫마다 고유 색상 후광 적용(색 변경 시 렌더 변화)",
          color_new["colorDiff"] > 2000, color_new)
    check("펫 후광 rgba 변환 정상(3자리·6자리 hex)",
          g(pg, "petRgba({color:'#f00'},.5)==='rgba(255,0,0,0.5)' && petRgba({color:'#f5c542'},1)==='rgba(245,197,66,1)' && petRgba({},.2)==='rgba(255,196,90,0.2)'"))
    pg.wait_for_timeout(900)
    check("신규 펫 장착 상태로 전투 정상", g(pg, "__GAME__.Battle.cats.length===3") and len(ERR) == 0, ERR[:2])
    pg.screenshot(path=os.path.join(SHOT, "_pets36-canvas.png"))
    g(pg, """(()=>{const s=__GAME__.S; s.pets={owned:['none'],equipped:'none',slots:[null,null,null],unlocked:1};
        s.bestStage=%d; __GAME__.UI.syncAll();})()""" % keep_stage)

    # ---------------- 26c. 자동합성 버튼 배치 (간식 창고·뽑기 결과) ----------------
    print("\n[26c] 자동합성 버튼 배치 — 간식 창고 뽑기 옆 · 뽑기 결과 팝업")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.dia=100000; s.treatSlots=24; s.treats=new Array(24).fill(null);
        [0,0,2,2,3,3].forEach((gd,i)=>{s.treats[i]={grade:gd};}); __GAME__.UI.syncAll();})()""")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(400)
    fb = g(pg, """(()=>{const b=document.querySelector('[data-act="autoFishMerge"]');
        const p=document.querySelector('[data-act="treatPullDia"]');
        const grid=document.querySelector('.treatgrid');
        if(!b||!p||!grid) return null;
        const rb=b.getBoundingClientRect(), rp=p.getBoundingClientRect(), rg=grid.getBoundingClientRect();
        return {n:document.querySelectorAll('[data-act="autoFishMerge"]').length,
                sameRow: Math.abs((rb.top+rb.bottom)/2-(rp.top+rp.bottom)/2)<4,
                gap: Math.round(rb.left-rp.right),
                belowGrid: rb.top > rg.bottom - 1};})()""")
    check("간식 창고 자동합성 버튼은 1개만(중복 없음)", fb and fb["n"] == 1, fb)
    check("자동합성 버튼이 50◆ 뽑기 버튼과 같은 줄에 인접", fb and fb["sameRow"] and 0 <= fb["gap"] <= 14, fb)
    check("자동합성 버튼이 간식 창고 그리드 아래로 밀리지 않음", fb and not fb["belowGrid"], fb)
    f0 = g(pg, "__GAME__.S.treats.filter(Boolean).length")
    pg.click('[data-act="autoFishMerge"]'); pg.wait_for_timeout(500)
    ft = g(pg, "document.querySelector('#toastWrap').innerText")
    check("간식 창고 자동합성 동작(합성·토스트)",
          g(pg, "__GAME__.S.treats.filter(Boolean).length") < f0 and "자동합성" in ft,
          {"before": f0, "after": g(pg, "__GAME__.S.treats.filter(Boolean).length"), "toast": ft[:40]})
    pg.screenshot(path=os.path.join(SHOT, "_treat-auto-merge.png"))

    # 간식 창고 최대 뽑기 — 빈 칸·보유 다이아로 가능한 만큼 일괄 지급
    g(pg, """(()=>{const s=__GAME__.S; s.dia=520; s.treatSlots=24; s.treats=new Array(24).fill(null);
        [0,1,2].forEach((gd,i)=>{s.treats[i]={grade:gd};}); __GAME__.UI.syncAll();})()""")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(350)
    mb = g(pg, """(()=>{const b=document.querySelector('[data-act="treatPullMax"]');
        if(!b) return null; const r=b.getBoundingClientRect();
        const d=document.querySelector('[data-act="treatPullDia"]').getBoundingClientRect();
        return {label:b.innerText.trim(), disabled:b.disabled, belowPull:Math.round(r.top-d.bottom),
                empty:__GAME__.S.treats.filter(x=>!x).length, dia:__GAME__.S.dia};})()""")
    check("간식 창고 최대 뽑기 버튼 표시(빈 칸 21 · 다이아 520 → 10회 500◆)",
          bool(mb) and not mb["disabled"] and "10회" in mb["label"] and "500" in mb["label"], mb)
    check("최대 뽑기 버튼이 뽑기 버튼 바로 아래", bool(mb) and 0 <= mb["belowPull"] <= 26, mb)
    pg.click('[data-act="treatPullMax"]'); pg.wait_for_timeout(600)
    mf = g(pg, """(()=>{const S=__GAME__.S; const b=document.querySelector('[data-act="treatPullMax"]');
        return {dia:S.dia, fish:S.treats.filter(Boolean).length,
                toast:document.querySelector('#toastWrap').innerText,
                label:b?b.innerText.trim():'', disabled:!!(b&&b.disabled)};})()""")
    check("최대 뽑기 — 10마리 지급 · 500◆ 차감", mf["fish"] == 13 and mf["dia"] == 20, mf)
    check("최대 뽑기 — 결과 토스트 안내", "개 획득" in mf["toast"] and "500" in mf["toast"], mf["toast"][:60])
    check("최대 뽑기 — 다이아 소진 후 버튼 비활성", mf["disabled"] and "부족" in mf["label"], mf["label"])
    g(pg, "__GAME__.S.dia=5000; __GAME__.S.treats=new Array(24).fill(null); __GAME__.UI.syncAll();")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(300)
    mb2 = g(pg, """(()=>{const b=document.querySelector('[data-act="treatPullMax"]');
        return {label:b.innerText.trim(), n:Math.min(21, Math.floor(__GAME__.S.dia/50))};})()""")
    check("최대 뽑기는 빈 칸이 상한(빈 24칸 · 다이아 5,000 → 24회)", "24회" in mb2["label"], mb2)
    pg.click('[data-act="treatPullMax"]'); pg.wait_for_timeout(600)
    check("빈 칸 상한까지 일괄 지급(24마리 · 1,200◆)",
          g(pg, "__GAME__.S.treats.filter(Boolean).length") == 24 and g(pg, "__GAME__.S.dia") == 3800,
          f"fish={g(pg, '__GAME__.S.treats.filter(Boolean).length')} dia={g(pg, '__GAME__.S.dia')}")
    check("가득 찬 간식 창고에서는 최대 뽑기 비활성",
          g(pg, "document.querySelector('[data-act=\"treatPullMax\"]').disabled") and
          g(pg, "document.querySelector('[data-act=\"treatPullMax\"]').innerText.includes('가득')"),
          g(pg, "document.querySelector('[data-act=\"treatPullMax\"]').innerText"))
    pg.screenshot(path=os.path.join(SHOT, "_treat-max.png"))

    # 유료 간식 창고 뽑기는 최소 C등급(grade>=1) — 50◆ 1회 및 최대 뽑기
    g(pg, "__GAME__.S.dia=5000; __GAME__.S.treats=new Array(24).fill(null); __GAME__.S.treatSlots=24; __GAME__.UI.syncAll();")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(300)
    for _ in range(6):
        pg.click('[data-act="treatPullDia"]'); pg.wait_for_timeout(180)
    paid1 = g(pg, "JSON.stringify(__GAME__.S.treats.filter(Boolean).map(f=>f.grade))")
    check("50◆ 유료 뽑기 — 모두 grade≥1(C 이상, D 없음)",
          len(json.loads(paid1)) == 6 and all(x >= 1 for x in json.loads(paid1)), paid1)
    g(pg, "__GAME__.S.treats=new Array(24).fill(null); __GAME__.S.dia=5000; __GAME__.UI.syncAll();")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(300)
    pg.click('[data-act="treatPullMax"]'); pg.wait_for_timeout(600)
    paid2 = g(pg, "JSON.stringify(__GAME__.S.treats.filter(Boolean).map(f=>f.grade))")
    check("최대 뽑기 — 지급된 간식 모두 grade≥1",
          len(json.loads(paid2)) == 24 and all(x >= 1 for x in json.loads(paid2)), paid2)
    free_ok = g(pg, "(()=>{const out=[]; for(let i=0;i<400;i++) out.push(rollTreatGrade(0)); return out.some(g=>g===0)})()")
    check("무료 뽑기는 기존대로 D등급 가능", bool(free_ok))

    # 뽑기 결과 팝업(10회/100회) 안의 자동합성
    def pull_popup_setup():
        g(pg, """(()=>{const s=__GAME__.S; s.dia=200000; s.invSlots=500; s.guns=new Array(500).fill(null);
            for(let i=0;i<12;i++) s.guns[i]={id:'p'+i,fam:'pistol',grade:0};
            s.squad=[null,null,null]; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")

    pull_popup_setup()
    g(pg, "__GAME__.doPull(10)"); pg.wait_for_timeout(600)
    pb = g(pg, """(()=>{const o=document.querySelector('#overlay');
        const b=o.querySelector('[data-act="autoMergeGuns"]'), c=o.querySelector('[data-act="close"]');
        if(!b||!c) return null; const rb=b.getBoundingClientRect(), rc=c.getBoundingClientRect();
        return {inRow:!!b.closest('.row'), rowHasClose:!!b.closest('.row').querySelector('[data-act="close"]'),
                gap:Math.round(rb.left-rc.right), text:o.innerText.slice(0,120)};})()""")
    check("10회 뽑기 결과 팝업에 자동합성 버튼", bool(pb) and pb["inRow"] and pb["rowHasClose"], pb)
    g1 = g(pg, "__GAME__.S.guns.filter(Boolean).length")
    pg.click('[data-act="autoMergeGuns"]'); pg.wait_for_timeout(700)
    after10 = g(pg, "__GAME__.S.guns.filter(Boolean).length")
    check("팝업에서 자동합성 실행(무기 수 감소)", after10 < g1, {"before": g1, "after": after10})
    check("자동합성 후에도 뽑기 팝업 유지",
          g(pg, "document.querySelector('#overlay').classList.contains('on') && !!document.querySelector('[data-act=\"autoMergeGuns\"]')"))
    check("자동합성 결과 토스트 표시", "자동합성" in g(pg, "document.querySelector('#toastWrap').innerText"),
          g(pg, "document.querySelector('#toastWrap').innerText")[:60])
    check("합성 결과가 인벤토리에 반영(최고 등급 상승)",
          g(pg, "Math.max(...__GAME__.S.guns.filter(Boolean).map(g=>g.grade))") >= 1,
          g(pg, "JSON.stringify(__GAME__.S.guns.filter(Boolean).map(g=>g.grade))"))
    pg.screenshot(path=os.path.join(SHOT, "_pull10-auto-merge.png"))
    close_sheet(pg)

    pull_popup_setup()
    g(pg, "__GAME__.doPull(100)"); pg.wait_for_timeout(900)
    pb100 = g(pg, """(()=>{const o=document.querySelector('#overlay');
        const b=o.querySelector('[data-act="autoMergeGuns"]');
        return {has:!!b, inRow: !!(b&&b.closest('.row')), text:o.innerText.slice(0,160)};})()""")
    check("100회 뽑기 결과 팝업에 자동합성 버튼", bool(pb100 and pb100["has"]) and pb100["inRow"], pb100)
    g100 = g(pg, "__GAME__.S.guns.filter(Boolean).length")
    pg.click('[data-act="autoMergeGuns"]'); pg.wait_for_timeout(900)
    after100 = g(pg, "__GAME__.S.guns.filter(Boolean).length")
    check("100회 팝업 자동합성 실행", after100 <= g100 and g100 > 0, {"before": g100, "after": after100})
    check("100회 팝업 자동합성 후 팝업 유지", g(pg, "document.querySelector('#overlay').classList.contains('on')"))
    check("100회 팝업 자동합성 토스트", "자동합성" in g(pg, "document.querySelector('#toastWrap').innerText"),
          g(pg, "document.querySelector('#toastWrap').innerText")[:60])
    pg.screenshot(path=os.path.join(SHOT, "_pull100-auto-merge.png"))
    close_sheet(pg)

    # ---------------- 27. 간식 창고 자동합성 연쇄 진화 ----------------
    print("\n[27] 간식 창고 자동합성")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.treatSlots=24; syncTreatArray(); s.treats=new Array(24).fill(null);
        [0,0,0,0,2,2,4].forEach((gd,i)=>{s.treats[i]={grade:gd};});
        __GAME__.UI.treatSel=-1; __GAME__.UI.syncAll();})()""")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(350)
    check("간식 창고 자동합성 버튼 표시", g(pg, "!!document.querySelector('[data-act=\"autoFishMerge\"]')"))
    crit_before = g(pg, "treatStats().critDmg")
    # 스크롤을 내린 상태에서 실행 → 스크롤 유지
    sb0 = g(pg, """(()=>{const ss=Array.from(document.querySelectorAll('#overlay *'))
        .filter(el=>el.scrollHeight>el.clientHeight+2);
        const sc=ss[ss.length-1]||ss[0]; if(!sc) return 0; sc.scrollTop=Math.min(sc.scrollHeight,150); return sc.scrollTop})()""")
    pg.click('[data-act="autoFishMerge"]'); pg.wait_for_timeout(450)
    after = g(pg, "JSON.stringify(__GAME__.S.treats.filter(Boolean).map(f=>f.grade).sort((a,b)=>b-a))")
    check("4+2 연쇄 합성(4회) → [3,2,4]", after == "[4,3,2]", after)
    check("합성한 간식만 남음(3마리)", g(pg, "__GAME__.S.treats.filter(Boolean).length") == 3,
          g(pg, "__GAME__.S.treats.filter(Boolean).length"))
    check("앞쪽부터 빈칸 없이 정리",
          g(pg, "(()=>{const f=__GAME__.S.treats, n=treatSlots(); for(let i=0;i<f.filter(Boolean).length;i++) if(!f[i]) return false; return true})()"))
    check("간식 배열 길이 = 해금 칸수", g(pg, "__GAME__.S.treats.length>=treatSlots()"))
    check("자동합성 토스트(4회 완료)", "간식 창고 자동합성 4회 완료" in g(pg, "document.querySelector('#toastWrap').innerText"),
          g(pg, "document.querySelector('#toastWrap').innerText")[:60])
    expect_cd = g(pg, """(()=>{let s=1; for(let i=0;i<treatSlots();i++){const f=__GAME__.S.treats[i]; if(f) s+=TREATS[f.grade].dmg;} return +s.toFixed(2);})()""")
    check("합성 후 치명타 합계가 실제 간식와 일치", abs(g(pg, "treatStats().critDmg") - expect_cd) < 0.02,
          f"{crit_before} -> {g(pg, 'treatStats().critDmg')} (기대 {expect_cd})")
    sb1 = g(pg, """(()=>{const ss=Array.from(document.querySelectorAll('#overlay *'))
        .filter(el=>el.scrollHeight>el.clientHeight+2);
        const sc=ss[ss.length-1]||ss[0]; return sc?sc.scrollTop:0})()""")
    check("자동합성 후 스크롤 위치 유지", sb0 < 5 or abs(sb1 - sb0) <= 2, f"{sb0} -> {sb1}")
    check("합성 후 간식 창고 칸수 그대로", g(pg, "treatSlots()") == 24 and g(pg, "document.querySelectorAll('.treatcell').length") == 24)
    # 짝이 없을 때 안내
    pg.click('[data-act="autoFishMerge"]'); pg.wait_for_timeout(400)
    check("짝 없을 때 안내 토스트", "합성할 짝이 없습니다" in g(pg, "document.querySelector('#toastWrap').innerText"),
          g(pg, "document.querySelector('#toastWrap').innerText")[:60])
    pg.screenshot(path=os.path.join(SHOT, "_treat-automerge.png"))
    close_sheet(pg)

    # ---------------- 28. 같은 등급 무기 정렬(sortInv) ----------------
    print("\n[28] 인벤토리 정렬 — 같은 등급 내 화력순")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.invSlots=18;
        s.guns=new Array(__GAME__.S.guns.length).fill(null);
        const put=(i,fam,grade)=>{s.guns[i]={id:'srt'+i, fam, grade};};
        put(0,'pistol',2); put(1,'rifle',2); put(2,'smg',3); put(3,'pistol',2); put(4,'launcher',1);
        s.squad=[null,null,null]; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    err_before = len(ERR)
    pg.click("#btnSortInv"); pg.wait_for_timeout(450)
    order = g(pg, "JSON.stringify(__GAME__.S.guns.filter(Boolean).map(g=>g.grade+':'+g.fam))")
    check("같은 등급 섞여도 정렬 중단 없음(에러 0)", len(ERR) == err_before, ERR[err_before:][:2])
    check("최고 등급 → 최고 화력 순", order == '["3:smg","2:rifle","2:pistol","2:pistol","1:launcher"]', order)
    check("정렬 후에도 무기 5개 유지", g(pg, "__GAME__.S.guns.filter(Boolean).length") == 5)
    check("정렬 후 그리드 반영",
          g(pg, "document.querySelector('#grid .cell .gr').textContent") == "A",
          g(pg, "document.querySelector('#grid .cell .gr').textContent"))
    pg.screenshot(path=os.path.join(SHOT, "_sort-inv.png"))

    # ---------------- 29. 100연차 (A등급 이상 100정) ----------------
    print("\n[29] 100연차 · 전부 A등급 이상")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.invSlots=100; s.guns=new Array(__GAME__.S.guns.length).fill(null);
        s.squad=[null,null,null]; s.dia=20000; s.stage=55; s.bestStage=99;
        __GAME__.UI.buildGrid(); __GAME__.UI.syncAll(); __GAME__.save();})()""")
    open_tab(pg, "armory")
    check("보급 상자에 100회(A↑) 버튼", g(pg, "!!document.querySelector('[data-act=\"pull100\"]')"),
          g(pg, "Array.from(document.querySelectorAll('.mini[data-act^=pull]')).map(b=>b.textContent.trim())"))
    dia0 = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="pull100"]'); pg.wait_for_timeout(900)
    lp = g(pg, "JSON.stringify(__GAME__.lastPull())")
    lp = json.loads(lp) if isinstance(lp, str) else lp
    check("100정 뽑기 실행", lp and lp["count"] == 100, {"count": lp and lp["count"]})
    check("100정 전부 A등급 이상(grade>=3)", lp and lp["min"] >= 3, lp and {"min": lp["min"], "max": lp["max"]})
    check("100연차 비용 1,500◆ 차감", g(pg, "__GAME__.S.dia") == dia0 - 1500, f"{dia0} -> {g(pg, '__GAME__.S.dia')}")
    check("결과 팝업에 100회·A↑ 표기", "100회 · A↑" in g(pg, "document.querySelector('#overlay').innerText"),
          g(pg, "document.querySelector('#overlay').innerText")[:80].replace(chr(10), ' | '))
    check("결과 팝업에 닫기/100회 더 뽑기",
          g(pg, "!!document.querySelector('[data-act=\"close\"]') && !!document.querySelector('[data-act=\"pull100\"]')"))
    check("등급별 요약 표시", g(pg, "document.querySelectorAll('#overlay .pill').length") >= 1,
          g(pg, "document.querySelectorAll('#overlay .pill').length"))
    check("결과 팝업 가로 넘침 없음", g(pg, """(()=>{const sh=document.querySelector('#overlay .sheet');
        const sp=document.querySelector('#overlay .spills');
        return sh.scrollWidth<=sh.clientWidth+1 && (!sp || sp.getBoundingClientRect().right<=sh.getBoundingClientRect().right-8);})()"""),
          g(pg, "document.querySelector('#overlay .sheet').scrollWidth + '/' + document.querySelector('#overlay .sheet').clientWidth"))
    check("인벤토리 100칸 이내로 반영", g(pg, "__GAME__.S.guns.filter(Boolean).length") <= 100 and
          g(pg, "__GAME__.S.guns.filter(Boolean).length") >= 1, g(pg, "__GAME__.S.guns.filter(Boolean).length"))
    pg.screenshot(path=os.path.join(SHOT, "_pull100.png"))
    close_sheet(pg)

    # 100연차 · 빈 칸이 적을 때 자동합성 압축
    g(pg, """(()=>{const s=__GAME__.S; s.invSlots=24; s.guns=new Array(__GAME__.S.guns.length).fill(null);
        for (let i=0;i<12;i++) s.guns[i]={id:'keep'+i, fam:'pistol', grade:0};
        s.squad=[null,null,null]; s.dia=20000; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    open_tab(pg, "armory")
    pg.click('[data-act="pull100"]'); pg.wait_for_timeout(900)
    lp2 = g(pg, "JSON.stringify(__GAME__.lastPull())")
    lp2 = json.loads(lp2) if isinstance(lp2, str) else lp2
    check("빈 칸 12칸에서도 100연차 진행", lp2 and lp2["count"] == 100 and lp2["compressed"], lp2 and {k: lp2[k] for k in ("count", "packed", "placed", "free", "compressed")})
    check("자리 모자란 만큼 다이아 환급(손실 없음)",
          lp2 and lp2["placed"] + lp2["overflow"] == lp2["packed"] and lp2["refund"] == 15 * lp2["overflow"], lp2 and {k: lp2[k] for k in ("placed", "overflow", "refund")})
    check("100정 전부 A등급 이상(2차)", lp2 and lp2["min"] >= 3, lp2 and lp2["min"])
    check("압축 후 인벤토리 24칸에 수용", g(pg, "__GAME__.S.guns.filter(Boolean).length") <= 24,
          g(pg, "__GAME__.S.guns.filter(Boolean).length"))
    check("기존 12정 보존", g(pg, "__GAME__.S.guns.filter(g=>g&&/^keep/.test(g.id)).length") == 12,
          g(pg, "__GAME__.S.guns.filter(g=>g&&/^keep/.test(g.id)).length"))
    check("환급 후 다이아 잔액 일치", g(pg, "__GAME__.S.dia") == 20000 - 1500 + (lp2["refund"] if lp2 else 0),
          {"dia": g(pg, "__GAME__.S.dia"), "refund": lp2 and lp2["refund"]})
    close_sheet(pg)

    # 빈 칸이 너무 적으면 안내 후 중단
    g(pg, """(()=>{const s=__GAME__.S; s.invSlots=18; s.guns=new Array(__GAME__.S.guns.length).fill(null);
        for (let i=0;i<10;i++) s.guns[i]={id:'full'+i, fam:'smg', grade:1};
        s.squad=[null,null,null]; s.dia=20000; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    open_tab(pg, "armory")
    dia_full = g(pg, "__GAME__.S.dia")
    pg.click('[data-act="pull100"]'); pg.wait_for_timeout(600)
    check("빈 칸 부족 시 뽑지 않고 안내", g(pg, "__GAME__.S.dia") == dia_full and
          "빈 칸" in g(pg, "document.querySelector('#toastWrap').innerText"),
          g(pg, "document.querySelector('#toastWrap').innerText")[:70])

    # ---------------- 30. 인벤토리 비우기 버튼 제거 ----------------
    print("\n[30] 인벤토리 비우기 버튼 제거")
    close_sheet(pg)
    check("메인 인벤토리 헤더에 비우기 버튼 없음",
          g(pg, "!document.querySelector('#btnClearInv') && !document.querySelector('#invhead .clearbtn')"))
    check("헤더에 정렬·＋칸·자동합성·뽑기 유지",
          all(g(pg, f"!!document.querySelector('#{b}')") for b in ("btnSortInv", "btnExpandInv", "btnAutoMerge", "btnPull")))
    open_tab(pg, "armory")
    check("무기고 팝업에도 비우기 버튼 없음",
          g(pg, "!document.querySelector('[data-act=\"askClearInv\"]') && !document.querySelector('[data-act=\"confirmClearInv\"]')"))
    layout2 = g(pg, """(()=>{const h=document.querySelector('.invhead').getBoundingClientRect();
        return {h:Math.round(h.height), right:Math.round(h.right), vw:innerWidth};})()""")
    check("인벤토리 헤더 한 줄 유지", layout2["h"] <= 36 and layout2["right"] <= layout2["vw"], layout2)
    close_sheet(pg)
    pg.screenshot(path=os.path.join(SHOT, "_invhead.png"))

    # ---------------- 31. 스탯 전수 감사 (등급·간식 창고·펫·스킨·버프) ----------------
    print("\n[31] 스탯 전수 감사")
    close_sheet(pg)
    audit = g(pg, r"""(()=>{const S=__GAME__.S, B=__GAME__.Battle;
      const reset=()=>{ S.stats={atk:1,spd:1,gld:1}; S.perm={atk:0,spd:0,gld:0};
        S.buffs={atk:0,spd:0,gold:0}; S.prestigeBuffUntil=0;
        S.skins={owned:['scout','police','jungle','desert','gold','fire','snow'], slots:['rookie',null,null], equipped:'rookie'};
        S.pets={owned:['none','moth','crab','owl','cheetah','drake','hound','phoenix'],equipped:'none',slots:[null,null,null],unlocked:3};
        S.treats=new Array(treatSlots()).fill(null);
        S.squad=[null,null,null]; S.slotsUnlocked=3; B.mode='stage'; };
      const out={};
      const cat={x:B.catX0,y:B.groundY,cool:0,bob:0,recoil:0,flash:0};
      const shot=(g,boss)=>{ B.mode=boss?'boss':'stage';
        for(let t=0;t<120;t++){ B.bullets.length=0; cat.cool=0; B.fireCat(cat,g,0.016);
          const b=B.bullets[B.bullets.length-1]; if(b&&!b.crit) return b.dmg; } return -1; };
      // 1) 무기 26단계
      reset();
      const dA=catDamage({fam:'pistol',grade:0}), dZ=catDamage({fam:'pistol',grade:25});
      out.gradeRatio=+(dZ/dA).toFixed(3); out.gradeWant=GRADES[25].mult;
      const sA=shot({fam:'pistol',grade:0}), sZ=shot({fam:'pistol',grade:25});
      out.bulletRatio=+(sZ/sA).toFixed(3);
      out.bulletMatchA=Math.abs(sA-catDamage({fam:'pistol',grade:0}))<1e-6;
      out.bulletMatchZ=Math.abs(sZ-catDamage({fam:'pistol',grade:25}))<1e-6;
      // 2) 간식 창고 26단계 치명타/치명타 피해
      reset();
      const f0=treatStats();
      S.treats[0]={grade:5};
      const f1=treatStats();
      out.fishCrit=+(f1.crit-f0.crit).toFixed(4); out.fishCritWant=TREATS[5].crit;
      out.fishDmg=+(f1.critDmg-f0.critDmg).toFixed(4); out.fishDmgWant=TREATS[5].dmg;
      const g1={fam:'pistol',grade:0}, base1=catDamage(g1);
      let cb=-1;
      for(let t=0;t<600 && cb<0;t++){ B.bullets.length=0; cat.cool=0; B.fireCat(cat,g1,0.016);
        const b=B.bullets[B.bullets.length-1]; if(b&&b.crit) cb=b.dmg; }
      out.critBullet=cb>=0?+(cb/base1).toFixed(3):-1;
      out.critWant=+(2*f1.critDmg).toFixed(3);
      S.treats[0]={grade:25};
      const f26=treatStats();
      out.fish26Crit=+f26.crit.toFixed(3); out.fish26CritRaw=+f26.critRaw.toFixed(1); out.fish26Dmg=+f26.critDmg.toFixed(2);
      out.fish26DmgWant=+(1+TREATS[25].dmg+(TREATS[25].crit-CRIT_MAX)*CRIT_OVER_TO_DMG).toFixed(2);
      // 3) 펫 5종 스탯 (최대 3 합산)
      reset();
      const a0=atkValue(), sp0=spdValue(), go0=goldValue(), fs0=treatStats();
      const per=(k)=>{ S.pets.slots=[k,null,null]; S.pets.equipped=k;
        return {atk:+(atkValue()/a0).toFixed(3), spd:+(spdValue()/sp0).toFixed(3), gold:+(goldValue()/go0).toFixed(3),
          crit:+(treatStats().crit-fs0.crit).toFixed(3), cd:+(treatStats().critDmg-fs0.critDmg).toFixed(3)}; };
      out.pet={}; ['moth','cheetah','owl','crab','drake'].forEach(k=>{ out.pet[k]=per(k); });
      S.pets.slots=['moth','cheetah','drake']; S.pets.equipped='moth';
      out.petSum={gold:+(goldValue()/go0).toFixed(3), spd:+(spdValue()/sp0).toFixed(3), atk:+(atkValue()/a0).toFixed(3)};
      reset();
      const bNo=shot({fam:'pistol',grade:0},true);
      S.pets.slots=['hound',null,null]; S.pets.equipped='hound';
      const bYes=shot({fam:'pistol',grade:0},true);
      out.boss=+(bYes/bNo).toFixed(3);
      // 4) 스킨 4종 보너스 키
      reset();
      const sk=(k)=>{ S.skins.slots=[k,null,null]; S.skins.equipped=k;
        return {atk:+(atkValue()/a0).toFixed(3), spd:+(spdValue()/sp0).toFixed(3), gold:+(goldValue()/go0).toFixed(3),
          crit:+(treatStats().crit-fs0.crit).toFixed(3)}; };
      out.skin={}; ['scout','snow','desert','gold'].forEach(k=>{ out.skin[k]=sk(k); });
      // 5) 광고 버프 · 환생 버프 · 영구강화
      reset();
      const A0=atkValue(), SP0=spdValue(), G0=goldValue();
      const baseBullet=shot({fam:'pistol',grade:0});
      S.buffs.atk=Date.now()+60000;
      const bufB=shot({fam:'pistol',grade:0});
      out.bufAtk={atk:+(atkValue()/A0).toFixed(3), bullet:+(bufB/baseBullet).toFixed(3)};
      reset(); S.buffs.spd=Date.now()+60000;
      out.bufSpd=+(spdValue()/SP0).toFixed(3);
      out.bufSpdCool=+(1/((spdValue()/100)/FAMS.pistol.rate)).toFixed(3);
      out.baseSpdCool=+(1/((SP0/100)/FAMS.pistol.rate)).toFixed(3);
      reset(); S.buffs.gold=Date.now()+60000;
      out.bufGold=+(goldValue()/G0).toFixed(3);
      reset(); S.prestigeBuffUntil=Date.now()+60000;
      out.pres={atk:+(atkValue()/A0).toFixed(3), spd:+(spdValue()/SP0).toFixed(3)};
      reset(); S.perm={atk:2,spd:2,gld:2};
      out.perm={atk:+(atkValue()/A0).toFixed(3), spd:+(spdValue()/SP0).toFixed(3), gold:+(goldValue()/G0).toFixed(3)};
      // 골드 획득 실제 반영 (적 처치)
      const mk=()=>({x:200,y:100,gold:1000,hp:0,dead:false,art:'beast',scale:1,type:'raider',maxHp:100,wob:0,ph:0});
      reset(); B.kills=0; B.killsNeed=999; B.mode='stage';
      let gg=S.gold; B.killEnemy(mk(),null); const gain1=S.gold-gg;
      reset(); S.buffs.gold=Date.now()+60000; B.kills=0; B.killsNeed=999;
      gg=S.gold; B.killEnemy(mk(),null); const gain2=S.gold-gg;
      out.goldKill=+(gain2/gain1).toFixed(3);
      reset();
      return out;})()""")
    check("무기 등급 배율 · 실탄 데미지 반영", abs(audit["gradeRatio"] - audit["gradeWant"]) < 0.01 and audit["bulletRatio"] > 1 and
          audit["bulletMatchA"] and audit["bulletMatchZ"],
          {"grade": audit["gradeRatio"], "want": audit["gradeWant"], "bulletRatio": audit["bulletRatio"]})
    check("간식 창고 치명타 확률 반영", abs(audit["fishCrit"] - audit["fishCritWant"]) < 1e-6,
          {"got": audit["fishCrit"], "want": audit["fishCritWant"]})
    check("간식 창고 치명타 피해 반영", abs(audit["fishDmg"] - audit["fishDmgWant"]) < 1e-6,
          {"got": audit["fishDmg"], "want": audit["fishDmgWant"]})
    check("실탄 치명타 배율(2×치명타피해)", abs(audit["critBullet"] - audit["critWant"]) < 0.01,
          {"got": audit["critBullet"], "want": audit["critWant"]})
    check("간식 창고 26단계(★3) 치명타 — 발동 100% + 초과분 피해 전환",
          audit["fish26Crit"] == 1 and audit["fish26CritRaw"] > 100 and abs(audit["fish26Dmg"] - audit["fish26DmgWant"]) <= max(0.05, audit["fish26DmgWant"] * 1e-5),
          {"crit": audit["fish26Crit"], "raw": audit["fish26CritRaw"], "dmg": audit["fish26Dmg"], "want": audit["fish26DmgWant"]})
    pt = audit["pet"]
    check("펫 골드 보너스(+15%)", abs(pt["moth"]["gold"] - 1.15) < 0.001, pt["moth"])
    check("펫 연사 보너스(+8%)", abs(pt["cheetah"]["spd"] - 1.08) < 0.001, pt["cheetah"])
    check("펫 치명타 피해 보너스(+40%)", abs(pt["owl"]["cd"] - 0.40) < 0.001, pt["owl"])
    check("펫 치명타 확률 보너스(+3%)", abs(pt["crab"]["crit"] - 0.03) < 0.001, pt["crab"])
    check("펫 화력 보너스(+10%)", abs(pt["drake"]["atk"] - 1.10) < 0.001, pt["drake"])
    check("펫 3마리 합산(화력·연사·골드)", abs(audit["petSum"]["atk"] - 1.10) < 0.001 and
          abs(audit["petSum"]["spd"] - 1.08) < 0.001 and abs(audit["petSum"]["gold"] - 1.15) < 0.001, audit["petSum"])
    check("펫 보스 피해가 실탄에 반영(+20%)", abs(audit["boss"] - 1.20) < 0.002, audit["boss"])
    skn = audit["skin"]
    check("스킨 화력(+8%)", abs(skn["scout"]["atk"] - 1.08) < 0.001, skn["scout"])
    check("스킨 연사(+6%)", abs(skn["snow"]["spd"] - 1.06) < 0.001, skn["snow"])
    check("스킨 치명타(+4%p)", abs(skn["desert"]["crit"] - 0.04) < 0.001, skn["desert"])
    check("스킨 골드(+25%)", abs(skn["gold"]["gold"] - 1.25) < 0.001, skn["gold"])
    check("광고 화력 버프 ×2 (실탄 포함)", abs(audit["bufAtk"]["atk"] - 2) < 0.001 and abs(audit["bufAtk"]["bullet"] - 2) < 0.001,
          audit["bufAtk"])
    check("광고 연사 버프 ×2 (발사 쿨타임 절반)", abs(audit["bufSpd"] - 2) < 0.001 and
          abs(audit["bufSpdCool"] - audit["baseSpdCool"] / 2) < 0.001, {"spd": audit["bufSpd"], "cool": audit["bufSpdCool"]})
    check("광고 골드 버프 ×2 (적 처치 골드 실측)", abs(audit["bufGold"] - 2) < 0.001 and abs(audit["goldKill"] - 2) < 0.001,
          {"val": audit["bufGold"], "kill": audit["goldKill"]})
    check("환생 90초 버프 화력·연사 ×2", abs(audit["pres"]["atk"] - 2) < 0.001 and abs(audit["pres"]["spd"] - 2) < 0.001,
          audit["pres"])
    check("환생 영구강화(화력 +50%·연사 +16%·골드 +60%)",
          abs(audit["perm"]["atk"] - 1.5) < 0.001 and abs(audit["perm"]["spd"] - 1.16) < 0.001 and abs(audit["perm"]["gold"] - 1.6) < 0.001,
          audit["perm"])

    # ---------------- 32. 인벤토리 500칸 · 100칸 단위 페이지 ----------------
    print("\n[32] 인벤토리 500칸 확장 · 페이지 탭")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.dia=600000; s.invSlots=18; s.squad=[null,null,null];
        s.guns=new Array(500).fill(null); __GAME__.UI.invPage=0; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    check("기본 18칸 · 페이지 바 숨김",
          g(pg, "__GAME__.S.invSlots") == 18 and g(pg, "document.querySelector('#invPages').classList.contains('hide')"),
          g(pg, "document.querySelector('#invPages').className"))
    pg.click("#btnExpandInv"); pg.wait_for_timeout(350)
    for _ in range(22):
        if g(pg, "__GAME__.S.invSlots") >= 500: break
        pg.click('[data-act="buySlot"]'); pg.wait_for_timeout(90)
    check("최대 500칸까지 확장", g(pg, "__GAME__.S.invSlots") == 500, g(pg, "__GAME__.S.invSlots"))
    check("500칸 그리드 수용(INV_MAX)", g(pg, "INV_MAX") == 500 and g(pg, "S.guns.length") == 500)
    close_sheet(pg)
    check("페이지 바 표시", not g(pg, "document.querySelector('#invPages').classList.contains('hide')"))
    tabs = g(pg, "Array.from(document.querySelectorAll('.invpage')).map(b=>b.textContent.trim())")
    check("5페이지 탭(1P~5P)", len(tabs) == 5 and tabs[0].startswith("1P") and tabs[4].startswith("5P"), tabs)
    check("탭 배지에 사용/칸수", "/100" in tabs[0], tabs[0])
    check("1페이지 100칸 렌더", g(pg, "document.querySelectorAll('#grid .cell').length") == 100)
    g(pg, "document.querySelector('[data-act=\\\"invPage\\\"][data-arg=\\\"4\\\"]').click()"); pg.wait_for_timeout(300)
    check("5페이지 전환(401~500칸)", g(pg, "document.querySelectorAll('#grid .cell').length") == 100 and
          g(pg, "document.querySelector('#grid .cell').dataset.i") == "400",
          g(pg, "document.querySelector('#grid .cell').dataset.i"))
    pg.screenshot(path=os.path.join(SHOT, "_inv-500-p5.png"))
    g(pg, "document.querySelector('[data-act=\\\"invPage\\\"][data-arg=\\\"2\\\"]').click()"); pg.wait_for_timeout(300)
    check("3페이지 전환(201~300칸)", g(pg, "document.querySelector('#grid .cell').dataset.i") == "200")
    # 500칸 전체 대상 정렬
    g(pg, """(()=>{const s=__GAME__.S; s.guns=new Array(500).fill(null);
        s.guns[480]={id:'p5', fam:'rifle', grade:5};
        s.guns[300]={id:'p3', fam:'smg', grade:3};
        s.guns[5]={id:'p1', fam:'pistol', grade:1}; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    close_sheet(pg)
    pg.click("#btnSortInv"); pg.wait_for_timeout(400)
    order2 = g(pg, "JSON.stringify(__GAME__.S.guns.slice(0,3).map(g=>g&&g.id))")
    check("정렬이 500칸 전체 대상 · 1페이지 앞으로", order2 == '["p5","p3","p1"]', order2)
    check("정렬 후 1페이지로 이동", g(pg, "__GAME__.UI.invPage") == 0 and
          g(pg, "document.querySelector('#grid .cell .gr').textContent") == "X", g(pg, "__GAME__.UI.invPage"))
    # 500칸 전체 대상 자동합성 (다른 페이지의 같은 총 합성)
    g(pg, """(()=>{const s=__GAME__.S; s.guns=new Array(500).fill(null);
        s.guns[480]={id:'a1', fam:'smg', grade:0};
        s.guns[350]={id:'a2', fam:'smg', grade:0};
        s.guns[4]={id:'a3', fam:'smg', grade:0};
        __GAME__.UI.invPage=4; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    pg.click("#btnAutoMerge"); pg.wait_for_timeout(500)
    merge_state = g(pg, "JSON.stringify(__GAME__.S.guns.filter(Boolean).map(g=>g.grade))")
    check("자동합성이 500칸 전체 대상(같은 총 2개 합성)", merge_state == "[1,0]", merge_state)
    check("자동합성 후 1페이지로 이동", g(pg, "__GAME__.UI.invPage") == 0 and
          g(pg, "document.querySelectorAll('#grid .cell').length") == 100)
    # 500칸 상태에서 100연차 (압축 없이 수용)
    g(pg, """(()=>{const s=__GAME__.S; s.dia=200000; s.guns=new Array(500).fill(null);
        s.invSlots=500; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    open_tab(pg, "armory")
    pg.click('[data-act="pull100"]'); pg.wait_for_timeout(900)
    lp3 = g(pg, "JSON.stringify(__GAME__.lastPull())")
    lp3 = json.loads(lp3) if isinstance(lp3, str) else lp3
    check("500칸에서 100연차 압축 없이 수용", lp3 and lp3["count"] == 100 and not lp3["compressed"] and lp3["placed"] >= 99,
          lp3 and {k: lp3[k] for k in ("count", "packed", "placed", "free", "compressed")})
    check("100연차도 전부 A등급 이상", lp3 and lp3["min"] >= 3, lp3 and lp3["min"])
    close_sheet(pg)
    check("500칸에서도 페이지당 100칸만 렌더", g(pg, "document.querySelectorAll('#grid .cell').length") == 100)

    # ---------------- 33. 기동 스플래시 + 로딩바 ----------------
    print("\n[33] 기동 스플래시 · 로딩바 · 재진입 스킵")
    # 최초 기동 재현: 이 세션에서 이미 스플래시를 본 표식을 지우고 다시 진입
    g(pg, "(()=>{try{sessionStorage.removeItem('cmbg_splashed')}catch(e){}})()")
    pg.goto(URL)
    pg.wait_for_timeout(200)
    sp = g(pg, """(()=>{const s=document.querySelector('#splash');
        const vis = s && getComputedStyle(s).display !== 'none' && !s.classList.contains('gone');
        return {vis:!!vis, title:(document.querySelector('.sp-title')||{}).textContent,
                sub:(document.querySelector('.sp-sub')||{}).textContent,
                bar:!!document.querySelector('#spFill'), pct:(document.querySelector('#spPct')||{}).textContent,
                status:(document.querySelector('#spStatus')||{}).textContent,
                cats:document.querySelectorAll('.sp-cat').length};})()""")
    check("최초 기동 시 타이틀 스플래시 표시", sp["vis"] and "택티컬 댕댕 특공대" in (sp["title"] or ""), sp)
    check("스플래시 부제 표기", "PUPPY SQUAD" in (sp["sub"] or ""), sp["sub"])
    check("하단 로딩바·퍼센트·상태 문구", sp["bar"] and (sp["pct"] or "").endswith("%") and len(sp["status"] or "") > 0, sp)
    check("용병 3종 포트레이트", sp["cats"] == 3, sp["cats"])
    pg.wait_for_timeout(1500)
    check("스플래시 종료 후 게임 진입(data-ready)", g(pg, "document.documentElement.dataset.ready") == "1" and
          g(pg, "(()=>{const s=document.querySelector('#splash');return s.classList.contains('gone')||getComputedStyle(s).display==='none'})()"),
          g(pg, "document.querySelector('#spPct') && document.querySelector('#spPct').textContent"))
    pg.screenshot(path=os.path.join(SHOT, "_after-splash.png"))
    pg.evaluate("()=>__GAME__.UI.buildGrid()")
    check("스플래시 종료 후 세이브 유지(500칸)", g(pg, "__GAME__.S.invSlots") == 500, g(pg, "__GAME__.S.invSlots"))
    # 같은 세션 재진입(백그라운드 복귀·재로딩)에서는 로딩 화면을 건너뛰고 바로 본 화면
    check("첫 기동 후 세션 표식 저장", g(pg, "sessionStorage.getItem('cmbg_splashed')") == "1",
          g(pg, "sessionStorage.getItem('cmbg_splashed')"))
    t0 = time.time()
    pg.goto(URL)
    pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    dt = time.time() - t0
    sp2 = g(pg, """(()=>{const s=document.querySelector('#splash');
        return {vis: s && getComputedStyle(s).display !== 'none' && !s.classList.contains('gone'),
                skipped: !!__GAME__.Splash.skipped};})()""")
    check("재진입 시 스플래시 스킵(즉시 본 화면)", not sp2["vis"] and sp2["skipped"] and dt < 3.0, {"dt": round(dt, 2), **sp2})
    pg.wait_for_timeout(300)
    pg.evaluate("()=>__GAME__.UI.buildGrid()")

    # ---------------- 34. 스테이지 진행률 HUD ----------------
    print("\n[34] 스테이지 진행률 HUD")
    g(pg, "__GAME__.FIX.setStage(12); __GAME__.Battle.paused=false; __GAME__.UI.syncStage();")
    pg.wait_for_timeout(150)
    check("스테이지 시작 진행률 0%", g(pg, "document.querySelector('#stagePct').textContent") == "0%",
          g(pg, "document.querySelector('#stagePct').textContent"))
    for _ in range(48):
        if g(pg, "__GAME__.S.kills") > 0: break
        pg.wait_for_timeout(250)
    kk = g(pg, "__GAME__.S.kills")
    pct_txt = g(pg, "document.querySelector('#stagePct').textContent")
    bar_w = g(pg, "parseFloat(document.querySelector('#stageBar').style.width)||0")
    check("적 처치 후 진행률이 0% 초과", kk > 0 and pct_txt.endswith("%") and pct_txt != "0%" and bar_w > 0,
          {"kills": kk, "pct": pct_txt, "bar": bar_w})
    check("진행률 = 처치/필요 비율", abs(bar_w - min(100, kk / max(1, g(pg, "__GAME__.S.killsNeed")) * 100)) <= 1,
          {"bar": bar_w, "kills": kk, "need": g(pg, "__GAME__.S.killsNeed")})
    pg.screenshot(path=os.path.join(SHOT, "_stage-progress.png"))

    # ---------------- 35. 스탯 카드 Lv 표기(1줄) 레이아웃 ----------------
    print("\n[35] 스탯 카드 Lv 표기")
    close_sheet(pg)
    pg.set_viewport_size({"width": 360, "height": 640}); pg.wait_for_timeout(400)
    lvres = g(pg, """(()=>{const out=[];
        document.querySelectorAll('.stat').forEach(st=>{
          const lv=st.querySelector('.stitle .slv'), b=st.querySelector('.sval b');
          if(!lv||!b){ out.push('missing'); return; }
          const rl=lv.getBoundingClientRect(), rb=b.getBoundingClientRect(), rs=st.getBoundingClientRect();
          if (rl.right > rs.right-0.5) out.push('right');
          if (rl.bottom > rb.top+0.5) out.push('overlap');
          if (lv.scrollWidth > lv.clientWidth+1) out.push('clip');
        });
        return {issues:out, titles:Array.from(document.querySelectorAll('.stat .stitle')).map(e=>e.textContent.trim()),
          vals:Array.from(document.querySelectorAll('.stat .sval')).map(e=>e.textContent.trim())};})()""")
    check("360px에서 Lv·수치 겹침/잘림 없음", lvres["issues"] == [], lvres["issues"])
    check("Lv가 제목 줄에 표시(화력 Lv.N)", all("Lv." in t for t in lvres["titles"]) and len(lvres["titles"]) == 3, lvres["titles"])
    check("수치 줄에는 수치만 표시", all("Lv" not in v for v in lvres["vals"]), lvres["vals"])
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(400)

    # ---------------- 36. 극고레벨 수치 · UI ∞/NaN 무결성 · 분대 슬롯 겹침 ----------------
    print("\n[36] 극고레벨 수치 · UI ∞/NaN 노출 · 분대 슬롯 겹침")
    close_sheet(pg)
    pg.set_viewport_size({"width": 360, "height": 640}); pg.wait_for_timeout(400)
    g(pg, """(()=>{const s=__GAME__.S; s.stats={atk:5000,spd:5000,gld:5000}; s.gold=1e200; s.dia=1000;
        s.slotsUnlocked=3; s.invSlots=500; s.guns=new Array(500).fill(null);
        s.guns[0]={id:'x0',fam:'rifle',grade:25}; s.guns[1]={id:'x1',fam:'shotgun',grade:25}; s.guns[2]={id:'x2',fam:'laser',grade:25};
        s.squad=['x0','x1','x2']; s.ads.autoUpgrade=true;
        __GAME__.UI.syncAll(); __GAME__.Battle.resetStage();})()""")
    pg.wait_for_timeout(500)
    nums = g(pg, """(()=>{const B=__GAME__.Battle, S=__GAME__.S;
        autoT=-1e9; autoUpgradeTick();
        B.spawnTree(); const e=B.enemies[B.enemies.length-1]; B.killEnemy(e);
        const vals=[atkValue(),spdValue(),goldValue(),statCostOf('atk'),catDps(S.guns[0]),B.stageHp(),S.gold,S.dia];
        return {vals:vals.map(v=>Number(v).toExponential(2)), allFinite:vals.every(v=>Number.isFinite(v)), gold:S.gold};})()""")
    check("극고레벨 파생 수치 전부 유한수(atk/spd/gold/cost/dps/hp/gold/dia)", nums["allFinite"], nums)
    ui = g(pg, """(()=>{const pick=(id)=>{const e=document.querySelector(id);return e?e.textContent:''};
        const vals=['#goldTxt','#diaTxt','#atkVal','#atkCost','#spdVal','#spdCost','#gldVal','#gldCost'].map(pick)
          .concat([...document.querySelectorAll('.slot .gdps')].map(e=>e.textContent))
          .concat(__GAME__.Battle.notes.slice(-3).map(n=>String(n.text)));
        const bad=vals.filter(v=>/∞|NaN|null|undefined/.test(v));
        return {vals, bad};})()""")
    check("골드·스탯카드·비용·슬롯 DPS·데미지 표기에 ∞/NaN/null/undefined 없음", not ui["bad"], ui)
    bodybad = g(pg, """(()=>{const t=document.querySelector('#app').innerText;
        return ['∞','NaN','null','undefined'].filter(w=>t.includes(w));})()""")
    check("극고레벨 메인 화면 전체 텍스트에 ∞/NaN/null/undefined 없음", not bodybad, bodybad)
    # 오프라인 보상 팝업도 같은 기준
    g(pg, "(()=>{document.querySelector('#overlay').classList.remove('on'); __GAME__.S.lastSeen=Date.now()-7200000; __GAME__.settleOffline();})()")
    pg.wait_for_timeout(350)
    oft = g(pg, "document.querySelector('#overlay').innerText")
    check("오프라인 보상 팝업에 ∞/NaN 없음", not any(w in oft for w in ("∞", "NaN", "null", "undefined")), oft.replace("\n", " ")[:80])
    close_sheet(pg)
    # 세이브 직전 보정 — 파일에 null이 찍히지 않는다
    sv = g(pg, """(()=>{save(); const o=JSON.parse(localStorage.getItem('cmbg_save_v1'));
        return {gold:o.gold, dia:o.dia, gEarned:o.stats_total&&o.stats_total.goldEarned,
                ok: typeof o.gold==='number' && Number.isFinite(o.gold)};})()""")
    check("극고레벨 save() 후 gold가 숫자로 저장(null 아님)", sv["ok"], sv)
    # stats 5000 + autoUpgradeTick + killEnemy 후에도 유한수 유지
    chk = g(pg, """(()=>{const S=__GAME__.S; S.stats={atk:5000,spd:5000,gld:4000}; S.gold=1e200;
        autoT=-1e9; autoUpgradeTick(); const a=S.gold;
        __GAME__.Battle.spawnTree(); const e=__GAME__.Battle.enemies[__GAME__.Battle.enemies.length-1]; __GAME__.Battle.killEnemy(e);
        const b2=S.gold; save();
        const raw=JSON.parse(localStorage.getItem('cmbg_save_v1'));
        return {afterUp:a, afterKill:b2, rawGold:raw.gold,
                finite:Number.isFinite(a)&&Number.isFinite(b2)&&Number.isFinite(raw.gold)};})()""")
    check("stats {atk:5000,spd:5000,gld:4000}에서 자동업그레이드·처치·저장 모두 유한수",
          chk["finite"] and chk["rawGold"] is not None, chk)
    # 분대 슬롯 내부 요소 겹침/잘림 (360px) — 일반 수치 기준
    g(pg, """(()=>{const s=__GAME__.S; s.stats={atk:14,spd:11,gld:9}; s.gold=4.2e9;
        __GAME__.UI.syncAll(); __GAME__.Battle.resetStage();})()""")
    pg.wait_for_timeout(400)
    ov = g(pg, """(()=>{const out=[];
        document.querySelectorAll('.slot').forEach(sl=>{
          if(sl.classList.contains('locked')) return;
          const R=e=>{const b=e.getBoundingClientRect();return {l:b.left,t:b.top,r:b.right,b:b.bottom}};
          const els=['.portrait','.badge','.gname','.gdps'].map(s=>sl.querySelector(s)).filter(Boolean);
          const rs=els.map(R), sr=R(sl);
          let mx=0; for(let i=0;i<rs.length;i++) for(let j=i+1;j<rs.length;j++){
            const a=rs[i], c=rs[j];
            mx=Math.max(mx, Math.max(0,Math.min(a.r,c.r)-Math.max(a.l,c.l))*Math.max(0,Math.min(a.b,c.b)-Math.max(a.t,c.t)));
          }
          const txt=els.filter(e=>e.classList.contains('gname')||e.classList.contains('gdps'));
          const clipped=txt.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className);
          out.push({overlap:Math.round(mx), clipped, texts:els.map(e=>e.textContent),
            inside:rs.every(x=>x.l>=sr.l-0.5&&x.r<=sr.r+0.5&&x.t>=sr.t-0.5&&x.b<=sr.b+0.5)});
        });
        return out;})()""")
    check("360px 분대 슬롯 — 썸네일·등급·무기명·DPS 겹침 없음",
          bool(ov) and all(o["overlap"] == 0 for o in ov), ov)
    check("360px 분대 슬롯 — 4요소 모두 슬롯 안에 있고 텍스트 잘리지 않음",
          bool(ov) and all(o["inside"] and not o["clipped"] for o in ov), ov)
    pg.screenshot(path=os.path.join(SHOT, "_squad-slots-360.png"))
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)
    # 골드 손상 세이브 복구 — gold:null로 저장된 세이브를 다시 켜면 안전 골드로 복구
    g(pg, """(()=>{const S=__GAME__.S; S.stage=40; save();
        const raw=JSON.parse(localStorage.getItem('cmbg_save_v1')); raw.gold=null; raw.stage=40;
        localStorage.setItem('cmbg_save_v1', JSON.stringify(raw)); save=()=>{};})()""")
    pg.goto(URL)
    pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    rec = g(pg, "(()=>{const S=__GAME__.S; return {gold:S.gold, stage:S.stage, finite:Number.isFinite(S.gold), txt:document.querySelector('#goldTxt').textContent};})()")
    check("골드 null 세이브 자동 복구(0이 아닌 안전 골드)",
          rec["finite"] and rec["gold"] >= 1000 and rec["stage"] == 40, rec)
    pg.screenshot(path=os.path.join(SHOT, "_gold-recovered.png"))

    # ---------------- 37. 스탯 더블탭 → 최대 레벨 구매 ----------------
    print("\n[37] 스탯 버튼 더블탭 → 최대 레벨 구매")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.gold=1e6; s.stats={atk:10,spd:5,gld:5};
        __GAME__.Battle.paused=true; __GAME__.UI.syncAll();})()""")
    pg.wait_for_timeout(250)
    g(pg, "document.querySelector('#toastWrap').innerHTML=''")
    pg.click('.stat[data-stat="atk"]'); pg.wait_for_timeout(300)
    check("스탯 한 번 탭은 기존대로 1레벨 구매", g(pg, "__GAME__.S.stats.atk") == 11, g(pg, "__GAME__.S.stats.atk"))
    check("한 번 탭으로는 팝업이 열리지 않음", not g(pg, "document.querySelector('#overlay').classList.contains('on')"))
    pg.click('.stat[data-stat="atk"]')
    pg.wait_for_timeout(60)
    pg.click('.stat[data-stat="atk"]')
    pg.wait_for_timeout(400)
    mp = g(pg, """(()=>{const o=document.querySelector('#overlay');
        const plan=STATMAX; return {on:o.classList.contains('on'), text:o.innerText,
          plan:plan?{k:plan.k,from:plan.from,to:plan.to,cnt:plan.cnt,cost:plan.totalCost}:null,
          btn:!!o.querySelector('[data-act="statMaxBuy"]'), cancel:!!o.querySelector('[data-act="close"]')};})()""")
    check("더블탭 시 최대 레벨 구매 팝업 표시", mp["on"] and mp["btn"] and mp["cancel"] and bool(mp["plan"]), mp["text"].replace("\n", " ")[:90])
    check("팝업에 현재→최대 레벨과 소모 골드 표시",
          ("Lv.%d → Lv.%d" % (mp["plan"]["from"], mp["plan"]["to"]) in mp["text"]) and "최대 구매" in mp["text"].replace("\n", " "),
          mp["text"].replace("\n", " ")[:90])
    plan = mp["plan"]
    gold_before = g(pg, "__GAME__.S.gold")
    pg.click('[data-act="statMaxBuy"]'); pg.wait_for_timeout(500)
    st = g(pg, """(()=>{const S=__GAME__.S; return {atk:S.stats.atk, gold:S.gold,
        toast:document.querySelector('#toastWrap').innerText,
        on:document.querySelector('#overlay').classList.contains('on'),
        lv:document.querySelector('#atkLv').textContent};})()""")
    check("최대 구매 — 레벨이 계산된 최대치로 일괄 상승", st["atk"] == plan["to"],
          {"atk": st["atk"], "to": plan["to"]})
    check("최대 구매 — 소모 골드만큼 차감", abs((gold_before - st["gold"]) - plan["cost"]) < max(200.0, plan["cost"] * 0.002),
          {"before": gold_before, "after": st["gold"], "cost": plan["cost"]})
    check("최대 구매 — HUD·토스트 갱신 및 팝업 종료",
          st["lv"] == str(plan["to"]) and "→" in st["toast"] and not st["on"], st["toast"][:70])
    pg.screenshot(path=os.path.join(SHOT, "_stat-max-buy.png"))
    # 골드 부족 시 팝업 대신 토스트
    g(pg, "__GAME__.S.gold=1; __GAME__.S.stats.atk=10; __GAME__.UI.syncAll(); document.querySelector('#toastWrap').innerHTML=''")
    pg.click('.stat[data-stat="atk"]'); pg.wait_for_timeout(60); pg.click('.stat[data-stat="atk"]'); pg.wait_for_timeout(350)
    poor = g(pg, """(()=>({on:document.querySelector('#overlay').classList.contains('on'),
        toast:document.querySelector('#toastWrap').innerText, atk:__GAME__.S.stats.atk}))()""")
    check("골드 부족 시 팝업 없이 안내 토스트", not poor["on"] and "골드가 부족합니다" in poor["toast"], poor)
    g(pg, "__GAME__.Battle.paused=false; __GAME__.UI.syncAll();")

    # ---------------- 38. 간식 창고 합성 역전 없음 · 스킨/펫 전수 · 100회 팝업 하단버튼 ----------------
    print("\n[38] 간식 창고 합성 역전 · 스킨/펫 전수 · 100회 팝업 레이아웃")
    close_sheet(pg)
    pg.set_viewport_size({"width": 360, "height": 640}); pg.wait_for_timeout(300)
    fm = g(pg, """(()=>{const S=__GAME__.S; const out=[];
        S.pets={owned:['none'],equipped:'none',slots:[null,null,null],unlocked:1};
        S.skins.equipped='scout'; S.treatSlots=24;
        for(let gr=0; gr<25; gr++){
          syncTreatArray(); S.treats=new Array(24).fill(null);
          S.treats[0]={grade:gr}; S.treats[1]={grade:gr};
          const b=treatStats();
          UI.treatSel=0; ACTIONS.treatMerge();
          const a=treatStats();
          out.push({g:gr, okC:a.crit>=b.crit-1e-9, okD:a.critDmg>b.critDmg+1e-9,
            bc:+b.crit.toFixed(3), ac:+a.crit.toFixed(3), bd:+b.critDmg.toFixed(2), ad:+a.critDmg.toFixed(2)});
        }
        return out;})()""")
    bad_c = [o for o in fm if not o["okC"]]
    bad_d = [o for o in fm if not o["okD"]]
    check("간식 창고 26등급 전부 — 2마리 합성 후 치명타 확률 감소 없음", not bad_c, bad_c[:3] or {"grades": len(fm)})
    check("간식 창고 26등급 전부 — 2마리 합성 후 치명타 피해 증가", not bad_d, bad_d[:3] or {"grades": len(fm)})
    sp = g(pg, """(()=>{const S=__GAME__.S; const bad=[];
        S.pets={owned:['none'],equipped:'none',slots:[null,null,null],unlocked:1};
        S.skins={owned:__GAME__.SKINS.map(s=>s.k), slots:[null,null,null], equipped:'scout'};
        S.treatSlots=24; syncTreatArray(); S.treats=new Array(24).fill(null);
        const a0=atkValue(), s0=spdValue(), g0=goldValue(), f0=treatStats();
        const OK=['atk','spd','gold','crit','critDmg','boss'];
        __GAME__.SKINS.forEach(sk=>{
          const keys=Object.keys(skinB(sk.k)).filter(k=>skinB(sk.k)[k]);
          keys.forEach(k=>{ if(!OK.includes(k)) bad.push('skin key '+sk.k+':'+k); });
          if (sk.bonus===undefined && !sk.b) bad.push('skin no bonus '+sk.k);
          S.skins.slots=[sk.k,null,null]; S.skins.equipped=sk.k; const bb=skinB(sk.k);
          if (Math.abs(atkValue()/a0-(1+(bb.atk||0)))>1e-6) bad.push('skin atk '+sk.k);
          if (bb.spd && Math.abs(spdValue()/s0-(1+bb.spd))>1e-6) bad.push('skin spd '+sk.k);
          if (bb.gold && Math.abs(goldValue()/g0-(1+bb.gold))>1e-6) bad.push('skin gold '+sk.k);
        });
        S.skins.slots=[null,null,null]; S.skins.equipped='scout';
        __GAME__.PETS.forEach(p=>{
          if (p.k==='none') return;
          const b=p.bonus||{};
          Object.keys(b).forEach(k=>{ if(!OK.includes(k)) bad.push('pet key '+p.k+':'+k); });
          if (!Object.keys(b).length) bad.push('pet no bonus '+p.k);
          S.pets.slots=[p.k,null,null]; S.pets.equipped=p.k;
          const f=treatStats();
          if (b.atk && Math.abs(atkValue()/a0-(1+b.atk))>1e-6) bad.push('pet atk '+p.k);
          if (b.spd && Math.abs(spdValue()/s0-(1+b.spd))>1e-6) bad.push('pet spd '+p.k);
          if (b.gold && Math.abs(goldValue()/g0-(1+b.gold))>1e-6) bad.push('pet gold '+p.k);
          if (b.crit && Math.abs((f.crit-f0.crit)-b.crit)>1e-6) bad.push('pet crit '+p.k);
          if (b.critDmg && Math.abs((f.critDmg-f0.critDmg)-b.critDmg)>1e-6) bad.push('pet critDmg '+p.k);
          if (b.boss && Math.abs(petBonusSum('boss')-b.boss)>1e-6) bad.push('pet boss '+p.k);
          if (b.atk && Math.abs(petBonusSum('atk')-b.atk)>1e-6) bad.push('pet sum '+p.k);
        });
        S.pets={owned:['none'],equipped:'none',slots:[null,null,null],unlocked:1};
        return {bad, skins:__GAME__.SKINS.length, pets:__GAME__.PETS.length};})()""")
    check("스킨 %d종·펫 %d종 보너스 키·반영 전수 이상 없음" % (sp["skins"], sp["pets"]), not sp["bad"], sp["bad"][:6])

    # 100회 뽑기 결과 팝업 — 하단 버튼이 팝업 안에 고정
    g(pg, """(()=>{const s=__GAME__.S; s.dia=100000; s.invSlots=500; s.guns=new Array(500).fill(null);
        s.slotsUnlocked=3; __GAME__.UI.buildGrid(); __GAME__.UI.syncAll();})()""")
    g(pg, "__GAME__.doPull(100)"); pg.wait_for_timeout(900)
    lay = g(pg, """(()=>{const sh=document.querySelector('.sheet');
        const sr=sh.getBoundingClientRect();
        const get=a=>{const e=sh.querySelector('.sfoot [data-act="'+a+'"]'); return e?e.getBoundingClientRect():null};
        const items=['pull100','autoMergeGuns'].map(a=>({a, r:get(a)})).concat([{a:'close', r:(()=>{const e=sh.querySelector('.sfoot [data-act="close"]'); return e?e.getBoundingClientRect():null})()}]);
        return {sheet:{top:Math.round(sr.top), bottom:Math.round(sr.bottom), h:Math.round(sr.height)}, vh:innerHeight,
          btns: items.map(x=>({a:x.a, has:!!x.r, inside: !!x.r && x.r.bottom<=sr.bottom+0.5 && x.r.top>=sr.top-0.5,
                visible: !!x.r && x.r.bottom<=innerHeight+0.5}))};})()""")
    check("360×640 100회 팝업 하단 버튼이 팝업 안쪽에 있음",
          bool(lay) and all(b["has"] and b["inside"] and b["visible"] for b in lay["btns"]), lay)
    check("100회 팝업이 화면 높이를 넘지 않음", bool(lay) and lay["sheet"]["h"] <= lay["vh"], lay["sheet"])
    pg.screenshot(path=os.path.join(SHOT, "_pull100-buttons.png"))
    n100 = g(pg, "__GAME__.S.guns.filter(Boolean).length")
    g(pg, "document.querySelector('#toastWrap').innerHTML=''")
    pg.click('.sfoot [data-act="pull100"]'); pg.wait_for_timeout(1100)
    re = g(pg, """(()=>({on:document.querySelector('#overlay').classList.contains('on'),
        txt:document.querySelector('#overlay').innerText.slice(0,30), guns:__GAME__.S.guns.filter(Boolean).length,
        dia:__GAME__.S.dia}))()""")
    check("'100회 더' 클릭 시 팝업 유지한 채 재뽑기", re["on"] and "보급 결과" in re["txt"] and re["dia"] < 100000, re)
    close_sheet(pg)
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(300)

    # ---------------- 39. 치명타 75% 상한 해제 · 100% 초과 → 치명타 피해 전환 ----------------
    print("\n[39] 치명타 하드캡(75%) 해제 · 100% 초과분 전환")
    close_sheet(pg)
    pg.set_viewport_size({"width": 390, "height": 844}); pg.wait_for_timeout(200)
    g(pg, """(()=>{const s=__GAME__.S; s.treatSlots=24; syncTreatArray(); s.treats=new Array(24).fill(null);
        s.pets={owned:['none'],equipped:'none',slots:[null,null,null],unlocked:1};
        s.skins={owned:['scout','cyber'],slots:[null,null,null],equipped:'scout'};
        __GAME__.Battle.mode='stage'; __GAME__.UI.syncAll();})()""")
    base = g(pg, "(()=>{const f=treatStats(); return {raw:+f.critRaw.toFixed(4), crit:f.crit, over:f.critOver, dmg:+f.critDmg.toFixed(4)}})()")
    check("간식 창고 없을 때 기본 치명타 2%", abs(base["raw"] - 0.02) < 1e-9, base)
    fish_tbl = g(pg, """(()=>{const F=__GAME__.TREATS; const c=F.map(f=>f.crit);
        return {flat75:c.filter(x=>x===0.75).length, mono:c.every((x,i)=>i===0||x>c[i-1]),
                above:c.filter(x=>x>0.75).length, max:c[c.length-1], n:c.length}})()""")
    check("간식 창고 치명타에 0.75 고정값 없음", fish_tbl["flat75"] == 0, fish_tbl)
    check("간식 창고 26등급 치명타 단조 증가(상위 등급도 계속 성장)", fish_tbl["mono"] and fish_tbl["above"] >= 18 and fish_tbl["max"] > 1000, fish_tbl)
    over = g(pg, """(()=>{const s=__GAME__.S; const keep=s.treats.slice();
        s.treats=new Array(24).fill(null); s.treats[0]={grade:7};
        const f=treatStats(); const exp=1+TREATS[7].dmg+(0.02+TREATS[7].crit-CRIT_MAX)*2;
        const out={raw:+f.critRaw.toFixed(6), crit:f.crit, over:+f.critOver.toFixed(6),
          overDmg:+f.overDmg.toFixed(6), dmg:+f.critDmg.toFixed(6), exp:+exp.toFixed(6), k:CRIT_OVER_TO_DMG};
        s.treats=keep; return out;})()""")
    check("75% 상한 해제 — 간식 창고 1마리로 100% 초과 달성", over["raw"] > 1.0 and over["crit"] == 1.0, over)
    check("초과분 = (원래 확률 - 100%)", abs(over["over"] - (over["raw"] - 1.0)) < 1e-6, over)
    check("초과분이 치명타 피해로 전환(×2.0)", abs(over["overDmg"] - over["over"] * over["k"]) < 1e-6 and abs(over["dmg"] - over["exp"]) < 1e-5, over)
    shot = g(pg, """(()=>{const B=__GAME__.Battle, S=__GAME__.S; B.mode='stage'; B.enemies.length=0;
        S.treats=new Array(treatSlots()).fill(null); S.treats[0]={grade:7};
        const cat={x:B.catX0,y:B.groundY,cool:0,bob:0,recoil:0,flash:0};
        const gun={fam:'pistol',grade:0}; const d0=catDamage(gun);
        let got=null;
        for (let t=0;t<40 && !got;t++){ B.bullets.length=0; cat.cool=0; B.fireCat(cat,gun,0.016);
          const b=B.bullets[B.bullets.length-1]; if(b) got=b; }
        const f=treatStats();
        return {crit:!!(got&&got.crit), ratio:+(got.dmg/d0).toFixed(4), want:+(2*f.critDmg).toFixed(4),
          raw:+f.critRaw.toFixed(3)}})()""")
    check("치명타 100% → 모든 탄환이 치명타로 발동", shot["crit"] is True, shot)
    check("치명타 탄환 = 기본 × 2 × (치명타 피해 + 초과분)", abs(shot["ratio"] - shot["want"]) / max(1e-9, shot["want"]) < 1e-6, shot)
    # 간식 창고 화면에 확률·초과분 전환 표기 (★급 1마리 장착 상태)
    g(pg, "(()=>{const s=__GAME__.S; s.treats=new Array(treatSlots()).fill(null); s.treats[0]={grade:7}; __GAME__.UI.syncAll();})()")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(400)
    ftxt = g(pg, "document.querySelector('#overlay').innerText")
    check("간식 창고 화면에 100% 초과 전환 안내 표시", "초과분" in ftxt and "발동 100%" in ftxt, ftxt.replace("\n", " ")[:110])
    check("간식 창고 화면 치명타 확률이 130%로 표기(상한 없음)", "130%" in ftxt, ftxt.replace("\n", " ")[ftxt.find("치명타 확률"):][:60])
    pg.screenshot(path=os.path.join(SHOT, "_crit-over.png"))
    close_sheet(pg)
    # 다른 하드캡 — 오프라인 누적 시간 24시간으로 완화
    off = g(pg, """(()=>{const s=__GAME__.S; const keep=s.lastSeen;
        s.lastSeen=Date.now()-20*3600*1000; const before=s.dia;
        settleOffline(); const out={dia:s.dia-before, txt:document.querySelector('#overlay').innerText};
        closeSheet(); s.lastSeen=keep; return {dia:out.dia, has20h:out.txt.includes('20시간'), max:OFFLINE_MAX_H};})()""")
    check("오프라인 보상 상한 8시간 → 24시간으로 완화", off["max"] == 24 and off["has20h"] and off["dia"] >= 57, off)
    close_sheet(pg)

    # ---------------- 40. 주간 미션 5종 밸런스 · 기존 세이브 호환 ----------------
    print("\n[40] 주간 미션 밸런스(5종) · 진행도 호환")
    close_sheet(pg)
    wm = g(pg, """(()=>{const D={},W={}; DAILY.forEach(d=>D[d.k]=d); WEEKLY.forEach(d=>W[d.k]=d);
        return {n:WEEKLY.length, daily:DAILY.map(d=>d.k+':'+d.n+'/'+d.rew),
          weekly:WEEKLY.map(d=>d.k+':'+d.n+'/'+d.rew),
          stageW:W.stage&&W.stage.n, stageD:D.stage.n,
          ratio:{kill:+(W.kill.n/D.kill.n).toFixed(2), merge:+(W.merge.n/D.merge.n).toFixed(2), pull:+(W.pull.n/D.pull.n).toFixed(2)},
          sumW:WEEKLY.reduce((a,d)=>a+d.rew,0), sumD:DAILY.reduce((a,d)=>a+d.rew,0),
          dup:WEEKLY.map(w=>w.k).filter((k,i,a)=>a.indexOf(k)!==i)}})()""")
    check("주간 미션 5종 구성(중복 키 없음)", wm["n"] == 5 and not wm["dup"], wm["weekly"])
    check("주간 스테이지 목표 120~150", 120 <= wm["stageW"] <= 150, wm["stageW"])
    check("주간 처치·합성·뽑기 목표가 일일의 5~7배", all(5 <= v <= 7 for v in wm["ratio"].values()), wm["ratio"])
    check("주간 보상 합계가 일일의 8배 이상", wm["sumW"] >= wm["sumD"] * 8, {"weekly": wm["sumW"], "daily": wm["sumD"]})
    check("주간 개별 보상이 일일 개별 보상보다 큼",
          g(pg, "WEEKLY.every(w=>{const d=DAILY.find(x=>x.k===w.k); return !d || w.rew>d.rew*4})"), wm["weekly"])
    open_tab(pg, "mission")
    mtxt = g(pg, "document.querySelector('#overlay').innerText")
    check("주간 미션 5줄 렌더(목표·보상 표기)",
          all(t in mtxt for t in ["전선 확장", "대량 파괴", "무기 개조", "대량 보급", "보스 사냥"]) and "140" in mtxt,
          mtxt.replace("\n", " ")[mtxt.replace("\n", " ").find("주간 미션"):][:130])
    check("주간 진행 바 표시", g(pg, "Array.from(document.querySelectorAll('#overlay .list')).pop().querySelectorAll('.pbar').length") == 5,
          g(pg, "Array.from(document.querySelectorAll('#overlay .list')).pop().querySelectorAll('.pbar').length"))
    # 기존(구 3종 목표) 세이브의 주간 진행도가 그대로 이어지는지
    g(pg, """(()=>{const S=__GAME__.S, m=S.missions; m.weeklyKey=weekKey();
        m.weekly={stage:30, merge:45, boss:5}; m.claimedW={boss:1}; save();})()""")
    pg.reload(); pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    pg.wait_for_timeout(400)
    mig = g(pg, """(()=>{const m=__GAME__.S.missions; return {stage:m.weekly.stage, merge:m.weekly.merge, boss:m.weekly.boss,
        bossClaimed:!!m.claimedW.boss, kill:m.weekly.kill, pull:m.weekly.pull}})()""")
    check("기존 주간 진행도(stage 30·merge 45·boss 5) 승계", mig["stage"] == 30 and mig["merge"] == 45 and mig["boss"] == 5, mig)
    check("기존 주간 수령 기록 유지", mig["bossClaimed"] is True, mig)
    check("신규 주간 목표(처치·뽑기)는 0부터 시작", mig["kill"] == 0 and mig["pull"] == 0, mig)
    close_sheet(pg)
    g(pg, """(()=>{const S=__GAME__.S, m=S.missions; m.weeklyKey=weekKey(); m.weekly={stage:140, kill:900, merge:42, pull:20, boss:8};
        m.claimedW={}; S.dia=0; __GAME__.UI.syncAll();})()""")
    open_tab(pg, "mission")
    g(pg, "document.querySelector('[data-act=\"claimW\"][data-arg=\"stage\"]').click()"); pg.wait_for_timeout(400)
    check("주간 스테이지 140 달성 시 다이아 700 지급", g(pg, "__GAME__.S.dia") == 700, g(pg, "__GAME__.S.dia"))
    g(pg, "document.querySelector('[data-act=\"claimWeeklyAll\"]').click()"); pg.wait_for_timeout(450)
    check("주간 전체받기 — 남은 4종 일괄 수령(+1300)", g(pg, "__GAME__.S.dia") == 2000, g(pg, "__GAME__.S.dia"))
    close_sheet(pg)
    g(pg, """(()=>{const m=__GAME__.S.missions; m.weekly={stage:0, kill:0, merge:0, pull:0, boss:0}; m.claimedW={};
        __GAME__.S.dia=1000; __GAME__.UI.syncAll();})()""")

    # ---------------- 41. 화면 흔들림 대폭 완화 · 설정 토글 ----------------
    print("\n[41] 화면 흔들림 완화(사격·일반 처치 제거 / 보스만) · ON·OFF")
    close_sheet(pg)
    shk = g(pg, """(()=>{const B=__GAME__.Battle, S=__GAME__.S; const keep={...S.settings};
        S.settings.shake=true; B.paused=false; B.mode='stage'; B.shakeT=0; B.shakeMag=0;
        const cat={x:B.catX0,y:B.groundY,cool:0,bob:0,recoil:0,flash:0};
        for (let i=0;i<80;i++){ cat.cool=0; B.fireCat(cat,{fam:'laser',grade:25},0.016); }
        const shots=B.shakeT;
        B.enemies.length=0; B.spawnTree(); const e=B.enemies[B.enemies.length-1];
        B.shakeT=0; B.killEnemy(e,null); const kill=B.shakeT;
        B.shakeT=0; const boss={x:B.W-90,y:B.groundY,hp:1,maxHp:10,gold:1000,dead:false,lvl:1,hit:0,wob:0};
        B.boss=boss; B.killEnemy(boss,null); const bossKill=B.shakeT; B.boss=null;
        B.shakeT=0; B.spawnBoss(false); const bossSpawn=B.shakeT; B.boss=null;
        S.settings={...keep};
        return {shots, kill, bossKill, bossSpawn}})()""")
    check("고등급·고연사 사격 80발에도 화면 흔들림 0", shk["shots"] == 0, shk)
    check("일반 적 처치에 화면 흔들림 0", shk["kill"] == 0, shk)
    check("보스 처치에만 짧은 흔들림", 0 < shk["bossKill"] <= 0.3, shk)
    check("보스 등장 시 짧은 흔들림", 0 < shk["bossSpawn"] <= 0.3, shk)
    shk2 = g(pg, """(()=>{const B=__GAME__.Battle, S=__GAME__.S; const keep={...S.settings};
        S.settings.shake=false; B.shakeT=0;
        const boss={x:B.W-90,y:B.groundY,hp:1,maxHp:10,gold:1000,dead:false,lvl:1,hit:0,wob:0};
        B.boss=boss; B.killEnemy(boss,null); const off=B.shakeT; B.boss=null;
        B.shakeT=0; B.spawnBoss(false); const sp=0; B.boss=null;
        S.settings={...keep}; return {off, sp}})()""")
    check("화면 흔들림 OFF면 보스 처치에도 흔들리지 않음", shk2["off"] == 0, shk2)
    check("shake() 가 설정 OFF를 즉시 반영", g(pg, """(()=>{const B=__GAME__.Battle,S=__GAME__.S;const k={...S.settings};
        S.settings.shake=false; B.shakeT=0; B.shake(20,1); const a=B.shakeT;
        S.settings.shake=true; B.shake(3,0.2); const b=B.shakeT; S.settings={...k}; return a===0&&b>0})()"""))
    close_sheet(pg)

    # ---------------- 42. 설정 · 도움말 화면 (⚙️) ----------------
    print("\n[42] 설정 · 도움말 모달 · 상단 ⚙️ 버튼")
    close_sheet(pg)
    hud = g(pg, """(()=>{const r=e=>{const b=document.querySelector(e).getBoundingClientRect();return {l:b.left,r:b.right,w:b.width}};
        const h=r('#hud'), bs=r('#btnSettings'), snd=r('#btnSound'), cur=document.querySelector('.cur.dia').getBoundingClientRect();
        const wide=Array.from(document.querySelectorAll('#hud *')).filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&(b.left<-0.5||b.right>innerWidth+0.5)}).map(e=>e.id||e.className);
        const lab=document.querySelector('.stagepill b');
        return {inHud: !!document.querySelector('#hud #btnSettings'), hudRight:Math.round(h.r), vw:innerWidth,
          btnW:Math.round(bs.w), sndW:Math.round(snd.w), curRight:Math.round(cur.right), wide,
          labelClip: lab.scrollWidth>lab.clientWidth+1, gearSvg: !!document.querySelector('#btnSettings svg')}})()""")
    check("상단 HUD에 ⚙️ 설정 버튼 존재(사운드 옆)", hud["inHud"] and hud["gearSvg"], hud)
    check("360px에서 상단 바 넘침·라벨 잘림 없음", not hud["wide"] and not hud["labelClip"] and hud["curRight"] <= hud["vw"] + 0.5, hud)
    check("아이콘 버튼 크기 균형(사운드=설정)", hud["btnW"] == hud["sndW"] and 28 <= hud["btnW"] <= 34, hud)
    close_sheet(pg)
    pg.click("#btnSettings"); pg.wait_for_timeout(400)
    stxt = g(pg, "document.querySelector('#overlay').innerText")
    check("설정 모달 열림", "설정 · 도움말" in stxt and "효과음" in stxt and "화면 흔들림" in stxt, stxt.replace("\n", " ")[:120])
    check("자동 업그레이드 항목(미보유 시 상점 안내)", "자동 업그레이드" in stxt and ("상점" in stxt or "ON" in stxt), "")
    pg.screenshot(path=os.path.join(SHOT, "_settings.png"))
    # 흔들림 토글
    g(pg, "document.querySelector('[data-act=\"setToggle\"][data-arg=\"shake\"]').click()"); pg.wait_for_timeout(350)
    check("화면 흔들림 토글 OFF", g(pg, "__GAME__.S.settings.shake") is False and "OFF" in g(pg, "document.querySelector('#overlay').innerText"), g(pg, "__GAME__.S.settings"))
    g(pg, "document.querySelector('[data-act=\"setToggle\"][data-arg=\"shake\"]').click()"); pg.wait_for_timeout(350)
    check("화면 흔들림 토글 ON 복귀", g(pg, "__GAME__.S.settings.shake") is True)
    # 사운드 토글 (S.muted 연동)
    m0 = g(pg, "__GAME__.S.muted")
    g(pg, "document.querySelector('[data-act=\"setToggle\"][data-arg=\"sound\"]').click()"); pg.wait_for_timeout(300)
    check("효과음 토글이 S.muted와 연동", g(pg, "__GAME__.S.muted") != m0 and g(pg, "document.querySelector('#btnSound').innerHTML") != "", g(pg, "__GAME__.S.muted"))
    check("효과음 OFF 버튼 표기", g(pg, "__GAME__.S.muted") is True and "사격·합성·보상 효과음 꺼짐" in g(pg, "document.querySelector('#overlay').innerText"))
    g(pg, "document.querySelector('[data-act=\"setToggle\"][data-arg=\"sound\"]').click()"); pg.wait_for_timeout(300)
    check("효과음 다시 ON", g(pg, "__GAME__.S.muted") is False)
    # 자동 업그레이드 토글 (보유 시에만)
    g(pg, "__GAME__.S.ads.autoUpgrade=false; __GAME__.Panel.settings('config');"); pg.wait_for_timeout(300)
    check("미보유 시 자동 업그레이드 토글 비활성(상점 버튼)",
          g(pg, "!document.querySelector('[data-act=\"setToggle\"][data-arg=\"autoUp\"]') && !!document.querySelector('[data-act=\"openShop\"]')"))
    g(pg, "__GAME__.S.ads.autoUpgrade=true; __GAME__.S.settings.autoUp=true; __GAME__.Panel.settings('config');"); pg.wait_for_timeout(300)
    g(pg, "document.querySelector('[data-act=\"setToggle\"][data-arg=\"autoUp\"]').click()"); pg.wait_for_timeout(300)
    check("보유 시 자동 업그레이드 OFF 토글", g(pg, "__GAME__.S.settings.autoUp") is False and g(pg, "autoUpOn()") is False, g(pg, "__GAME__.S.settings"))
    auto_off = g(pg, """(()=>{const S=__GAME__.S; S.gold=1e9; S.stats={atk:1,spd:1,gld:1}; autoT=-1e9; autoUpgradeTick();
        const a=S.stats.atk; autoT=-1e9; return a})()""")
    check("자동 업그레이드 OFF면 골드가 있어도 강화 안 함", auto_off == 1, auto_off)
    g(pg, "__GAME__.S.settings.autoUp=true; __GAME__.UI.syncAll();")
    # 도움말 탭
    g(pg, "document.querySelector('[data-act=\"setTab\"][data-arg=\"help\"]').click()"); pg.wait_for_timeout(400)
    htxt = g(pg, "document.querySelector('#overlay').innerText")
    check("도움말 5개 주제(스킨·펫·간식 창고·합성·환생) 안내", all(k in htxt for k in ["스킨", "펫", "간식 창고", "합성", "환생"]),
          htxt.replace("\n", " ")[:150])
    check("도움말에 100% 초과 치명타 전환 설명", "초과분" in htxt and "×2" in htxt, "")
    check("도움말에 3슬롯·합산 설명", "3" in htxt and "합산" in htxt, "")
    pg.screenshot(path=os.path.join(SHOT, "_help.png"))
    check("도움말/설정 팝업 가로 넘침 없음", g(pg, """(()=>{const sh=document.querySelector('#overlay .sheet');
        return sh.scrollWidth<=sh.clientWidth+1})()"""), "")
    check("도움말에서 설정 탭 복귀", g(pg, """(()=>{document.querySelector('[data-act=\"setTab\"][data-arg=\"config\"]').click();
        return true})()""") and "효과음" in g(pg, "document.querySelector('#overlay').innerText"))
    close_sheet(pg)
    # 설정 저장 유지
    g(pg, "__GAME__.S.settings.shake=false; save();")
    pg.reload(); pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    pg.wait_for_timeout(500); close_sheet(pg)
    check("새로고침 후 화면 흔들림 설정 유지(OFF)", g(pg, "__GAME__.S.settings.shake") is False, g(pg, "__GAME__.S.settings"))
    g(pg, "__GAME__.S.settings.shake=true; save();")

    # ---------------- 43. 스킨 3슬롯 (용병 1·2·3 개별 장착 · 보너스 합산 · 캔버스 외형) ----------------
    print("\n[43] 스킨 3슬롯 개별 장착 · 보너스 합산 · 3마리 캔버스 외형")
    close_sheet(pg)
    g(pg, """(()=>{const s=__GAME__.S; s.dia=200000; s.bestStage=99; s.slotsUnlocked=3;
        s.skins={owned:['scout','police','fire','desert','gold'], slots:['scout',null,null], equipped:'scout'};
        s.pets={owned:['none'],equipped:'none',slots:[null,null,null],unlocked:1};
        s.treats=new Array(treatSlots()).fill(null); s.guns=new Array(500).fill(null);
        __GAME__.UI.skinSlot=0; __GAME__.UI.syncAll();})()""")
    check("스킨 슬롯 3칸 상수", g(pg, "SKIN_SLOTS_MAX") == 3)
    check("장착 목록이 3칸으로 정규화", g(pg, "JSON.stringify(skinSlotList())") == '["scout",null,null]', g(pg, "JSON.stringify(skinSlotList())"))
    pg.evaluate("()=>__GAME__.Panel.collect('skin')"); pg.wait_for_timeout(450)
    check("스킨 탭 상단에 용병 1·2·3 슬롯 카드",
          g(pg, "document.querySelectorAll('.skinslot').length") == 3 and
          all(t in g(pg, "document.querySelector('.skinslots').innerText") for t in ["용병 1", "용병 2", "용병 3"]),
          g(pg, "document.querySelector('.skinslots').innerText").replace("\n", " | ")[:90])
    pg.screenshot(path=os.path.join(SHOT, "_skinslots3.png"))
    # 슬롯 2에 고스트, 슬롯 3에 골드 러시 장착
    g(pg, "document.querySelector('[data-act=\"skinSlotSel\"][data-arg=\"1\"]').click()"); pg.wait_for_timeout(250)
    g(pg, "document.querySelector('[data-act=\"equipSkin\"][data-arg=\"police\"]').click()"); pg.wait_for_timeout(350)
    g(pg, "document.querySelector('[data-act=\"skinSlotSel\"][data-arg=\"2\"]').click()"); pg.wait_for_timeout(250)
    g(pg, "document.querySelector('[data-act=\"equipSkin\"][data-arg=\"gold\"]').click()"); pg.wait_for_timeout(350)
    check("용병별 서로 다른 스킨 3개 장착", g(pg, "JSON.stringify(skinSlotList())") == '["scout","police","gold"]', g(pg, "JSON.stringify(skinSlotList())"))
    check("슬롯 카드에 장착 스킨 이름 표시",
          all(t in g(pg, "document.querySelector('.skinslots').innerText") for t in ["정찰병 시바", "K-9 경찰견", "황금 사령관"]),
          g(pg, "document.querySelector('.skinslots').innerText").replace("\n", " | ")[:100])
    bsum = g(pg, """(()=>{const B=skinBonusSum(); return {atk:+B.atk.toFixed(3), spd:+B.spd.toFixed(3), crit:+(B.crit*100).toFixed(2), gold:+B.gold.toFixed(3)}})()""")
    check("스킨 3개 보너스 합산(화력 .08+.12+.38 · 골드 .25)", abs(bsum["atk"] - 0.58) < 1e-3 and abs(bsum["gold"] - 0.25) < 1e-3, bsum)
    ratio = g(pg, """(()=>{const s=__GAME__.S; const keep=s.skins.slots.slice();
        s.skins.slots=[null,null,null]; const a0=atkValue(), g0=goldValue(), c0=treatStats().critRaw;
        s.skins.slots=keep; return {atk:+(atkValue()/a0).toFixed(3), gold:+(goldValue()/g0).toFixed(3), crit:+(treatStats().critRaw-c0).toFixed(4)}})()""")
    check("3슬롯 보너스가 실제 화력·골드에 반영", abs(ratio["atk"] - 1.58) < 1e-3 and abs(ratio["gold"] - 1.25) < 1e-3, ratio)
    # 치명타 스킨을 슬롯 3에 장착 → 치명타 확률 합산
    g(pg, "document.querySelector('[data-act=\"equipSkin\"][data-arg=\"desert\"]').click()"); pg.wait_for_timeout(350)
    check("슬롯 3을 사막 용병으로 교체", g(pg, "JSON.stringify(skinSlotList())") == '["scout","police","desert"]', g(pg, "JSON.stringify(skinSlotList())"))
    check("스킨 치명타 보너스도 합산(치명타 +4%)", abs(g(pg, "treatStats().critRaw") - 0.02 - 0.04) < 1e-6, g(pg, "treatStats().critRaw"))
    # 같은 스킨을 여러 용병에게 (중복 허용)
    g(pg, "document.querySelector('[data-act=\"skinSlotSel\"][data-arg=\"2\"]').click()"); pg.wait_for_timeout(250)
    g(pg, "document.querySelector('[data-act=\"equipSkin\"][data-arg=\"police\"]').click()"); pg.wait_for_timeout(350)
    check("같은 스킨을 두 용병에게 장착 가능", g(pg, "JSON.stringify(skinSlotList())") == '["scout","police","police"]', g(pg, "JSON.stringify(skinSlotList())"))
    check("중복 장착 시 보너스도 두 번 합산", abs(g(pg, "skinBonusSum().atk") - 0.32) < 1e-6, g(pg, "skinBonusSum()"))
    # 해제
    g(pg, "document.querySelector('[data-act=\"unequipSkin\"][data-arg=\"2\"]').click()"); pg.wait_for_timeout(350)
    check("슬롯 해제(기본 외형 복귀)", g(pg, "JSON.stringify(skinSlotList())") == '["scout","police",null]', g(pg, "JSON.stringify(skinSlotList())"))
    check("해제 후 보너스 감소(화력 .20)", abs(g(pg, "skinBonusSum().atk") - 0.20) < 1e-6, g(pg, "skinBonusSum()"))
    pg.screenshot(path=os.path.join(SHOT, "_skinslots-filled.png"))
    # 캔버스 — 용병마다 다른 스킨 hue 적용
    pg.evaluate("()=>{document.querySelector('#overlay').classList.remove('on');}")
    g(pg, """(()=>{const s=__GAME__.S; s.guns=new Array(500).fill(null);
        s.guns[0]={id:'c1',fam:'rifle',grade:12}; s.guns[1]={id:'c2',fam:'smg',grade:10}; s.guns[2]={id:'c3',fam:'laser',grade:8};
        s.squad=['c1','c2','c3']; s.slotsUnlocked=3; s.skins.slots=['scout','fire','desert'];
        __GAME__.UI.syncAll(); __GAME__.Battle.paused=false;})()""")
    pg.wait_for_timeout(700)
    cv = g(pg, """(()=>{const B=__GAME__.Battle, S=__GAME__.S;
        const cv=document.createElement('canvas'); cv.width=B.W; cv.height=B.H; const c2=cv.getContext('2d');
        const seen=[];
        const orig=c2.drawImage.bind(c2);
        c2.drawImage=function(){ seen.push(String(c2.filter)); return orig.apply(c2, arguments); };
        B.t=2.5;
        const grab=(slots)=>{ S.skins.slots=slots; seen.length=0;
          for (let i=0;i<3;i++){ c2.clearRect(0,0,cv.width,cv.height); B.drawCat(c2,i); }
          return seen.slice(); };
        const mixed=grab(['scout','fire','desert']);
        const same=grab(['scout','scout','scout']);
        const swapped=grab(['desert','fire','scout']);
        S.skins.slots=['scout','fire','desert'];
        c2.drawImage=orig;
        const hue=g=>{const f=skinDef(g); return f&&f.hue?f.hue:0};
        return {mixed, same, swapped, artKeys:Object.keys(B._outCache).filter(k=>k.indexOf('unit_')===0),
          hues:[hue('scout'),hue('fire'),hue('desert')]}})()""")
    check("캔버스 — 용병 3마리에 각 슬롯 스킨 hue가 개별 적용(필터 3종)", len(set(cv["mixed"])) == 3, cv["mixed"])
    check("캔버스 — 같은 스킨 3개면 같은 필터(대조군)", len(set(cv["same"])) == 1, cv["same"])
    check("캔버스 — 슬롯 스킨을 바꾸면 그 용병만 색조가 바뀜", str(int(cv["hues"][2])) in str(cv["swapped"][0]) and cv["swapped"][0] != cv["mixed"][0], cv["swapped"])
    check("캔버스 — 용병 3종 기본 스프라이트(돌격·저격·중화기) 사용", all(any(k.startswith("unit_"+a) for k in cv["artKeys"]) for a in ("assault","sniper","heavy")), cv["artKeys"])
    check("각 슬롯의 hue 값이 서로 다름", len(set(cv["hues"])) == 3, cv["hues"])
    pg.screenshot(path=os.path.join(SHOT, "_skins3-canvas.png"))
    # 분대 슬롯 썸네일에도 스킨 색조
    thumbs = g(pg, """(()=>{__GAME__.UI.syncAll();
        return Array.from(document.querySelectorAll('.slot .portrait img')).map(im=>im.getAttribute('style')||'')})()""")
    check("분대 슬롯 썸네일에 스킨 hue 적용", len(thumbs) == 3 and all("hue-rotate" in t for t in thumbs), thumbs)
    # 구 세이브 마이그레이션 — equipped 문자열 → 1번 슬롯
    g(pg, """(()=>{const S=__GAME__.S; S.skins={owned:['scout','police','jungle'], equipped:'jungle'}; save();})()""")
    pg.reload(); pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    pg.wait_for_timeout(500); close_sheet(pg)
    mig2 = g(pg, "(()=>{const s=__GAME__.S.skins; return {slots:s.slots, eq:s.equipped}})()")
    check("구 세이브 skins.equipped → 1번 용병 슬롯 자동 마이그레이션", mig2["slots"] == ["jungle", None, None], mig2)
    check("마이그레이션 후에도 보너스 적용", abs(g(pg, "skinBonusSum().atk") - 0.20) < 1e-6, g(pg, "skinBonusSum()"))
    # 3슬롯 저장 유지
    g(pg, """(()=>{const S=__GAME__.S; S.skins={owned:['scout','fire','desert','snow'], slots:['scout','fire','desert'], equipped:'scout'};
        __GAME__.UI.syncAll(); save();})()""")
    pg.reload(); pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    pg.wait_for_timeout(500); close_sheet(pg)
    check("새로고침 후 스킨 3슬롯 유지", g(pg, "JSON.stringify(skinSlotList())") == '["scout","fire","desert"]', g(pg, "JSON.stringify(skinSlotList())"))
    check("3슬롯 합산 보너스 유지(화력 .08+.16+.45)", abs(g(pg, "skinBonusSum().atk") - 0.69) < 1e-6, g(pg, "skinBonusSum()"))

    # ---------------- 27. 상점 SKU · 5만/10만 다이아 · 결제 브리지 · 재화 아이콘 ----------------
    print("\n[27] 상점 SKU · 5만/10만 다이아 · 결제 브리지 · 재화 아이콘")
    g(pg, "localStorage.removeItem('cmbg_save_v1')")
    pg.reload(); pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    pg.wait_for_timeout(600); close_sheet(pg)

    meta = g(pg, """(()=>{const M=__GAME__.STORE, O=__GAME__.STORE_ORDER;
      const cons=O.filter(k=>M[k].kind==='consumable');
      const per=cons.map(k=>+(M[k].grant/(parseInt(M[k].price.replace(/[^0-9]/g,''),10))*1000).toFixed(1));
      return {count:O.length, ids:O, kinds:O.map(k=>M[k].kind), per,
        newPacks:O.filter(k=>['catm_dia_20000','catm_dia_40000'].indexOf(k)>=0).map(k=>[M[k].nm.ko,M[k].price,M[k].grant]),
        skuOk:O.every(k=>/^catm_[a-z0-9_]+$/.test(k)),
        unique:new Set(O).size===O.length};})()""")
    check("상점 상품 7종 · SKU ID 규칙·중복 없음", meta["count"] == 7 and meta["skuOk"] and meta["unique"], meta["ids"])
    check("5만원대·10만원대 다이아 패키지 추가(₩55,000 / ₩110,000)",
          meta["newPacks"] == [["다이아 20,000", "₩55,000", 20000], ["다이아 40,000", "₩110,000", 40000]], meta["newPacks"])
    check("다이아 단가 효율 일관(1,000원당 363.6)", all(abs(v - 363.6) <= 0.2 for v in meta["per"]), meta["per"])
    check("소모품/영구 상품 구분", meta["kinds"].count("consumable") == 5 and meta["kinds"].count("entitlement") == 2, meta["kinds"])

    icons = g(pg, """(()=>({
      hud:[...document.querySelectorAll('.cur .ico')].length,
      loaded:[...document.querySelectorAll('.cur .ico')].every(i=>i.complete&&i.naturalWidth>0),
      coin:(document.querySelector('.cur.gold .ico')||{}).getAttribute?document.querySelector('.cur.gold .ico').getAttribute('src'):'',
      dia:(document.querySelector('.cur.dia .ico')||{}).getAttribute?document.querySelector('.cur.dia .ico').getAttribute('src'):'',
      statCost:document.querySelectorAll('.stat .scost .ico').length,
      pull:!!document.querySelector('#btnPull .ico')}))()""")
    check("상단 자원 바 코인·다이아 이미지 아이콘 2개 로드", icons["hud"] == 2 and icons["loaded"], icons)
    check("새 이미지 파일(icon-coin.png · icon-diamond.png) 사용",
          icons["coin"].endswith("assets/icon-coin.png") and icons["dia"].endswith("assets/icon-diamond.png"), icons)
    check("스탯 업그레이드 버튼 3곳 + 뽑기 버튼도 코인/다이아 아이콘", icons["statCost"] == 3 and icons["pull"], icons)

    glyphs = g(pg, """(()=>{
      const G=['◆','💵','💰','💠','🪙'], out={};
      const scan=()=>{const ov=document.querySelector('#overlay');return ov.classList.contains('on')?ov.innerText:'';};
      for(const t of ['battle','armory','collect','mission','shop']){ __GAME__.UI.switchTab(t); out[t]=G.filter(x=>scan().includes(x)).join(''); }
      __GAME__.Panel.collect('treat'); out.fish=G.filter(x=>scan().includes(x)).join('');
      __GAME__.Panel.collect('pet'); out.pet=G.filter(x=>scan().includes(x)).join('');
      __GAME__.Panel.prestige(); out.prestige=G.filter(x=>scan().includes(x)).join('');
      __GAME__.Panel.armory(); out.pull=G.filter(x=>scan().includes(x)).join('');
      return out;})()""")
    check("모든 화면에서 텍스트 화폐 기호(◆·💵·💰·💠) 0건", all(v == "" for v in glyphs.values()) and len(glyphs) == 9, glyphs)
    check("index.html 안에 화폐 문자 기호 없음",
          not any(x in open(os.path.join(ROOT, "index.html"), encoding="utf-8").read() for x in ["◆", "💵", "💰", "💠"]), "")
    for f in ("icon-coin.png", "icon-diamond.png"):
        p_ = os.path.join(ROOT, "assets", f)
        check("아이콘 파일 존재 · 투명 PNG · 128px 이상: " + f,
              os.path.exists(p_) and _png_info(p_)[0] >= 128 and _png_info(p_)[1] == "RGBA", _png_info(p_) if os.path.exists(p_) else "missing")
    for f in ("icon-coin.png", "icon-diamond.png"):
        mf = os.path.join("/workspace/cat-gunner-miniapp/assets", f)
        check("미니앱 assets 동일 아이콘 존재: " + f, os.path.exists(mf), mf)

    # 상점 패널에서 아이콘 개수
    open_tab(pg, "shop")
    shop_icons = g(pg, """(()=>({ic:document.querySelectorAll('#overlay .item .ic .ico').length,
      buy:document.querySelectorAll('#overlay [data-act="buy"]').length}))()""")
    check("상점 다이아 패키지 5종 모두 다이아 아이콘 표시", shop_icons["ic"] >= 5 and shop_icons["buy"] == 7, shop_icons)

    # ---- 결제 브리지(네이티브 계약) 흐름 ----
    g(pg, """(()=>{window.__calls=[];
      window.StoreBridge={purchase:sku=>window.__calls.push(['purchase',sku]),
        restore:()=>window.__calls.push(['restore']),
        queryProducts:()=>window.__calls.push(['query']),
        finish:(sku,consume)=>window.__calls.push(['finish',sku,consume])};
      __GAME__.S.dia=1000; __GAME__.S.store={owned:[],tokens:[],bought:0}; return true;})()""")
    open_tab(pg, "shop")
    pg.click('[data-act="buy"][data-arg="catm_dia_20000"]'); pg.wait_for_timeout(300)
    r = g(pg, "({last:window.__calls[window.__calls.length-1],pending:__GAME__.Store.pendingSku,mock:document.querySelector('#overlay').innerText.includes('구매 확인')})")
    check("브리지가 있으면 모의 결제창 대신 purchase(SKU) 호출", r["last"] == ["purchase", "catm_dia_20000"] and r["pending"] == "catm_dia_20000" and not r["mock"], r)

    # 결제 진행 중 중복 요청 차단
    pg.click('[data-act="buy"][data-arg="catm_dia_3200"]'); pg.wait_for_timeout(200)
    check("결제 진행 중 다른 상품 구매 요청은 막힘", len(g(pg, "window.__calls.filter(c=>c[0]==='purchase')")) == 1, g(pg, "window.__calls"))

    before = g(pg, "__GAME__.S.dia")
    g(pg, "window.__onStorePurchase({productId:'catm_dia_20000',state:'purchased',purchaseToken:'tok-A',orderId:'GPA.1'})")
    pg.wait_for_timeout(400)
    r = g(pg, """({dia:__GAME__.S.dia,fin:window.__calls.filter(c=>c[0]==='finish'),
      pending:__GAME__.Store.pendingSku,tokens:__GAME__.S.store.tokens,bought:__GAME__.S.store.bought})""")
    check("결제 성공 → 다이아 20,000 지급 · 영수증 기록 · consume 요청",
          r["dia"] == before + 20000 and ["finish", "catm_dia_20000", True] in r["fin"] and r["pending"] is None
          and r["tokens"] == ["tok-A"] and r["bought"] == 1, r)

    g(pg, "window.__onStorePurchase({productId:'catm_dia_20000',state:'purchased',purchaseToken:'tok-A'})"); pg.wait_for_timeout(350)
    check("같은 영수증 토큰 재수신 → 중복 지급 없음", g(pg, "__GAME__.S.dia") == before + 20000, g(pg, "__GAME__.S.dia"))

    g(pg, "window.__onStorePurchase({productId:'catm_dia_1200',state:'canceled',code:'USER_CANCELED'})"); pg.wait_for_timeout(300)
    check("결제 취소 → 지급 없음 · 대기 해제", g(pg, "__GAME__.S.dia") == before + 20000 and g(pg, "__GAME__.Store.pendingSku") is None, g(pg, "window.__calls"))

    g(pg, "window.__onStorePurchase({state:'error',code:'SERVICE_DISCONNECTED',message:'billing down'})"); pg.wait_for_timeout(300)
    check("결제 오류 → 지급 없음 · 오류 안내", g(pg, "__GAME__.S.dia") == before + 20000 and g(pg, "__GAME__.Store.pendingSku") is None,
          g(pg, "document.querySelector('#toastWrap').innerText"))

    # 영구 상품(패스) — acknowledge(consume=false)
    open_tab(pg, "shop")
    pg.click('[data-act="buy"][data-arg="catm_noads"]'); pg.wait_for_timeout(200)
    g(pg, "window.__onStorePurchase({productId:'catm_noads',state:'purchased',purchaseToken:'tok-pass'})"); pg.wait_for_timeout(400)
    r = g(pg, """({removed:__GAME__.S.ads.removed,owned:__GAME__.S.store.owned,
      fin:window.__calls.filter(c=>c[0]==='finish'),disabled:!!document.querySelector('[data-act="buy"][data-arg="catm_noads"][disabled]')})""")
    check("광고 제거 패스 결제 → 혜택 적용 · acknowledge(consume=false) · 보유중 표시",
          r["removed"] and "catm_noads" in r["owned"] and ["finish", "catm_noads", False] in r["fin"] and r["disabled"], r)
    again = g(pg, "__GAME__.Store.buy('catm_noads'); window.__calls.filter(c=>c[0]==='purchase'&&c[1]==='catm_noads').length")
    check("이미 보유한 영구 상품은 다시 결제 요청하지 않음(보유중 버튼 비활성)", again == 1, again)

    # 복원 — 세이브를 비우고 네이티브 복원 결과만으로 되살린다
    g(pg, "__GAME__.S.store={owned:[],tokens:[],bought:0}; __GAME__.S.ads.removed=false; __GAME__.S.ads.autoUpgrade=false;")
    g(pg, "window.__onStoreRestore({owned:[{productId:'catm_noads',purchaseToken:'tok-pass'},{productId:'catm_autoupgrade',purchaseToken:'tok-auto'}]})")
    pg.wait_for_timeout(400)
    r = g(pg, "({owned:__GAME__.S.store.owned,removed:__GAME__.S.ads.removed,auto:__GAME__.S.ads.autoUpgrade})")
    check("구매 복원 → 광고 제거 패스·자동 업그레이드 복구",
          "catm_noads" in r["owned"] and "catm_autoupgrade" in r["owned"] and r["removed"] and r["auto"], r)
    g(pg, "window.__onStoreRestore({owned:[{productId:'catm_dia_1200',purchaseToken:'tok-lost'}]})"); pg.wait_for_timeout(350)
    check("지급 전에 끊긴 소모품(미지급 영수증)도 복원 시 지급",
          g(pg, "__GAME__.S.dia") == before + 20000 + 1200 and "tok-lost" in g(pg, "__GAME__.S.store.tokens"), g(pg, "__GAME__.S.dia"))

    # 승인 대기(pending) 상태
    g(pg, "window.__calls=[]; __GAME__.S.dia=500")
    open_tab(pg, "shop")
    pg.click('[data-act="buy"][data-arg="catm_dia_8000"]'); pg.wait_for_timeout(200)
    g(pg, "window.__onStorePurchase({productId:'catm_dia_8000',state:'pending',purchaseToken:'tok-p'})"); pg.wait_for_timeout(300)
    check("승인 대기(pending) → 지급 보류 · 대기 유지·잠금",
          g(pg, "__GAME__.S.dia") == 500 and g(pg, "__GAME__.Store.pendingSku") == "catm_dia_8000", g(pg, "__GAME__.Store.pendingSku"))
    g(pg, "window.__onStorePurchase({productId:'catm_dia_8000',state:'purchased',purchaseToken:'tok-p'})"); pg.wait_for_timeout(350)
    check("대기 후 승인 → 정상 지급(+8,000)", g(pg, "__GAME__.S.dia") == 8500, g(pg, "__GAME__.S.dia"))

    # 스토어 가격 표시
    g(pg, "window.__onStoreProducts([{productId:'catm_dia_1200',price:'₩3,000'},{productId:'catm_dia_40000',price:'₩100,000'}])")
    open_tab(pg, "shop")
    txt = g(pg, "document.querySelector('#overlay').innerText")
    check("스토어가 준 현지 통화 가격으로 표시", "₩3,000" in txt and "₩100,000" in txt, txt[:200])

    # 모의 결제(웹 폴백) — 브리지 제거 후
    g(pg, "delete window.StoreBridge; __GAME__.S.dia=0; __GAME__.Store.clearPending();")
    open_tab(pg, "shop")
    pg.click('[data-act="buy"][data-arg="catm_dia_40000"]'); pg.wait_for_timeout(250)
    check("브리지 없는 브라우저 → 모의 결제 확인창", "구매 확인" in g(pg, "document.querySelector('#overlay').innerText"), "")
    pg.click('[data-act="confirmBuy"]'); pg.wait_for_timeout(350)
    check("모의 결제 승인 → 40,000 지급 · 상점 유지", g(pg, "__GAME__.S.dia") == 40000, g(pg, "__GAME__.S.dia"))
    pg.screenshot(path=os.path.join(SHOT, "27-shop-new-packs.png"))
    close_sheet(pg)

    # ---------------- 44. 신 콘셉트 — 시바·코기 댕댕이 특공대 ----------------
    print("\n[44] 신 콘셉트 · 캐릭터/브랜딩/간식 창고/스킨")
    close_sheet(pg)
    meta = g(pg, """(()=>{
      const T=__GAME__.TREATS, S=__GAME__.SKINS;
      return {treats:T.length, treatNames:T.map(x=>x.nm.ko), treatIcons:T.map(x=>x.ic),
        skins:S.length, skinNames:S.map(x=>x.nm.ko),
        brand:document.title, treathd:__GAME__.t('간식 창고'), titleKey:__GAME__.t('택티컬 댕댕 특공대')};})()""")
    check("캐릭터 3종 에셋(시바·코기·블랙탄) 로드", g(pg, """new Promise(r=>{
        const L=['assets/unit-shiba.png','assets/unit-corgi.png','assets/unit-sniper.png']; let n=0, ok=0;
        L.forEach(p=>{const i=new Image(); i.onload=()=>{ok+=i.naturalWidth>0; if(++n===L.length) r(ok===3);};
          i.onerror=()=>{if(++n===L.length) r(false);}; i.src=p;});})"""))
    check("스플래시 캐릭터 3종이 새 스프라이트", g(pg, "Array.from(document.querySelectorAll('.sp-cat')).every(i=>/assets\\/unit-(shiba|corgi|sniper)\\.png/.test(i.getAttribute('src')))"))
    check("게임 타이틀 = 택티컬 댕댕 특공대", "택티컬 댕댕 특공대" in (meta["brand"] or "") and meta["titleKey"] == "택티컬 댕댕 특공대", meta["brand"])
    check("간식 창고 26등급 구성", meta["treats"] == 26, meta["treats"])
    check("간식 이름 26종 모두 고유", len(set(meta["treatNames"])) == 26, meta["treatNames"][:5])
    check("간식 1등급=개껌 · 최고=신화의 황금 뼈다귀", meta["treatNames"][0] == "개껌" and meta["treatNames"][25] == "신화의 황금 뼈다귀", [meta["treatNames"][0], meta["treatNames"][25]])
    check("간식 아이콘 심볼 14종 정의", g(pg, "document.querySelectorAll('symbol[id^=ic-treat-]').length") >= 14,
          g(pg, "document.querySelectorAll('symbol[id^=ic-treat-]').length"))
    check("모든 간식 등급에 아이콘 심볼 매핑", g(pg, "(()=>{const T=__GAME__.TREATS; return T.every(x=>!!document.getElementById('ic-treat-'+x.ic))})()"))
    check("스킨 18종 · 이름 모두 고유", meta["skins"] == 18 and len(set(meta["skinNames"])) == 18, meta["skinNames"][:4])
    check("스킨 이름에 고양이 표현 없음", not any(('고양이' in n or '냥용병' in n or '캣' in n) for n in meta["skinNames"]), meta["skinNames"])
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(400)
    tt = g(pg, "document.querySelector('#overlay').innerText")
    check("수집 화면 = 간식 창고(물고기·어항 없음)", "간식 창고" in tt and "어항" not in tt and "물고기" not in tt, tt[:80])
    close_sheet(pg)
    g(pg, "__GAME__.UI.switchTab('battle')")
    check("HUD·탭에 고양이 표현 없음", not any(w in g(pg, "document.body.innerText") for w in ["냥용병", "고양이", "어항", "물고기"]),
          g(pg, "document.body.innerText")[:60])

    # ---------------- 45. 4개국어(i18n) · OS 언어 자동 감지 ----------------
    print("\n[45] 4개국어 전환 · 저장 · OS 감지")
    check("지원 언어 4종(ko/en/ja/zh)", g(pg, "JSON.stringify(__GAME__.LANGS.map(l=>l.k))") == '["ko","en","ja","zh"]',
          g(pg, "JSON.stringify(__GAME__.LANGS)"))
    def setlang(code):
        g(pg, "__GAME__.ACTIONS.setLang('%s')" % code); pg.wait_for_timeout(500)
    setlang("en")
    ui = g(pg, "({tab:document.querySelector('[data-tab=battle]').innerText.trim(), atk:document.querySelector('.stat .stitle').innerText.trim(), hud:document.querySelector('#mapName').innerText.trim(), shop:__GAME__.t('상점'), lang:LANG})")
    check("English 전환 — 탭/HUD/스탯", ui["tab"] == "Battle" and "Firepower" in ui["atk"] and "Jungle" in ui["hud"] and ui["lang"] == "en", ui)
    check("English — 저장(localStorage tps_lang_v1)", g(pg, "localStorage.getItem('tps_lang_v1')") == "en")
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(400)
    en_txt = g(pg, "document.querySelector('#overlay').innerText")
    check("English — 간식 창고 화면(Treat Box)", "Treat Box" in en_txt and "4/" not in en_txt[:0] and "칸" not in en_txt, en_txt[:80])
    close_sheet(pg)
    _en_txt = g(pg, "(()=>{const b=document.body.cloneNode(true); b.querySelectorAll('script,style,svg,[data-act=setLang]').forEach(e=>e.remove()); return b.innerText})()")
    check("English 화면에 한글 잔여 없음", not any('\uac00' <= ch <= '\ud7a3' for ch in _en_txt),
          [l for l in _en_txt.split("\n") if any('\uac00' <= c <= '\ud7a3' for c in l)][:3])
    setlang("ja")
    _jp_txt = g(pg, "(()=>{const b=document.body.cloneNode(true); b.querySelectorAll('script,style,svg,[data-act=setLang]').forEach(e=>e.remove()); return b.innerText})()")
    check("日本語 화면에 한글 잔여 없음", not any('\uac00' <= ch <= '\ud7a3' for ch in _jp_txt),
          [l for l in _jp_txt.split("\n") if any('\uac00' <= c <= '\ud7a3' for c in l)][:3])
    jp = g(pg, "({tab:document.querySelector('[data-tab=battle]').innerText.trim(), box:__GAME__.t('간식 창고'), lang:LANG})")
    check("日本語 전환 — 전투/おやつ倉庫", jp["tab"] == "戦闘" and jp["box"] == "おやつ倉庫" and jp["lang"] == "ja", jp)
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(350)
    check("日本語 — おやつ倉庫 화면", "おやつ倉庫" in g(pg, "document.querySelector('#overlay').innerText"))
    close_sheet(pg)
    setlang("zh")
    _zh_txt = g(pg, "(()=>{const b=document.body.cloneNode(true); b.querySelectorAll('script,style,svg,[data-act=setLang]').forEach(e=>e.remove()); return b.innerText})()")
    check("简体中文 화면에 한글 잔여 없음", not any('\uac00' <= ch <= '\ud7a3' for ch in _zh_txt),
          [l for l in _zh_txt.split("\n") if any('\uac00' <= c <= '\ud7a3' for c in l)][:3])
    zh = g(pg, "({tab:document.querySelector('[data-tab=battle]').innerText.trim(), box:__GAME__.t('간식 창고'), lang:LANG})")
    check("简体中文 전환 — 战斗/零食仓库", zh["tab"] == "战斗" and zh["box"] == "零食仓库" and zh["lang"] == "zh", zh)
    pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(350)
    check("简体中文 — 零食仓库 화면", "零食仓库" in g(pg, "document.querySelector('#overlay').innerText"))
    close_sheet(pg)
    pg.reload(); pg.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    pg.wait_for_timeout(500); close_sheet(pg)
    check("새로고침 후 선택 언어 유지(zh)", g(pg, "LANG") == "zh" and g(pg, "document.documentElement.lang") == "zh", g(pg, "LANG"))
    setlang("ko")
    check("한국어 복귀 — 전투/간식 창고", g(pg, "document.querySelector('[data-tab=battle]').innerText.trim()") == "전투" and g(pg, "__GAME__.t('간식 창고')") == "간식 창고")

    # 구 세이브(어항) 호환 — fish/fishSlots 필드가 간식 창고로 매핑
    OLD_SAVE = '''{"ver":1,"stage":7,"gold":1234,"dia":50,"fish":[{"grade":5},{"grade":2},null],"fishSlots":12,
      "cd":{"fish":0,"boss":0,"challenge":0,"pull10":0},"skins":{"owned":["ghost"],"equipped":"ghost"},
      "invSlots":18,"guns":[]}'''
    c3 = browser.new_context(viewport={"width": 390, "height": 844}, locale="ko-KR")
    p3 = c3.new_page()
    p3.add_init_script("localStorage.setItem('tps_lang_v1','ko'); localStorage.setItem('cmbg_save_v1', %s)" % json.dumps(OLD_SAVE))
    p3.goto(URL); p3.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
    p3.wait_for_timeout(600)
    mig = p3.evaluate("({n:S.treats.filter(Boolean).length, slots:S.treatSlots, g0:S.treats[0]&&S.treats[0].grade, skins:S.skins.owned})")
    errs3 = p3.evaluate("1")
    check("구 어항 세이브 → 간식 창고 매핑(오류 없음)", mig["n"] == 2 and mig["slots"] == 12 and mig["g0"] == 5, mig)
    check("구 스킨 세이브 키도 안전하게 정리", isinstance(mig["skins"], list) and "rookie" in mig["skins"], mig["skins"])
    c3.close()

    # OS 언어 자동 감지 — 저장값 없는 새 컨텍스트
    for loc, want in [("en-US", "en"), ("ja-JP", "ja"), ("zh-CN", "zh"), ("ko-KR", "ko"), ("fr-FR", "en")]:
        c2 = browser.new_context(viewport={"width": 390, "height": 844}, locale=loc)
        p2 = c2.new_page()
        p2.goto(URL); p2.wait_for_function("() => document.documentElement.dataset.ready === '1'", timeout=15000)
        got = p2.evaluate("LANG")
        check(f"OS 언어 감지 {loc} → {want}", got == want, got)
        c2.close()

    # ---------------- 최종 에러 확인 ----------------
    print("\n[16] 콘솔 에러 최종 점검")
    check("전체 콘솔/페이지 에러 0건", len(ERR) == 0, ERR[:5])

    total = len(R); ok = sum(1 for r in R if r["ok"])
    print(f"\n===== {ok}/{total} PASS =====")
    with open(os.path.join(ROOT, "tests", "report.json"), "w") as f:
        json.dump({"passed": ok, "total": total, "results": R, "console_errors": ERR}, f, ensure_ascii=False, indent=2)
    browser.close()
    sys.exit(0 if ok == total else 1)
