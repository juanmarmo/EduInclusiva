const Horario = require('../models/Horario');
const Tutoria = require('../models/Tutoria');
const { isoHoy, yaPaso, ordenarPorFecha } = require('../utils/fechas');

const serializar = (h, extra = {}) => ({
  id: h._id.toString(),
  materia: h.materia,
  fecha: h.fecha,
  hora: h.hora,
  duracion: h.duracion,
  modalidad: h.modalidad,
  estado: h.estado,
  ...extra,
});

// GET /api/horarios/disponibles — horarios futuros sin reservar de tutores activos
exports.disponibles = async (req, res, next) => {
  try {
    const horarios = await Horario.find({ estado: 'disponible', fecha: { $gte: isoHoy() } })
      .populate('tutor', 'nombre estado')
      .lean();
    res.json(
      horarios
        .filter((h) => h.tutor && h.tutor.estado === 'activo' && !yaPaso(h.fecha, h.hora))
        .sort(ordenarPorFecha)
        .map((h) => serializar(h, { tutor: { id: h.tutor._id.toString(), nombre: h.tutor.nombre } }))
    );
  } catch (error) {
    next(error);
  }
};

// GET /api/horarios/mios — (tutor) sus horarios futuros, con el estudiante si ya fue reservado
exports.mios = async (req, res, next) => {
  try {
    const horarios = (await Horario.find({ tutor: req.usuario.id, fecha: { $gte: isoHoy() } }).lean()).filter(
      (h) => !yaPaso(h.fecha, h.hora)
    );
    const reservas = await Tutoria.find({ horario: { $in: horarios.map((h) => h._id) }, estado: 'agendada' })
      .populate('estudiante', 'nombre')
      .lean();
    const porHorario = new Map(reservas.map((t) => [t.horario.toString(), t.estudiante?.nombre || null]));
    res.json(
      horarios.sort(ordenarPorFecha).map((h) => serializar(h, { estudiante: porHorario.get(h._id.toString()) || null }))
    );
  } catch (error) {
    next(error);
  }
};

// POST /api/horarios — (tutor) publicar un horario
exports.crear = async (req, res, next) => {
  try {
    const { materia, fecha, hora, duracion, modalidad } = req.body;
    if (fecha < isoHoy()) {
      return res.status(400).json({ mensaje: 'La fecha no puede ser anterior a hoy.', campo: 'fecha' });
    }
    if (yaPaso(fecha, hora)) {
      return res.status(400).json({ mensaje: 'Esa hora ya pasó. Elige una hora posterior.', campo: 'hora' });
    }
    if (await Horario.exists({ tutor: req.usuario.id, fecha, hora })) {
      return res.status(409).json({ mensaje: 'Ya publicaste un horario en esa fecha y hora.', campo: 'hora' });
    }
    const h = await Horario.create({ tutor: req.usuario.id, materia, fecha, hora, duracion, modalidad });
    res.status(201).json(serializar(h, { estudiante: null }));
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ mensaje: 'Ya publicaste un horario en esa fecha y hora.', campo: 'hora' });
    }
    next(error);
  }
};

// DELETE /api/horarios/:id — (tutor dueño) eliminar un horario que nadie ha reservado
exports.eliminar = async (req, res, next) => {
  try {
    const h = await Horario.findById(req.params.id);
    if (!h) return res.status(404).json({ mensaje: 'Horario no encontrado' });

    // Propiedad del recurso: solo el tutor que lo publicó puede eliminarlo
    if (h.tutor.toString() !== req.usuario.id) {
      return res.status(403).json({ mensaje: 'No puede eliminar horarios de otros tutores' });
    }

    // Eliminación atómica: solo si sigue disponible (evita borrar uno recién reservado)
    const eliminado = await Horario.findOneAndDelete({ _id: h._id, estado: 'disponible' });
    if (!eliminado) {
      return res.status(409).json({ mensaje: 'No se pudo eliminar: un estudiante ya reservó ese horario.' });
    }
    res.status(204).end();
  } catch (error) {
    next(error);
  }
};
