import os
from playwright.sync_api import sync_playwright
ROOT='/workspace/cat-gunner-game'
URL='file://'+ROOT+'/index.html'
SHOT=os.path.join(ROOT,'screenshots')
SEED="""() => {const S=__GAME__.S; localStorage.removeItem('cmbg_save_v1');
  S.stage=13; S.bestStage=24; S.gold=4.2e9; S.dia=3480; S.stats={atk:14,spd:11,gld:9};
  S.slotsUnlocked=3; S.guns=new Array(500).fill(null);
  const put=(i,f,g)=>{S.guns[i]={id:'x'+i,fam:f,grade:g}};
  put(0,'rifle',4); put(1,'shotgun',3); put(2,'laser',3); put(3,'launcher',2); put(4,'pistol',1);
  S.skins={owned:['rookie','scout','police','fire','desert','gold'],slots:['scout','fire','desert'],equipped:'scout'};
  S.pets={owned:['none','moth','crab','owl'],equipped:'moth',slots:['moth','crab','owl'],unlocked:3};
  S.treatSlots=16; S.treats=new Array(16).fill(null);
  [0,0,1,1,2,2,3,4,5,6,7,8,10,11].forEach((g,i)=>{S.treats[i]={grade:g}});
  S.invSlots=100; __GAME__.UI.syncAll(); __GAME__.autoDeploy();}"""
with sync_playwright() as p:
    b=p.chromium.launch()
    for lang,loc in [('ko','ko-KR'),('en','en-US'),('ja','ja-JP'),('zh','zh-CN')]:
        ctx=b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2, is_mobile=True, has_touch=True, locale=loc)
        pg=ctx.new_page()
        pg.add_init_script("localStorage.setItem('tps_lang_v1','%s')"%lang)
        pg.goto(URL); pg.wait_for_timeout(2600)
        pg.evaluate(SEED); pg.wait_for_timeout(900)
        pg.screenshot(path=os.path.join(SHOT,f'final-{lang}-hud.png'))
        pg.evaluate("()=>__GAME__.Panel.collect('treat')"); pg.wait_for_timeout(500)
        pg.screenshot(path=os.path.join(SHOT,f'final-{lang}-treats.png'))
        if lang=='ko':
            pg.evaluate("()=>__GAME__.Panel.collect('skin')"); pg.wait_for_timeout(500)
            pg.screenshot(path=os.path.join(SHOT,'final-ko-skins.png'))
            pg.evaluate("()=>{document.querySelector('#overlay').classList.remove('on');__GAME__.Panel.settings('config')}"); pg.wait_for_timeout(500)
            pg.screenshot(path=os.path.join(SHOT,'final-ko-settings.png'))
            pg.evaluate("()=>{document.querySelector('#overlay').classList.remove('on');__GAME__.Panel.settings('help')}"); pg.wait_for_timeout(400)
            pg.screenshot(path=os.path.join(SHOT,'final-ko-help.png'))
        ctx.close()
    b.close()
print('shots done')
