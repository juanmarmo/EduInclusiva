const jwt = require('jsonwebtoken');

// El payload solo lleva el id (sub) y el rol: está codificado, NO cifrado.
const generarToken = (usuario) =>
  jwt.sign({ sub: usuario._id.toString(), rol: usuario.rol }, process.env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '1h',
  });

module.exports = { generarToken };
