"""신규 기능 스크린샷: 인벤토리 확장 / 뽑기 한 번 더 / 모달 위 알림."""
import os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "file://" + os.path.join(ROOT, "index.html")
SHOT = os.path.join(ROOT, "screenshots")

with sync_playwright() as p:
    b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    ctx = b.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2,
                        is_mobile=True, has_touch=True, locale="ko-KR")
    pg = ctx.new_page()
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1200)
    pg.evaluate("()=>{localStorage.removeItem('cmbg_save_v1')}")
    pg.reload(); pg.wait_for_timeout(1500)
    pg.evaluate("""()=>{const s=__GAME__.S; s.dia=2480; s.gold=4.2e9; s.stage=9;
        s.stats={atk:9,spd:7,gld:6}; s.slotsUnlocked=3; s.invSlots=24;
        s.guns=new Array(42).fill(null);
        const put=(i,fam,grade)=>{s.guns[i]={id:'q'+i,fam,grade};};
        put(0,'rifle',2); put(1,'shotgun',1); put(2,'laser',1); put(3,'pistol',0);
        put(4,'pistol',0); put(5,'smg',0); put(6,'smg',0); put(7,'rifle',0); put(8,'rifle',0);
        put(9,'shotgun',0); put(10,'shotgun',0); put(11,'pistol',1); put(12,'launcher',0);
        __GAME__.UI.buildGrid(); __GAME__.UI.syncAll(); __GAME__.autoDeploy(true);
        __GAME__.Battle.paused = true;}""")
    pg.wait_for_timeout(1200)
    pg.evaluate("()=>{document.querySelector('#toastWrap').innerHTML='';}")
    pg.wait_for_timeout(1400)
    pg.screenshot(path=os.path.join(SHOT, "10-inventory-expanded.png"))

    # 뽑기 결과 팝업 (한 번 더 / 닫기)
    pg.evaluate("()=>__GAME__.Battle.paused = false;")
    pg.click("#btnPull"); pg.wait_for_timeout(350)
    pg.click('[data-act="pull1"]'); pg.wait_for_timeout(700)
    pg.evaluate("()=>{document.querySelector('#toastWrap').innerHTML='';}")
    pg.wait_for_timeout(900)
    pg.screenshot(path=os.path.join(SHOT, "11-pull-again.png"))
    # 모달 위 알림
    pg.evaluate("()=>toast('인벤토리가 가득 찼습니다 · ＋칸으로 확장', 4000)")
    pg.wait_for_timeout(500)
    pg.screenshot(path=os.path.join(SHOT, "12-toast-over-modal.png"))
    print("errs", errs[:3])
    b.close()
