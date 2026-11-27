const { isValidObjectId } = require('mongoose');

/**
 * Valida y sanea la entrada con un esquema de zod.
 * Responde 400 con el primer mensaje y la lista de errores por campo.
 */
exports.validar =
  (esquema, fuente = 'body') =>
  (req, res, next) => {
    const resultado = esquema.safeParse(req[fuente] ?? {});
    if (!resultado.success) {
      const errores = resultado.error.issues.map((i) => ({
        campo: i.path.join('.') || null,
        mensaje: i.message,
      }));
      return res.status(400).json({ mensaje: errores[0].mensaje, campo: errores[0].campo, errores });
    }
    // En Express 5 req.query es de solo lectura: los datos validados quedan en req.datos
    req.datos = { ...(req.datos || {}), [fuente]: resultado.data };
    if (fuente === 'body') req.body = resultado.data;
    next();
  };

/** Rechaza identificadores que no son ObjectId válidos (evita errores de conversión). */
exports.validarId =
  (...parametros) =>
  (req, res, next) => {
    for (const p of parametros) {
      if (!isValidObjectId(req.params[p])) {
        return res.status(404).json({ mensaje: 'Recurso no encontrado' });
      }
    }
    next();
  };
