// Carga las variables de entorno ANTES que cualquier otro módulo
// (si passport.js se carga primero, GOOGLE_CLIENT_ID llega vacío: error frecuente de la guía).
const crypto = require('crypto');
require('dotenv').config({ quiet: true });

// Las fechas y horas de las tutorías se guardan en hora de Colombia.
process.env.TZ = process.env.TZ || 'America/Bogota';

if (!process.env.JWT_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    console.error('Falta la variable JWT_SECRET. Configúrela en el servidor antes de iniciar.');
    process.exit(1);
  }
  // Solo en desarrollo: secreto temporal (los tokens dejan de servir al reiniciar).
  process.env.JWT_SECRET = crypto.randomBytes(64).toString('hex');
  console.warn('Aviso: JWT_SECRET no está definido; se generó uno temporal para desarrollo.');
}
