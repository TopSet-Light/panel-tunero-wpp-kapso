import { describe, expect, it } from 'vitest';
import { expandTemplate, slotStarts, validateRange, validateTemplate } from '../src/scheduleConfig/ranges';
import { createMockBackend } from '../dev/mockBackend';
import { createScheduleApi } from '../src/scheduleConfig/api';

const base = { startTime: '15:00', endTime: '17:00', intervalMinutes: 15, durationMinutes: 30, capacity: 2 };

describe('rango', () => {
  it('genera inicios cada intervalo mientras la sesión entra completa', () => {
    expect(slotStarts(base)).toEqual(['15:00', '15:15', '15:30', '15:45', '16:00', '16:15', '16:30']);
  });
  it('admite cierre 24:00 pero no inicio 24:00', () => {
    expect(validateRange({ ...base, startTime: '23:00', endTime: '24:00' })).toEqual({});
    expect(validateRange({ ...base, startTime: '24:00', endTime: '24:00' }).startTime).toBeDefined();
  });
  it('rechaza sesión que no entra y cupos no enteros', () => {
    expect(validateRange({ ...base, endTime: '15:20' }).durationMinutes).toBeDefined();
    expect(validateRange({ ...base, capacity: 1.5 }).capacity).toBeDefined();
  });
});

describe('plantilla', () => {
  const t = { serviceId: 's', from: '2026-12-14', until: '2026-12-27', weekdays: [1, 3], skipDates: ['2026-12-16'],
    blocks: [{ startTime: '09:00', endTime: '12:00' }, { startTime: '12:00', endTime: '13:00' }], intervalMinutes: 30, durationMinutes: 30, capacity: 1 };
  it('crea un rango por fecha y franja, salteando fechas', () => {
    const out = expandTemplate(t);
    expect(out.map(r => r.date)).toEqual(['2026-12-14', '2026-12-14', '2026-12-21', '2026-12-21', '2026-12-23', '2026-12-23']);
    expect(Object.keys(out[0]).sort()).toEqual(['capacity', 'date', 'durationMinutes', 'endTime', 'intervalMinutes', 'serviceId', 'startTime']);
  });
  it('valida franjas superpuestas y fechas pasadas', () => {
    expect(validateTemplate(t, '2026-12-08')).toEqual({});
    expect(validateTemplate({ ...t, blocks: [...t.blocks, { startTime: '11:00', endTime: '12:30' }] }, '2026-12-08').blockItems).toBeDefined();
    expect(validateTemplate(t, '2026-12-15').from).toBeDefined();
  });
});

describe('backend simulado según contrato', () => {
  const setup = () => { const b = createMockBackend({ today: '2026-12-14', latencyMs: 0 }); return { b, api: createScheduleApi(b.fetchRequest) }; };

  it('comparte la versión por servicio y fecha', async () => {
    const { api } = setup();
    const a = await api.createRange({ serviceId: 'svc-mep', date: '2026-12-20', ...base });
    await api.createRange({ serviceId: 'svc-mep', date: '2026-12-20', ...base, startTime: '17:00', endTime: '18:00' });
    await expect(api.updateRange(a.id, { capacity: 3 }, a.version)).rejects.toMatchObject({ code: 'SCHEDULE_VERSION_CONFLICT', status: 409 });
    const [fresh] = await api.listRanges('2026-12-20', 'svc-mep');
    expect((await api.updateRange(fresh.id, { capacity: 3 }, fresh.version)).capacity).toBe(3);
  });
  it('rechaza superposición y bloquea días con turnos', async () => {
    const { api } = setup();
    await expect(api.createRange({ serviceId: 'svc-kinesiologia', date: '2026-12-14', ...base, startTime: '10:00', endTime: '11:00' }))
      .rejects.toMatchObject({ code: 'SCHEDULE_RANGE_OVERLAP' });
    const [r] = await api.listRanges('2026-12-14', 'svc-kinesiologia');
    await expect(api.deactivateRange(r.id, r.version)).rejects.toMatchObject({ code: 'SCHEDULE_HAS_BOOKINGS' });
  });
});

import { normalizeTime } from '../src/scheduleConfig/TimeField';
import { buildCopies } from '../src/scheduleConfig/CopyWeekDialog';
import { startOfWeek, weekLabel } from '../src/scheduleConfig/dates';

describe('semana y hora', () => {
  it('normaliza horas escritas a mano', () => {
    expect(['9', '930', '9:5', '18:30', '24:00'].map(normalizeTime)).toEqual(['09:00', '09:30', '09:05', '18:30', '24:00']);
  });
  it('calcula el lunes y el rótulo de la semana', () => {
    expect(startOfWeek('2026-12-13')).toBe('2026-12-07');
    expect(weekLabel('2026-12-28')).toBe('28 de diciembre al 3 de enero');
  });
  it('copia las franjas activas al mismo día de las semanas siguientes', () => {
    const r = { id: 'x', serviceId: 's', date: '2026-12-14', startTime: '09:00', endTime: '12:00', intervalMinutes: 30, durationMinutes: 30, capacity: 2, active: true, version: 4, timezone: 'tz' };
    const copies = buildCopies('2026-12-14', { '2026-12-14': [r, { ...r, id: 'y', active: false }] }, '2026-12-31', '2026-12-08');
    expect(copies.map(c => c.date)).toEqual(['2026-12-21', '2026-12-28']);
    expect(Object.keys(copies[0]).sort()).toEqual(['capacity', 'date', 'durationMinutes', 'endTime', 'intervalMinutes', 'serviceId', 'startTime']);
  });
});
