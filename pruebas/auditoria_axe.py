import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import URL as _URL, DIR as _DIR, lanzar as _lanzar, reiniciar, reiniciar_datos
import json, sys
from playwright.sync_api import sync_playwright

BASE = _URL
AXE = open(os.path.join(_DIR, "node_modules", "axe-core", "axe.min.js")).read()
TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]

CUENTAS = {
    None: ["inicio", "acceso"],
    "ana@eduinclusiva.co": ["agendar", "perfil", "mensajes", "historial", "buscar"],
    "carlos@eduinclusiva.co": ["disponibilidad", "perfil", "mensajes", "historial"],
    "admin@eduinclusiva.co": ["admin", "historial", "mensajes", "buscar"],
}

def axe(page, etiqueta):
    page.add_script_tag(content=AXE) if not page.evaluate("!!window.axe") else None
    res = page.evaluate("async (tags) => await axe.run(document, {runOnly: {type: 'tag', values: tags}})", TAGS)
    v = res["violations"]
    for x in v:
        print(f"  [{etiqueta}] {x['id']} ({x['impact']}): {x['help']}")
        for n in x["nodes"][:3]:
            print("      ", n["target"], n.get("failureSummary", "")[:200].replace("\n", " "))
    return len(v)

def login(page, email):
    page.evaluate("sessionStorage.clear()")  # descarta el token de la cuenta anterior
    page.goto(BASE + "#acceso")
    page.reload()
    page.wait_for_load_state("networkidle")
    page.fill("#login-email", email)
    page.fill("#login-password", "Demo1234")
    page.click("#form-login button[type=submit]")
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(200)

total = 0
errores_js = []
with sync_playwright() as p:
    b = _lanzar(p)
    for modo in ["normal", "alto-contraste"]:
        print("== modo", modo)
        ctx = b.new_context(viewport={"width": 1280, "height": 900}, bypass_csp=True)  # permite inyectar axe pese a la CSP
        page = ctx.new_page()
        page.on("pageerror", lambda e: errores_js.append(str(e)))
        page.on("console", lambda m: errores_js.append(m.text) if m.type == "error" else None)
        page.goto(BASE)
        reiniciar(page)
        if modo == "alto-contraste":
            page.evaluate("localStorage.setItem('eduinclusiva-ajustes', JSON.stringify({tamano:'normal',contraste:true}))")
        for cuenta, rutas in CUENTAS.items():
            page.goto(BASE)
            page.evaluate("sessionStorage.clear()")
            if cuenta:
                login(page, cuenta)
            for r in rutas:
                page.goto(BASE + "#" + r)
                page.reload()
                page.wait_for_load_state("networkidle")
                page.wait_for_timeout(150)
                total += axe(page, f"{modo}/{cuenta}/{r}")
        # errores de formulario visibles
        page.evaluate("sessionStorage.clear()")
        page.goto(BASE + "#acceso"); page.reload()
        page.click("#form-registro button[type=submit]")
        total += axe(page, f"{modo}/registro-con-errores")
        # dialogo abierto
        login(page, "ana@eduinclusiva.co")
        page.click("#lista-disponibles button")
        total += axe(page, f"{modo}/dialogo")
        page.keyboard.press("Escape")
        # panel ajustes abierto
        page.click("#btn-ajustes")
        total += axe(page, f"{modo}/ajustes")
        ctx.close()
    b.close()
print("TOTAL VIOLACIONES:", total)
print("ERRORES JS:", errores_js)
