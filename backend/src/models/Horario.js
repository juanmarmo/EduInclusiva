const { Schema, model } = require('mongoose');

// Horario de disponibilidad publicado por un tutor.
const horarioSchema = new Schema(
  {
    tutor: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true, index: true },
    materia: { type: String, required: true, trim: true },
    fecha: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ }, // AAAA-MM-DD (hora de Colombia)
    hora: { type: String, required: true, match: /^\d{2}:\d{2}$/ }, // HH:MM
    duracion: { type: Number, enum: [30, 60, 90, 120], default: 60 },
    modalidad: { type: String, enum: ['Virtual', 'Presencial'], default: 'Virtual' },
    estado: { type: String, enum: ['disponible', 'reservado'], default: 'disponible' },
  },
  { timestamps: true }
);

// Un tutor no puede publicar dos horarios a la misma fecha y hora
horarioSchema.index({ tutor: 1, fecha: 1, hora: 1 }, { unique: true });

module.exports = model('Horario', horarioSchema);
