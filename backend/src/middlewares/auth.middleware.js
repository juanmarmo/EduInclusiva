const jwt = require('jsonwebtoken');
const { isValidObjectId } = require('mongoose');
const Usuario = require('../models/Usuario');

/**
 * AUTENTICACIÓN (401): lee "Authorization: Bearer <token>", verifica firma y expiración
 * y deja la identidad en req.usuario.
 *
 * Mitigación del ejercicio 7 de la guía: además de verificar el JWT, se consulta el usuario
 * en la base de datos. Así, si el administrador lo suspende o le cambia el rol, el cambio
 * aplica de inmediato aunque el token todavía no haya expirado.
 */
exports.verificarToken = async (req, res, next) => {
  const cabecera = req.headers.authorization || '';
  const [esquema, token] = cabecera.split(' ');

  if (esquema !== 'Bearer' || !token) {
    return res.status(401).json({ mensaje: 'Token no proporcionado' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    const mensaje = error.name === 'TokenExpiredError' ? 'Token expirado' : 'Token inválido';
    return res.status(401).json({ mensaje });
  }

  try {
    const usuario = isValidObjectId(payload.sub) ? await Usuario.findById(payload.sub) : null;
    if (!usuario) {
      return res.status(401).json({ mensaje: 'Token inválido' });
    }
    if (usuario.estado !== 'activo') {
      return res.status(401).json({ mensaje: 'Tu cuenta está suspendida. Comunícate con la administración.' });
    }
    req.usuario = { id: usuario._id.toString(), rol: usuario.rol };
    req.usuarioDoc = usuario;
    next();
  } catch (error) {
    next(error);
  }
};

/**
 * AUTORIZACIÓN POR ROLES (403): permitirRoles('admin') o permitirRoles('tutor', 'admin').
 * Siempre va DESPUÉS de verificarToken.
 */
exports.permitirRoles =
  (...rolesPermitidos) =>
  (req, res, next) => {
    if (!req.usuario) {
      return res.status(401).json({ mensaje: 'No autenticado' });
    }
    if (!rolesPermitidos.includes(req.usuario.rol)) {
      return res.status(403).json({ mensaje: 'No tiene permisos para realizar esta acción' });
    }
    next();
  };
