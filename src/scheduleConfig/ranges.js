// Reglas de un rango según el contrato del Turnero (integracion_panel_cupos.md, sección 3).
// La API valida igual; esto existe para avisar antes de enviar y para la vista previa.

import { addDays, daysBetween, weekdayOf } from './dates';

const TIME_RE = /^(([01]\d|2[0-3]):[0-5]\d|24:00)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
export const MAX_PERIOD_DAYS = 92;

export const toMinutes = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMinutes = n => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
const isMinutes = v => Number.isInteger(v) && v > 0 && v <= 1440;

/** Inicios que genera un rango: cada `intervalMinutes`, mientras la sesión completa entre antes del cierre. */
export function slotStarts({ startTime, endTime, intervalMinutes, durationMinutes }) {
  const out = [];
  if (!isMinutes(intervalMinutes) || !isMinutes(durationMinutes)) return out;
  const end = toMinutes(endTime);
  for (let t = toMinutes(startTime); t + durationMinutes <= end; t += intervalMinutes) out.push(fromMinutes(t));
  return out;
}

/** Dos franjas del mismo día se superponen; las contiguas (12:00–13:00 y 13:00–14:00) no. */
export const overlaps = (a, b) => toMinutes(a.startTime) < toMinutes(b.endTime) && toMinutes(b.startTime) < toMinutes(a.endTime);

/** Valida horario, intervalo, duración y cupos de un rango. Devuelve { campo: mensaje }. */
export function validateRange(r) {
  const errors = {};
  if (!TIME_RE.test(r.startTime || '') || r.startTime === '24:00') errors.startTime = 'Ingresá una hora válida.';
  if (!TIME_RE.test(r.endTime || '')) errors.endTime = 'Ingresá una hora válida.';
  if (!isMinutes(r.intervalMinutes)) errors.intervalMinutes = 'Ingresá minutos enteros entre 1 y 1440.';
  if (!isMinutes(r.durationMinutes)) errors.durationMinutes = 'Ingresá minutos enteros entre 1 y 1440.';
  if (!Number.isSafeInteger(r.capacity) || r.capacity < 1) errors.capacity = 'Ingresá un número entero mayor que 0.';
  if (!errors.startTime && !errors.endTime) {
    if (toMinutes(r.endTime) <= toMinutes(r.startTime)) errors.endTime = 'Tiene que ser posterior a la hora de inicio.';
    else if (!errors.durationMinutes && toMinutes(r.startTime) + r.durationMinutes > toMinutes(r.endTime)) {
      errors.durationMinutes = 'La sesión no entra completa en la franja.';
    }
  }
  return errors;
}

/**
 * Plantilla de carga masiva: la API solo acepta rangos de una fecha concreta, así que el panel
 * repite las franjas en cada fecha elegida.
 * { serviceId, from, until, weekdays: [0..6], skipDates: [iso], blocks: [{startTime, endTime}],
 *   intervalMinutes, durationMinutes, capacity }
 */
export function validateTemplate(t, today) {
  const errors = {};
  if (!t.serviceId) errors.serviceId = 'Elegí un servicio.';
  if (!DATE_RE.test(t.from || '')) errors.from = 'Elegí la fecha de inicio.';
  else if (t.from < today) errors.from = 'Elegí una fecha desde hoy en adelante.';
  if (!DATE_RE.test(t.until || '')) errors.until = 'Elegí la fecha de fin.';
  else if (!errors.from && t.until < t.from) errors.until = 'Tiene que ser igual o posterior a la fecha de inicio.';
  else if (!errors.from && daysBetween(t.from, t.until) >= MAX_PERIOD_DAYS) errors.until = `Cargá como máximo ${MAX_PERIOD_DAYS} días por vez.`;
  if (!t.weekdays || t.weekdays.length === 0) errors.weekdays = 'Elegí al menos un día.';

  const shared = validateRange({ startTime: '00:00', endTime: '24:00', intervalMinutes: t.intervalMinutes, durationMinutes: t.durationMinutes, capacity: t.capacity });
  for (const key of ['intervalMinutes', 'durationMinutes', 'capacity']) if (shared[key]) errors[key] = shared[key];

  const blockErrors = (t.blocks || []).map(block => {
    const e = validateRange({ ...block, intervalMinutes: t.intervalMinutes, durationMinutes: t.durationMinutes, capacity: t.capacity });
    return e.startTime || e.endTime || (errors.durationMinutes ? undefined : e.durationMinutes);
  });
  (t.blocks || []).forEach((block, i) => {
    if (blockErrors[i]) return;
    if (t.blocks.some((other, j) => j !== i && !blockErrors[j] && overlaps(block, other))) blockErrors[i] = 'Se superpone con otra franja.';
  });
  if (!t.blocks || t.blocks.length === 0) errors.blocks = 'Agregá al menos una franja.';
  else if (blockErrors.some(Boolean)) errors.blockItems = blockErrors;

  if (Object.keys(errors).length === 0 && expandTemplate(t).length === 0) errors.weekdays = 'Ninguno de los días elegidos cae dentro del período.';
  return errors;
}

/** Fechas del período que coinciden con los días elegidos, sin las fechas salteadas. */
export function templateDates(t) {
  const out = [];
  const skip = new Set(t.skipDates || []);
  for (let d = t.from; d <= t.until; d = addDays(d, 1)) {
    if (t.weekdays.includes(weekdayOf(d)) && !skip.has(d)) out.push(d);
  }
  return out;
}

/** Rangos a crear con POST, uno por fecha y franja, en el formato exacto del contrato. */
export function expandTemplate(t) {
  return templateDates(t).flatMap(date => [...t.blocks]
    .sort((a, b) => a.startTime.localeCompare(b.startTime))
    .map(block => ({
      serviceId: t.serviceId,
      date,
      startTime: block.startTime,
      endTime: block.endTime,
      intervalMinutes: t.intervalMinutes,
      durationMinutes: t.durationMinutes,
      capacity: t.capacity,
    })));
}

/** Ejecuta fn sobre items con un máximo de llamadas simultáneas. */
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => { while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}
