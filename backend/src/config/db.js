const mongoose = require('mongoose');

async function conectarDB(uri) {
  const cadena = uri || 'mongodb://127.0.0.1:27017/eduinclusiva';
  await mongoose.connect(cadena);
  // No se imprime la cadena completa porque contiene la contraseña de la base de datos.
  console.log(`MongoDB conectado (${mongoose.connection.host}/${mongoose.connection.name})`);
  return mongoose.connection;
}

module.exports = conectarDB;
