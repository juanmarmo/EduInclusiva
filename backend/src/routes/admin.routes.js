const router = require('express').Router();
const admin = require('../controllers/admin.controller');
const { verificarToken, permitirRoles } = require('../middlewares/auth.middleware');
const { validar, validarId } = require('../middlewares/validar');
const esquemas = require('../validaciones/esquemas');

// Solo administradores: 401 sin token, 403 con token de otro rol
router.use(verificarToken, permitirRoles('admin'));
router.get('/estadisticas', admin.estadisticas);
router.get('/usuarios', admin.usuarios);
router.patch('/usuarios/:id/estado', validarId('id'), validar(esquemas.estadoUsuario), admin.cambiarEstado);

module.exports = router;
