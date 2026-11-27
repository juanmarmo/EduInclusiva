const router = require('express').Router();
const mensajes = require('../controllers/mensajes.controller');
const { verificarToken } = require('../middlewares/auth.middleware');
const { validar, validarId } = require('../middlewares/validar');
const esquemas = require('../validaciones/esquemas');

router.use(verificarToken);
router.get('/contactos', mensajes.contactos);
router.get('/:usuarioId', validarId('usuarioId'), mensajes.conversacion);
router.post('/', validar(esquemas.mensaje), mensajes.enviar);

module.exports = router;
