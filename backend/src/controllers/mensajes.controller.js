const { isValidObjectId } = require('mongoose');
const Usuario = require('../models/Usuario');
const Tutoria = require('../models/Tutoria');
const Mensaje = require('../models/Mensaje');

const serializar = (m, yo) => ({
  id: m._id.toString(),
  de: m.de.toString(),
  para: m.para.toString(),
  texto: m.texto,
  fecha: m.fecha.toISOString(),
  propio: m.de.toString() === yo,
});

// GET /api/mensajes/contactos?incluir=<id>
exports.contactos = async (req, res, next) => {
  try {
    const { id: yo, rol } = req.usuario;
    const ids = new Set();

    const mensajes = await Mensaje.find({ $or: [{ de: yo }, { para: yo }] }).sort({ fecha: 1 }).lean();
    const ultimo = new Map();
    for (const m of mensajes) {
      const otro = m.de.toString() === yo ? m.para.toString() : m.de.toString();
      ids.add(otro);
      ultimo.set(otro, m);
    }
    const tutorias = await Tutoria.find({ $or: [{ estudiante: yo }, { tutor: yo }] }).select('tutor estudiante').lean();
    tutorias.forEach((t) => ids.add(t.estudiante.toString() === yo ? t.tutor.toString() : t.estudiante.toString()));

    // Los estudiantes pueden escribirle a cualquier tutor; la administración, a cualquier usuario
    if (rol === 'estudiante') (await Usuario.find({ rol: 'tutor' }).select('_id').lean()).forEach((u) => ids.add(u._id.toString()));
    if (rol === 'admin') (await Usuario.find({ rol: { $ne: 'admin' } }).select('_id').lean()).forEach((u) => ids.add(u._id.toString()));

    // Persona elegida desde el buscador para iniciar una conversación nueva
    if (isValidObjectId(req.query.incluir)) ids.add(String(req.query.incluir));
    ids.delete(yo);

    const usuarios = await Usuario.find({ _id: { $in: [...ids] }, estado: 'activo' }).select('nombre rol').lean();
    const lista = usuarios.map((u) => {
      const m = ultimo.get(u._id.toString());
      return {
        id: u._id.toString(),
        nombre: u.nombre,
        rol: u.rol,
        ultimo: m ? { texto: m.texto, propio: m.de.toString() === yo, fecha: m.fecha.toISOString() } : null,
      };
    });
    lista.sort(
      (a, b) =>
        (b.ultimo ? Date.parse(b.ultimo.fecha) : 0) - (a.ultimo ? Date.parse(a.ultimo.fecha) : 0) ||
        a.nombre.localeCompare(b.nombre, 'es')
    );
    res.json(lista);
  } catch (error) {
    next(error);
  }
};

// GET /api/mensajes/:usuarioId?despues=<fecha ISO> — conversación (solo mensajes donde participo)
exports.conversacion = async (req, res, next) => {
  try {
    const yo = req.usuario.id;
    const otro = req.params.usuarioId;
    const filtro = {
      $or: [
        { de: yo, para: otro },
        { de: otro, para: yo },
      ],
    };
    const despues = Date.parse(req.query.despues);
    if (!Number.isNaN(despues)) filtro.fecha = { $gt: new Date(despues) };
    const mensajes = await Mensaje.find(filtro).sort({ fecha: 1 }).limit(500).lean();
    res.json(mensajes.map((m) => serializar(m, yo)));
  } catch (error) {
    next(error);
  }
};

// POST /api/mensajes
exports.enviar = async (req, res, next) => {
  try {
    const yo = req.usuario.id;
    const { para, texto } = req.body;
    if (para === yo) return res.status(400).json({ mensaje: 'No puedes enviarte mensajes a ti mismo.' });
    const destino = await Usuario.findOne({ _id: para, estado: 'activo' }).select('_id').lean();
    if (!destino) return res.status(404).json({ mensaje: 'El destinatario no existe o su cuenta no está activa.' });
    const m = await Mensaje.create({ de: yo, para, texto });
    res.status(201).json(serializar(m, yo));
  } catch (error) {
    next(error);
  }
};
