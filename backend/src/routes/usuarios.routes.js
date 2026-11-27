const router = require('express').Router();
const usuarios = require('../controllers/usuarios.controller');
const { verificarToken } = require('../middlewares/auth.middleware');
const { validar, validarId } = require('../middlewares/validar');
const esquemas = require('../validaciones/esquemas');

router.use(verificarToken); // todo el recurso requiere sesión

router.get('/', validar(esquemas.busqueda, 'query'), usuarios.buscar);
router.put('/me', validar(esquemas.perfil), usuarios.actualizarPerfil);
router.get('/:id', validarId('id'), usuarios.detalle);

module.exports = router;
