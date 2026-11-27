/* =========================================================
   EduInclusiva — Cliente web
   Se comunica con la API REST (backend/) usando JWT:
   el token se envía en cada petición en la cabecera
   "Authorization: Bearer <token>".

   Accesibilidad en el código:
   - OPERABLE: navegación por hash con enlaces reales, gestión
     del foco al cambiar de vista, Escape cierra menús y diálogos,
     todo se activa con teclado (botones y enlaces nativos).
   - PERCEPTIBLE: título del documento por vista, mensajes de
     estado anunciados (role="status"), estados con texto e
     icono, nombres accesibles completos en botones repetidos.
   ========================================================= */
(function () {
    'use strict';

    /* ---------------------------------------------------------
       Utilidades
       --------------------------------------------------------- */
    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));

    /** Crea elementos de forma segura (evita inyectar HTML con datos del usuario). */
    function h(tag, attrs = {}, ...children) {
        const el = document.createElement(tag);
        for (const [key, value] of Object.entries(attrs || {})) {
            if (value === null || value === undefined || value === false) continue;
            if (key === 'class') el.className = value;
            else if (key === 'text') el.textContent = value;
            else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
            else if (key === 'dataset') Object.assign(el.dataset, value);
            else el.setAttribute(key, value === true ? '' : value);
        }
        for (const child of children.flat(Infinity)) {
            if (child === null || child === undefined || child === false) continue;
            el.append(child instanceof Node ? child : document.createTextNode(String(child)));
        }
        return el;
    }
    const srOnly = (text) => h('span', { class: 'sr-only' }, text);
    const decorativo = (icono) => h('span', { 'aria-hidden': 'true' }, icono);

    /* Fechas */
    const pad = (n) => String(n).padStart(2, '0');
    function isoHoy(offsetDias = 0) {
        const d = new Date();
        d.setDate(d.getDate() + offsetDias);
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }
    function aFecha(iso, hora = '00:00') {
        const [y, m, d] = iso.split('-').map(Number);
        const [hh, mm] = hora.split(':').map(Number);
        return new Date(y, m - 1, d, hh, mm);
    }
    const fmtFechaObj = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
    const fmtHoraObj = new Intl.DateTimeFormat('es-CO', { hour: 'numeric', minute: '2-digit', hour12: true });
    const fmtFecha = (iso) => fmtFechaObj.format(aFecha(iso));
    const fmtHora = (hora) => fmtHoraObj.format(aFecha('2000-01-01', hora));
    const fmtFechaHora = (iso, hora) => `${fmtFecha(iso)}, ${fmtHora(hora)}`;
    const fmtDuracion = (min) => {
        const n = Number(min);
        if (n < 60) return `${n} minutos`;
        const horas = Math.floor(n / 60), resto = n % 60;
        return (horas === 1 ? '1 hora' : `${horas} horas`) + (resto ? ` y ${resto} minutos` : '');
    };
    const yaPaso = (iso, hora) => aFecha(iso, hora) < new Date();

    const ROLES = { estudiante: 'Estudiante', tutor: 'Tutor voluntario', admin: 'Administrador' };
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    /* ---------------------------------------------------------
       Almacenamiento en el navegador
       - localStorage: solo los ajustes de visualización.
       - sessionStorage: el token de la pestaña (al cerrarla, se cierra
         la sesión; además permite un tutor y un estudiante en dos pestañas).
       --------------------------------------------------------- */
    function crearAlmacen(tipo) {
        const memoria = {};
        return {
            get(clave) {
                try { const v = window[tipo].getItem(clave); return v ? JSON.parse(v) : null; }
                catch (e) { return memoria[clave] ?? null; }
            },
            set(clave, valor) {
                memoria[clave] = valor;
                try { window[tipo].setItem(clave, JSON.stringify(valor)); } catch (e) { /* modo memoria */ }
            },
            remove(clave) {
                delete memoria[clave];
                try { window[tipo].removeItem(clave); } catch (e) { /* modo memoria */ }
            }
        };
    }
    const storage = crearAlmacen('localStorage');
    const sesion = crearAlmacen('sessionStorage');
    const K_TOKEN = 'eduinclusiva-token';
    const K_AJUSTES = 'eduinclusiva-ajustes';

    /* ---------------------------------------------------------
       Cliente de la API
       Si la página se abre con Live Server (puerto 5500), la API está en
       localhost:3000; si la sirve el propio backend, en la misma dirección.
       --------------------------------------------------------- */
    const API = window.EDU_API_URL ||
        (location.port === '5500' || location.protocol === 'file:' ? 'http://localhost:3000/api' : '/api');

    class ErrorApi extends Error {
        constructor(estado, mensaje, campo = null, errores = null) {
            super(mensaje);
            this.estado = estado;
            this.campo = campo;
            this.errores = errores;
            this.manejado = false;
        }
    }

    let usuario = null; // usuario con sesión iniciada (datos de /auth/perfil)

    async function api(ruta, { metodo = 'GET', datos, silencioso = false } = {}) {
        const cabeceras = { Accept: 'application/json' };
        if (datos !== undefined) cabeceras['Content-Type'] = 'application/json';
        const token = sesion.get(K_TOKEN);
        if (token) cabeceras.Authorization = 'Bearer ' + token;

        let respuesta;
        try {
            respuesta = await fetch(API + ruta, {
                method: metodo,
                headers: cabeceras,
                body: datos !== undefined ? JSON.stringify(datos) : undefined
            });
        } catch (e) {
            throw new ErrorApi(0, 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.');
        }
        let cuerpo = null;
        if (respuesta.status !== 204) {
            try { cuerpo = await respuesta.json(); } catch (e) { cuerpo = null; }
        }
        if (!respuesta.ok) {
            const error = new ErrorApi(
                respuesta.status,
                (cuerpo && cuerpo.mensaje) || 'Ocurrió un error inesperado. Inténtalo de nuevo.',
                cuerpo && cuerpo.campo,
                cuerpo && cuerpo.errores
            );
            // 401 con token: el token expiró, es inválido o la cuenta fue suspendida
            if (respuesta.status === 401 && token && !silencioso) {
                sesionNoValida(error.message);
                error.manejado = true;
            }
            throw error;
        }
        return cuerpo;
    }

    function sesionNoValida(mensaje) {
        sesion.remove(K_TOKEN);
        usuario = null;
        detenerSondeo();
        actualizarInterfaz();
        ir('acceso', { conservarEstado: true });
        const texto = mensaje === 'Token expirado'
            ? 'Tu sesión expiró. Inicia sesión de nuevo.'
            : /suspendida/i.test(mensaje) ? mensaje : 'Tu sesión ya no es válida. Inicia sesión de nuevo.';
        setStatus(texto, 'error');
    }

    const nombreCorto = (u) => (u ? u.nombre.split(' ')[0] : '');
    const iniciales = (u) => u.nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

    /* ---------------------------------------------------------
       Mensajes de estado (PERCEPTIBLE / OPERABLE)
       Se anuncian por role="status" y permanecen hasta que el
       usuario los cierra o cambia de vista (sin límite de tiempo).
       --------------------------------------------------------- */
    const estado = $('#estado');
    function setStatus(texto, tipo = 'info') {
        estado.className = 'status status--' + tipo;
        estado.replaceChildren(
            h('p', {}, decorativo(tipo === 'exito' ? '✓ ' : tipo === 'error' ? '⚠ ' : 'ℹ '), texto.replace(/\.\.$/, '.')),
            h('button', { type: 'button', class: 'btn btn--ghost btn--small', onclick: clearStatus }, 'Cerrar mensaje')
        );
    }
    function clearStatus() { estado.replaceChildren(); estado.className = 'status'; }

    /* ---------------------------------------------------------
       Diálogo de confirmación (OPERABLE: <dialog> nativo; Escape
       cancela y el foco vuelve al control que lo abrió)
       --------------------------------------------------------- */
    const dialogo = $('#dialogo');
    function confirmar({ titulo, contenido, textoConfirmar = 'Confirmar', peligro = false }) {
        return new Promise((resolve) => {
            const opener = document.activeElement;
            $('#dialogo-titulo').textContent = titulo;
            $('#dialogo-texto').replaceChildren(contenido);
            const btnOk = $('#dialogo-confirmar');
            btnOk.textContent = textoConfirmar;
            btnOk.className = 'btn ' + (peligro ? 'btn--danger' : 'btn--primary');
            const cerrar = (valor) => {
                btnOk.removeEventListener('click', ok);
                $('#dialogo-cancelar').removeEventListener('click', cancel);
                dialogo.removeEventListener('cancel', cancel);
                if (dialogo.open) dialogo.close();
                if (opener && document.contains(opener)) opener.focus();
                resolve(valor);
            };
            const ok = () => cerrar(true);
            const cancel = (e) => { if (e) e.preventDefault(); cerrar(false); };
            btnOk.addEventListener('click', ok);
            $('#dialogo-cancelar').addEventListener('click', cancel);
            dialogo.addEventListener('cancel', cancel);
            dialogo.showModal();
            $('#dialogo-cancelar').focus();
        });
    }
    const detalle = (pares) => h('dl', {}, pares.map(([k, v]) => [h('dt', {}, k), h('dd', {}, v)]));

    /* ---------------------------------------------------------
       Validación de formularios
       --------------------------------------------------------- */
    function limpiarErrores(form) {
        $$('[aria-invalid]', form).forEach((el) => el.removeAttribute('aria-invalid'));
        $$('.field__error', form).forEach((el) => { el.hidden = true; el.textContent = ''; });
        const resumen = $('.error-summary', form);
        if (resumen) { resumen.hidden = true; resumen.replaceChildren(); }
    }
    /** errores: [{ id: 'campo', msg: 'texto' }] */
    function mostrarErrores(form, errores) {
        limpiarErrores(form);
        if (!errores.length) return true;
        errores.forEach(({ id, msg }) => {
            const campo = document.getElementById(id);
            const err = document.getElementById(id + '-error') || document.getElementById(id.replace(/-(estudiante|tutor)$/, '') + '-error');
            if (campo) campo.setAttribute('aria-invalid', 'true');
            if (err) { err.textContent = msg; err.hidden = false; }
        });
        const resumen = $('.error-summary', form);
        if (resumen) {
            resumen.append(
                h('h3', {}, errores.length === 1 ? 'Hay 1 error en el formulario:' : `Hay ${errores.length} errores en el formulario:`),
                h('ul', {}, errores.map(({ id, msg }) =>
                    h('li', {}, h('a', { href: '#' + id, onclick: (e) => { e.preventDefault(); document.getElementById(id).focus(); } }, msg))
                ))
            );
            resumen.hidden = false;
            resumen.focus();
        } else {
            document.getElementById(errores[0].id).focus();
        }
        return false;
    }

    /** Muestra un error de la API junto al campo correspondiente o, si no aplica a un campo, como mensaje de estado. */
    function mostrarErrorApi(form, error, mapaCampos = {}) {
        if (error.manejado) return;
        const id = error.campo && mapaCampos[error.campo];
        if (id) {
            mostrarErrores(form, [{ id, msg: error.message }]);
        } else {
            if (form) limpiarErrores(form);
            setStatus(error.message, 'error');
        }
    }
    /** Evita envíos dobles mientras se espera la respuesta, sin quitar el foco del botón. */
    async function enviando(form, accion) {
        if (form.getAttribute('aria-busy') === 'true') return;
        form.setAttribute('aria-busy', 'true');
        try { await accion(); } finally { form.removeAttribute('aria-busy'); }
    }

    /* ---------------------------------------------------------
       Rutas y vistas
       --------------------------------------------------------- */
    const RUTAS = {
        inicio: { acceso: 'todos', render: renderInicio },
        acceso: { acceso: 'anonimo', render: () => {} },
        perfil: { acceso: 'autenticado', render: renderPerfil },
        disponibilidad: { acceso: 'tutor', render: renderDisponibilidad },
        agendar: { acceso: 'estudiante', render: renderAgendar },
        mensajes: { acceso: 'autenticado', render: renderMensajes },
        buscar: { acceso: 'autenticado', render: renderBuscar },
        historial: { acceso: 'autenticado', render: renderHistorial },
        admin: { acceso: 'admin', render: renderAdmin }
    };
    const rutaInicial = (u) => (!u ? 'inicio' : u.rol === 'tutor' ? 'disponibilidad' : u.rol === 'estudiante' ? 'agendar' : 'admin');
    let rutaActual = null;
    let rutaPendiente = null;
    let ignorarHash = false;
    let numeroRender = 0;

    const rutaDelHash = () => decodeURIComponent(location.hash.replace(/^#/, ''));

    function puedeVer(ruta, u) {
        const req = RUTAS[ruta].acceso;
        if (req === 'todos') return true;
        if (req === 'anonimo') return !u;
        if (!u) return false;
        if (req === 'autenticado') return true;
        return u.rol === req;
    }

    /** Navega a una ruta (actualiza la URL sin perder el historial del navegador). */
    function ir(ruta, opciones = {}) {
        if (location.hash !== '#' + ruta) { ignorarHash = true; location.hash = ruta; }
        return mostrarVista(ruta, opciones);
    }

    async function mostrarVista(ruta, { foco = true, conservarEstado = false } = {}) {
        if (!RUTAS[ruta]) return;
        if (!conservarEstado) clearStatus();

        if (!puedeVer(ruta, usuario)) {
            if (!usuario) {
                rutaPendiente = ruta;
                ir('acceso', { foco, conservarEstado: true });
                setStatus('Inicia sesión para acceder a esa sección.', 'info');
            } else if (ruta === 'acceso') {
                ir(rutaInicial(usuario), { foco, conservarEstado: true });
            } else {
                ir('inicio', { foco, conservarEstado: true });
                setStatus('Tu rol no tiene acceso a esa sección.', 'error');
            }
            return;
        }

        detenerSondeo();
        rutaActual = ruta;
        $$('.view').forEach((v) => { v.hidden = v.id !== 'seccion-' + ruta; });
        const vista = $('#seccion-' + ruta);
        const titulo = vista.dataset.title;
        // PERCEPTIBLE/OPERABLE 2.4.2: título de página descriptivo y único
        $('#titulo-pagina').textContent = titulo;
        document.title = `${titulo} — EduInclusiva`;
        // Indica la sección actual a tecnologías de asistencia
        $$('.nav-link').forEach((a) => {
            if (a.dataset.route === ruta) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });
        cerrarMenu(false);
        // OPERABLE 2.4.3: el foco va al título de la nueva vista
        if (foco) $('#titulo-pagina').focus();

        // Mientras llegan los datos de la API, la sección se marca como ocupada
        const id = ++numeroRender;
        vista.setAttribute('aria-busy', 'true');
        try {
            await RUTAS[ruta].render();
        } catch (error) {
            if (id === numeroRender && !error.manejado) setStatus(error.message, 'error');
        } finally {
            if (id === numeroRender) vista.removeAttribute('aria-busy');
        }
    }

    window.addEventListener('hashchange', () => {
        if (ignorarHash) { ignorarHash = false; return; }
        const ruta = rutaDelHash();
        if (ruta === 'ayuda') { abrirAyuda(); return; }
        if (RUTAS[ruta]) mostrarVista(ruta);
    });

    /** Mueve el foco a un título después de una acción que elimina el control activo. */
    function enfocar(selector) {
        const el = $(selector);
        if (!el) return;
        el.setAttribute('tabindex', '-1');
        el.focus();
    }

    /* ---------------------------------------------------------
       Interfaz general: menú, usuario, ajustes, ayuda
       --------------------------------------------------------- */
    function actualizarInterfaz() {
        const u = usuario;
        $$('#lista-navegacion li[data-visible]').forEach((li) => {
            const v = li.dataset.visible;
            li.hidden = !(v === 'anonimo' ? !u : v === 'autenticado' ? !!u : u && u.rol === v);
        });
        $('#user-name').textContent = u ? u.nombre : 'Visitante';
        $('#user-role').textContent = u ? ROLES[u.rol] : 'Sin sesión';
        $('#user-avatar').textContent = u ? iniciales(u) : '?';
        $('#btn-salir').hidden = !u;
    }

    const btnMenu = $('#btn-menu');
    const menu = $('#menu-principal');
    function abrirMenu() {
        menu.classList.add('is-open');
        btnMenu.setAttribute('aria-expanded', 'true');
        const primero = $('.nav-link', menu);
        if (primero) primero.focus();
    }
    function cerrarMenu(devolverFoco = true) {
        if (!menu.classList.contains('is-open')) return;
        menu.classList.remove('is-open');
        btnMenu.setAttribute('aria-expanded', 'false');
        if (devolverFoco) btnMenu.focus();
    }
    btnMenu.addEventListener('click', () => (menu.classList.contains('is-open') ? cerrarMenu() : abrirMenu()));

    const btnAjustes = $('#btn-ajustes');
    const panelAjustes = $('#panel-ajustes');
    function toggleAjustes(abrir) {
        panelAjustes.hidden = !abrir;
        btnAjustes.setAttribute('aria-expanded', String(abrir));
        if (abrir) $('input', panelAjustes).focus();
    }
    btnAjustes.addEventListener('click', () => toggleAjustes(panelAjustes.hidden));
    $('#btn-cerrar-ajustes').addEventListener('click', () => { toggleAjustes(false); btnAjustes.focus(); });
    document.addEventListener('click', (e) => {
        if (!panelAjustes.hidden && !e.target.closest('.disclosure')) toggleAjustes(false);
    });

    // OPERABLE 2.1.2: Escape cierra menús y paneles (el foco nunca queda atrapado)
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        if (!panelAjustes.hidden) { toggleAjustes(false); btnAjustes.focus(); }
        else if (menu.classList.contains('is-open')) cerrarMenu();
    });

    // Ajustes de visualización persistentes
    const ajustes = Object.assign({ tamano: 'normal', contraste: false, movimiento: false, enlaces: false }, storage.get(K_AJUSTES) || {});
    function aplicarAjustes() {
        const root = document.documentElement;
        root.classList.toggle('texto-grande', ajustes.tamano === 'grande');
        root.classList.toggle('texto-muy-grande', ajustes.tamano === 'muy-grande');
        root.classList.toggle('alto-contraste', ajustes.contraste);
        root.classList.toggle('sin-movimiento', ajustes.movimiento);
        root.classList.toggle('subrayar-enlaces', ajustes.enlaces);
        $$('input[name="tamano-texto"]').forEach((r) => { r.checked = r.value === ajustes.tamano; });
        $('#ajuste-contraste').checked = ajustes.contraste;
        $('#ajuste-movimiento').checked = ajustes.movimiento;
        $('#ajuste-enlaces').checked = ajustes.enlaces;
        storage.set(K_AJUSTES, ajustes);
    }
    $$('input[name="tamano-texto"]').forEach((r) => r.addEventListener('change', () => { ajustes.tamano = r.value; aplicarAjustes(); }));
    $('#ajuste-contraste').addEventListener('change', (e) => { ajustes.contraste = e.target.checked; aplicarAjustes(); });
    $('#ajuste-movimiento').addEventListener('change', (e) => { ajustes.movimiento = e.target.checked; aplicarAjustes(); });
    $('#ajuste-enlaces').addEventListener('change', (e) => { ajustes.enlaces = e.target.checked; aplicarAjustes(); });

    // Ayuda
    const dialogoAyuda = $('#dialogo-ayuda');
    let openerAyuda = null;
    function abrirAyuda() {
        openerAyuda = document.activeElement;
        if (!dialogoAyuda.open) dialogoAyuda.showModal();
        $('#ayuda-cerrar').focus();
    }
    dialogoAyuda.addEventListener('close', () => {
        if (rutaDelHash() === 'ayuda' && rutaActual) { ignorarHash = true; location.hash = rutaActual; }
        if (openerAyuda && document.contains(openerAyuda)) openerAyuda.focus();
    });
    $('#ayuda-cerrar').addEventListener('click', () => dialogoAyuda.close());
    $('#link-ayuda').addEventListener('click', (e) => { e.preventDefault(); abrirAyuda(); });

    // Enlace "saltar al contenido": mueve el foco sin activar el enrutador
    $('#skip-link').addEventListener('click', (e) => { e.preventDefault(); $('#contenido').focus(); });
    // Enlace "saltar al menú": en celular abre el menú; en computador enfoca la primera opción
    $('#skip-menu').addEventListener('click', (e) => {
        e.preventDefault();
        if (getComputedStyle(btnMenu).display !== 'none') abrirMenu();
        else { const a = $$('.nav-link', menu).find((x) => x.offsetParent !== null); if (a) a.focus(); }
    });

    // OPERABLE 2.4.3: el panel de ajustes se cierra cuando el foco sale de él con Tab,
    // así el foco nunca queda detrás de un panel que sigue abierto (2.4.11).
    $('.disclosure').addEventListener('focusout', (e) => {
        if (!panelAjustes.hidden && e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) toggleAjustes(false);
    });

    // Altura real del encabezado (cambia con el tamaño de texto) para el menú fijo y el scroll-margin
    const topbar = $('.topbar');
    const medirTopbar = () => document.documentElement.style.setProperty('--alto-topbar', topbar.offsetHeight + 'px');
    if ('ResizeObserver' in window) new ResizeObserver(medirTopbar).observe(topbar);
    medirTopbar();

    /* OPERABLE 2.1.1 + orden lógico: las tablas y el chat solo son una parada de Tab
       cuando tienen contenido que desplazar; si todo cabe, no agregan paradas vacías. */
    function ajustarRegionesDesplazables() {
        $$('.table-wrap, #registro-mensajes').forEach((el) => {
            const desborda = el.offsetParent !== null && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1);
            if (desborda) el.setAttribute('tabindex', '0'); else el.removeAttribute('tabindex');
        });
    }
    let ajustePendiente = false;
    const programarAjuste = () => {
        if (ajustePendiente) return;
        ajustePendiente = true;
        requestAnimationFrame(() => { ajustePendiente = false; ajustarRegionesDesplazables(); });
    };
    new MutationObserver(programarAjuste).observe($('#contenido'), { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
    window.addEventListener('resize', programarAjuste);

    // Mostrar / ocultar contraseña (OPERABLE + 3.3.8 autenticación accesible: se permite pegar)
    $$('.js-toggle-password').forEach((btn) => btn.addEventListener('click', () => {
        const input = document.getElementById(btn.dataset.target);
        const mostrar = input.type === 'password';
        input.type = mostrar ? 'text' : 'password';
        btn.setAttribute('aria-pressed', String(mostrar));
        btn.textContent = mostrar ? 'Ocultar contraseña' : 'Mostrar contraseña';
    }));

    /* ---------------------------------------------------------
       INICIO
       --------------------------------------------------------- */
    function renderInicio() {
        const cta = $('#hero-cta');
        cta.replaceChildren(usuario
            ? h('a', { href: '#' + rutaInicial(usuario), class: 'btn btn--light' }, usuario.rol === 'tutor' ? 'Publicar mi disponibilidad' : usuario.rol === 'estudiante' ? 'Agendar una tutoría' : 'Ir al panel administrativo')
            : h('a', { href: '#acceso', class: 'btn btn--light' }, 'Crear una cuenta o ingresar'));
    }

    /* ---------------------------------------------------------
       ACCESO: inicio de sesión, registro y Google
       --------------------------------------------------------- */
    function iniciarSesion(respuesta, mensaje) {
        sesion.set(K_TOKEN, respuesta.token);
        usuario = respuesta.usuario;
        actualizarInterfaz();
        const destino = rutaPendiente && puedeVer(rutaPendiente, usuario) ? rutaPendiente : rutaInicial(usuario);
        rutaPendiente = null;
        ir(destino);
        setStatus(mensaje, 'exito');
    }

    $('#form-login').addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const email = $('#login-email').value.trim().toLowerCase();
        const password = $('#login-password').value;
        const errores = [];
        if (!email) errores.push({ id: 'login-email', msg: 'Escribe tu correo electrónico.' });
        else if (!EMAIL_RE.test(email)) errores.push({ id: 'login-email', msg: 'El correo no tiene un formato válido. Ejemplo: nombre@correo.com' });
        if (!password) errores.push({ id: 'login-password', msg: 'Escribe tu contraseña.' });
        if (!mostrarErrores(form, errores)) return;

        enviando(form, async () => {
            try {
                const r = await api('/auth/login', { metodo: 'POST', datos: { email, password } });
                form.reset();
                limpiarErrores(form);
                iniciarSesion(r, `Hola, ${nombreCorto(r.usuario)}. Iniciaste sesión como ${ROLES[r.usuario.rol].toLowerCase()}.`);
            } catch (error) {
                if (error.estado === 401) {
                    mostrarErrores(form, [{ id: 'login-password', msg: 'El correo o la contraseña no coinciden. Revisa e inténtalo de nuevo.' }]);
                } else if (error.estado === 403) {
                    mostrarErrores(form, [{ id: 'login-email', msg: error.message }]);
                } else {
                    mostrarErrorApi(form, error, { email: 'login-email', password: 'login-password' });
                }
            }
        });
    });

    $('#form-registro').addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const nombre = $('#reg-nombre').value.trim().replace(/\s+/g, ' ');
        const email = $('#reg-email').value.trim().toLowerCase();
        const password = $('#reg-password').value;
        const rol = ($('input[name="rol"]:checked', form) || {}).value;
        const errores = [];
        if (nombre.length < 3) errores.push({ id: 'reg-nombre', msg: 'Escribe tu nombre completo (mínimo 3 letras).' });
        if (!email) errores.push({ id: 'reg-email', msg: 'Escribe tu correo electrónico.' });
        else if (!EMAIL_RE.test(email)) errores.push({ id: 'reg-email', msg: 'El correo no tiene un formato válido. Ejemplo: nombre@correo.com' });
        if (!rol) errores.push({ id: 'reg-rol-estudiante', msg: 'Elige si participarás como estudiante o como tutor.' });
        if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
            errores.push({ id: 'reg-password', msg: 'La contraseña debe tener mínimo 8 caracteres, con al menos una letra y un número.' });
        }
        if (!mostrarErrores(form, errores)) return;

        enviando(form, async () => {
            try {
                const r = await api('/auth/registro', { metodo: 'POST', datos: { nombre, email, password, rol } });
                form.reset();
                limpiarErrores(form);
                rutaPendiente = 'perfil';
                iniciarSesion(r, `Cuenta creada. Bienvenido o bienvenida, ${nombreCorto(r.usuario)}. Completa tu perfil académico.`);
            } catch (error) {
                mostrarErrorApi(form, error, { nombre: 'reg-nombre', email: 'reg-email', password: 'reg-password', rol: 'reg-rol-estudiante' });
            }
        });
    });

    $('#btn-salir').addEventListener('click', () => {
        // La API es sin estado: cerrar sesión consiste en descartar el token en el navegador
        sesion.remove(K_TOKEN);
        usuario = null;
        contactoSeleccionado = null;
        perfilAbierto = null;
        detenerSondeo();
        actualizarInterfaz();
        ir('inicio');
        setStatus('Cerraste sesión correctamente.', 'info');
    });

    async function configurarGoogle() {
        try {
            const config = await api('/auth/config', { silencioso: true });
            if (config && config.google) {
                $('#btn-google').href = API + '/auth/google';
                $('#google-acceso').hidden = false;
            }
        } catch (e) { /* si la API no responde, simplemente no se muestra el botón */ }
    }

    /* ---------------------------------------------------------
       PERFIL ACADÉMICO Y CONTRASEÑA
       --------------------------------------------------------- */
    async function renderPerfil() {
        usuario = await api('/auth/perfil');
        actualizarInterfaz();
        const form = $('#form-perfil');
        limpiarErrores(form);
        $('#perfil-nombre').value = usuario.nombre;
        $('#perfil-email').value = usuario.email;
        $('#perfil-rol').value = ROLES[usuario.rol];
        $('#perfil-nivel').value = usuario.perfil.nivel || '';
        $('#perfil-materias-label').textContent = usuario.rol === 'tutor' ? 'Materias que enseñas' : 'Materias de interés';
        $('#perfil-materias').value = usuario.perfil.materias || '';
        $('#perfil-bio').value = usuario.perfil.bio || '';
        $$('input[name="acc"]', form).forEach((c) => { c.checked = (usuario.perfil.accesibilidad || []).includes(c.value); });
        $('#perfil-acc-otro').value = usuario.perfil.accOtro || '';
        limpiarErrores($('#form-password'));
        $('#form-password').reset();
        $('#pass-actual-ayuda').textContent = usuario.conGoogle
            ? 'Si creaste tu cuenta con Google y aún no tienes contraseña, deja este campo vacío.'
            : 'Por seguridad, confirma tu contraseña actual.';
    }

    $('#form-perfil').addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const nombre = $('#perfil-nombre').value.trim().replace(/\s+/g, ' ');
        const email = $('#perfil-email').value.trim().toLowerCase();
        const errores = [];
        if (nombre.length < 3) errores.push({ id: 'perfil-nombre', msg: 'Escribe tu nombre completo (mínimo 3 letras).' });
        if (!EMAIL_RE.test(email)) errores.push({ id: 'perfil-email', msg: 'El correo no tiene un formato válido. Ejemplo: nombre@correo.com' });
        if (!mostrarErrores(form, errores)) return;

        enviando(form, async () => {
            try {
                usuario = await api('/usuarios/me', {
                    metodo: 'PUT',
                    datos: {
                        nombre, email,
                        nivel: $('#perfil-nivel').value,
                        materias: $('#perfil-materias').value.trim(),
                        bio: $('#perfil-bio').value.trim(),
                        accesibilidad: $$('input[name="acc"]:checked', form).map((c) => c.value),
                        accOtro: $('#perfil-acc-otro').value.trim()
                    }
                });
                actualizarInterfaz();
                setStatus('Tu perfil académico se guardó correctamente.', 'exito');
            } catch (error) {
                mostrarErrorApi(form, error, { nombre: 'perfil-nombre', email: 'perfil-email', materias: 'perfil-materias', bio: 'perfil-bio', accOtro: 'perfil-acc-otro' });
            }
        });
    });

    $('#form-password').addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const actual = $('#pass-actual').value;
        const nueva = $('#pass-nueva').value;
        const errores = [];
        if (!usuario.conGoogle && !actual) errores.push({ id: 'pass-actual', msg: 'Escribe tu contraseña actual.' });
        if (nueva.length < 8 || !/[a-zA-Z]/.test(nueva) || !/\d/.test(nueva)) {
            errores.push({ id: 'pass-nueva', msg: 'La nueva contraseña debe tener mínimo 8 caracteres, con al menos una letra y un número.' });
        }
        if (!mostrarErrores(form, errores)) return;

        enviando(form, async () => {
            try {
                const r = await api('/auth/password', { metodo: 'PUT', datos: { actual, nueva } });
                form.reset();
                limpiarErrores(form);
                setStatus(r.mensaje, 'exito');
            } catch (error) {
                mostrarErrorApi(form, error, { actual: 'pass-actual', nueva: 'pass-nueva' });
            }
        });
    });

    /* ---------------------------------------------------------
       DISPONIBILIDAD HORARIA (tutor)
       --------------------------------------------------------- */
    const badge = (tipo, icono, texto) => h('span', { class: 'badge badge--' + tipo }, decorativo(icono), texto);
    const BADGE_SLOT = { disponible: ['info', '○', 'Disponible'], reservado: ['exito', '●', 'Reservado'] };
    const BADGE_TUTORIA = { realizada: ['exito', '✓', 'Realizada'], agendada: ['info', '🕒', 'Agendada'], cancelada: ['peligro', '✕', 'Cancelada'] };

    async function renderDisponibilidad() {
        $('#slot-fecha').min = isoHoy();
        const mios = await api('/horarios/mios');
        const tbody = $('#tabla-slots');
        tbody.replaceChildren(...mios.map((s) => {
            const descripcion = `${s.materia}, ${fmtFechaHora(s.fecha, s.hora)}`;
            return h('tr', {},
                h('th', { scope: 'row' }, s.materia),
                h('td', {}, fmtFechaHora(s.fecha, s.hora), h('br'), h('span', { class: 'muted' }, fmtDuracion(s.duracion))),
                h('td', {}, s.modalidad),
                h('td', {}, badge(...BADGE_SLOT[s.estado]), s.estudiante ? h('div', { class: 'muted' }, 'con ' + s.estudiante) : null),
                h('td', { class: 'acciones' }, s.estado === 'disponible'
                    ? h('button', { type: 'button', class: 'btn btn--danger btn--small', onclick: () => eliminarHorario(s) }, 'Eliminar', srOnly(' horario de ' + descripcion))
                    : h('span', { class: 'muted' }, 'Reservado', srOnly(': no se puede eliminar')))
            );
        }));
        $('#slots-vacio').hidden = mios.length > 0;
        tbody.closest('.table-wrap').hidden = mios.length === 0;
    }

    async function eliminarHorario(s) {
        const ok = await confirmar({
            titulo: '¿Eliminar este horario?',
            contenido: detalle([['Materia', s.materia], ['Fecha', fmtFecha(s.fecha)], ['Hora', fmtHora(s.hora)]]),
            textoConfirmar: 'Sí, eliminar', peligro: true
        });
        if (!ok) return;
        try {
            await api('/horarios/' + s.id, { metodo: 'DELETE' });
            await renderDisponibilidad();
            setStatus(`Se eliminó el horario de ${s.materia} del ${fmtFechaHora(s.fecha, s.hora)}.`, 'exito');
        } catch (error) {
            if (error.manejado) return;
            await renderDisponibilidad().catch(() => {});
            setStatus(error.message, 'error');
        }
        enfocar('#titulo-mis-slots');
    }

    $('#form-slot').addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const materia = $('#slot-materia').value.trim();
        const fecha = $('#slot-fecha').value;
        const hora = $('#slot-hora').value;
        const errores = [];
        if (materia.length < 3) errores.push({ id: 'slot-materia', msg: 'Escribe la materia de la tutoría.' });
        if (!fecha) errores.push({ id: 'slot-fecha', msg: 'Elige la fecha de la tutoría.' });
        else if (fecha < isoHoy()) errores.push({ id: 'slot-fecha', msg: 'La fecha no puede ser anterior a hoy.' });
        if (!hora) errores.push({ id: 'slot-hora', msg: 'Elige la hora de inicio.' });
        else if (fecha && yaPaso(fecha, hora)) errores.push({ id: 'slot-hora', msg: 'Esa hora ya pasó. Elige una hora posterior.' });
        if (!mostrarErrores(form, errores)) return;

        enviando(form, async () => {
            try {
                await api('/horarios', {
                    metodo: 'POST',
                    datos: { materia, fecha, hora, duracion: Number($('#slot-duracion').value), modalidad: $('input[name="modalidad"]:checked', form).value }
                });
                $('#slot-fecha').value = '';
                $('#slot-hora').value = '';
                await renderDisponibilidad();
                setStatus(`Horario publicado: ${materia}, ${fmtFechaHora(fecha, hora)}.`, 'exito');
            } catch (error) {
                mostrarErrorApi(form, error, { materia: 'slot-materia', fecha: 'slot-fecha', hora: 'slot-hora' });
            }
        });
    });

    /* ---------------------------------------------------------
       AGENDAR TUTORÍA (estudiante)
       --------------------------------------------------------- */
    let cacheDisponibles = [];

    async function renderAgendar() {
        const [disponibles, tutorias] = await Promise.all([api('/horarios/disponibles'), api('/tutorias')]);
        cacheDisponibles = disponibles;

        const selMateria = $('#filtro-materia');
        const actual = selMateria.value;
        const materias = [...new Set(disponibles.map((s) => s.materia))].sort((a, b) => a.localeCompare(b, 'es'));
        selMateria.replaceChildren(h('option', { value: '' }, 'Todas las materias'), ...materias.map((m) => h('option', { value: m }, m)));
        selMateria.value = materias.includes(actual) ? actual : '';
        pintarDisponibles();

        const proximas = tutorias
            .filter((t) => t.estado === 'agendada' && !t.pasada)
            .sort((a, b) => aFecha(a.fecha, a.hora) - aFecha(b.fecha, b.hora));
        $('#lista-proximas').replaceChildren(...proximas.map((t) => {
            const desc = `${t.materia} con ${t.tutor.nombre}, ${fmtFechaHora(t.fecha, t.hora)}`;
            return h('li', {},
                h('div', {}, h('strong', {}, t.materia), h('br'),
                    h('span', { class: 'muted' }, `${fmtFechaHora(t.fecha, t.hora)} · ${t.tutor.nombre} · ${t.modalidad}`)),
                h('div', {},
                    h('button', { type: 'button', class: 'btn btn--secondary btn--small', onclick: () => { contactoSeleccionado = t.tutor.id; ir('mensajes'); } },
                        'Escribir', srOnly(' a ' + t.tutor.nombre)),
                    ' ',
                    h('button', { type: 'button', class: 'btn btn--danger btn--small', onclick: () => cancelarTutoria(t, async () => { await renderAgendar(); enfocar('#titulo-proximas'); }) },
                        'Cancelar', srOnly(' tutoría de ' + desc))
                )
            );
        }));
        $('#proximas-vacio').hidden = proximas.length > 0;
    }

    function pintarDisponibles() {
        const fMat = $('#filtro-materia').value, fMod = $('#filtro-modalidad').value;
        const lista = cacheDisponibles.filter((s) => (!fMat || s.materia === fMat) && (!fMod || s.modalidad === fMod));
        $('#conteo-disponibles').textContent = lista.length === 1 ? '1 horario disponible.' : `${lista.length} horarios disponibles.`;
        $('#lista-disponibles').replaceChildren(...lista.map((s) =>
            h('li', { class: 'card' },
                h('h3', {}, s.materia),
                h('ul', { class: 'card__meta' },
                    h('li', {}, h('strong', {}, 'Tutor: '), s.tutor.nombre),
                    h('li', {}, h('strong', {}, 'Fecha: '), fmtFecha(s.fecha)),
                    h('li', {}, h('strong', {}, 'Hora: '), `${fmtHora(s.hora)} (${fmtDuracion(s.duracion)})`),
                    h('li', {}, h('strong', {}, 'Modalidad: '), s.modalidad)
                ),
                // OPERABLE 2.4.4 / 2.5.3: el nombre accesible empieza con el texto visible
                h('button', { type: 'button', class: 'btn btn--primary', onclick: () => agendar(s) },
                    'Agendar', srOnly(` tutoría de ${s.materia} con ${s.tutor.nombre}, ${fmtFechaHora(s.fecha, s.hora)}`))
            )
        ));
    }
    $('#filtro-materia').addEventListener('change', pintarDisponibles);
    $('#filtro-modalidad').addEventListener('change', pintarDisponibles);

    async function agendar(s, despues = async () => { await renderAgendar(); enfocar('#titulo-proximas'); }) {
        const tutorNombre = s.tutor ? s.tutor.nombre : s.tutorNombre;
        const ok = await confirmar({
            titulo: 'Confirmar tutoría',
            contenido: h('div', {},
                h('p', {}, 'Vas a reservar esta tutoría:'),
                detalle([['Materia', s.materia], ['Tutor', tutorNombre], ['Fecha', fmtFecha(s.fecha)], ['Hora', `${fmtHora(s.hora)} (${fmtDuracion(s.duracion)})`], ['Modalidad', s.modalidad]])),
            textoConfirmar: 'Sí, agendar'
        });
        if (!ok) return;
        try {
            await api('/tutorias', { metodo: 'POST', datos: { horarioId: s.id } });
            await despues();
            setStatus(`Tutoría agendada: ${s.materia} con ${tutorNombre}, ${fmtFechaHora(s.fecha, s.hora)}.`, 'exito');
        } catch (error) {
            if (error.manejado) return;
            await despues().catch(() => {});
            setStatus(error.message, 'error');
        }
    }

    async function cancelarTutoria(t, despues) {
        const ok = await confirmar({
            titulo: '¿Cancelar esta tutoría?',
            contenido: detalle([['Materia', t.materia], ['Estudiante', t.estudiante ? t.estudiante.nombre : '—'], ['Tutor', t.tutor ? t.tutor.nombre : '—'], ['Fecha', fmtFechaHora(t.fecha, t.hora)]]),
            textoConfirmar: 'Sí, cancelar tutoría', peligro: true
        });
        if (!ok) return;
        try {
            await api(`/tutorias/${t.id}/cancelar`, { metodo: 'PATCH' });
            await despues();
            setStatus(`Se canceló la tutoría de ${t.materia} del ${fmtFechaHora(t.fecha, t.hora)}.`, 'info');
        } catch (error) {
            if (!error.manejado) setStatus(error.message, 'error');
        }
    }

    /* ---------------------------------------------------------
       BUSCAR USUARIOS
       --------------------------------------------------------- */
    let perfilAbierto = null;
    let cacheBusqueda = [];
    let numeroBusqueda = 0;
    let temporizadorBusqueda = null;

    async function renderBuscar() {
        await buscarUsuarios();
    }

    async function buscarUsuarios() {
        const id = ++numeroBusqueda;
        const q = $('#busqueda-texto').value.trim();
        const rol = $('#busqueda-rol').value;
        const resultado = await api(`/usuarios?q=${encodeURIComponent(q)}&rol=${encodeURIComponent(rol)}`);
        if (id !== numeroBusqueda) return; // llegó una búsqueda más reciente
        cacheBusqueda = resultado;
        pintarResultados();
        await pintarDetallePerfil();
    }

    function pintarResultados() {
        $('#conteo-busqueda').textContent = cacheBusqueda.length === 1 ? '1 usuario encontrado.' : `${cacheBusqueda.length} usuarios encontrados.`;
        $('#resultados-busqueda').replaceChildren(...cacheBusqueda.map((x) =>
            h('li', { class: 'card' + (x.id === perfilAbierto ? ' card--activa' : '') },
                h('h3', {}, x.nombre),
                h('p', { class: 'card__rol' }, badge(x.rol === 'tutor' ? 'exito' : x.rol === 'admin' ? 'aviso' : 'info', x.rol === 'tutor' ? '★' : '●', ROLES[x.rol]),
                    x.estado && x.estado !== 'activo' ? [' ', badge('peligro', '✕', 'Suspendido')] : null),
                h('p', {}, x.materias.length ? (x.rol === 'tutor' ? 'Enseña: ' : 'Interesado en: ') + x.materias.join(', ') : 'Sin materias registradas'),
                h('button', {
                    type: 'button', class: 'btn btn--secondary btn--small',
                    'aria-controls': 'perfil-detalle',
                    'aria-expanded': x.id === perfilAbierto ? 'true' : 'false',
                    onclick: () => abrirPerfil(x.id)
                }, 'Ver perfil', srOnly(' de ' + x.nombre))
            )
        ));
        $('#busqueda-vacio').hidden = cacheBusqueda.length > 0;
    }

    async function abrirPerfil(id) {
        perfilAbierto = id;
        pintarResultados();
        try {
            await pintarDetallePerfil();
            enfocar('#titulo-detalle');
        } catch (error) {
            if (!error.manejado) setStatus(error.message, 'error');
        }
    }

    async function pintarDetallePerfil() {
        const panel = $('#perfil-detalle');
        $('.buscar-grid').classList.toggle('buscar-grid--detalle', !!perfilAbierto);
        if (!perfilAbierto) { panel.hidden = true; return; }
        let x;
        try {
            x = await api('/usuarios/' + perfilAbierto);
        } catch (error) {
            if (error.estado === 404) { perfilAbierto = null; panel.hidden = true; $('.buscar-grid').classList.remove('buscar-grid--detalle'); return; }
            throw error;
        }
        panel.hidden = false;
        $('#titulo-detalle').textContent = x.nombre;
        const datos = [
            ['Rol', ROLES[x.rol]],
            ['Nivel educativo', x.nivel || 'No indicado'],
            [x.rol === 'tutor' ? 'Materias que enseña' : 'Materias de interés', x.materias.join(', ') || 'No indicadas'],
            ['Tutorías realizadas', String(x.tutoriasRealizadas)]
        ];
        if (x.email) datos.push(['Correo', x.email]);
        if (x.estado) datos.push(['Estado', x.estado === 'activo' ? 'Activo' : 'Suspendido']);
        if (x.accesibilidad) datos.push(['Necesidades de accesibilidad', x.accesibilidad.join(', ') || 'Ninguna indicada']);

        const contenido = [
            h('dl', { class: 'datos' }, datos.map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v)))),
            h('h3', {}, 'Sobre ' + (x.rol === 'tutor' ? 'el tutor' : 'la persona')),
            h('p', { class: x.bio ? '' : 'muted' }, x.bio || 'Aún no ha escrito una descripción.')
        ];
        if (x.rol === 'tutor') {
            const horarios = x.horarios || [];
            contenido.push(h('h3', {}, 'Horarios disponibles'));
            if (!horarios.length) contenido.push(h('p', { class: 'muted' }, 'No tiene horarios disponibles por ahora.'));
            else contenido.push(h('ul', { class: 'list' }, horarios.map((s) => h('li', {},
                h('div', {}, h('strong', {}, s.materia), h('br'),
                    h('span', { class: 'muted' }, `${fmtFechaHora(s.fecha, s.hora)} · ${fmtDuracion(s.duracion)} · ${s.modalidad}`)),
                usuario.rol === 'estudiante'
                    ? h('button', { type: 'button', class: 'btn btn--primary btn--small', onclick: () => agendar({ ...s, tutorNombre: x.nombre }, async () => { await buscarUsuarios(); enfocar('#titulo-detalle'); }) },
                        'Agendar', srOnly(` tutoría de ${s.materia} con ${x.nombre}, ${fmtFechaHora(s.fecha, s.hora)}`))
                    : null
            ))));
        }
        const acciones = h('div', { class: 'form-actions form-actions--start' });
        if (!x.estado || x.estado === 'activo') {
            acciones.append(h('button', { type: 'button', class: 'btn btn--primary', onclick: () => { contactoSeleccionado = x.id; ir('mensajes'); } },
                'Enviar mensaje', srOnly(' a ' + x.nombre)));
        }
        acciones.append(h('button', { type: 'button', class: 'btn btn--ghost', onclick: () => { perfilAbierto = null; pintarResultados(); pintarDetallePerfil(); enfocarBotonPerfil(x.nombre); } }, 'Cerrar perfil'));
        contenido.push(acciones);
        $('#detalle-contenido').replaceChildren(...contenido);
    }

    function enfocarBotonPerfil(nombre) {
        const boton = $$('#resultados-busqueda button').find((b) => b.textContent.includes(nombre));
        if (boton) boton.focus(); else enfocar('#titulo-busqueda');
    }

    $('#form-busqueda').addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(temporizadorBusqueda); buscarUsuarios().catch((err) => { if (!err.manejado) setStatus(err.message, 'error'); }); });
    $('#busqueda-texto').addEventListener('input', () => {
        clearTimeout(temporizadorBusqueda);
        temporizadorBusqueda = setTimeout(() => buscarUsuarios().catch((err) => { if (!err.manejado) setStatus(err.message, 'error'); }), 300);
    });
    $('#busqueda-rol').addEventListener('change', () => buscarUsuarios().catch((err) => { if (!err.manejado) setStatus(err.message, 'error'); }));

    /* ---------------------------------------------------------
       MENSAJERÍA
       Los mensajes nuevos se consultan cada 5 segundos mientras la
       conversación está abierta y se agregan a la región role="log".
       --------------------------------------------------------- */
    let contactoSeleccionado = null;
    let contactoNombre = '';
    let contactos = [];
    const mensajesMostrados = new Set();
    let ultimaFecha = null;
    let sondeo = null;

    function detenerSondeo() { if (sondeo) { clearInterval(sondeo); sondeo = null; } }

    async function renderMensajes() {
        contactos = await api('/mensajes/contactos' + (contactoSeleccionado ? '?incluir=' + encodeURIComponent(contactoSeleccionado) : ''));
        if (!contactoSeleccionado || !contactos.some((c) => c.id === contactoSeleccionado)) {
            contactoSeleccionado = contactos.length ? contactos[0].id : null;
        }
        pintarContactos();
        await cargarConversacion();
        detenerSondeo();
        sondeo = setInterval(buscarMensajesNuevos, 5000);
    }

    function pintarContactos() {
        $('#lista-contactos').replaceChildren(...contactos.map((c) =>
            h('li', {}, h('button', {
                type: 'button', class: 'contact',
                'aria-current': c.id === contactoSeleccionado ? 'true' : null,
                onclick: async () => {
                    contactoSeleccionado = c.id;
                    pintarContactos();
                    try { await cargarConversacion(); $('#mensaje-texto').focus(); }
                    catch (error) { if (!error.manejado) setStatus(error.message, 'error'); }
                }
            },
            h('span', { class: 'contact__name' }, c.nombre),
            h('span', { class: 'contact__preview' }, `${ROLES[c.rol]} · ${c.ultimo ? (c.ultimo.propio ? 'Tú: ' : '') + c.ultimo.texto : 'Sin mensajes'}`)))
        ));
    }

    function nodoMensaje(m) {
        const fecha = new Date(m.fecha);
        return h('li', { class: 'msg' + (m.propio ? ' msg--propio' : '') },
            h('span', { class: 'msg__meta' }, `${m.propio ? 'Tú' : contactoNombre} · `,
                h('time', { datetime: m.fecha }, `${fmtFechaObj.format(fecha)}, ${fmtHoraObj.format(fecha)}`)),
            h('p', {}, m.texto));
    }

    async function cargarConversacion() {
        const lista = $('#lista-mensajes');
        const log = $('#registro-mensajes');
        const form = $('#form-mensaje');
        const c = contactos.find((x) => x.id === contactoSeleccionado);
        // Evita que el lector de pantalla lea todo el historial al cambiar de chat
        log.setAttribute('aria-live', 'off');
        mensajesMostrados.clear();
        ultimaFecha = null;
        if (!c) {
            $('#titulo-conversacion').textContent = 'No tienes conversaciones todavía';
            lista.replaceChildren();
            form.hidden = true;
            return;
        }
        contactoNombre = c.nombre;
        $('#titulo-conversacion').textContent = 'Conversación con ' + c.nombre;
        $('#mensaje-label').textContent = 'Mensaje para ' + c.nombre;
        const msgs = await api('/mensajes/' + c.id);
        msgs.forEach((m) => mensajesMostrados.add(m.id));
        if (msgs.length) ultimaFecha = msgs[msgs.length - 1].fecha;
        lista.replaceChildren(...(msgs.length ? msgs.map(nodoMensaje) : [h('li', { class: 'empty' }, 'Aún no hay mensajes. Escribe el primero.')]));
        form.hidden = false;
        limpiarErrores(form);
        log.scrollTop = log.scrollHeight;
        requestAnimationFrame(() => log.setAttribute('aria-live', 'polite'));
    }

    function agregarMensajes(nuevos) {
        const lista = $('#lista-mensajes');
        const pendientes = nuevos.filter((m) => !mensajesMostrados.has(m.id));
        if (!pendientes.length) return;
        const vacio = $('.empty', lista);
        if (vacio) vacio.remove();
        pendientes.forEach((m) => { lista.append(nodoMensaje(m)); mensajesMostrados.add(m.id); ultimaFecha = m.fecha; }); // role="log" los anuncia
        $('#registro-mensajes').scrollTop = $('#registro-mensajes').scrollHeight;
        const ultimo = pendientes[pendientes.length - 1];
        const preview = $('#lista-contactos .contact[aria-current="true"] .contact__preview');
        const c = contactos.find((x) => x.id === contactoSeleccionado);
        if (preview && c) preview.textContent = `${ROLES[c.rol]} · ${ultimo.propio ? 'Tú: ' : ''}${ultimo.texto}`;
    }

    async function buscarMensajesNuevos() {
        if (rutaActual !== 'mensajes' || !contactoSeleccionado || document.hidden) return;
        try {
            const consulta = ultimaFecha ? '?despues=' + encodeURIComponent(ultimaFecha) : '';
            agregarMensajes(await api('/mensajes/' + contactoSeleccionado + consulta));
        } catch (e) { /* se reintenta en la siguiente consulta */ }
    }

    $('#form-mensaje').addEventListener('submit', (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const texto = $('#mensaje-texto').value.trim();
        if (!mostrarErrores(form, texto ? [] : [{ id: 'mensaje-texto', msg: 'Escribe un mensaje antes de enviarlo.' }])) return;
        enviando(form, async () => {
            try {
                const m = await api('/mensajes', { metodo: 'POST', datos: { para: contactoSeleccionado, texto } });
                $('#mensaje-texto').value = '';
                agregarMensajes([m]);
                $('#mensaje-texto').focus();
            } catch (error) {
                mostrarErrorApi(form, error, { texto: 'mensaje-texto' });
            }
        });
    });
    $('#mensaje-texto').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); $('#form-mensaje').requestSubmit(); }
    });

    /* ---------------------------------------------------------
       HISTORIAL DE TUTORÍAS
       --------------------------------------------------------- */
    let cacheTutorias = [];

    function stat(label, valor) {
        return h('div', { class: 'stat' }, h('p', { class: 'stat__label' }, label), h('p', { class: 'stat__value' }, String(valor)));
    }

    async function renderHistorial() {
        cacheTutorias = await api('/tutorias');
        pintarHistorial();
    }

    function pintarHistorial() {
        const realizadas = cacheTutorias.filter((t) => t.estado === 'realizada');
        const horas = realizadas.reduce((acc, t) => acc + Number(t.duracion || 60), 0) / 60;
        $('#historial-resumen').replaceChildren(
            stat('Tutorías realizadas', realizadas.length),
            stat('Tutorías agendadas', cacheTutorias.filter((t) => t.estado === 'agendada').length),
            stat('Tutorías canceladas', cacheTutorias.filter((t) => t.estado === 'cancelada').length),
            stat('Horas de tutoría realizadas', horas.toLocaleString('es-CO', { maximumFractionDigits: 1 }))
        );
        $('#col-participante').textContent = usuario.rol === 'estudiante' ? 'Tutor' : usuario.rol === 'tutor' ? 'Estudiante' : 'Estudiante y tutor';

        const filtro = $('#filtro-estado').value;
        const filas = cacheTutorias.filter((t) => !filtro || t.estado === filtro);
        $('#tabla-historial').replaceChildren(...filas.map((t) => {
            const tutor = t.tutor ? t.tutor.nombre : '—', est = t.estudiante ? t.estudiante.nombre : '—';
            const participante = usuario.rol === 'estudiante' ? tutor : usuario.rol === 'tutor' ? est : `${est} con ${tutor}`;
            const desc = `${t.materia} del ${fmtFechaHora(t.fecha, t.hora)}`;
            const acciones = [];
            if (t.estado === 'agendada' && t.pasada && (usuario.rol === 'tutor' || usuario.rol === 'admin')) {
                acciones.push(h('button', { type: 'button', class: 'btn btn--secondary btn--small', onclick: () => marcarRealizada(t) }, 'Marcar realizada', srOnly(': ' + desc)));
            }
            if (t.estado === 'agendada' && !t.pasada) {
                acciones.push(h('button', { type: 'button', class: 'btn btn--danger btn--small', onclick: () => cancelarTutoria(t, async () => { await renderHistorial(); enfocar('#titulo-historial'); }) }, 'Cancelar', srOnly(' tutoría de ' + desc)));
            }
            return h('tr', {},
                h('td', {}, fmtFechaHora(t.fecha, t.hora)),
                h('th', { scope: 'row' }, t.materia),
                h('td', {}, participante),
                h('td', {}, t.modalidad),
                h('td', {}, badge(...BADGE_TUTORIA[t.estado])),
                h('td', { class: 'acciones' }, acciones.length ? acciones : [h('span', { 'aria-hidden': 'true' }, '—'), srOnly('Sin acciones')])
            );
        }));
        $('#historial-vacio').hidden = filas.length > 0;
        $('#tabla-historial').closest('.table-wrap').hidden = filas.length === 0;
    }
    $('#filtro-estado').addEventListener('change', pintarHistorial);

    async function marcarRealizada(t) {
        try {
            await api(`/tutorias/${t.id}/realizada`, { metodo: 'PATCH' });
            await renderHistorial();
            setStatus(`La tutoría de ${t.materia} del ${fmtFechaHora(t.fecha, t.hora)} quedó registrada como realizada.`, 'exito');
        } catch (error) {
            if (!error.manejado) setStatus(error.message, 'error');
        }
        enfocar('#titulo-historial');
    }

    /* ---------------------------------------------------------
       PANEL ADMINISTRATIVO
       --------------------------------------------------------- */
    let cacheUsuarios = [];

    async function renderAdmin() {
        const [stats, usuarios] = await Promise.all([api('/admin/estadisticas'), api('/admin/usuarios')]);
        $('#admin-stats').replaceChildren(
            stat('Usuarios registrados', stats.usuarios),
            stat('Estudiantes', stats.estudiantes),
            stat('Tutores', stats.tutores),
            stat('Tutorías agendadas', stats.agendadas),
            stat('Tutorías realizadas', stats.realizadas),
            stat('Cuentas suspendidas', stats.suspendidos)
        );
        cacheUsuarios = usuarios;
        pintarUsuarios();
    }

    function pintarUsuarios() {
        const q = $('#buscar-usuario').value.trim().toLowerCase();
        const rol = $('#filtro-rol').value;
        const filas = cacheUsuarios.filter((x) => (!rol || x.rol === rol) && (!q || x.nombre.toLowerCase().includes(q) || x.email.toLowerCase().includes(q)));
        $('#conteo-usuarios').textContent = `Mostrando ${filas.length} de ${cacheUsuarios.length} usuarios.`;
        $('#tabla-usuarios').replaceChildren(...filas.map((x) => {
            const activo = x.estado === 'activo';
            const accion = x.id === usuario.id
                ? h('span', { class: 'muted' }, 'Tu cuenta')
                : h('button', {
                    type: 'button',
                    class: 'btn btn--small ' + (activo ? 'btn--danger' : 'btn--secondary'),
                    onclick: () => cambiarEstadoUsuario(x)
                }, activo ? 'Suspender' : 'Reactivar', srOnly(' a ' + x.nombre));
            return h('tr', {},
                h('th', { scope: 'row' }, x.nombre),
                h('td', {}, x.email),
                h('td', {}, ROLES[x.rol]),
                h('td', {}, activo ? badge('exito', '✓', 'Activo') : badge('peligro', '✕', 'Suspendido')),
                h('td', { class: 'acciones' }, accion)
            );
        }));
    }
    $('#buscar-usuario').addEventListener('input', pintarUsuarios);
    $('#filtro-rol').addEventListener('change', pintarUsuarios);

    async function cambiarEstadoUsuario(x) {
        const suspender = x.estado === 'activo';
        if (suspender) {
            const ok = await confirmar({
                titulo: `¿Suspender a ${x.nombre}?`,
                contenido: h('p', {}, 'La persona no podrá iniciar sesión y su sesión actual se cerrará. No aparecerá en la agenda hasta que reactives la cuenta.'),
                textoConfirmar: 'Sí, suspender', peligro: true
            });
            if (!ok) return;
        }
        try {
            await api(`/admin/usuarios/${x.id}/estado`, { metodo: 'PATCH', datos: { estado: suspender ? 'suspendido' : 'activo' } });
            await renderAdmin();
            setStatus(`La cuenta de ${x.nombre} ahora está ${suspender ? 'suspendida' : 'activa'}.`, 'exito');
        } catch (error) {
            if (!error.manejado) setStatus(error.message, 'error');
        }
        enfocar('#titulo-usuarios');
    }

    /* ---------------------------------------------------------
       Arranque
       --------------------------------------------------------- */
    async function iniciar() {
        aplicarAjustes();
        let aviso = null;

        // Regreso desde Google: el token llega en el fragmento (#token=...), que no se envía a ningún servidor
        if (location.hash.startsWith('#token=')) {
            sesion.set(K_TOKEN, decodeURIComponent(location.hash.slice('#token='.length)));
            history.replaceState(null, '', location.pathname + location.search); // borra el token de la barra y del historial
            aviso = ['Iniciaste sesión con Google.', 'exito'];
        } else if (location.hash === '#google-error') {
            history.replaceState(null, '', location.pathname + location.search + '#acceso');
            aviso = ['No se pudo iniciar sesión con Google. Inténtalo de nuevo o usa tu correo y contraseña.', 'error'];
        }

        if (sesion.get(K_TOKEN)) {
            try {
                usuario = await api('/auth/perfil', { silencioso: true });
            } catch (error) {
                sesion.remove(K_TOKEN);
                usuario = null;
                aviso = error.estado === 401
                    ? ['Tu sesión expiró. Inicia sesión de nuevo.', 'error']
                    : [error.message, 'error'];
            }
        }
        actualizarInterfaz();
        configurarGoogle();

        const inicial = rutaDelHash();
        if (inicial === 'ayuda') { await mostrarVista('inicio', { foco: false }); abrirAyuda(); }
        else {
            const ruta = RUTAS[inicial] ? inicial : (aviso && aviso[1] === 'exito' && usuario ? rutaInicial(usuario) : 'inicio');
            if (ruta !== inicial && RUTAS[ruta] && ruta !== 'inicio') { ignorarHash = true; location.hash = ruta; }
            await mostrarVista(ruta, { foco: false, conservarEstado: false });
        }
        if (aviso) setStatus(aviso[0], aviso[1]);
    }

    iniciar();
})();
