import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import URL as _URL, DIR as _DIR, lanzar as _lanzar, reiniciar, reiniciar_datos
from playwright.sync_api import sync_playwright

BASE = _URL
OUT = os.path.join(_DIR, "capturas") + os.sep
import os; os.makedirs(OUT, exist_ok=True)
ok = lambda c, m: print(("PASS " if c else "FAIL ") + m)
errs = []

def foco(page):
    return page.evaluate("(() => { const a = document.activeElement; return (a.id ? '#' + a.id : a.tagName) + ' | ' + (a.textContent || a.value || '').trim().slice(0, 60); })()")

with sync_playwright() as p:
    b = _lanzar(p)
    ctx = b.new_context(viewport={"width": 1280, "height": 900})
    page = ctx.new_page()
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.goto(BASE); reiniciar(page)

    # --- OPERABLE: saltar al contenido con teclado
    page.keyboard.press("Tab")
    ok("skip-link" in foco(page), "1er Tab enfoca 'Saltar al contenido' -> " + foco(page))
    page.screenshot(path=OUT + "01-skip-link.png", clip={"x": 0, "y": 0, "width": 700, "height": 120})
    page.keyboard.press("Enter")
    ok("#contenido" in foco(page), "Enter mueve el foco al <main> -> " + foco(page))

    # --- Inicio de sesión solo con teclado
    page.goto(BASE + "#acceso"); page.reload()
    page.focus("#login-email"); page.keyboard.type("ana@eduinclusiva.co")
    page.keyboard.press("Tab"); page.keyboard.type("Demo1234")
    page.keyboard.press("Enter")
    page.wait_for_timeout(200)
    ok(page.title().startswith("Agendar"), "Login por teclado lleva a Agendar; título: " + page.title())
    ok("#titulo-pagina" in foco(page), "Foco en el h1 de la nueva vista -> " + foco(page))
    ok("Hola, Ana" in page.inner_text("#estado"), "Mensaje de estado anunciado: " + page.inner_text("#estado").split("\n")[0])

    # Navegación del menú con Tab + Enter
    page.focus("a[data-route=historial]"); page.keyboard.press("Enter"); page.wait_for_timeout(200)
    ok(page.title().startswith("Historial"), "Enter en enlace del menú cambia de vista: " + page.title())
    ok(page.get_attribute("a[data-route=historial]", "aria-current") == "page", "aria-current='page' en el enlace activo")
    page.go_back(); page.wait_for_timeout(200)
    ok(page.title().startswith("Agendar"), "Botón Atrás del navegador funciona: " + page.title())

    # Agendar con teclado: diálogo, Escape cancela y devuelve el foco
    n_antes = page.locator("#lista-disponibles > li").count()
    page.focus("#lista-disponibles button"); page.keyboard.press("Enter")
    ok(page.evaluate("document.getElementById('dialogo').open"), "Diálogo de confirmación abierto")
    ok("dialogo-cancelar" in foco(page), "Foco dentro del diálogo -> " + foco(page))
    page.screenshot(path=OUT + "02-dialogo.png")
    page.keyboard.press("Escape")
    ok(not page.evaluate("document.getElementById('dialogo').open"), "Escape cierra el diálogo")
    ok("Agendar" in foco(page), "Foco vuelve al botón que lo abrió -> " + foco(page))
    page.keyboard.press("Enter"); page.focus("#dialogo-confirmar"); page.keyboard.press("Enter"); page.wait_for_timeout(150)
    ok(page.locator("#lista-disponibles > li").count() == n_antes - 1, "Tutoría agendada (sale de disponibles)")
    ok("Tutoría agendada" in page.inner_text("#estado"), "Estado: " + page.inner_text("#estado").split("\n")[0])
    page.screenshot(path=OUT + "03-agendar.png", full_page=True)

    # Mensajería
    page.goto(BASE + "#mensajes"); page.wait_for_timeout(150)
    page.fill("#mensaje-texto", "¿Podemos repasar fracciones?")
    page.focus("#mensaje-texto"); page.keyboard.press("Control+Enter"); page.wait_for_timeout(150)
    ok("repasar fracciones" in page.inner_text("#lista-mensajes"), "Ctrl+Enter envía el mensaje")
    ok(page.get_attribute("#registro-mensajes", "aria-live") == "polite", "Región log con aria-live=polite")
    page.screenshot(path=OUT + "04-mensajes.png", full_page=True)

    # Errores de formulario (registro)
    page.click("#btn-salir"); page.goto(BASE + "#acceso"); page.wait_for_timeout(100)
    page.fill("#reg-email", "correo-malo")
    page.click("#form-registro button[type=submit]")
    ok("registro-resumen" in foco(page), "Resumen de errores recibe el foco")
    ok(page.get_attribute("#reg-email", "aria-invalid") == "true", "aria-invalid en el campo con error")
    page.screenshot(path=OUT + "05-errores.png", full_page=True)

    # Tutor publica horario
    page.fill("#login-email", "carlos@eduinclusiva.co"); page.fill("#login-password", "Demo1234")
    page.click("#form-login button[type=submit]"); page.wait_for_timeout(150)
    filas = page.locator("#tabla-slots tr").count()
    page.fill("#slot-materia", "Informática")
    page.evaluate("document.getElementById('slot-fecha').value = (() => { const d = new Date(); d.setDate(d.getDate()+8); return d.toISOString().slice(0,10); })()")
    page.fill("#slot-hora", "15:30")
    page.click("#form-slot button[type=submit]"); page.wait_for_timeout(150)
    ok(page.locator("#tabla-slots tr").count() == filas + 1, "Tutor publica disponibilidad")
    page.screenshot(path=OUT + "06-disponibilidad.png", full_page=True)
    page.goto(BASE + "#historial"); page.wait_for_timeout(150)
    page.screenshot(path=OUT + "07-historial.png", full_page=True)

    # Admin
    page.click("#btn-salir"); page.goto(BASE + "#acceso")
    page.fill("#login-email", "admin@eduinclusiva.co"); page.fill("#login-password", "Demo1234")
    page.click("#form-login button[type=submit]"); page.wait_for_timeout(150)
    page.fill("#buscar-usuario", "juan"); page.wait_for_timeout(100)
    ok(page.locator("#tabla-usuarios tr").count() == 1, "Búsqueda de usuarios filtra la tabla")
    page.fill("#buscar-usuario", "")
    page.screenshot(path=OUT + "08-admin.png", full_page=True)

    # Rol sin permiso
    page.goto(BASE + "#agendar"); page.wait_for_timeout(150)
    ok("no tiene acceso" in page.inner_text("#estado"), "Admin no entra a Agendar (control por rol)")

    # Foco visible
    page.goto(BASE + "#admin"); page.reload(); page.focus("#btn-ajustes")
    page.keyboard.press("Shift+Tab"); page.keyboard.press("Tab")
    page.screenshot(path=OUT + "09-foco.png", clip={"x": 700, "y": 0, "width": 580, "height": 80})
    outline = page.evaluate("getComputedStyle(document.activeElement).outlineWidth")
    ok(outline == "3px", "Indicador de foco de 3px -> " + outline)
    page.keyboard.press("Enter")
    ok(page.get_attribute("#btn-ajustes", "aria-expanded") == "true", "Panel de ajustes abre (aria-expanded=true)")
    page.keyboard.press("Escape")
    ok("btn-ajustes" in foco(page) and page.is_hidden("#panel-ajustes"), "Escape cierra ajustes y devuelve el foco")

    # Alto contraste + texto grande
    page.click("#btn-ajustes"); page.check("#ajuste-contraste"); page.check("input[value=muy-grande]")
    page.click("#btn-cerrar-ajustes")
    page.goto(BASE + "#inicio"); page.wait_for_timeout(100)
    page.screenshot(path=OUT + "10-alto-contraste.png")
    page.click("#btn-ajustes"); page.uncheck("#ajuste-contraste"); page.check("input[value=normal]"); page.click("#btn-cerrar-ajustes")

    # Objetivos táctiles >= 24px (WCAG 2.5.8)
    pequenos = page.evaluate("""[...document.querySelectorAll('a, button, input, select, textarea, summary')]
        .filter(e => e.offsetParent && !e.closest('.skip-link') && !e.matches('.skip-link'))
        .map(e => [e.id || e.textContent.trim().slice(0,25), e.getBoundingClientRect()])
        .filter(([n, r]) => r.width < 24 || r.height < 24 && !(r.height >= 20))
        .map(([n, r]) => n + ' ' + Math.round(r.width) + 'x' + Math.round(r.height))""")
    ok(len(pequenos) == 0, "Objetivos ≥ 24px en Inicio " + str(pequenos))
    ctx.close()

    # --- PERCEPTIBLE 1.4.10 Reflow (320px) y 1.4.4 zoom 200 % (1280/2 = 640px)
    for ancho in [320, 640]:
        ctx = b.new_context(viewport={"width": ancho, "height": 800})
        page = ctx.new_page()
        page.goto(BASE); reiniciar(page)
        page.goto(BASE + "#acceso"); page.reload()
        page.fill("#login-email", "ana@eduinclusiva.co"); page.fill("#login-password", "Demo1234")
        page.click("#form-login button[type=submit]"); page.wait_for_timeout(100)
        malos = []
        for r in ["inicio", "agendar", "perfil", "mensajes", "historial"]:
            page.goto(BASE + "#" + r); page.wait_for_timeout(100)
            sw = page.evaluate("document.documentElement.scrollWidth")
            if sw > ancho: malos.append((r, sw))
            if ancho == 320 and r in ("inicio", "agendar"):
                page.screenshot(path=OUT + f"11-movil-{r}.png", full_page=True)
        ok(not malos, f"Sin scroll horizontal a {ancho}px {malos}")
        if ancho == 320:
            page.goto(BASE + "#inicio")
            page.focus("#btn-menu"); page.keyboard.press("Enter")
            ok(page.get_attribute("#btn-menu", "aria-expanded") == "true" and "nav-link" in page.evaluate("document.activeElement.className"), "Menú móvil abre y enfoca el primer enlace")
            page.screenshot(path=OUT + "12-menu-movil.png")
            page.keyboard.press("Escape")
            ok("btn-menu" in foco(page), "Escape cierra el menú móvil y devuelve el foco")
        ctx.close()
    b.close()
print("ERRORES JS:", errs)
