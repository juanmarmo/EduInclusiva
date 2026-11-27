const Usuario = require('../models/Usuario');
const Tutoria = require('../models/Tutoria');

// GET /api/admin/estadisticas
exports.estadisticas = async (req, res, next) => {
  try {
    const [usuarios, estudiantes, tutores, suspendidos, agendadas, realizadas] = await Promise.all([
      Usuario.countDocuments(),
      Usuario.countDocuments({ rol: 'estudiante' }),
      Usuario.countDocuments({ rol: 'tutor' }),
      Usuario.countDocuments({ estado: { $ne: 'activo' } }),
      Tutoria.countDocuments({ estado: 'agendada' }),
      Tutoria.countDocuments({ estado: 'realizada' }),
    ]);
    res.json({ usuarios, estudiantes, tutores, suspendidos, agendadas, realizadas });
  } catch (error) {
    next(error);
  }
};

// GET /api/admin/usuarios
exports.usuarios = async (req, res, next) => {
  try {
    const usuarios = await Usuario.find().sort({ nombre: 1 }).lean();
    res.json(
      usuarios.map((u) => ({ id: u._id.toString(), nombre: u.nombre, email: u.email, rol: u.rol, estado: u.estado }))
    );
  } catch (error) {
    next(error);
  }
};

// PATCH /api/admin/usuarios/:id/estado
exports.cambiarEstado = async (req, res, next) => {
  try {
    if (req.params.id === req.usuario.id) {
      return res.status(400).json({ mensaje: 'No puedes cambiar el estado de tu propia cuenta.' });
    }
    const u = await Usuario.findByIdAndUpdate(req.params.id, { estado: req.body.estado }, { returnDocument: 'after' }).lean();
    if (!u) return res.status(404).json({ mensaje: 'Usuario no encontrado' });
    res.json({ id: u._id.toString(), nombre: u.nombre, email: u.email, rol: u.rol, estado: u.estado });
  } catch (error) {
    next(error);
  }
};
