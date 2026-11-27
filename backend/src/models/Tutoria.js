const { Schema, model } = require('mongoose');

const tutoriaSchema = new Schema(
  {
    horario: { type: Schema.Types.ObjectId, ref: 'Horario', default: null },
    tutor: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
    estudiante: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
    materia: { type: String, required: true, trim: true },
    fecha: { type: String, required: true },
    hora: { type: String, required: true },
    duracion: { type: Number, default: 60 },
    modalidad: { type: String, enum: ['Virtual', 'Presencial'], default: 'Virtual' },
    estado: { type: String, enum: ['agendada', 'realizada', 'cancelada'], default: 'agendada' },
  },
  { timestamps: true }
);

module.exports = model('Tutoria', tutoriaSchema);
