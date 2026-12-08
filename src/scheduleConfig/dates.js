// Fechas civiles YYYY-MM-DD del consultorio. Nunca se convierten a timestamps UTC para la API.

export const CLINIC_TZ = 'America/Argentina/Buenos_Aires';

export const MONTHS = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
export const WEEKDAYS_LONG = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const WEEKDAYS_SHORT = ['Do', 'Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá'];

/** Fecha de hoy en Buenos Aires, sin depender de la zona horaria de la computadora. */
export function todayInClinic(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

const noon = iso => new Date(`${iso}T12:00:00Z`);

export function addDays(iso, n) {
  const d = noon(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export const weekdayOf = iso => noon(iso).getUTCDay();

export function daysBetween(from, to) {
  return Math.round((noon(to) - noon(from)) / 86400000);
}

export function monthDays(ym) {
  const out = [];
  for (let d = `${ym}-01`; d.slice(0, 7) === ym; d = addDays(d, 1)) out.push(d);
  return out;
}

export function shiftMonth(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

export const monthLabel = ym => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const formatDate = iso => iso.split('-').reverse().join('/');
export const longDate = iso => `${WEEKDAYS_LONG[weekdayOf(iso)]} ${Number(iso.slice(8, 10))} de ${MONTHS[Number(iso.slice(5, 7)) - 1].toLowerCase()}`;

const DAY_SHORT = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const shortDay = iso => `${DAY_SHORT[weekdayOf(iso)]} ${Number(iso.slice(8, 10))}`;

/** Lunes de la semana de una fecha. */
export const startOfWeek = iso => addDays(iso, -((weekdayOf(iso) + 6) % 7));
export const weekDates = monday => Array.from({ length: 7 }, (_, i) => addDays(monday, i));
export function weekLabel(monday) {
  const sunday = addDays(monday, 6);
  const month = iso => MONTHS[Number(iso.slice(5, 7)) - 1].toLowerCase();
  const day = iso => Number(iso.slice(8, 10));
  return month(monday) === month(sunday)
    ? `${day(monday)} al ${day(sunday)} de ${month(sunday)}`
    : `${day(monday)} de ${month(monday)} al ${day(sunday)} de ${month(sunday)}`;
}

// react-day-picker trabaja con Date locales; estas dos funciones son el único puente.
export const isoToLocalDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const localDateToIso = date => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
