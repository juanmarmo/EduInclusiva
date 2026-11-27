# Utilidades comunes de las pruebas de accesibilidad y funcionales.
# Requisitos: pip install playwright && playwright install chromium
#             npm install   (en esta carpeta, instala axe-core)
# La API debe estar corriendo con PERMITIR_REINICIO_PRUEBAS=true (ver README).
import os, json, urllib.request

DIR = os.path.dirname(os.path.abspath(__file__))
URL = os.environ.get("EDU_URL", "http://localhost:3000/index.html")
API = os.environ.get("EDU_API", URL.rsplit("/", 1)[0] + "/api")
CHROME = os.environ.get("CHROME")  # opcional: ruta a Chrome si no usa el Chromium de Playwright


def lanzar(p):
    return p.chromium.launch(executable_path=CHROME) if CHROME else p.chromium.launch()


def reiniciar_datos():
    """Vuelve a cargar los datos de demostración en la base de datos de pruebas."""
    req = urllib.request.Request(API + "/pruebas/reiniciar", method="POST")
    with urllib.request.urlopen(req) as r:
        return json.load(r)


def reiniciar(page):
    """Reinicia datos, ajustes visuales y sesión de la pestaña."""
    reiniciar_datos()
    page.evaluate("localStorage.clear(); sessionStorage.clear()")
    page.reload()
    page.wait_for_load_state("networkidle")


def api(metodo, ruta, datos=None, token=None):
    cuerpo = json.dumps(datos).encode() if datos is not None else None
    req = urllib.request.Request(API + ruta, data=cuerpo, method=metodo)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    try:
        with urllib.request.urlopen(req) as r:
            texto = r.read()
            return r.status, (json.loads(texto) if texto else None)
    except urllib.error.HTTPError as e:
        texto = e.read()
        return e.code, (json.loads(texto) if texto else None)
