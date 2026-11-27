// Convierte documentos de Mongoose en respuestas JSON sin datos sensibles.

// Datos que una persona puede ver de SU PROPIA cuenta (nunca el hash ni el googleId)
const usuarioPropio = (u) => ({
  id: u._id.toString(),
  nombre: u.nombre,
  email: u.email,
  rol: u.rol,
  estado: u.estado,
  perfil: {
    nivel: u.perfil?.nivel || '',
    materias: u.perfil?.materias || '',
    bio: u.perfil?.bio || '',
    accesibilidad: u.perfil?.accesibilidad || [],
    accOtro: u.perfil?.accOtro || '',
  },
  conGoogle: Boolean(u.googleId),
});

const nombreDe = (u) => (u && u.nombre ? { id: u._id.toString(), nombre: u.nombre } : null);

const tutoria = (t, { yaPaso }) => ({
  id: t._id.toString(),
  materia: t.materia,
  fecha: t.fecha,
  hora: t.hora,
  duracion: t.duracion,
  modalidad: t.modalidad,
  estado: t.estado,
  pasada: yaPaso(t.fecha, t.hora),
  tutor: nombreDe(t.tutor),
  estudiante: nombreDe(t.estudiante),
});

module.exports = { usuarioPropio, nombreDe, tutoria };
