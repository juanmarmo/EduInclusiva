// Parte B de la guía: OAuth 2.0 con Google (flujo Authorization Code) usando Passport.
// Solo se activa si GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET están definidos.
const crypto = require('crypto');
const passport = require('passport');
const { Strategy: GoogleStrategy } = require('passport-google-oauth20');
const Usuario = require('../models/Usuario');

const googleConfigurado = () => Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);

/**
 * Almacén del parámetro `state` en una cookie HttpOnly (buena práctica de la guía contra CSRF).
 * No requiere sesiones en el servidor: se genera un valor aleatorio, se guarda en una cookie de
 * corta duración y, cuando Google regresa, se compara con el `state` recibido.
 */
const COOKIE_STATE = 'oauth_state';
class CookieStateStore {
  store(req, meta, callback) {
    const state = crypto.randomBytes(24).toString('hex');
    req.res.cookie(COOKIE_STATE, state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 10 * 60 * 1000,
      path: '/api/auth/google',
    });
    callback(null, state);
  }

  verify(req, providedState, meta, callback) {
    const cookies = Object.fromEntries(
      (req.headers.cookie || '')
        .split(';')
        .map((c) => c.trim().split('='))
        .filter(([k, v]) => k && v)
        .map(([k, v]) => [k, decodeURIComponent(v)])
    );
    const esperado = cookies[COOKIE_STATE];
    req.res.clearCookie(COOKIE_STATE, { path: '/api/auth/google' });
    const valido =
      typeof providedState === 'string' &&
      typeof esperado === 'string' &&
      providedState.length === esperado.length &&
      crypto.timingSafeEqual(Buffer.from(providedState), Buffer.from(esperado));
    if (!valido) return callback(null, false, { message: 'El parámetro state no es válido' });
    callback(null, true);
  }
}

if (googleConfigurado()) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: process.env.GOOGLE_CALLBACK_URL || 'http://localhost:3000/api/auth/google/callback',
        store: new CookieStateStore(),
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value?.toLowerCase();
          if (!email) return done(null, false, { message: 'Google no entregó un correo' });

          // 1. ¿Ya inició sesión antes con Google?
          let usuario = await Usuario.findOne({ googleId: profile.id });

          if (!usuario) {
            // 2. ¿Existe una cuenta con ese correo (registro con contraseña)?
            usuario = await Usuario.findOne({ email });
            if (usuario) {
              // Se vincula solo si Google confirma que el correo está verificado
              if (!profile._json?.email_verified) {
                return done(null, false, { message: 'El correo de Google no está verificado' });
              }
              usuario.googleId = profile.id;
              await usuario.save();
            } else {
              // 3. Usuario nuevo: siempre con rol estudiante (nunca admin)
              usuario = await Usuario.create({
                nombre: profile.displayName || email.split('@')[0],
                email,
                googleId: profile.id,
                rol: 'estudiante',
              });
            }
          }

          if (usuario.estado !== 'activo') return done(null, false, { message: 'Cuenta suspendida' });
          return done(null, usuario);
        } catch (error) {
          return done(error);
        }
      }
    )
  );
}

module.exports = { passport, googleConfigurado, CookieStateStore };
