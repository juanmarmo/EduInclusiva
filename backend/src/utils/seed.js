// Datos de demostración. Se cargan automáticamente si la base de datos está vacía
// (desactívelo con SEED_DEMO=false). También crea el primer administrador, como sugiere la guía.
//
// Uso manual (borra y vuelve a crear todo):  npm run seed
const Usuario = require('../models/Usuario');
const Horario = require('../models/Horario');
const Tutoria = require('../models/Tutoria');
const Mensaje = require('../models/Mensaje');
const { isoHoy } = require('./fechas');

const PASSWORD_DEMO = 'Demo1234';

async function sembrarDatosDemo({ reiniciar = false } = {}) {
  if (reiniciar) {
    await Promise.all([Usuario.deleteMany({}), Horario.deleteMany({}), Tutoria.deleteMany({}), Mensaje.deleteMany({})]);
  } else if ((await Usuario.estimatedDocumentCount()) > 0) {
    return false;
  }

  const crear = (datos) => Usuario.create({ password: PASSWORD_DEMO, estado: 'activo', ...datos });
  const ana = await crear({
    nombre: 'Ana María Gómez', email: 'ana@eduinclusiva.co', rol: 'estudiante',
    perfil: { nivel: 'Media (10.° y 11.°)', materias: 'Matemáticas, Lectura', bio: 'Me preparo para las pruebas Saber 11.', accesibilidad: ['Material en letra grande', 'Más tiempo en las actividades'] },
  });
  const carlos = await crear({
    nombre: 'Carlos Mendoza', email: 'carlos@eduinclusiva.co', rol: 'tutor',
    perfil: { nivel: 'Universitario', materias: 'Matemáticas básicas, Ciencias naturales', bio: 'Estudiante de Licenciatura en Matemáticas. Explico con ejemplos de la vida diaria.' },
  });
  const sofia = await crear({
    nombre: 'Sofía Restrepo', email: 'sofia@eduinclusiva.co', rol: 'tutor',
    perfil: { nivel: 'Posgrado', materias: 'Lectura y escritura, Inglés', bio: 'Docente de lenguaje con experiencia en lengua de señas colombiana.' },
  });
  const juan = await crear({
    nombre: 'Juan Pérez', email: 'juan@eduinclusiva.co', rol: 'estudiante',
    perfil: { nivel: 'Básica secundaria', materias: 'Matemáticas', accesibilidad: ['Compatibilidad con lector de pantalla'] },
  });
  await crear({ nombre: 'Pedro Gil', email: 'pedro@eduinclusiva.co', rol: 'estudiante', estado: 'suspendido' });
  await crear({ nombre: 'Administración EduInclusiva', email: 'admin@eduinclusiva.co', rol: 'admin' });

  const h = (tutor, materia, dias, hora, duracion, modalidad, estado = 'disponible') =>
    ({ tutor: tutor._id, materia, fecha: isoHoy(dias), hora, duracion, modalidad, estado });
  const horarios = await Horario.insertMany([
    h(sofia, 'Lectura y escritura', 1, '10:00', 60, 'Virtual'),
    h(carlos, 'Matemáticas básicas', 2, '16:00', 60, 'Virtual'),
    h(carlos, 'Ciencias naturales', 3, '10:00', 90, 'Presencial'),
    h(sofia, 'Inglés', 4, '17:00', 60, 'Virtual'),
    h(carlos, 'Matemáticas básicas', 5, '15:00', 60, 'Presencial'),
    h(sofia, 'Lectura y escritura', 6, '09:00', 60, 'Virtual', 'reservado'),
  ]);

  const t = (horario, tutor, estudiante, materia, dias, hora, duracion, modalidad, estado) =>
    ({ horario, tutor: tutor._id, estudiante: estudiante._id, materia, fecha: isoHoy(dias), hora, duracion, modalidad, estado });
  await Tutoria.insertMany([
    t(null, carlos, ana, 'Matemáticas básicas', -14, '16:00', 60, 'Virtual', 'realizada'),
    t(null, sofia, ana, 'Lectura y escritura', -10, '10:00', 60, 'Virtual', 'cancelada'),
    t(null, carlos, ana, 'Matemáticas básicas', -7, '16:00', 60, 'Virtual', 'realizada'),
    t(null, carlos, juan, 'Matemáticas básicas', -3, '14:00', 90, 'Presencial', 'realizada'),
    t(null, carlos, juan, 'Ciencias naturales', -1, '11:00', 60, 'Virtual', 'agendada'),
    t(horarios[5]._id, sofia, ana, 'Lectura y escritura', 6, '09:00', 60, 'Virtual', 'agendada'),
  ]);

  const hace = (min) => new Date(Date.now() - min * 60000);
  await Mensaje.insertMany([
    { de: carlos._id, para: ana._id, texto: 'Hola, ¿tienes alguna duda sobre el temario?', fecha: hace(1500) },
    { de: ana._id, para: carlos._id, texto: 'Hola Carlos, todo claro por ahora. ¡Gracias!', fecha: hace(1440) },
    { de: sofia._id, para: ana._id, texto: 'Hola Ana. Para la próxima sesión te enviaré la lectura en letra grande.', fecha: hace(300) },
    { de: carlos._id, para: juan._id, texto: 'Juan, recuerda repasar fracciones antes de la clase.', fecha: hace(2000) },
  ]);
  return true;
}

module.exports = { sembrarDatosDemo, PASSWORD_DEMO };

// Ejecución desde la terminal: npm run seed
if (require.main === module) {
  require('../config/entorno');
  const mongoose = require('mongoose');
  const conectarDB = require('../config/db');
  (async () => {
    await conectarDB(process.env.MONGODB_URI);
    await sembrarDatosDemo({ reiniciar: process.argv.includes('--reiniciar') });
    console.log('Datos de demostración cargados. Contraseña de todas las cuentas:', PASSWORD_DEMO);
    await mongoose.disconnect();
  })().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
