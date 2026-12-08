import React, { useEffect, useMemo, useState } from 'react';
import DayPicker from 'react-day-picker';
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, MenuItem, Step, StepLabel, Stepper, TextField, Typography } from '@material-ui/core';
import AddIcon from '@material-ui/icons/Add';
import DeleteIcon from '@material-ui/icons/DeleteOutline';
import { addDays, formatDate, isoToLocalDate, localDateToIso, MONTHS, WEEKDAYS_LONG, WEEKDAYS_SHORT } from './dates';
import { expandTemplate, slotStarts, templateDates, validateTemplate } from './ranges';
import { BatchSummary, useBatchCreate } from './BatchCreate';
import { ConfirmDialog } from './ConfirmDialog';
import { normalizeTime, TimeField } from './TimeField';

const STEPS = ['Período', 'Horario', 'Revisar'];
const STEP_FIELDS = [['serviceId', 'from', 'until', 'weekdays'], ['blocks', 'blockItems', 'intervalMinutes', 'durationMinutes', 'capacity']];
const WEEKDAY_CHIPS = [[1, 'Lun'], [2, 'Mar'], [3, 'Mié'], [4, 'Jue'], [5, 'Vie'], [6, 'Sáb'], [0, 'Dom']];
const toInt = value => (/^\d+$/.test(String(value).trim()) ? Number(value) : NaN);

const initialForm = (today, serviceId) => ({
  serviceId: serviceId || '', from: today, until: addDays(today, 27), weekdays: [1, 2, 3, 4, 5], skipDates: [],
  blocks: [{ startTime: '09:00', endTime: '12:00' }], intervalMinutes: '30', durationMinutes: '30', capacity: '1',
});
const toTemplate = form => ({
  ...form,
  blocks: form.blocks.map(b => ({ startTime: normalizeTime(b.startTime), endTime: normalizeTime(b.endTime) })),
  intervalMinutes: toInt(form.intervalMinutes), durationMinutes: toInt(form.durationMinutes), capacity: toInt(form.capacity),
});

/** Carga de horarios para un período, en tres pasos. Crea un rango por fecha y franja. */
export function BulkLoadDialog({ open, api, services, defaultServiceId, today, onClose, onFinished }) {
  const [form, setForm] = useState(() => initialForm(today, defaultServiceId));
  const [errors, setErrors] = useState({});
  const [step, setStep] = useState(0);
  const [dirty, setDirty] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);
  const batch = useBatchCreate(api);
  const { reset } = batch;

  useEffect(() => {
    if (!open) return;
    setForm(initialForm(today, defaultServiceId));
    setErrors({}); setStep(0); setDirty(false); setAskDiscard(false); reset();
  }, [open, today, defaultServiceId, reset]);

  const template = useMemo(() => toTemplate(form), [form]);
  const dates = useMemo(() => {
    const e = validateTemplate(template, today);
    return e.from || e.until ? [] : templateDates({ ...template, skipDates: [] });
  }, [template, today]);
  const inPeriod = new Set(dates);
  const serviceName = services.find(s => s.id === form.serviceId)?.name ?? '';

  const update = (field, value) => { setForm(prev => ({ ...prev, [field]: value })); setErrors({}); setDirty(true); };
  const toggleWeekday = wd => update('weekdays', form.weekdays.includes(wd) ? form.weekdays.filter(d => d !== wd) : [...form.weekdays, wd]);
  const setBlock = (i, field, value) => update('blocks', form.blocks.map((b, j) => (j === i ? { ...b, [field]: value } : b)));
  const toggleSkip = iso => update('skipDates', form.skipDates.includes(iso) ? form.skipDates.filter(d => d !== iso) : [...form.skipDates, iso]);

  const next = () => {
    const all = validateTemplate(template, today);
    const fields = step === 0 ? STEP_FIELDS[0] : [...STEP_FIELDS[0], ...STEP_FIELDS[1]];
    const found = Object.fromEntries(Object.entries(all).filter(([k]) => fields.includes(k)));
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (step === 1) batch.check(expandTemplate(template));
    setStep(step + 1);
  };
  const back = () => { if (step === 2) reset(); setStep(step - 1); };
  const create = async () => { await batch.run(); onFinished(form.serviceId); };
  const requestClose = () => {
    if (batch.phase === 'running') return;
    if (dirty && batch.phase !== 'done') setAskDiscard(true); else onClose();
  };

  const perDay = template.blocks.reduce((n, b) => n + slotStarts({ ...b, intervalMinutes: template.intervalMinutes, durationMinutes: template.durationMinutes }).length, 0);
  const days = dates.filter(d => !form.skipDates.includes(d)).length;

  return (
    <Dialog open={open} onClose={requestClose} maxWidth="md" fullWidth>
      <DialogTitle>Cargar horarios</DialogTitle>
      <Stepper activeStep={step} style={{ paddingTop: 0, paddingBottom: 12 }}>
        {STEPS.map(label => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}
      </Stepper>
      <DialogContent dividers>
        {step === 0 && (
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField select fullWidth variant="outlined" size="small" label="Servicio" value={form.serviceId}
                onChange={e => update('serviceId', e.target.value)} error={Boolean(errors.serviceId)} helperText={errors.serviceId || ' '}>
                {services.map(s => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField fullWidth variant="outlined" size="small" type="date" label="Desde el" InputLabelProps={{ shrink: true }}
                value={form.from} onChange={e => update('from', e.target.value)} error={Boolean(errors.from)} helperText={errors.from || ' '} />
            </Grid>
            <Grid item xs={6} sm={3}>
              <TextField fullWidth variant="outlined" size="small" type="date" label="Hasta el" InputLabelProps={{ shrink: true }}
                value={form.until} onChange={e => update('until', e.target.value)} error={Boolean(errors.until)} helperText={errors.until || ' '} />
            </Grid>
            <Grid item xs={12}>
              <Typography variant="subtitle2" gutterBottom>Días que se atiende</Typography>
              <Box display="flex" flexWrap="wrap" style={{ gap: 8 }}>
                {WEEKDAY_CHIPS.map(([wd, label]) => (
                  <Chip key={wd} label={label} clickable color={form.weekdays.includes(wd) ? 'primary' : 'default'}
                    variant={form.weekdays.includes(wd) ? 'default' : 'outlined'} onClick={() => toggleWeekday(wd)} aria-pressed={form.weekdays.includes(wd)} />
                ))}
              </Box>
              {errors.weekdays && <Typography variant="caption" color="error">{errors.weekdays}</Typography>}
            </Grid>
            {dates.length > 0 && (
              <Grid item xs={12}>
                <Typography variant="subtitle2">Feriados o días sin atención</Typography>
                <Typography variant="body2" color="textSecondary">
                  Tocá los días que querés saltear. Quedan {days} {days === 1 ? 'día' : 'días'} de atención{form.skipDates.length > 0 && ` (${form.skipDates.length} salteados)`}.
                </Typography>
                <DayPicker
                  locale="es" months={MONTHS} weekdaysLong={WEEKDAYS_LONG} weekdaysShort={WEEKDAYS_SHORT} firstDayOfWeek={1}
                  numberOfMonths={2} month={isoToLocalDate(form.from)} fromMonth={isoToLocalDate(form.from)} toMonth={isoToLocalDate(form.until)}
                  disabledDays={date => !inPeriod.has(localDateToIso(date))}
                  selectedDays={form.skipDates.map(isoToLocalDate)}
                  modifiers={{ working: date => inPeriod.has(localDateToIso(date)) && !form.skipDates.includes(localDateToIso(date)) }}
                  modifiersStyles={{ working: { fontWeight: 600 }, selected: { backgroundColor: '#e57373', color: '#fff', textDecoration: 'line-through' } }}
                  onDayClick={(date, mods) => { if (!mods.disabled && !mods.outside) toggleSkip(localDateToIso(date)); }}
                />
              </Grid>
            )}
          </Grid>
        )}

        {step === 1 && (
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Typography variant="subtitle2" gutterBottom>Franjas de cada día</Typography>
              {form.blocks.map((block, i) => (
                <Box key={i} display="flex" alignItems="flex-start" style={{ gap: 12 }} mb={1}>
                  <TimeField label="Desde" value={block.startTime} onChange={v => setBlock(i, 'startTime', v)} style={{ width: 110 }} />
                  <TimeField label="Hasta (cierre)" value={block.endTime} onChange={v => setBlock(i, 'endTime', v)} style={{ width: 130 }}
                    error={Boolean(errors.blockItems?.[i])} helperText={errors.blockItems?.[i]} />
                  {form.blocks.length > 1 && (
                    <IconButton aria-label="Quitar franja" onClick={() => update('blocks', form.blocks.filter((_, j) => j !== i))}><DeleteIcon /></IconButton>
                  )}
                </Box>
              ))}
              <Button size="small" startIcon={<AddIcon />} onClick={() => update('blocks', [...form.blocks, { startTime: '15:00', endTime: '18:00' }])}>Agregar franja</Button>
              {errors.blocks && <Typography variant="caption" color="error" display="block">{errors.blocks}</Typography>}
            </Grid>
            {[['intervalMinutes', 'Un turno cada (min)'], ['durationMinutes', 'Duración de la sesión (min)'], ['capacity', 'Pacientes por horario']].map(([name, label]) => (
              <Grid item xs={12} sm={4} key={name}>
                <TextField fullWidth variant="outlined" size="small" label={label} value={form[name]} InputLabelProps={{ shrink: true }}
                  onChange={e => update(name, e.target.value)} error={Boolean(errors[name])} helperText={errors[name] || ' '} inputProps={{ inputMode: 'numeric' }} />
              </Grid>
            ))}
            {perDay > 0 && Number.isInteger(template.capacity) && template.capacity > 0 && (
              <Grid item xs={12}>
                <Typography variant="body2" color="textSecondary">
                  Cada día: {perDay} horarios de {template.capacity} {template.capacity === 1 ? 'paciente' : 'pacientes'} = {perDay * template.capacity} turnos.
                </Typography>
              </Grid>
            )}
          </Grid>
        )}

        {step === 2 && (
          <BatchSummary batch={batch} description={(
            <>
              <Typography>
                <strong>{serviceName}</strong>, del {formatDate(form.from)} al {formatDate(form.until)}, {days} {days === 1 ? 'día' : 'días'}:{' '}
                {[...template.blocks].sort((a, b) => a.startTime.localeCompare(b.startTime)).map(b => `${b.startTime} a ${b.endTime}`).join(' y ')}.
              </Typography>
              {form.from === today && <Typography variant="body2" style={{ marginTop: 8 }}>Incluye hoy: el bot ofrece esos horarios apenas se creen.</Typography>}
            </>
          )} />
        )}
      </DialogContent>
      <DialogActions>
        {batch.phase === 'done' ? (
          <Button color="primary" variant="contained" onClick={onClose}>Listo</Button>
        ) : (
          <>
            <Box flex={1}>{step > 0 && batch.phase !== 'running' && batch.phase !== 'checking' && <Button onClick={back}>Volver</Button>}</Box>
            <Button onClick={requestClose} disabled={batch.phase === 'running'}>Cancelar</Button>
            {step < 2 && <Button color="primary" variant="contained" onClick={next}>Siguiente</Button>}
            {step === 2 && batch.phase === 'ready' && (
              <Button color="primary" variant="contained" onClick={create} disabled={batch.plan.toCreate.length === 0}>
                Crear {batch.plan.toCreate.length} {batch.plan.toCreate.length === 1 ? 'franja' : 'franjas'}
              </Button>
            )}
            {step === 2 && batch.error && <Button color="primary" variant="contained" onClick={() => batch.check(expandTemplate(template))}>Reintentar</Button>}
          </>
        )}
      </DialogActions>
      <ConfirmDialog open={askDiscard} title="¿Descartar la carga?" text="Se pierde lo que completaste en este formulario."
        confirmLabel="Descartar" cancelLabel="Seguir editando" onConfirm={() => { setAskDiscard(false); onClose(); }} onCancel={() => setAskDiscard(false)} />
    </Dialog>
  );
}
