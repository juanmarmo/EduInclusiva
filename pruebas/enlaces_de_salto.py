import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import URL as _URL, DIR as _DIR, lanzar as _lanzar, reiniciar, reiniciar_datos
from playwright.sync_api import sync_playwright
B = _URL
ok=lambda c,m: print(("PASS " if c else "FAIL ")+m)
os.makedirs(os.path.join(_DIR, 'capturas'), exist_ok=True)
with sync_playwright() as p:
    b=_lanzar(p)
    for w in (1440,375):
        pg=b.new_page(viewport={'width':w,'height':900}); pg.goto(B); reiniciar(pg)
        pg.keyboard.press('Tab'); pg.keyboard.press('Tab')
        ok(pg.evaluate("document.activeElement.id")=='skip-menu', f"{w}px: 2º Tab = Saltar al menú")
        if w==1440: pg.screenshot(path=os.path.join(_DIR, 'capturas', 'skip-menu.png'), clip={'x':0,'y':0,'width':900,'height':120})
        pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
        ok('nav-link' in pg.evaluate("document.activeElement.className"), f"{w}px: Enter lleva a la primera opción del menú -> "+pg.evaluate("document.activeElement.textContent.trim()"))
        # ajustes: salir con Tab cierra el panel
        pg.focus('#btn-ajustes'); pg.keyboard.press('Enter')
        for i in range(8): pg.keyboard.press('Tab')
        ok(pg.is_hidden('#panel-ajustes'), f"{w}px: al salir del panel de ajustes con Tab, el panel se cierra -> foco en "+pg.evaluate("document.activeElement.textContent.trim().slice(0,30)"))
        pg.close()
    pg=b.new_page(viewport={'width':1440,'height':900}); pg.goto(B); pg.screenshot(path=os.path.join(_DIR, 'capturas', 'header.png'), clip={'x':0,'y':0,'width':1440,'height':420})
    b.close()
