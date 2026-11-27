const Usuario = require('../models/Usuario');
const Horario = require('../models/Horario');
const Tutoria = require('../models/Tutoria');
const { usuarioPropio } = require('../utils/serializar');
const { isoHoy, yaPaso, ordenarPorFecha } = require('../utils/fechas');

const normalizar = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const listaMaterias = (texto) => (texto || '').split(',').map((m) => m.trim()).filter(Boolean);

/** Materias de cada usuario: las de su perfil más las de los horarios que ha publicado. */
async function materiasPorUsuario(usuarios) {
  const tutores = usuarios.filter((u) => u.rol === 'tutor').map((u) => u._id);
  const horarios = tutores.length ? await Horario.find({ tutor: { $in: tutores } }).select('tutor materia').lean() : [];
  const mapa = new Map();
  for (const u of usuarios) mapa.set(u._id.toString(), new Set(listaMaterias(u.perfil?.materias)));
  for (const h of horarios) mapa.get(h.tutor.toString())?.add(h.materia);
  return mapa;
}

// GET /api/usuarios?q=&rol=  — buscador de la comunidad (requiere sesión)
exports.buscar = async (req, res, next) => {
  try {
    const { q, rol } = req.datos.query;
    const esAdmin = req.usuario.rol === 'admin';
    const filtro = { _id: { $ne: req.usuario.id } };
    if (rol) filtro.rol = rol;
    if (!esAdmin) filtro.estado = 'activo'; // las cuentas suspendidas solo las ve la administración

    const usuarios = await Usuario.find(filtro).lean();
    const materias = await materiasPorUsuario(usuarios);
    const termino = normalizar(q);

    const resultado = usuarios
      .map((u) => ({ u, materias: [...materias.get(u._id.toString())] }))
      .filter(({ u, materias: m }) =>
        !termino || [u.nombre, ...m, esAdmin ? u.email : ''].some((v) => normalizar(v).includes(termino))
      )
      .sort((a, b) => (a.u.rol === 'tutor' ? 0 : 1) - (b.u.rol === 'tutor' ? 0 : 1) || a.u.nombre.localeCompare(b.u.nombre, 'es'))
      .map(({ u, materias: m }) => ({
        id: u._id.toString(),
        nombre: u.nombre,
        rol: u.rol,
        materias: m,
        ...(esAdmin ? { email: u.email, estado: u.estado } : {}),
      }));

    res.json(resultado);
  } catch (error) {
    next(error);
  }
};

// GET /api/usuarios/:id — perfil público de un usuario
exports.detalle = async (req, res, next) => {
  try {
    const esAdmin = req.usuario.rol === 'admin';
    const u = await Usuario.findById(req.params.id).lean();
    if (!u || (!esAdmin && u.estado !== 'activo')) {
      return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    }

    const [materias, realizadas, comparten] = await Promise.all([
      materiasPorUsuario([u]),
      Tutoria.countDocuments({ estado: 'realizada', $or: [{ tutor: u._id }, { estudiante: u._id }] }),
      Tutoria.exists({ tutor: req.usuario.id, estudiante: u._id }),
    ]);

    // Propiedad del dato: las necesidades de accesibilidad solo las ven la administración
    // y los tutores que tienen o tuvieron tutorías con ese estudiante.
    const verNecesidades = esAdmin || (req.usuario.rol === 'tutor' && u.rol === 'estudiante' && Boolean(comparten));

    const respuesta = {
      id: u._id.toString(),
      nombre: u.nombre,
      rol: u.rol,
      nivel: u.perfil?.nivel || '',
      materias: [...materias.get(u._id.toString())],
      bio: u.perfil?.bio || '',
      tutoriasRealizadas: realizadas,
    };
    if (esAdmin) Object.assign(respuesta, { email: u.email, estado: u.estado });
    if (verNecesidades) {
      respuesta.accesibilidad = [...(u.perfil?.accesibilidad || []), u.perfil?.accOtro].filter(Boolean);
    }
    if (u.rol === 'tutor') {
      const horarios = await Horario.find({ tutor: u._id, estado: 'disponible', fecha: { $gte: isoHoy() } }).lean();
      respuesta.horarios = horarios
        .filter((h) => !yaPaso(h.fecha, h.hora))
        .sort(ordenarPorFecha)
        .map((h) => ({ id: h._id.toString(), materia: h.materia, fecha: h.fecha, hora: h.hora, duracion: h.duracion, modalidad: h.modalidad }));
    }
    res.json(respuesta);
  } catch (error) {
    next(error);
  }
};

// PUT /api/usuarios/me — editar el propio perfil académico
exports.actualizarPerfil = async (req, res, next) => {
  try {
    const { nombre, email, nivel, materias, bio, accesibilidad, accOtro } = req.body;
    const otro = await Usuario.exists({ email, _id: { $ne: req.usuario.id } });
    if (otro) {
      return res.status(409).json({ mensaje: 'Otra cuenta ya usa ese correo.', campo: 'email' });
    }
    const u = req.usuarioDoc;
    u.nombre = nombre;
    u.email = email;
    u.perfil = { nivel, materias, bio, accesibilidad, accOtro };
    await u.save();
    res.json(usuarioPropio(u));
  } catch (error) {
    next(error);
  }
};
