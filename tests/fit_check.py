from playwright.sync_api import sync_playwright
url="file:///workspace/cat-gunner-game/index.html"
sizes=[(360,640),(375,667),(390,844),(412,915)]
with sync_playwright() as p:
    b=p.chromium.launch()
    for w,h in sizes:
        ctx=b.new_context(viewport={"width":w,"height":h}, device_scale_factor=2, is_mobile=True)
        pg=ctx.new_page(); pg.goto(url); pg.wait_for_timeout(1500)
        m=pg.evaluate("""() => {
          const app=document.querySelector('#app'), cv=document.querySelector('#cv'), grid=document.querySelector('#grid');
          return {vw:innerWidth, vh:innerHeight, scrollH:document.documentElement.scrollHeight,
                  canvasH:Math.round(cv.getBoundingClientRect().height),
                  gridH:Math.round(grid.getBoundingClientRect().height),
                  tabsB:Math.round(document.querySelector('#tabs').getBoundingClientRect().bottom),
                  appH:Math.round(app.getBoundingClientRect().height)};
        }""")
        print(f"{w}x{h}", m)
        pg.screenshot(path=f"/workspace/cat-gunner-game/screenshots/fit-{w}x{h}.png")
        ctx.close()
    b.close()
