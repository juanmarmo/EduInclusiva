process.env.JWT_SECRET = 'secreto_solo_para_pruebas';
process.env.LOGIN_RATE_LIMIT = '1000';
process.env.REGISTRO_RATE_LIMIT = '1000';
const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const Usuario = require('../src/models/Usuario');
const { conectar, desconectar } = require('./db');
const { sembrarDatosDemo } = require('../src/utils/seed');

beforeAll(conectar);
afterAll(desconectar);
beforeEach(() => sembrarDatosDemo({ reiniciar: true }));

const login = (email, password = 'Demo1234') => request(app).post('/api/auth/login').send({ email, password });

describe('Registro', () => {
  test('crea la cuenta, responde 201 con token y sin la contraseña', async () => {
    const r = await request(app).post('/api/auth/registro').send({ nombre: 'Laura Ríos', email: 'LAURA@correo.com', password: 'Clave1234', rol: 'tutor' });
    expect(r.status).toBe(201);
    expect(r.body.token).toBeDefined();
    expect(r.body.usuario).toMatchObject({ email: 'laura@correo.com', rol: 'tutor' });
    expect(r.body.usuario.password).toBeUndefined();
    const guardado = await Usuario.findOne({ email: 'laura@correo.com' }).select('+password');
    expect(guardado.password).toMatch(/^\$2[aby]\$10\$/); // hash bcrypt, nunca texto plano
  });

  test('no permite registrarse como administrador (el rol "admin" no se acepta del cuerpo)', async () => {
    const r = await request(app).post('/api/auth/registro').send({ nombre: 'Malicioso', email: 'm@correo.com', password: 'Clave1234', rol: 'admin' });
    expect(r.status).toBe(400);
    expect(await Usuario.exists({ email: 'm@correo.com' })).toBeNull();
  });

  test('rechaza correos repetidos (409) y contraseñas débiles (400)', async () => {
    const repetido = await request(app).post('/api/auth/registro').send({ nombre: 'Otra Ana', email: 'ana@eduinclusiva.co', password: 'Clave1234' });
    expect(repetido.status).toBe(409);
    expect(repetido.body.campo).toBe('email');
    const debil = await request(app).post('/api/auth/registro').send({ nombre: 'Pepe', email: 'p@correo.com', password: '12345678' });
    expect(debil.status).toBe(400);
    expect(debil.body.campo).toBe('password');
  });
});

describe('Inicio de sesión', () => {
  test('con credenciales correctas entrega un JWT HS256 con sub y rol (sin datos sensibles)', async () => {
    const r = await login('ana@eduinclusiva.co');
    expect(r.status).toBe(200);
    const decodificado = jwt.decode(r.body.token, { complete: true });
    expect(decodificado.header.alg).toBe('HS256');
    expect(Object.keys(decodificado.payload).sort()).toEqual(['exp', 'iat', 'rol', 'sub']);
    expect(decodificado.payload.rol).toBe('estudiante');
  });

  test('responde el mismo mensaje genérico si falla el correo o la contraseña', async () => {
    const malaClave = await login('ana@eduinclusiva.co', 'otra');
    const noExiste = await login('nadie@correo.com', 'Demo1234');
    expect(malaClave.status).toBe(401);
    expect(noExiste.status).toBe(401);
    expect(malaClave.body.mensaje).toBe('Credenciales inválidas');
    expect(noExiste.body.mensaje).toBe('Credenciales inválidas');
  });

  test('una cuenta suspendida no puede ingresar (403)', async () => {
    const r = await login('pedro@eduinclusiva.co');
    expect(r.status).toBe(403);
  });
});

describe('Ruta protegida /api/auth/perfil', () => {
  test('sin token: 401 "Token no proporcionado"', async () => {
    const r = await request(app).get('/api/auth/perfil');
    expect(r.status).toBe(401);
    expect(r.body.mensaje).toBe('Token no proporcionado');
  });

  test('token alterado o firmado con otro secreto: 401 "Token inválido"', async () => {
    const { body } = await login('ana@eduinclusiva.co');
    const alterado = body.token.slice(0, -2) + (body.token.endsWith('a') ? 'bb' : 'aa');
    const otroSecreto = jwt.sign({ sub: '507f1f77bcf86cd799439011', rol: 'admin' }, 'otro-secreto');
    for (const t of [alterado, otroSecreto, 'basura']) {
      const r = await request(app).get('/api/auth/perfil').set('Authorization', `Bearer ${t}`);
      expect(r.status).toBe(401);
      expect(r.body.mensaje).toBe('Token inválido');
    }
  });

  test('token sin firma (alg "none") es rechazado', async () => {
    const ana = await Usuario.findOne({ email: 'ana@eduinclusiva.co' });
    const sinFirma = jwt.sign({ sub: ana.id, rol: 'admin' }, null, { algorithm: 'none' });
    const r = await request(app).get('/api/auth/perfil').set('Authorization', `Bearer ${sinFirma}`);
    expect(r.status).toBe(401);
  });

  test('token expirado: 401 "Token expirado"', async () => {
    const ana = await Usuario.findOne({ email: 'ana@eduinclusiva.co' });
    const vencido = jwt.sign({ sub: ana.id, rol: ana.rol, exp: Math.floor(Date.now() / 1000) - 60 }, process.env.JWT_SECRET);
    const r = await request(app).get('/api/auth/perfil').set('Authorization', `Bearer ${vencido}`);
    expect(r.status).toBe(401);
    expect(r.body.mensaje).toBe('Token expirado');
  });

  test('con token válido: 200 con los datos de la cuenta', async () => {
    const { body } = await login('carlos@eduinclusiva.co');
    const r = await request(app).get('/api/auth/perfil').set('Authorization', `Bearer ${body.token}`);
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ nombre: 'Carlos Mendoza', rol: 'tutor' });
  });
});

describe('Cambio de contraseña (ejercicio 2)', () => {
  test('exige la contraseña actual y luego acepta la nueva', async () => {
    const { body } = await login('ana@eduinclusiva.co');
    const auth = { Authorization: `Bearer ${body.token}` };
    const mal = await request(app).put('/api/auth/password').set(auth).send({ actual: 'equivocada', nueva: 'NuevaClave1' });
    expect(mal.status).toBe(400);
    const bien = await request(app).put('/api/auth/password').set(auth).send({ actual: 'Demo1234', nueva: 'NuevaClave1' });
    expect(bien.status).toBe(200);
    expect((await login('ana@eduinclusiva.co', 'NuevaClave1')).status).toBe(200);
    expect((await login('ana@eduinclusiva.co', 'Demo1234')).status).toBe(401);
  });
});

describe('Google OAuth sin configurar', () => {
  test('/api/auth/config informa que no está disponible y la ruta responde 404', async () => {
    expect((await request(app).get('/api/auth/config')).body).toEqual({ google: false });
    expect((await request(app).get('/api/auth/google')).status).toBe(404);
  });
});
