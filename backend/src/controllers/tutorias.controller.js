const Horario = require('../models/Horario');
const Tutoria = require('../models/Tutoria');
const { yaPaso, aFecha } = require('../utils/fechas');
const { tutoria: serializar } = require('../utils/serializar');

const conNombres = (consulta) => consulta.populate('tutor', 'nombre').populate('estudiante', 'nombre');

// GET /api/tutorias — un estudiante o tutor solo recibe las suyas; la administración, todas
exports.listar = async (req, res, next) => {
  try {
    const { id, rol } = req.usuario;
    const filtro = rol === 'admin' ? {} : rol === 'tutor' ? { tutor: id } : { estudiante: id };
    const tutorias = await conNombres(Tutoria.find(filtro)).lean();
    res.json(
      tutorias
        .sort((a, b) => aFecha(b.fecha, b.hora) - aFecha(a.fecha, a.hora))
        .map((t) => serializar(t, { yaPaso }))
    );
  } catch (error) {
    next(error);
  }
};

// POST /api/tutorias — (estudiante) reservar un horario
exports.agendar = async (req, res, next) => {
  try {
    const noDisponible = () =>
      res.status(409).json({ mensaje: 'Ese horario ya no está disponible: otro estudiante lo reservó o el tutor lo eliminó.' });

    // Reserva atómica: solo uno de dos estudiantes simultáneos puede pasar de "disponible" a "reservado"
    const horario = await Horario.findOneAndUpdate(
      { _id: req.body.horarioId, estado: 'disponible' },
      { estado: 'reservado' },
      { returnDocument: 'after' }
    ).populate('tutor', 'nombre estado');

    if (!horario) return noDisponible();
    if (yaPaso(horario.fecha, horario.hora) || horario.tutor?.estado !== 'activo') {
      await Horario.updateOne({ _id: horario._id }, { estado: 'disponible' });
      return noDisponible();
    }

    const t = await Tutoria.create({
      horario: horario._id,
      tutor: horario.tutor._id,
      estudiante: req.usuario.id,
      materia: horario.materia,
      fecha: horario.fecha,
      hora: horario.hora,
      duracion: horario.duracion,
      modalidad: horario.modalidad,
    });
    const completa = await conNombres(Tutoria.findById(t._id)).lean();
    res.status(201).json(serializar(completa, { yaPaso }));
  } catch (error) {
    next(error);
  }
};

// PATCH /api/tutorias/:id/cancelar — participante (estudiante o tutor) o administración
exports.cancelar = async (req, res, next) => {
  try {
    const t = await Tutoria.findById(req.params.id);
    if (!t) return res.status(404).json({ mensaje: 'Tutoría no encontrada' });

    const { id, rol } = req.usuario;
    const participa = t.estudiante.toString() === id || t.tutor.toString() === id;
    if (!participa && rol !== 'admin') {
      return res.status(403).json({ mensaje: 'No puede cancelar tutorías de otros usuarios' });
    }
    if (t.estado !== 'agendada' || yaPaso(t.fecha, t.hora)) {
      return res.status(400).json({ mensaje: 'Solo se pueden cancelar tutorías agendadas que aún no han ocurrido.' });
    }

    t.estado = 'cancelada';
    await t.save();
    if (t.horario) await Horario.updateOne({ _id: t.horario, estado: 'reservado' }, { estado: 'disponible' });

    const completa = await conNombres(Tutoria.findById(t._id)).lean();
    res.json(serializar(completa, { yaPaso }));
  } catch (error) {
    next(error);
  }
};

// PATCH /api/tutorias/:id/realizada — (tutor dueño o administración) registrar como realizada
exports.marcarRealizada = async (req, res, next) => {
  try {
    const t = await Tutoria.findById(req.params.id);
    if (!t) return res.status(404).json({ mensaje: 'Tutoría no encontrada' });

    const { id, rol } = req.usuario;
    if (rol !== 'admin' && t.tutor.toString() !== id) {
      return res.status(403).json({ mensaje: 'Solo el tutor de la tutoría puede registrarla como realizada' });
    }
    if (t.estado !== 'agendada' || !yaPaso(t.fecha, t.hora)) {
      return res.status(400).json({ mensaje: 'Solo se pueden marcar como realizadas las tutorías agendadas que ya ocurrieron.' });
    }

    t.estado = 'realizada';
    await t.save();
    const completa = await conNombres(Tutoria.findById(t._id)).lean();
    res.json(serializar(completa, { yaPaso }));
  } catch (error) {
    next(error);
  }
};
