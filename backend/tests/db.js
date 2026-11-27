// Base de datos para las pruebas: usa MONGODB_URI_TEST si existe; si no, levanta un
// MongoDB en memoria con mongodb-memory-server (se descarga la primera vez).
const mongoose = require('mongoose');

let servidor = null;

async function conectar() {
  let uri = process.env.MONGODB_URI_TEST;
  if (!uri) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    servidor = await MongoMemoryServer.create();
    uri = servidor.getUri();
  }
  await mongoose.connect(uri, { dbName: `eduinclusiva_test_${process.pid}_${Date.now()}` });
  await Promise.all(Object.values(mongoose.models).map((m) => m.syncIndexes()));
}

async function desconectar() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  if (servidor) await servidor.stop();
}

module.exports = { conectar, desconectar };
