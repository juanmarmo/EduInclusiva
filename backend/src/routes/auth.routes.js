const router = require('express').Router();
const auth = require('../controllers/auth.controller');
const { verificarToken } = require('../middlewares/auth.middleware');
const { validar } = require('../middlewares/validar');
const { limiteLogin, limiteRegistro } = require('../middlewares/limites');
const esquemas = require('../validaciones/esquemas');
const { passport, googleConfigurado } = require('../config/passport');

// Parte A: JWT propio
router.post('/registro', limiteRegistro, validar(esquemas.registro), auth.registrar);
router.post('/login', limiteLogin, validar(esquemas.login), auth.login);
router.get('/perfil', verificarToken, auth.perfil); // ruta protegida
router.put('/password', verificarToken, validar(esquemas.cambioPassword), auth.cambiarPassword);
router.get('/config', auth.config);

// Parte B: OAuth 2.0 con Google (solo si está configurado en el .env)
const soloSiGoogle = (req, res, next) =>
  googleConfigurado() ? next() : res.status(404).json({ mensaje: 'El inicio de sesión con Google no está configurado.' });

// 1. Inicia el flujo: redirige al usuario a Google (con el parámetro state en una cookie HttpOnly)
router.get('/google', soloSiGoogle, (req, res, next) =>
  passport.authenticate('google', { scope: ['profile', 'email'], session: false })(req, res, next)
);

// 2. Google redirige aquí con el código; Passport lo canjea por el perfil
router.get(
  '/google/callback',
  soloSiGoogle,
  (req, res, next) =>
    passport.authenticate('google', {
      session: false,
      failureRedirect: `${process.env.FRONTEND_URL || ''}/#google-error`,
    })(req, res, next),
  auth.googleCallback
);

module.exports = router;
