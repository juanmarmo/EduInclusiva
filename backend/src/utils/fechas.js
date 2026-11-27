// Utilidades de fecha en la zona horaria del servidor (TZ=America/Bogota).
const pad = (n) => String(n).padStart(2, '0');

function isoHoy(offsetDias = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDias);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function aFecha(fecha, hora = '00:00') {
  const [y, m, d] = fecha.split('-').map(Number);
  const [hh, mm] = hora.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

const yaPaso = (fecha, hora) => aFecha(fecha, hora) < new Date();
const ordenarPorFecha = (a, b) => aFecha(a.fecha, a.hora) - aFecha(b.fecha, b.hora);

module.exports = { isoHoy, aFecha, yaPaso, ordenarPorFecha };
