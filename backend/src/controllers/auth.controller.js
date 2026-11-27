const Usuario = require('../models/Usuario');
const { generarToken } = require('../utils/jwt');
const { usuarioPropio } = require('../utils/serializar');
const { googleConfigurado } = require('../config/passport');

// POST /api/auth/registro
exports.registrar = async (req, res, next) => {
  try {
    const { nombre, email, password, rol } = req.body; // ya validado y saneado con zod

    const existe = await Usuario.exists({ email });
    if (existe) {
      return res.status(409).json({ mensaje: 'Ya existe una cuenta con ese correo. Puedes iniciar sesión.', campo: 'email' });
    }

    // rol solo puede ser "estudiante" o "tutor" (el esquema rechaza "admin")
    const usuario = await Usuario.create({ nombre, email, password, rol });

    res.status(201).json({ usuario: usuarioPropio(usuario), token: generarToken(usuario) });
  } catch (error) {
    next(error);
  }
};

// POST /api/auth/login
exports.login = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    // select('+password') porque el campo está oculto por defecto
    const usuario = await Usuario.findOne({ email }).select('+password');

    // Mensaje genérico: no revela si falló el correo o la contraseña
    const valido = usuario && (await usuario.compararPassword(password));
    if (!valido) {
      return res.status(401).json({ mensaje: 'Credenciales inválidas' });
    }
    if (usuario.estado !== 'activo') {
      return res.status(403).json({ mensaje: 'Esta cuenta está suspendida. Comunícate con la administración.' });
    }

    res.json({ usuario: usuarioPropio(usuario), token: generarToken(usuario) });
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/perfil (protegida)
exports.perfil = (req, res) => {
  res.json(usuarioPropio(req.usuarioDoc));
};

// PUT /api/auth/password (protegida) — ejercicio 2 de la guía
exports.cambiarPassword = async (req, res, next) => {
  try {
    const usuario = await Usuario.findById(req.usuario.id).select('+password');
    const { actual, nueva } = req.body;

    // Si la cuenta tiene contraseña, se exige la actual. Las cuentas creadas con Google pueden crear una.
    if (usuario.password) {
      const correcta = await usuario.compararPassword(actual || '');
      if (!correcta) {
        return res.status(400).json({ mensaje: 'La contraseña actual no es correcta.', campo: 'actual' });
      }
    }
    usuario.password = nueva;
    await usuario.save();
    res.json({ mensaje: 'Tu contraseña se actualizó correctamente.' });
  } catch (error) {
    next(error);
  }
};

// GET /api/auth/config (pública): le dice al cliente qué métodos de ingreso están disponibles
exports.config = (req, res) => {
  res.json({ google: googleConfigurado() });
};

// GET /api/auth/google/callback: Google ya validó al usuario; emitimos NUESTRO JWT
exports.googleCallback = (req, res) => {
  const token = generarToken(req.user);
  const base = process.env.FRONTEND_URL || '';
  // El token viaja en el fragmento (#), que el navegador no envía a ningún servidor
  res.redirect(`${base}/#token=${token}`);
};
