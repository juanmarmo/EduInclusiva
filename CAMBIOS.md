# Historial de cambios — EduInclusiva

Registro de todo lo desarrollado sobre el código base del repositorio
`Proyecto-a-la-Web`, siguiendo la guía de accesibilidad del curso
(`dfloaizab/WebProgramming/2025A/Unidad3/Accesibility`).

## Versión 2.0 — API con autenticación JWT y despliegue
Basada en la guía del curso `2026B/Unidad 3/Auth_JWT_OAuth.md`.

- **Nueva API REST** en `backend/`:
  - Node.js, Express 5, MongoDB con Mongoose;
  - misma estructura de carpetas que la guía (`config`, `controllers`, `middlewares`, `models`, `routes`, `utils`).
- **Autenticación:**
  - registro e inicio de sesión con **bcrypt** y **JWT** (HS256, 1 hora);
  - middleware `verificarToken` con 401 y los mensajes de la guía.
- **Autorización:**
  - `permitirRoles` (403) para estudiante, tutor y admin;
  - verificación de **propiedad del recurso** en horarios, tutorías, mensajes y datos de accesibilidad.
- **OAuth 2.0 con Google** (opcional, con Passport):
  - parámetro `state` en una cookie `HttpOnly` contra CSRF;
  - el token viaja en el fragmento `#`;
  - se vincula una cuenta existente solo si Google verificó el correo.
- **Seguridad:**
  - `helmet` (CSP: solo scripts propios);
  - límite de intentos de login con `express-rate-limit`;
  - CORS restringido, validación con `zod`;
  - mensajes genéricos en el login;
  - el rol `admin` nunca se acepta en el registro;
  - sin tokens ni contraseñas en los logs.
- **Mitigación del ejercicio 7:** el middleware consulta al usuario en cada petición, así que suspender una cuenta o cambiarle el rol aplica de inmediato.
- **Ejercicio 2:** cambio de contraseña (`PUT /api/auth/password`) con formulario accesible en Mi perfil.
- **Ejercicio 6:** 34 pruebas con **jest + supertest** (401/403/200, propiedad, reservas simultáneas, token expirado o alterado, `alg: none`, CORS, helmet, flujo de Google).
- **Reservas atómicas:** si dos estudiantes reservan a la vez, solo uno obtiene el horario y el otro recibe un aviso claro.
- **Frontend conectado a la API**, conservando toda la accesibilidad:
  - el token va en `Authorization: Bearer`;
  - si la sesión expira o la cuenta se suspende, se avisa y se vuelve al inicio de sesión;
  - la mensajería consulta mensajes nuevos cada 5 segundos.
- **Ahora los datos se comparten entre computadores**, porque viven en MongoDB y no en el navegador.
- **Despliegue:** `render.yaml` para Render (plan gratuito) + MongoDB Atlas (clúster gratuito), con `backend/.env.example` y `.gitignore`.
- **Reorganización:** el frontend pasó a `frontend/` y las pruebas de accesibilidad a `pruebas/`; estas ahora reinician los datos por la API.

## Versión 1.3 — Orden de tabulación lógico
- El encabezado pasó a ocupar todo el ancho, con la marca a la izquierda. Así el orden visual coincide con el orden del HTML y del tabulador: **enlaces de salto → encabezado → menú → contenido → pie de página**.
- Nuevo enlace **"Saltar al menú de navegación"**, que en celular abre el menú.
- Las tablas y el chat solo son parada de Tab cuando tienen contenido que desplazar: no hay paradas vacías.
- El panel de Accesibilidad se cierra al salir de él con Tab, para que el foco no quede detrás del panel.
- La altura del encabezado se mide en tiempo real para que el foco nunca quede tapado, incluso con texto grande.
- Nuevas pruebas automáticas: `orden_tabulacion.py` y `enlaces_de_salto.py`.

## Versión 1.2 — Pestañas y buscador de usuarios
- **Corrección:** los horarios que publica un tutor no le aparecían al estudiante cuando ambos estaban abiertos en pestañas distintas. Había dos causas:
  - la sesión era compartida entre pestañas, así que la última en iniciar sesión cambiaba el usuario de todas;
  - cada pestaña guardaba una copia vieja de los datos y podía borrar los cambios de otra.
- Ahora la sesión es propia de cada pestaña (`sessionStorage`) y los datos se vuelven a leer en cada vista y en cada acción.
- Aviso **"Hay información nueva"** con botón **Actualizar vista**, sin mover el foco.
- Los mensajes nuevos aparecen en vivo en la conversación abierta.
- Si dos estudiantes intentan reservar el mismo horario, el segundo recibe un aviso.
- **Nuevo módulo Buscar usuarios:**
  - búsqueda por nombre o materia, sin importar tildes ni mayúsculas, y filtro por rol;
  - perfil con horarios del tutor y botón **Agendar**;
  - botón **Enviar mensaje**;
  - privacidad: las necesidades de accesibilidad de un estudiante solo las ven sus tutores y el administrador.

## Versión 1.1 — Mejor uso del espacio
- El contenido ocupa todo el ancho de la pantalla.
- La mensajería llena el alto disponible.
- El perfil académico se muestra en columnas.
- Los botones de las tarjetas quedan alineados.
- Inicio tiene un nuevo recuadro: "Nuestro compromiso de accesibilidad".
- El emoji ♿ se reemplazó por el símbolo universal de accesibilidad, en SVG.

## Versión 1.0 — Primera entrega (principios Perceptible y Operable)
- El código base, que era un solo HTML con Tailwind por CDN, se separó en `index.html`, `css/styles.css` y `js/app.js`, con una hoja de estilos propia.
- Las 7 funcionalidades del MVP:
  1. registro e inicio de sesión;
  2. perfil académico;
  3. disponibilidad horaria;
  4. agendamiento;
  5. mensajería;
  6. panel administrativo;
  7. historial de tutorías.
- **Perceptible:**
  - texto alternativo;
  - estructura semántica;
  - contraste AA;
  - estados con icono y texto;
  - zoom al 200 % y reflow a 320 px;
  - alto contraste y tamaño de texto ajustable.
- **Operable:**
  - todo funciona con teclado;
  - enlace de salto;
  - foco visible;
  - Escape cierra menús y diálogos;
  - títulos de página por vista;
  - objetivos de 44 px;
  - sin límites de tiempo;
  - movimiento reducido.
- Avances de **Comprensible** y **Robusto**:
  - mensajes de error claros;
  - confirmaciones antes de acciones importantes;
  - `role="status"` en los avisos;
  - HTML válido.
- **Verificación:** axe-core sin violaciones y contraste comprobado con `tests/contraste.js`.
