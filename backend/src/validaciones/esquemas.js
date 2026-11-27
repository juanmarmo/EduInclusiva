// Esquemas de validación y saneamiento de entradas (zod).
// Los mensajes se muestran tal cual en la interfaz, por eso están en español claro.
const { z } = require('zod');

const texto = (min, max, nombre) =>
  z
    .string({ error: `${nombre} es obligatorio.` })
    .trim()
    .min(min, { error: min <= 1 ? `${nombre} es obligatorio.` : `${nombre} debe tener al menos ${min} caracteres.` })
    .max(max, { error: `${nombre} admite máximo ${max} caracteres.` });

const email = z
  .string({ error: 'Escribe tu correo electrónico.' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'El correo no tiene un formato válido. Ejemplo: nombre@correo.com' }));

const password = z
  .string({ error: 'Escribe una contraseña.' })
  .min(8, { error: 'La contraseña debe tener mínimo 8 caracteres, con al menos una letra y un número.' })
  .max(72, { error: 'La contraseña admite máximo 72 caracteres.' })
  .regex(/[a-zA-Z]/, { error: 'La contraseña debe tener mínimo 8 caracteres, con al menos una letra y un número.' })
  .regex(/\d/, { error: 'La contraseña debe tener mínimo 8 caracteres, con al menos una letra y un número.' });

exports.registro = z.object({
  nombre: texto(3, 100, 'El nombre').transform((v) => v.replace(/\s+/g, ' ')),
  email,
  password,
  // Regla de la guía: el rol NO se acepta libremente desde el cuerpo de la petición.
  // Solo se permite elegir entre los dos roles sin privilegios; "admin" nunca es aceptado.
  rol: z.enum(['estudiante', 'tutor'], { error: 'Elige si participarás como estudiante o como tutor.' }).default('estudiante'),
});

exports.login = z.object({
  email,
  password: z.string({ error: 'Escribe tu contraseña.' }).min(1, { error: 'Escribe tu contraseña.' }).max(200),
});

exports.cambioPassword = z.object({
  actual: z.string().max(200).optional().default(''),
  nueva: password,
});

exports.perfil = z.object({
  nombre: texto(3, 100, 'El nombre').transform((v) => v.replace(/\s+/g, ' ')),
  email,
  nivel: z.string().trim().max(60).optional().default(''),
  materias: z.string().trim().max(300, { error: 'Las materias admiten máximo 300 caracteres.' }).optional().default(''),
  bio: z.string().trim().max(1000, { error: 'La descripción admite máximo 1000 caracteres.' }).optional().default(''),
  accesibilidad: z.array(z.string().trim().max(80)).max(10).optional().default([]),
  accOtro: z.string().trim().max(500, { error: 'Este campo admite máximo 500 caracteres.' }).optional().default(''),
});

exports.horario = z.object({
  materia: texto(3, 80, 'La materia'),
  fecha: z.string({ error: 'Elige la fecha de la tutoría.' }).regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Elige la fecha de la tutoría.' }),
  hora: z.string({ error: 'Elige la hora de inicio.' }).regex(/^([01]\d|2[0-3]):[0-5]\d$/, { error: 'Elige la hora de inicio.' }),
  duracion: z.coerce.number().refine((n) => [30, 60, 90, 120].includes(n), { error: 'Duración no válida.' }).default(60),
  modalidad: z.enum(['Virtual', 'Presencial'], { error: 'Modalidad no válida.' }).default('Virtual'),
});

exports.agendar = z.object({
  horarioId: z.string({ error: 'Falta el horario.' }).regex(/^[a-f\d]{24}$/i, { error: 'Horario no válido.' }),
});

exports.mensaje = z.object({
  para: z.string({ error: 'Falta el destinatario.' }).regex(/^[a-f\d]{24}$/i, { error: 'Destinatario no válido.' }),
  texto: texto(1, 2000, 'El mensaje'),
});

exports.estadoUsuario = z.object({
  estado: z.enum(['activo', 'suspendido'], { error: 'Estado no válido.' }),
});

exports.busqueda = z.object({
  q: z.string().trim().max(100).optional().default(''),
  rol: z.enum(['', 'estudiante', 'tutor', 'admin']).optional().default(''),
});
