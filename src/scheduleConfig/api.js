// Cliente del contrato administrativo del Turnero. Recibe el `fetchRequest` del Turnero
// (client/src/redux/fetchUtil.js), que agrega credentials: 'include', el host y el parseo de JSON.

const RANGES = '/api/admin/schedule-ranges';

export class ScheduleError extends Error {
  constructor(code, status, correlationId) {
    super(code);
    this.name = 'ScheduleError';
    this.code = code;
    this.status = status;
    this.correlationId = correlationId;
  }
}

/**
 * Normaliza el error que lance fetchRequest. Como todavía no vimos su forma exacta, se buscan
 * el status y el body { code, correlationId } en las ubicaciones habituales.
 * PUNTO DE INTEGRACIÓN: si fetchUtil lanza otra forma, ajustar solo esta función.
 */
export function toScheduleError(error) {
  if (error instanceof ScheduleError) return error;
  const body = error?.body ?? error?.data ?? error?.response?.data ?? error?.json ?? {};
  const code = typeof body.code === 'string' ? body.code : (typeof error?.code === 'string' ? error.code : 'UNKNOWN');
  const status = error?.status ?? error?.response?.status;
  return new ScheduleError(code, status, body.correlationId);
}

export function createScheduleApi(fetchRequest) {
  const call = async (url, options) => {
    try {
      return await fetchRequest(url, options);
    } catch (error) {
      throw toScheduleError(error);
    }
  };

  return {
    /** Servicios activos del consultorio de la sesión: [{ id, code, name }]. */
    listServices: () => call('/api/admin/services', { method: 'GET' }).then(body => body.services),

    /** Rangos activos e inactivos de una fecha. serviceId es opcional. */
    listRanges: (date, serviceId) => call(
      `${RANGES}?${new URLSearchParams({ date, ...(serviceId ? { serviceId } : {}) })}`,
      { method: 'GET' },
    ).then(body => body.ranges),

    createRange: input => call(RANGES, { method: 'POST', body: JSON.stringify(input) }),

    /** changes: startTime, endTime, intervalMinutes, durationMinutes, capacity y/o active. */
    updateRange: (rangeId, changes, version) => call(`${RANGES}/${rangeId}`, {
      method: 'PATCH',
      body: JSON.stringify({ ...changes, version }),
    }),

    deactivateRange: (rangeId, version) => call(`${RANGES}/${rangeId}`, {
      method: 'DELETE',
      headers: { 'If-Match': String(version) },
    }),
  };
}
