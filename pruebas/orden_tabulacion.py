import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import URL as _URL, DIR as _DIR, lanzar as _lanzar, reiniciar, reiniciar_datos
from playwright.sync_api import sync_playwright
B = _URL
JS="""() => { const a=document.activeElement; const r=a.getBoundingClientRect();
  const reg = a.closest('header,nav,main,footer,dialog');
  const name=(a.labels?.[0]?.textContent||a.textContent||a.value||a.id||a.tagName).trim().replace(/\\s+/g,' ').slice(0,42);
  return {reg: reg?reg.tagName:'SKIP', x:Math.round(r.left+scrollX), y:Math.round(r.top+scrollY), tag:a.tagName, name}; }"""
ORDEN={'SKIP':0,'HEADER':1,'NAV':2,'MAIN':3,'FOOTER':4}
def recorrer(pg, n=80):
    pg.evaluate("window.scrollTo(0,0); document.body.tabIndex=-1; document.body.focus(); document.body.removeAttribute('tabindex')")
    pg.keyboard.press('Tab'); seq=[]
    for i in range(n):
        seq.append(pg.evaluate(JS)); pg.keyboard.press('Tab')
        if pg.evaluate("document.activeElement===document.body"): break
    return seq
def login(pg,e):
    pg.evaluate('sessionStorage.clear()'); pg.goto(B+'#acceso'); pg.reload(); pg.wait_for_timeout(100)
    pg.fill('#login-email',e); pg.fill('#login-password','Demo1234'); pg.click('#form-login button[type=submit]'); pg.wait_for_timeout(200)
problemas=0
with sync_playwright() as p:
    b=_lanzar(p)
    for ancho in (1440, 375):
        pg=b.new_page(viewport={'width':ancho,'height':900}); pg.goto(B); reiniciar(pg)
        casos=[(None,['inicio','acceso']),('ana@eduinclusiva.co',['agendar','perfil','buscar','mensajes','historial']),('carlos@eduinclusiva.co',['disponibilidad']),('admin@eduinclusiva.co',['admin'])]
        for cuenta,rutas in casos:
            if cuenta: login(pg,cuenta)
            for r in rutas:
                pg.goto(B+'#'+r); pg.reload(); pg.wait_for_timeout(250)
                seq=recorrer(pg)
                regs=[ORDEN.get(s['reg'],9) for s in seq]
                ok_reg = regs==sorted(regs)
                vacios=[s['name'] for s in seq if s['tag']=='DIV']
                if not ok_reg: problemas+=1
                print(f"\n== {ancho}px {r}: {len(seq)} paradas | regiones en orden: {ok_reg} | regiones desplazables enfocadas: {vacios}")
                if r in ('agendar','admin','buscar') or not ok_reg or ancho==375 and r=='inicio':
                    for i,s in enumerate(seq[:16]): print(f"   {i+1:2} {s['reg']:6} ({s['x']:4},{s['y']:4}) {s['name']}")
        pg.close()
    b.close()
print('\nPROBLEMAS DE ORDEN:', problemas)
