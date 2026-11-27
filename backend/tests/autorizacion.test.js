process.env.JWT_SECRET = 'secreto_solo_para_pruebas';
process.env.LOGIN_RATE_LIMIT = '1000';
const request = require('supertest');
const app = require('../src/app');
const Horario = require('../src/models/Horario');
const Tutoria = require('../src/models/Tutoria');
const Usuario = require('../src/models/Usuario');
const { conectar, desconectar } = require('./db');
const { sembrarDatosDemo } = require('../src/utils/seed');
const { isoHoy } = require('../src/utils/fechas');

beforeAll(conectar);
afterAll(desconectar);

let tokens = {};
beforeEach(async () => {
  await sembrarDatosDemo({ reiniciar: true });
  tokens = {};
  for (const [clave, email] of Object.entries({ ana: 'ana', juan: 'juan', carlos: 'carlos', sofia: 'sofia', admin: 'admin' })) {
    const r = await request(app).post('/api/auth/login').send({ email: `${email}@eduinclusiva.co`, password: 'Demo1234' });
    tokens[clave] = r.body.token;
  }
});
const como = (quien) => ({ Authorization: `Bearer ${tokens[quien]}` });
const nuevoHorario = { materia: 'Química', fecha: isoHoy(3), hora: '08:00', duracion: 60, modalidad: 'Virtual' };

describe('Roles (RBAC): 401 sin token, 403 sin permiso, 2xx con permiso', () => {
  test('POST /api/horarios: solo tutores', async () => {
    expect((await request(app).post('/api/horarios').send(nuevoHorario)).status).toBe(401);
    expect((await request(app).post('/api/horarios').set(como('ana')).send(nuevoHorario)).status).toBe(403);
    expect((await request(app).post('/api/horarios').set(como('carlos')).send(nuevoHorario)).status).toBe(201);
  });

  test('GET /api/admin/usuarios: solo administración', async () => {
    expect((await request(app).get('/api/admin/usuarios')).status).toBe(401);
    expect((await request(app).get('/api/admin/usuarios').set(como('carlos'))).status).toBe(403);
    const r = await request(app).get('/api/admin/usuarios').set(como('admin'));
    expect(r.status).toBe(200);
    expect(r.body.length).toBe(6);
  });

  test('POST /api/tutorias: solo estudiantes', async () => {
    const h = await Horario.findOne({ estado: 'disponible' });
    expect((await request(app).post('/api/tutorias').set(como('carlos')).send({ horarioId: h.id })).status).toBe(403);
    expect((await request(app).post('/api/tutorias').set(como('ana')).send({ horarioId: h.id })).status).toBe(201);
  });
});

describe('Propiedad del recurso', () => {
  test('un tutor no puede eliminar horarios de otro tutor', async () => {
    const deSofia = await Horario.findOne({ tutor: (await Usuario.findOne({ email: 'sofia@eduinclusiva.co' }))._id, estado: 'disponible' });
    expect((await request(app).delete(`/api/horarios/${deSofia.id}`).set(como('carlos'))).status).toBe(403);
    expect((await request(app).delete(`/api/horarios/${deSofia.id}`).set(como('sofia'))).status).toBe(204);
  });

  test('un estudiante no puede cancelar la tutoría de otro estudiante', async () => {
    const deAna = await Tutoria.findOne({ estado: 'agendada', horario: { $ne: null } });
    expect((await request(app).patch(`/api/tutorias/${deAna.id}/cancelar`).set(como('juan'))).status).toBe(403);
    const r = await request(app).patch(`/api/tutorias/${deAna.id}/cancelar`).set(como('ana'));
    expect(r.status).toBe(200);
    expect(r.body.estado).toBe('cancelada');
    expect((await Horario.findById(deAna.horario)).estado).toBe('disponible'); // el horario queda libre otra vez
  });

  test('cada estudiante solo recibe sus propias tutorías; la administración, todas', async () => {
    const deAna = await request(app).get('/api/tutorias').set(como('ana'));
    expect(deAna.body.every((t) => t.estudiante.nombre === 'Ana María Gómez')).toBe(true);
    const todas = await request(app).get('/api/tutorias').set(como('admin'));
    expect(todas.body.length).toBeGreaterThan(deAna.body.length);
  });

  test('solo el tutor de la tutoría puede registrarla como realizada', async () => {
    const pendiente = await Tutoria.findOne({ estado: 'agendada', fecha: isoHoy(-1) }); // de Carlos con Juan
    expect((await request(app).patch(`/api/tutorias/${pendiente.id}/realizada`).set(como('sofia'))).status).toBe(403);
    expect((await request(app).patch(`/api/tutorias/${pendiente.id}/realizada`).set(como('carlos'))).status).toBe(200);
  });

  test('las necesidades de accesibilidad solo las ven sus tutores y la administración', async () => {
    const ana = await Usuario.findOne({ email: 'ana@eduinclusiva.co' });
    expect((await request(app).get(`/api/usuarios/${ana.id}`).set(como('juan'))).body.accesibilidad).toBeUndefined();
    expect((await request(app).get(`/api/usuarios/${ana.id}`).set(como('carlos'))).body.accesibilidad).toContain('Material en letra grande');
    expect((await request(app).get(`/api/usuarios/${ana.id}`).set(como('admin'))).body.email).toBe('ana@eduinclusiva.co');
  });

  test('una conversación solo incluye mensajes donde participa quien consulta', async () => {
    const carlos = await Usuario.findOne({ email: 'carlos@eduinclusiva.co' });
    const deJuan = await request(app).get(`/api/mensajes/${carlos.id}`).set(como('juan'));
    expect(deJuan.body.every((m) => [m.de, m.para].includes(carlos.id))).toBe(true);
    expect(deJuan.body.some((m) => /Ana/.test(m.texto))).toBe(false);
  });
});

describe('Reglas de negocio y seguridad', () => {
  test('reserva simultánea: solo uno de dos estudiantes obtiene el horario', async () => {
    const h = await Horario.findOne({ estado: 'disponible' });
    const [a, b] = await Promise.all([
      request(app).post('/api/tutorias').set(como('ana')).send({ horarioId: h.id }),
      request(app).post('/api/tutorias').set(como('juan')).send({ horarioId: h.id }),
    ]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(await Tutoria.countDocuments({ horario: h._id })).toBe(1);
  });

  test('suspender una cuenta invalida de inmediato su token (mitigación del ejercicio 7)', async () => {
    const juan = await Usuario.findOne({ email: 'juan@eduinclusiva.co' });
    expect((await request(app).get('/api/tutorias').set(como('juan'))).status).toBe(200);
    expect((await request(app).patch(`/api/admin/usuarios/${juan.id}/estado`).set(como('admin')).send({ estado: 'suspendido' })).status).toBe(200);
    expect((await request(app).get('/api/tutorias').set(como('juan'))).status).toBe(401);
  });

  test('cambiar el rol en la base de datos aplica sin esperar a que expire el token', async () => {
    await Usuario.updateOne({ email: 'ana@eduinclusiva.co' }, { rol: 'tutor' });
    expect((await request(app).post('/api/horarios').set(como('ana')).send(nuevoHorario)).status).toBe(201);
  });

  test('no se pueden publicar horarios en el pasado ni repetidos', async () => {
    const pasado = await request(app).post('/api/horarios').set(como('carlos')).send({ ...nuevoHorario, fecha: isoHoy(-1) });
    expect(pasado.status).toBe(400);
    expect(pasado.body.campo).toBe('fecha');
    await request(app).post('/api/horarios').set(como('carlos')).send(nuevoHorario);
    expect((await request(app).post('/api/horarios').set(como('carlos')).send(nuevoHorario)).status).toBe(409);
  });

  test('la administración no puede suspender su propia cuenta', async () => {
    const admin = await Usuario.findOne({ email: 'admin@eduinclusiva.co' });
    expect((await request(app).patch(`/api/admin/usuarios/${admin.id}/estado`).set(como('admin')).send({ estado: 'suspendido' })).status).toBe(400);
  });

  test('identificadores inválidos y rutas inexistentes responden 404 en JSON', async () => {
    expect((await request(app).get('/api/usuarios/no-es-un-id').set(como('ana'))).status).toBe(404);
    const r = await request(app).get('/api/no-existe');
    expect(r.status).toBe(404);
    expect(r.body.mensaje).toBe('Ruta no encontrada');
  });

  test('cabeceras de seguridad (helmet) y sin X-Powered-By', async () => {
    const r = await request(app).get('/api/salud');
    expect(r.headers['x-powered-by']).toBeUndefined();
    expect(r.headers['content-security-policy']).toContain("script-src 'self'");
    expect(r.headers['x-content-type-options']).toBe('nosniff');
  });

  test('CORS solo permite el origen del cliente configurado', async () => {
    const permitido = await request(app).get('/api/salud').set('Origin', 'http://127.0.0.1:5500');
    expect(permitido.headers['access-control-allow-origin']).toBe('http://127.0.0.1:5500');
    const ajeno = await request(app).get('/api/salud').set('Origin', 'https://sitio-malicioso.com');
    expect(ajeno.headers['access-control-allow-origin']).toBeUndefined();
  });
});
