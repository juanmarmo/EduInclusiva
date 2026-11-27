const router = require('express').Router();
const horarios = require('../controllers/horarios.controller');
const { verificarToken, permitirRoles } = require('../middlewares/auth.middleware');
const { validar, validarId } = require('../middlewares/validar');
const esquemas = require('../validaciones/esquemas');

// El orden importa: primero autenticar (verificarToken), después autorizar (permitirRoles)
router.get('/disponibles', verificarToken, horarios.disponibles);
router.get('/mios', verificarToken, permitirRoles('tutor'), horarios.mios);
router.post('/', verificarToken, permitirRoles('tutor'), validar(esquemas.horario), horarios.crear);
router.delete('/:id', verificarToken, permitirRoles('tutor'), validarId('id'), horarios.eliminar);

module.exports = router;
