require('./config/entorno');
const app = require('./app');
const conectarDB = require('./config/db');
const { sembrarDatosDemo, PASSWORD_DEMO } = require('./utils/seed');

(async () => {
  await conectarDB(process.env.MONGODB_URI);

  if (process.env.SEED_DEMO !== 'false') {
    const sembrado = await sembrarDatosDemo({ reiniciar: false });
    if (sembrado) console.log(`Base de datos vacía: se cargaron las cuentas de demostración (contraseña ${PASSWORD_DEMO}).`);
  }

  const puerto = process.env.PORT || 3000;
  app.listen(puerto, () => console.log(`EduInclusiva disponible en http://localhost:${puerto}`));
})().catch((error) => {
  console.error('No se pudo iniciar el servidor:', error.message);
  process.exit(1);
});
