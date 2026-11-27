const { Schema, model } = require('mongoose');

const mensajeSchema = new Schema({
  de: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true },
  para: { type: Schema.Types.ObjectId, ref: 'Usuario', required: true },
  texto: { type: String, required: true, trim: true, maxlength: 2000 },
  fecha: { type: Date, default: Date.now },
});

mensajeSchema.index({ de: 1, para: 1, fecha: 1 });

module.exports = model('Mensaje', mensajeSchema);
