import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Box, Button, Chip, Divider, IconButton, Paper, Snackbar, Typography, useMediaQuery } from '@material-ui/core';
import { useTheme } from '@material-ui/core/styles';
import ChevronLeftIcon from '@material-ui/icons/ChevronLeft';
import ChevronRightIcon from '@material-ui/icons/ChevronRight';
import EventNoteIcon from '@material-ui/icons/EventNote';
import FileCopyIcon from '@material-ui/icons/FileCopyOutlined';
import InfoIcon from '@material-ui/icons/InfoOutlined';
import { WeekView } from './WeekView';
import { MiniCalendar } from './MiniCalendar';
import { DayPanel } from './DayPanel';
import { RangeDialog } from './RangeDialog';
import { BulkLoadDialog } from './BulkLoadDialog';
import { CopyWeekDialog } from './CopyWeekDialog';
import { addDays, shortDay, startOfWeek, todayInClinic, weekDates, weekLabel } from './dates';
import { slotStarts } from './ranges';
import { errorMessage, needsReload } from './messages';

const EDITABLE = ['startTime', 'endTime', 'intervalMinutes', 'durationMinutes', 'capacity', 'active'];
const isSessionError = error => error?.code === 'STAFF_SESSION_REQUIRED';

function Metric({ label, value }) {
  return (
    <Box bgcolor="action.hover" borderRadius={8} px={2} py={1.5} flex={1}>
      <Typography variant="body2" color="textSecondary">{label}</Typography>
      <Typography variant="h5" component="p">{value}</Typography>
    </Box>
  );
}

/**
 * Pantalla de horarios y cupos: semana de un servicio, calendario chico para saltar de semana,
 * carga por período y copia de semana. `api` sale de createScheduleApi(fetchRequest).
 * `onSessionExpired`: acción del botón "Volver a ingresar" (por defecto recarga la página).
 * `botWindowDays`: días hacia adelante que el bot ofrece al paciente (T33: 14).
 */
export function ScheduleConfigPage({ api, onSessionExpired = () => window.location.reload(), botWindowDays = 14 }) {
  const theme = useTheme();
  const compact = useMediaQuery(theme.breakpoints.down('xs'));
  const wide = useMediaQuery(theme.breakpoints.up('lg'));
  const today = useMemo(() => todayInClinic(), []);
  const lastBotDay = addDays(today, botWindowDays - 1);
  const [services, setServices] = useState(null);
  const [serviceId, setServiceId] = useState('');
  const [weekStart, setWeekStart] = useState(startOfWeek(today));
  const [mobileDay, setMobileDay] = useState(today);
  const [byDate, setByDate] = useState({});
  const [pageError, setPageError] = useState(null);
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null); // { date, range?, start? }
  const [bulkOpen, setBulkOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  const token = useRef(0);
  const dates = useMemo(() => weekDates(weekStart), [weekStart]);

  const loadServices = useCallback(() => {
    api.listServices()
      .then(list => { setServices(list); setServiceId(prev => (list.some(s => s.id === prev) ? prev : list[0]?.id ?? '')); })
      .catch(setPageError);
  }, [api]);
  useEffect(loadServices, [loadServices]);

  const loadWeek = useCallback(async () => {
    if (!serviceId) return;
    const mine = ++token.current;
    setByDate(Object.fromEntries(dates.map(d => [d, null])));
    setPageError(null);
    try {
      await Promise.all(dates.map(async date => {
        const ranges = await api.listRanges(date, serviceId);
        if (mine === token.current) setByDate(prev => ({ ...prev, [date]: ranges }));
      }));
    } catch (error) {
      if (mine !== token.current) return;
      setPageError(error);
      if (error?.code === 'SERVICE_NOT_FOUND') loadServices();
    }
  }, [api, serviceId, dates, loadServices]);

  useEffect(() => { loadWeek(); }, [loadWeek]);
  useEffect(() => { setMobileDay(dates.includes(today) ? today : dates[0]); }, [dates, today]);

  const reloadDay = useCallback(async date => {
    const mine = token.current;
    const ranges = await api.listRanges(date, serviceId);
    if (mine === token.current) setByDate(prev => (date in prev ? { ...prev, [date]: ranges } : prev));
    return ranges;
  }, [api, serviceId]);

  // Solo cuenta lo que el bot todavía puede ofrecer: desde hoy.
  const metrics = useMemo(() => {
    const upcoming = dates.filter(d => d >= today);
    const active = upcoming.flatMap(d => (byDate[d] || []).filter(r => r.active));
    return {
      places: active.reduce((n, r) => n + slotStarts(r).length * r.capacity, 0),
      days: upcoming.filter(d => (byDate[d] || []).some(r => r.active)).length,
      upcoming: upcoming.length,
    };
  }, [byDate, dates, today]);

  const serviceName = services?.find(s => s.id === serviceId)?.name ?? '';
  const loadingWeek = dates.some(d => byDate[d] === null || byDate[d] === undefined);
  const hasActive = dates.some(d => (byDate[d] || []).some(r => r.active));

  const afterWrite = async (date, message) => {
    setEditing(null);
    setNotice(date === today ? `${message} El bot ya ofrece estos cambios.` : message);
    await reloadDay(date).catch(setPageError);
  };
  // Ante un conflicto de versión se recarga el día y el diálogo queda con la versión nueva,
  // así el próximo intento no vuelve a chocar.
  const guard = async (date, action) => {
    try {
      await action();
    } catch (error) {
      if (needsReload(error)) {
        const fresh = await reloadDay(date).catch(() => null);
        if (fresh) setEditing(prev => (prev?.range ? { ...prev, range: fresh.find(r => r.id === prev.range.id) } : prev));
      }
      throw error;
    }
  };

  const saveRange = values => {
    const { range, date } = editing;
    return guard(date, async () => {
      if (range) {
        const changes = Object.fromEntries(EDITABLE.filter(k => values[k] !== range[k]).map(k => [k, values[k]]));
        if (Object.keys(changes).length > 0) await api.updateRange(range.id, changes, range.version);
      } else {
        const { active, ...input } = values;
        await api.createRange({ serviceId, date, ...input });
      }
    }).then(() => afterWrite(date, range ? 'Franja actualizada.' : 'Franja agregada.'));
  };

  const deactivate = range => guard(range.date, () => api.deactivateRange(range.id, range.version))
    .then(() => afterWrite(range.date, 'Horario desactivado.'));
  const deactivateFromList = range => deactivate(range).catch(error => { setNotice(errorMessage(error)); return reloadDay(range.date).catch(() => {}); });

  const canAct = Boolean(services?.length);

  return (
    <Box px={{ xs: 2, md: 4 }} py={{ xs: 2, md: 3 }} maxWidth={1760} mx="auto">
      <Box mb={2}>
        <Typography variant={compact ? 'h5' : 'h4'} component="h1">Horarios y cupos</Typography>
        <Typography variant="body1" color="textSecondary">Lo que cargues acá es lo que el bot de WhatsApp ofrece a los pacientes.</Typography>
      </Box>

      {pageError && (
        <Paper variant="outlined" style={{ padding: 12, marginBottom: 16 }} role="alert">
          <Typography color="error">{errorMessage(pageError)}</Typography>
          {isSessionError(pageError)
            ? <Button size="small" color="primary" onClick={onSessionExpired}>Volver a ingresar</Button>
            : serviceId && <Button size="small" onClick={loadWeek}>Reintentar</Button>}
        </Paper>
      )}
      {services && services.length === 0 && <Typography color="textSecondary">No hay servicios activos en este consultorio.</Typography>}

      <Paper variant="outlined" style={{ padding: compact ? 12 : '12px 16px', marginBottom: 16 }}>
        <Box display="flex" alignItems="center" justifyContent="space-between" flexWrap="wrap" style={{ gap: 12 }}>
          <Box display="flex" flexWrap="wrap" style={{ gap: 8 }} role="radiogroup" aria-label="Servicio">
            {(services || []).map(s => (
              <Chip key={s.id} label={s.name} clickable role="radio" aria-checked={s.id === serviceId}
                color={s.id === serviceId ? 'primary' : 'default'} variant={s.id === serviceId ? 'default' : 'outlined'}
                onClick={() => setServiceId(s.id)} style={{ fontSize: '0.9rem', height: 36, paddingLeft: 4, paddingRight: 4 }} />
            ))}
          </Box>
          <Box display="flex" flexWrap="wrap" style={{ gap: 8 }}>
            <Button variant="outlined" startIcon={<FileCopyIcon />} onClick={() => setCopyOpen(true)} disabled={!canAct || loadingWeek || !hasActive}>
              Copiar semana
            </Button>
            <Button variant="contained" color="primary" startIcon={<EventNoteIcon />} onClick={() => setBulkOpen(true)} disabled={services !== null && !canAct}>
              Cargar horarios
            </Button>
          </Box>
        </Box>
      </Paper>

      {serviceId && (
        <Box display="flex" flexDirection={compact ? 'column-reverse' : 'row'} alignItems="flex-start" style={{ gap: 16 }}>
          <Paper variant="outlined" style={{ padding: 16, width: compact ? '100%' : wide ? 320 : 272, flexShrink: 0 }}>
            <MiniCalendar weekStart={weekStart} onPick={setWeekStart} />
            <Button size="small" fullWidth onClick={() => setWeekStart(startOfWeek(today))} disabled={weekStart === startOfWeek(today)} style={{ marginTop: 4 }}>
              Ir a esta semana
            </Button>
            <Divider style={{ margin: '16px 0' }} />
            <Box display="flex" flexDirection={compact ? 'row' : 'column'} style={{ gap: 12 }}>
              <Metric label="Turnos ofrecidos esta semana" value={loadingWeek ? '…' : metrics.upcoming === 0 ? '—' : metrics.places} />
              <Metric label="Días con atención" value={loadingWeek ? '…' : metrics.upcoming === 0 ? '—' : `${metrics.days} de ${metrics.upcoming}`} />
            </Box>
            <Box display="flex" mt={2} style={{ gap: 8 }} color="text.secondary">
              <InfoIcon fontSize="small" />
              <Typography variant="body2" color="textSecondary">
                El bot ofrece turnos de los próximos {botWindowDays} días. Lo que cargues más adelante aparece solo cuando entra en ese plazo.
              </Typography>
            </Box>
          </Paper>

          <Paper variant="outlined" style={{ padding: compact ? 12 : 20, flex: 1, minWidth: 0, width: compact ? '100%' : undefined }}>
            <Box display="flex" alignItems="center" mb={2}>
              <IconButton aria-label="Semana anterior" onClick={() => setWeekStart(addDays(weekStart, -7))}><ChevronLeftIcon /></IconButton>
              <Typography variant="h6" component="h2" style={{ margin: '0 8px' }}>{weekLabel(weekStart)}</Typography>
              <IconButton aria-label="Semana siguiente" onClick={() => setWeekStart(addDays(weekStart, 7))}><ChevronRightIcon /></IconButton>
              <Box flex={1} />
              {!compact && <Typography variant="body1" color="textSecondary">{serviceName}</Typography>}
            </Box>

            {compact ? (
              <>
                <Box display="flex" mb={1} style={{ gap: 6, overflowX: 'auto' }}>
                  {dates.map(d => (
                    <Chip key={d} size="small" label={d === today ? 'Hoy' : shortDay(d)} clickable
                      color={d === mobileDay ? 'primary' : 'default'} variant={d === mobileDay ? 'default' : 'outlined'} onClick={() => setMobileDay(d)} />
                  ))}
                </Box>
                <DayPanel date={mobileDay} today={today} serviceName={serviceName} ranges={byDate[mobileDay]} loading={!byDate[mobileDay]}
                  onAdd={() => setEditing({ date: mobileDay })} onEdit={range => setEditing({ date: mobileDay, range })} onDeactivate={deactivateFromList} />
              </>
            ) : (
              <WeekView dates={dates} today={today} lastBotDay={lastBotDay} byDate={byDate} large={wide}
                onOpen={range => setEditing({ date: range.date, range })}
                onCreateAt={(date, start) => setEditing({ date, start })} />
            )}
          </Paper>
        </Box>
      )}

      <RangeDialog open={Boolean(editing)} date={editing?.date} today={today} serviceName={serviceName}
        range={editing?.range} defaultStart={editing?.start}
        onSubmit={saveRange} onDeactivate={deactivate} onClose={() => setEditing(null)} />
      {services && (
        <BulkLoadDialog open={bulkOpen} api={api} services={services} defaultServiceId={serviceId} today={today}
          onClose={() => setBulkOpen(false)}
          onFinished={service => { if (service === serviceId) loadWeek(); else setServiceId(service); }} />
      )}
      <CopyWeekDialog open={copyOpen} api={api} weekStart={weekStart} byDate={byDate} serviceName={serviceName} today={today}
        onClose={() => setCopyOpen(false)} onFinished={() => {}} />
      <Snackbar open={Boolean(notice)} message={notice} autoHideDuration={5000} onClose={() => setNotice('')}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }} />
    </Box>
  );
}
