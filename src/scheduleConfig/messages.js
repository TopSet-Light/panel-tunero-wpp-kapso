// Mensajes para cada código de error del contrato (sección 3, "Protección de turnos y errores").

const MESSAGES = {
  INVALID_REQUEST: 'Algún dato no es válido. Revisá el formulario.',
  INVALID_SCHEDULE_RANGE: 'El horario no es válido. Revisá las horas, el intervalo, la duración y los cupos.',
  INVALID_SCHEDULE_DATE_OR_SERVICE: 'La fecha o el servicio no son válidos.',
  INVALID_RANGE_VERSION: 'No se pudo confirmar la versión del horario. Recargá e intentá de nuevo.',
  STAFF_SESSION_REQUIRED: 'Tu sesión venció. Volvé a ingresar.',
  STAFF_BUSINESS_REQUIRED: 'Tu cuenta no tiene un consultorio asociado.',
  SERVICE_NOT_FOUND: 'El servicio ya no está disponible. Recargá la página.',
  SCHEDULE_RANGE_NOT_FOUND: 'Ese horario ya no existe. Recargá la página.',
  SCHEDULE_RANGE_OVERLAP: 'Se superpone con otro horario activo de ese día.',
  SCHEDULE_VERSION_CONFLICT: 'Alguien cambió este día mientras lo editabas. Recargamos los datos: revisalos y volvé a intentar.',
  SCHEDULE_HAS_BOOKINGS: 'Ese día ya tiene turnos reservados para este servicio, así que no se puede modificar.',
  SCHEDULE_UNAVAILABLE: 'No se pudo guardar por un problema del sistema. Intentá más tarde.',
  SERVICE_CATALOG_UNAVAILABLE: 'No se pudieron cargar los servicios. Intentá más tarde.',
};

export const errorMessage = error => MESSAGES[error?.code] ?? 'Ocurrió un error inesperado. Intentá de nuevo.';

/** Errores tras los que conviene recargar el día antes de seguir. */
export const needsReload = error => ['SCHEDULE_VERSION_CONFLICT', 'SCHEDULE_RANGE_NOT_FOUND', 'INVALID_RANGE_VERSION'].includes(error?.code);
