// Límite de intentos de inicio de sesión (express-rate-limit)
process.env.JWT_SECRET = 'secreto_solo_para_pruebas';
process.env.LOGIN_RATE_LIMIT = '3';
const request = require('supertest');
const app = require('../src/app');
const { conectar, desconectar } = require('./db');
const { sembrarDatosDemo } = require('../src/utils/seed');

beforeAll(async () => {
  await conectar();
  await sembrarDatosDemo({ reiniciar: true });
});
afterAll(desconectar);

test('después de 3 intentos fallidos responde 429', async () => {
  const intento = () => request(app).post('/api/auth/login').send({ email: 'ana@eduinclusiva.co', password: 'mala' });
  for (let i = 0; i < 3; i++) expect((await intento()).status).toBe(401);
  const bloqueado = await intento();
  expect(bloqueado.status).toBe(429);
  expect(bloqueado.body.mensaje).toMatch(/Demasiados intentos/);
});
