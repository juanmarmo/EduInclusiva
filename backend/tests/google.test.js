// Flujo OAuth 2.0 con Google hasta donde se puede probar sin una cuenta real:
// la redirección inicial con `state` y el rechazo de un `state` falso (protección CSRF).
process.env.JWT_SECRET = 'secreto_solo_para_pruebas';
process.env.GOOGLE_CLIENT_ID = 'cliente-de-prueba.apps.googleusercontent.com';
process.env.GOOGLE_CLIENT_SECRET = 'secreto-de-prueba';
process.env.GOOGLE_CALLBACK_URL = 'http://localhost:3000/api/auth/google/callback';
const request = require('supertest');
const app = require('../src/app');

test('/api/auth/config informa que Google está disponible', async () => {
  expect((await request(app).get('/api/auth/config')).body).toEqual({ google: true });
});

test('GET /api/auth/google redirige a Google con client_id, scope y un state guardado en cookie HttpOnly', async () => {
  const r = await request(app).get('/api/auth/google');
  expect(r.status).toBe(302);
  const destino = new URL(r.headers.location);
  expect(destino.hostname).toBe('accounts.google.com');
  expect(destino.searchParams.get('client_id')).toBe(process.env.GOOGLE_CLIENT_ID);
  expect(destino.searchParams.get('redirect_uri')).toBe(process.env.GOOGLE_CALLBACK_URL);
  expect(destino.searchParams.get('scope')).toBe('profile email');
  const state = destino.searchParams.get('state');
  expect(state).toMatch(/^[a-f\d]{48}$/);
  const cookie = r.headers['set-cookie'].find((c) => c.startsWith('oauth_state='));
  expect(cookie).toContain(`oauth_state=${state}`);
  expect(cookie).toMatch(/HttpOnly/);
  expect(cookie).toMatch(/SameSite=Lax/);
});

test('el callback rechaza un state que no coincide con la cookie (protección CSRF)', async () => {
  const r = await request(app)
    .get('/api/auth/google/callback?code=codigo-falso&state=' + 'a'.repeat(48))
    .set('Cookie', 'oauth_state=' + 'b'.repeat(48));
  expect(r.status).toBe(302);
  expect(r.headers.location).toBe('/#google-error');
});
