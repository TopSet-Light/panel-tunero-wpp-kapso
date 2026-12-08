// Backend simulado del Turnero, SOLO para desarrollar sin el repo turnero-1.
// Reproduce el contrato de integracion_panel_cupos.md: rutas, campos, versión compartida por
// servicio + fecha, superposición, días con turnos y códigos de error. Datos ficticios.

import { addDays, weekdayOf, CLINIC_TZ } from '../src/scheduleConfig/dates';
import { overlaps, validateRange } from '../src/scheduleConfig/ranges';

const SERVICES = [
  { id: 'svc-kinesiologia', code: 'kinesiologia', name: 'Kinesiología' },
  { id: 'svc-plantillas', code: 'plantillas', name: 'Plantillas ortopédicas' },
  { id: 'svc-rpg', code: 'rpg', name: 'RPG' },
  { id: 'svc-mep', code: 'mep', name: 'MEP' },
  { id: 'svc-puncion', code: 'puncion_seca', name: 'Punción seca' },
];
const EDITABLE = ['startTime', 'endTime', 'intervalMinutes', 'durationMinutes', 'capacity', 'active'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

class HttpError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.body = { code, correlationId: crypto.randomUUID() };
  }
}

export function createMockBackend({ today, latencyMs = 120 } = {}) {
  const days = new Map(); // `${serviceId}|${date}` -> { version, ranges: [] }
  const bookedDays = new Set();
  let nextId = 1;

  const keyOf = (serviceId, date) => `${serviceId}|${date}`;
  const dayOf = (serviceId, date) => {
    const key = keyOf(serviceId, date);
    if (!days.has(key)) days.set(key, { version: 0, ranges: [] });
    return days.get(key);
  };
  const dto = (range, day) => ({ ...range, timezone: CLINIC_TZ, version: day.version });
  const findRange = id => {
    for (const day of days.values()) {
      const range = day.ranges.find(r => r.id === id);
      if (range) return { day, range };
    }
    throw new HttpError(404, 'SCHEDULE_RANGE_NOT_FOUND');
  };
  const checkOverlap = (day, candidate, ignoreId) => {
    if (candidate.active === false) return;
    if (day.ranges.some(r => r.id !== ignoreId && r.active && overlaps(r, candidate))) throw new HttpError(409, 'SCHEDULE_RANGE_OVERLAP');
  };
  const checkRange = range => {
    if (Object.keys(validateRange(range)).length > 0) throw new HttpError(400, 'INVALID_SCHEDULE_RANGE');
  };
  const insert = input => {
    const day = dayOf(input.serviceId, input.date);
    const range = { id: `rng-${nextId++}`, active: true, ...input };
    checkRange(range);
    checkOverlap(day, range);
    day.ranges.push(range);
    day.version += 1;
    return dto(range, day);
  };

  // Datos de ejemplo: Kinesiología de lunes a viernes y RPG martes y jueves, tres semanas.
  for (let i = 0; i < 21; i++) {
    const date = addDays(today, i);
    const wd = weekdayOf(date);
    if (wd >= 1 && wd <= 5) {
      insert({ serviceId: 'svc-kinesiologia', date, startTime: '09:00', endTime: '12:00', intervalMinutes: 30, durationMinutes: 30, capacity: 2 });
      insert({ serviceId: 'svc-kinesiologia', date, startTime: '15:00', endTime: '18:00', intervalMinutes: 30, durationMinutes: 30, capacity: 2 });
    }
    if (wd === 2 || wd === 4) insert({ serviceId: 'svc-rpg', date, startTime: '10:00', endTime: '13:00', intervalMinutes: 60, durationMinutes: 60, capacity: 1 });
  }
  // Los dos primeros días hábiles de Kinesiología tienen turnos: no se pueden editar ni desactivar.
  for (let i = 0, marked = 0; marked < 2 && i < 10; i++) {
    const date = addDays(today, i);
    if (weekdayOf(date) >= 1 && weekdayOf(date) <= 5) { bookedDays.add(keyOf('svc-kinesiologia', date)); marked++; }
  }

  function parseBody(options) {
    try { return options.body ? JSON.parse(options.body) : undefined; } catch { throw new HttpError(400, 'INVALID_REQUEST'); }
  }
  const requireOnly = (body, allowed) => {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new HttpError(400, 'INVALID_REQUEST');
    if (Object.keys(body).some(k => !allowed.includes(k))) throw new HttpError(400, 'INVALID_REQUEST');
  };

  function handle(url, options) {
    const method = (options.method || 'GET').toUpperCase();
    const u = new URL(url, 'http://turnero.local');
    const path = u.pathname;

    if (path === '/api/admin/services' && method === 'GET') {
      if ([...u.searchParams.keys()].length) throw new HttpError(400, 'INVALID_REQUEST');
      return { services: SERVICES };
    }

    if (path === '/api/admin/schedule-ranges' && method === 'GET') {
      const keys = [...u.searchParams.keys()];
      if (keys.some(k => k !== 'date' && k !== 'serviceId')) throw new HttpError(400, 'INVALID_REQUEST');
      const date = u.searchParams.get('date');
      const serviceId = u.searchParams.get('serviceId');
      if (!date || !DATE_RE.test(date)) throw new HttpError(400, 'INVALID_REQUEST');
      if (serviceId && !SERVICES.some(s => s.id === serviceId)) throw new HttpError(404, 'SERVICE_NOT_FOUND');
      const ids = serviceId ? [serviceId] : SERVICES.map(s => s.id);
      return { ranges: ids.flatMap(id => { const day = days.get(keyOf(id, date)); return day ? day.ranges.map(r => dto(r, day)) : []; }) };
    }

    if (path === '/api/admin/schedule-ranges' && method === 'POST') {
      const body = parseBody(options);
      requireOnly(body, ['serviceId', 'date', ...EDITABLE]);
      if (!DATE_RE.test(body.date || '') || typeof body.serviceId !== 'string') throw new HttpError(400, 'INVALID_SCHEDULE_DATE_OR_SERVICE');
      if (!SERVICES.some(s => s.id === body.serviceId)) throw new HttpError(404, 'SERVICE_NOT_FOUND');
      return insert(body);
    }

    const match = path.match(/^\/api\/admin\/schedule-ranges\/([^/]+)$/);
    if (match && method === 'PATCH') {
      const body = parseBody(options);
      requireOnly(body, [...EDITABLE, 'version']);
      if (!Number.isInteger(body.version)) throw new HttpError(400, 'INVALID_RANGE_VERSION');
      if (!Object.keys(body).some(k => EDITABLE.includes(k))) throw new HttpError(400, 'INVALID_REQUEST');
      const { day, range } = findRange(match[1]);
      if (body.version !== day.version) throw new HttpError(409, 'SCHEDULE_VERSION_CONFLICT');
      if (bookedDays.has(keyOf(range.serviceId, range.date))) throw new HttpError(409, 'SCHEDULE_HAS_BOOKINGS');
      const { version, ...changes } = body;
      const updated = { ...range, ...changes };
      checkRange(updated);
      checkOverlap(day, updated, range.id);
      Object.assign(range, changes);
      day.version += 1;
      return dto(range, day);
    }

    if (match && method === 'DELETE') {
      const ifMatch = options.headers?.['If-Match'] ?? '';
      if (!/^\d+$/.test(ifMatch)) throw new HttpError(400, 'INVALID_RANGE_VERSION');
      const { day, range } = findRange(match[1]);
      if (Number(ifMatch) !== day.version) throw new HttpError(409, 'SCHEDULE_VERSION_CONFLICT');
      if (bookedDays.has(keyOf(range.serviceId, range.date))) throw new HttpError(409, 'SCHEDULE_HAS_BOOKINGS');
      range.active = false;
      day.version += 1;
      return dto(range, day);
    }

    throw new HttpError(404, 'NOT_FOUND');
  }

  /** Misma firma que fetchRequest del Turnero: devuelve el JSON o lanza { status, body }. */
  async function fetchRequest(url, options = {}) {
    if (latencyMs) await new Promise(resolve => setTimeout(resolve, latencyMs));
    return JSON.parse(JSON.stringify(handle(url, options)));
  }

  return { fetchRequest, bookedDays, keyOf };
}
