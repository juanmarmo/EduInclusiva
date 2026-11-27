// Configuración de Express. Se separa de server.js para poder probar la API con supertest.
require('./config/entorno'); // primero: variables de entorno y zona horaria
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { passport } = require('./config/passport');
const { limiteApi } = require('./middlewares/limites');
const { rutaNoEncontrada, manejarErrores } = require('./middlewares/errores');

const app = express();
const produccion = process.env.NODE_ENV === 'production';

// Detrás del proxy de Render: necesario para que el límite de intentos vea la IP real
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
app.disable('x-powered-by');

// Cabeceras de seguridad (helmet). La política de contenido solo permite scripts propios.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'upgrade-insecure-requests': produccion ? [] : null,
      },
    },
  })
);

// CORS restringido al origen del cliente (por ejemplo Live Server). Nunca "*".
// Cuando la página la sirve esta misma API (despliegue en Render), no hace falta CORS.
const origenes = (process.env.CLIENT_URL || 'http://127.0.0.1:5500,http://localhost:5500')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use('/api', cors({ origin: origenes }));

app.use(express.json({ limit: '20kb' }));
app.use(passport.initialize());

// API
app.use('/api', limiteApi);
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/usuarios', require('./routes/usuarios.routes'));
app.use('/api/horarios', require('./routes/horarios.routes'));
app.use('/api/tutorias', require('./routes/tutorias.routes'));
app.use('/api/mensajes', require('./routes/mensajes.routes'));
app.use('/api/admin', require('./routes/admin.routes'));
app.get('/api/salud', (req, res) => res.json({ estado: 'ok' }));

// Solo para pruebas automáticas: reinicia los datos de demostración. Nunca en producción.
if (process.env.PERMITIR_REINICIO_PRUEBAS === 'true' && !produccion) {
  const { sembrarDatosDemo } = require('./utils/seed');
  app.post('/api/pruebas/reiniciar', async (req, res, next) => {
    try {
      await sembrarDatosDemo({ reiniciar: true });
      res.json({ mensaje: 'Datos reiniciados' });
    } catch (e) {
      next(e);
    }
  });
}

app.use('/api', rutaNoEncontrada);

// Cliente web (carpeta frontend/): la misma API sirve la página, así hay una sola URL.
app.use(express.static(path.join(__dirname, '..', '..', 'frontend'), { extensions: ['html'] }));

app.use(manejarErrores);

module.exports = app;
