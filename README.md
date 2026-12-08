# Panel de horarios y cupos

Pantalla para que el consultorio configure qué días, en qué horarios y con cuántos cupos el bot de WhatsApp (Kapso) ofrece turnos. Se desarrolla acá y se integra en el cliente del Turnero (`turnero-1`).

Usa el contrato `integracion_panel_cupos.md` (08/12/2026): `GET /api/admin/services` y `GET/POST/PATCH/DELETE /api/admin/schedule-ranges`, con la sesión del profesional.

## Qué hace

- **Vista semanal** por servicio: las franjas se dibujan en su horario. Tocar una la edita (o la desactiva); tocar un hueco crea una desde esa hora. Resumen de turnos ofrecidos y días con atención.
- **Calendario chico** para saltar de semana.
- **Copiar semana**: repite las franjas de la semana visible hasta una fecha.
- **Cargar horarios** en 3 pasos (período, horario, revisar), con feriados a saltear.
- Antes de crear en lote se consulta cada fecha: lo que choca con un horario existente se informa en la revisión y no se envía. La API no tiene recurrencia ni alta masiva, así que se crea un rango por fecha y franja.
- Horas en 24 h escritas a mano ("930" → 09:30), igual en cualquier computadora.
- Avisos: si el cambio es para hoy, si se cierra una carga sin guardar, y botón "Volver a ingresar" cuando vence la sesión (`onSessionExpired`).
- En celular la semana se ve día por día.

## Estructura

| Carpeta | Qué es | ¿Se copia al Turnero? |
| --- | --- | --- |
| `src/scheduleConfig/` | El panel | **Sí** |
| `dev/` | Arranque local y backend simulado que reproduce el contrato | No |
| `tests/` | Pruebas de reglas y del contrato simulado | No |

Mismas versiones que el Turnero: React 17.0.2, @material-ui/core 4.12.4, @material-ui/icons 4.11.3 y react-day-picker 7.4.10. No usa Redux ni React Router internamente.

## Desarrollo

```powershell
npm.cmd install
npm.cmd run dev     # http://127.0.0.1:5180 con datos ficticios
npm.cmd test
npm.cmd run build
```

El backend simulado arranca con Kinesiología (lunes a viernes) y RPG (martes y jueves) durante tres semanas. Los dos primeros días hábiles de Kinesiología tienen turnos reservados, así que no se pueden editar.

## Integración en el Turnero

1. Copiar `src/scheduleConfig/` dentro de `client/src/`.
2. Crear la API con el helper existente y montar la ruta:

   ```jsx
   import { fetchRequest } from '../redux/fetchUtil'
   import { ScheduleConfigPage, createScheduleApi } from '../scheduleConfig'

   const scheduleApi = createScheduleApi(fetchRequest)

   <Route path="/configuracion/horarios" render={() => <ScheduleConfigPage api={scheduleApi} />} />
   ```

3. **Verificar `toScheduleError` en `api.js`.** Todavía no vimos qué lanza `fetchRequest` ante un error. El panel busca `status` y `{ code, correlationId }` en `error.body`, `error.data`, `error.response.data` o `error.json`. Si es otra forma, se ajusta solo esa función.
4. Confirmar que `fetchRequest` envía `Content-Type: application/json` en POST y PATCH, y que respeta `headers` (el `DELETE` envía `If-Match`).
5. Va dentro del `ThemeProvider` del Turnero, así que toma sus colores.

## Pendiente con el backend

- Consultar varias fechas en una sola llamada (hoy el mes usa una consulta por día, de a 6 en paralelo).
- Alta de varias fechas en una sola operación, para no dejar cargas a medias.
- Confirmar si en un día con turnos se puede aumentar cupos o agregar una franja (hoy toda edición se bloquea).
