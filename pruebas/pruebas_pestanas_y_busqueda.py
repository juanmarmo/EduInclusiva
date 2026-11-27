# Pruebas de extremo a extremo con la API real: varias pestañas, buscador,
# mensajería en vivo, reservas simultáneas y manejo de sesión (JWT).
# Uso: con la API corriendo (PERMITIR_REINICIO_PRUEBAS=true): python pruebas/pruebas_pestanas_y_busqueda.py
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from comun import URL as B, DIR, lanzar, reiniciar_datos, api
from playwright.sync_api import sync_playwright

AXE = open(os.path.join(DIR, "node_modules", "axe-core", "axe.min.js")).read()
resultados = []
def ok(c, m):
    resultados.append(c)
    print(("PASS " if c else "FAIL ") + m)
errs = []

def login(pg, email, password="Demo1234"):
    if pg.url == "about:blank": pg.goto(B)
    pg.evaluate("sessionStorage.clear()")
    pg.goto(B + "#acceso"); pg.reload(); pg.wait_for_load_state("networkidle")
    pg.fill("#login-email", email); pg.fill("#login-password", password)
    pg.click("#form-login button[type=submit]"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(150)

def ir(pg, ruta):
    pg.goto(B + "#" + ruta); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(150)

def publicar(pg, materia, dias, hora):
    ir(pg, "disponibilidad")
    pg.fill("#slot-materia", materia)
    pg.evaluate(f"document.getElementById('slot-fecha').value=(()=>{{const d=new Date();d.setDate(d.getDate()+{dias});return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}})()")
    pg.fill("#slot-hora", hora); pg.click("#form-slot button[type=submit]"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(150)

def axe(pg, et):
    pg.add_script_tag(content=AXE)
    v = pg.evaluate("async()=>(await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa','wcag22aa','best-practice']}})).violations")
    for x in v: print("   axe", et, x["id"], [n["target"] for n in x["nodes"][:3]])
    return len(v)

reiniciar_datos()
with sync_playwright() as p:
    b = lanzar(p)
    ctx = b.new_context(viewport={"width": 1600, "height": 950}, bypass_csp=True)
    nueva = lambda: (lambda pg: (pg.on("pageerror", lambda e: errs.append(str(e))), pg)[1])(ctx.new_page())

    est = nueva(); est.goto(B); est.evaluate("localStorage.clear()"); login(est, "ana@eduinclusiva.co")

    # 1. Sesión por pestaña: una pestaña nueva no hereda el token de otra
    tut = nueva(); tut.goto(B + "#acceso"); tut.wait_for_load_state("networkidle")
    ok(tut.is_visible("#form-login"), "Pestaña nueva NO hereda la sesión (el token vive en sessionStorage)")
    tut.fill("#reg-nombre", "William Maltes"); tut.fill("#reg-email", "william@correo.com"); tut.check("#reg-rol-tutor"); tut.fill("#reg-password", "Clave1234")
    tut.click("#form-registro button[type=submit]"); tut.wait_for_load_state("networkidle"); tut.wait_for_timeout(150)
    ok(tut.title().startswith("Mi perfil"), "Registro como tutor crea la cuenta e inicia sesión: " + tut.title())
    publicar(tut, "Física", 2, "18:00")
    ok("Física" in tut.inner_text("#tabla-slots"), "El tutor publica un horario de Física (guardado en MongoDB)")

    # 2. El estudiante ve el horario del tutor
    est.bring_to_front(); ir(est, "historial"); ir(est, "agendar")
    ok(est.inner_text("#user-name") == "Ana María Gómez", "La pestaña del estudiante sigue siendo Ana")
    ok("Física" in est.inner_text("#lista-disponibles"), "El estudiante VE el horario de Física publicado por el tutor")

    # 3. Reserva simultánea: solo un estudiante puede quedarse con el horario
    juan = nueva(); login(juan, "juan@eduinclusiva.co"); ir(juan, "agendar")
    juan.locator("#lista-disponibles li", has_text="Física").locator("button").click()  # Juan abre el diálogo...
    est.locator("#lista-disponibles li", has_text="Física").locator("button").click(); est.click("#dialogo-confirmar")
    est.wait_for_load_state("networkidle"); est.wait_for_timeout(200)
    ok("Tutoría agendada" in est.inner_text("#estado"), "Ana reserva Física")
    juan.click("#dialogo-confirmar"); juan.wait_for_load_state("networkidle"); juan.wait_for_timeout(200)  # ...y confirma después
    ok("ya no está disponible" in juan.inner_text("#estado"), "Juan recibe aviso: " + juan.inner_text("#estado").split("\n")[0])

    ir(tut, "historial"); ir(tut, "disponibilidad")
    ok("Reservado" in tut.inner_text("#tabla-slots") and "Ana María Gómez" in tut.inner_text("#tabla-slots"), "El tutor ve su horario reservado por Ana")

    # 4. Buscador de usuarios
    est.bring_to_front(); ir(est, "buscar")
    est.fill("#busqueda-texto", "fisica"); est.wait_for_timeout(600)
    ok("William Maltes" in est.inner_text("#resultados-busqueda"), "Buscar 'fisica' (sin tilde) encuentra al tutor William")
    est.fill("#busqueda-texto", "sofia"); est.wait_for_timeout(600)
    ok(est.locator("#resultados-busqueda > li").count() == 1, "Buscar 'sofia': " + est.inner_text("#conteo-busqueda"))
    est.fill("#busqueda-texto", ""); est.select_option("#busqueda-rol", "tutor"); est.wait_for_timeout(500)
    ok(est.locator("#resultados-busqueda > li").count() == 3, "Filtro por rol Tutores: " + est.inner_text("#conteo-busqueda"))
    est.select_option("#busqueda-rol", ""); est.fill("#busqueda-texto", "carlos"); est.wait_for_timeout(600)
    est.focus("#resultados-busqueda button"); est.keyboard.press("Enter"); est.wait_for_load_state("networkidle"); est.wait_for_timeout(200)
    ok(est.evaluate("document.activeElement.id") == "titulo-detalle" and est.inner_text("#titulo-detalle") == "Carlos Mendoza", "Ver perfil abre el detalle y enfoca su título")
    ok(est.locator("#perfil-detalle button:has-text('Agendar')").count() > 0, "El perfil del tutor muestra horarios con botón Agendar")
    ok("Necesidades" not in est.inner_text("#perfil-detalle") and "Correo" not in est.inner_text("#perfil-detalle"), "El estudiante no ve datos privados de otros")
    total = axe(est, "buscar-detalle")
    est.locator("#perfil-detalle button:has-text('Agendar')").first.click(); est.click("#dialogo-confirmar"); est.wait_for_load_state("networkidle"); est.wait_for_timeout(200)
    ok("Tutoría agendada" in est.inner_text("#estado"), "Agendar desde el perfil del tutor")
    est.click("#perfil-detalle button:has-text('Enviar mensaje')"); est.wait_for_load_state("networkidle"); est.wait_for_timeout(200)
    ok(est.inner_text("#titulo-conversacion") == "Conversación con Carlos Mendoza", "Enviar mensaje abre la conversación con Carlos")

    # 5. Mensajes en vivo (consulta cada 5 segundos)
    car = nueva(); login(car, "carlos@eduinclusiva.co"); ir(car, "mensajes")
    car.click("#lista-contactos button:has-text('Ana María Gómez')"); car.wait_for_load_state("networkidle")
    car.fill("#mensaje-texto", "Hola Ana, te espero en la tutoría."); car.click("#form-mensaje button[type=submit]"); car.wait_for_load_state("networkidle")
    est.bring_to_front(); est.wait_for_timeout(6500)
    ok("te espero en la tutoría" in est.inner_text("#lista-mensajes"), "El mensaje del tutor aparece solo en la conversación abierta de Ana")

    # 6. Necesidades de accesibilidad: visibles para su tutor
    ir(car, "buscar"); car.fill("#busqueda-texto", "ana"); car.wait_for_timeout(600)
    car.locator("#resultados-busqueda button").first.click(); car.wait_for_load_state("networkidle"); car.wait_for_timeout(200)
    ok("Material en letra grande" in car.inner_text("#perfil-detalle"), "El tutor de Ana ve sus necesidades de accesibilidad")

    # 7. Administración: suspender a una persona cierra su sesión de inmediato
    adm = nueva(); login(adm, "admin@eduinclusiva.co"); ir(adm, "buscar")
    adm.fill("#busqueda-texto", "pedro"); adm.wait_for_timeout(600)
    ok("Suspendido" in adm.inner_text("#resultados-busqueda"), "La administración ve las cuentas suspendidas")
    total += axe(adm, "buscar-admin")
    ir(adm, "admin"); adm.fill("#buscar-usuario", "juan")
    adm.click("#tabla-usuarios button:has-text('Suspender')"); adm.click("#dialogo-confirmar"); adm.wait_for_load_state("networkidle"); adm.wait_for_timeout(200)
    juan.bring_to_front(); ir(juan, "historial")
    ok(juan.is_visible("#form-login") and "suspendida" in juan.inner_text("#estado"), "Juan suspendido: su token deja de servir -> " + juan.inner_text("#estado").split("\n")[0])

    # 8. Token alterado: la API lo rechaza y la página pide iniciar sesión otra vez
    est.evaluate("sessionStorage.setItem('eduinclusiva-token', JSON.stringify('token.alterado.123'))")
    ir(est, "historial")
    ok(est.is_visible("#form-login") and "no es válida" in est.inner_text("#estado"), "Token inválido -> " + est.inner_text("#estado").split("\n")[0])

    # 9. Cambio de contraseña
    login(tut, "william@correo.com", "Clave1234"); ir(tut, "perfil")
    tut.fill("#pass-actual", "Clave1234"); tut.fill("#pass-nueva", "NuevaClave99"); tut.click("#form-password button[type=submit]"); tut.wait_for_load_state("networkidle"); tut.wait_for_timeout(200)
    ok("se actualizó" in tut.inner_text("#estado"), "Cambio de contraseña desde el perfil")
    estado_login, _ = api("POST", "/auth/login", {"email": "william@correo.com", "password": "NuevaClave99"})
    ok(estado_login == 200, "La nueva contraseña funciona en la API")
    total += axe(tut, "perfil")

    # 10. Móvil
    m = b.new_context(viewport={"width": 320, "height": 800}).new_page(); m.goto(B); login(m, "ana@eduinclusiva.co"); ir(m, "buscar")
    m.locator("#resultados-busqueda button").first.click(); m.wait_for_load_state("networkidle"); m.wait_for_timeout(200)
    sw = m.evaluate("document.documentElement.scrollWidth"); ok(sw <= 320, f"Buscar sin desplazamiento horizontal a 320px ({sw})")

    print("AXE violaciones:", total); print("ERRORES JS:", errs)
    b.close()
print(f"\n{sum(resultados)} de {len(resultados)} pruebas pasaron")
