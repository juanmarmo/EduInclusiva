// 404 para rutas de la API que no existen
exports.rutaNoEncontrada = (req, res) => res.status(404).json({ mensaje: 'Ruta no encontrada' });

// Manejador central de errores. Nunca se registran tokens ni contraseñas.
// eslint-disable-next-line no-unused-vars
exports.manejarErrores = (err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ mensaje: 'El cuerpo de la petición no es un JSON válido' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ mensaje: 'La petición es demasiado grande' });
  }
  if (err.code === 11000) {
    return res.status(409).json({ mensaje: 'El registro ya existe' });
  }
  if (err.name === 'CastError') {
    return res.status(404).json({ mensaje: 'Recurso no encontrado' });
  }
  if (err.name === 'ValidationError') {
    return res.status(400).json({ mensaje: 'Datos inválidos' });
  }
  console.error(`[${req.method} ${req.originalUrl}]`, err.message);
  res.status(500).json({ mensaje: 'Error en el servidor' });
};
