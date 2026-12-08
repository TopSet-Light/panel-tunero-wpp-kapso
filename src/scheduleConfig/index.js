// Punto de entrada del panel. En el Turnero:
//   import { fetchRequest } from '../redux/fetchUtil'
//   import { ScheduleConfigPage, createScheduleApi } from './scheduleConfig'
//   const scheduleApi = createScheduleApi(fetchRequest)
//   <Route path="/configuracion/horarios" render={() => <ScheduleConfigPage api={scheduleApi} />} />

export { ScheduleConfigPage } from './ScheduleConfigPage';
export { createScheduleApi, ScheduleError, toScheduleError } from './api';
