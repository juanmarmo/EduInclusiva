const { rateLimit } = require('express-rate-limit');

const mensajeJson = (mensaje) => (req, res) => res.status(429).json({ mensaje });

// Límite de intentos de inicio de sesión: solo cuentan los intentos fallidos.
exports.limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.LOGIN_RATE_LIMIT || 10),
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: mensajeJson('Demasiados intentos de inicio de sesión. Espera 15 minutos e inténtalo de nuevo.'),
});

// Límite de registros por dirección IP.
exports.limiteRegistro = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: Number(process.env.REGISTRO_RATE_LIMIT || 20),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: mensajeJson('Se crearon demasiadas cuentas desde esta conexión. Inténtalo más tarde.'),
});

// Límite general de la API.
exports.limiteApi = rateLimit({
  windowMs: 60 * 1000,
  limit: Number(process.env.API_RATE_LIMIT || 300),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: mensajeJson('Demasiadas solicitudes. Espera un momento e inténtalo de nuevo.'),
});
