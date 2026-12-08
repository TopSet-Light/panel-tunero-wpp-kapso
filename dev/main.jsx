// Arranque SOLO de desarrollo: monta el panel contra el backend simulado. No se copia al Turnero.
import React from 'react';
import ReactDOM from 'react-dom';
import { CssBaseline } from '@material-ui/core';
import { ThemeProvider, createTheme } from '@material-ui/core/styles';
import { ScheduleConfigPage, createScheduleApi } from '../src/scheduleConfig';
import { todayInClinic } from '../src/scheduleConfig/dates';
import { createMockBackend } from './mockBackend';

const backend = createMockBackend({ today: todayInClinic() });
const api = createScheduleApi(backend.fetchRequest);
window.__mockBackend = backend;

ReactDOM.render(
  <ThemeProvider theme={createTheme()}>
    <CssBaseline />
    <ScheduleConfigPage api={api} />
  </ThemeProvider>,
  document.getElementById('root'),
);
