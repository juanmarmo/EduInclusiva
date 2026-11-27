const router = require('express').Router();
const tutorias = require('../controllers/tutorias.controller');
const { verificarToken, permitirRoles } = require('../middlewares/auth.middleware');
const { validar, validarId } = require('../middlewares/validar');
const esquemas = require('../validaciones/esquemas');

router.get('/', verificarToken, tutorias.listar);
router.post('/', verificarToken, permitirRoles('estudiante'), validar(esquemas.agendar), tutorias.agendar);
// Propiedad del recurso: el controlador verifica que quien cancela participe en la tutoría
router.patch('/:id/cancelar', verificarToken, validarId('id'), tutorias.cancelar);
router.patch('/:id/realizada', verificarToken, permitirRoles('tutor', 'admin'), validarId('id'), tutorias.marcarRealizada);

module.exports = router;
