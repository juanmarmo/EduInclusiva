const { Schema, model } = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['estudiante', 'tutor', 'admin'];

const perfilSchema = new Schema(
  {
    nivel: { type: String, default: '', trim: true },
    materias: { type: String, default: '', trim: true },
    bio: { type: String, default: '', trim: true },
    accesibilidad: { type: [String], default: [] },
    accOtro: { type: String, default: '', trim: true },
  },
  { _id: false }
);

const usuarioSchema = new Schema(
  {
    nombre: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // select: false evita que el hash viaje en las consultas por defecto
    password: {
      type: String,
      select: false,
      required: function () {
        return !this.googleId;
      },
    },
    googleId: { type: String, unique: true, sparse: true },
    rol: { type: String, enum: ROLES, default: 'estudiante' },
    estado: { type: String, enum: ['activo', 'suspendido'], default: 'activo' },
    perfil: { type: perfilSchema, default: () => ({}) },
  },
  { timestamps: true }
);

// Hash automático antes de guardar (bcrypt, costo 10)
usuarioSchema.pre('save', async function () {
  if (!this.isModified('password') || !this.password) return;
  this.password = await bcrypt.hash(this.password, 10);
});

usuarioSchema.methods.compararPassword = function (passwordPlano) {
  if (!this.password) return Promise.resolve(false);
  return bcrypt.compare(passwordPlano, this.password);
};

module.exports = model('Usuario', usuarioSchema);
module.exports.ROLES = ROLES;
