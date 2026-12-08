import React, { useEffect, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, Switch, TextField, Typography } from '@material-ui/core';
import { fromMinutes, slotStarts, toMinutes, validateRange } from './ranges';
import { errorMessage } from './messages';
import { longDate } from './dates';
import { normalizeTime, TimeField } from './TimeField';

const toInt = value => (/^\d+$/.test(String(value).trim()) ? Number(value) : NaN);
const parse = form => ({
  startTime: normalizeTime(form.startTime), endTime: normalizeTime(form.endTime),
  intervalMinutes: toInt(form.intervalMinutes), durationMinutes: toInt(form.durationMinutes), capacity: toInt(form.capacity),
  active: form.active,
});
const newForm = start => {
  const s = /^\d{2}:\d{2}$/.test(start || '') ? start : '09:00';
  return { startTime: s, endTime: fromMinutes(Math.min(toMinutes(s) + 180, 24 * 60)), intervalMinutes: '30', durationMinutes: '30', capacity: '1', active: true };
};

export function previewText(range) {
  const slots = slotStarts(range);
  if (slots.length === 0) return 'No genera horarios.';
  const shown = slots.length > 8 ? `${slots.slice(0, 8).join(', ')}…` : slots.join(', ');
  return `${slots.length} ${slots.length === 1 ? 'horario' : 'horarios'} de ${range.capacity} ${range.capacity === 1 ? 'paciente' : 'pacientes'}: ${shown}`;
}

/**
 * Alta o edición de una franja. `range` presente = edición. onSubmit y onDeactivate devuelven promesas;
 * si rechazan con un ScheduleError se muestra su mensaje dentro del diálogo.
 */
export function RangeDialog({ open, date, today, serviceName, range, defaultStart, onSubmit, onDeactivate, onClose }) {
  const [form, setForm] = useState(newForm());
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(range ? {
      startTime: range.startTime, endTime: range.endTime, intervalMinutes: String(range.intervalMinutes),
      durationMinutes: String(range.durationMinutes), capacity: String(range.capacity), active: range.active,
    } : newForm(defaultStart));
    setErrors({});
    setServerError('');
    setSaving(false);
    setConfirming(false);
  }, [open, range, defaultStart]);

  const values = parse(form);
  const localErrors = validateRange(values);
  const set = field => value => {
    setForm(prev => ({ ...prev, [field]: value }));
    setErrors(prev => ({ ...prev, [field]: undefined }));
  };

  const attempt = async action => {
    setSaving(true);
    setServerError('');
    try {
      await action();
    } catch (error) {
      setServerError(errorMessage(error));
      setSaving(false);
      setConfirming(false);
    }
  };
  const submit = event => {
    event.preventDefault();
    if (Object.keys(localErrors).length > 0) { setErrors(localErrors); return; }
    attempt(() => onSubmit(values));
  };

  const number = (name, label) => (
    <TextField fullWidth variant="outlined" size="small" label={label} value={form[name]} InputLabelProps={{ shrink: true }}
      onChange={e => set(name)(e.target.value)} inputProps={{ inputMode: 'numeric' }}
      error={Boolean(errors[name])} helperText={errors[name] || ' '} />
  );
  const goesLiveNow = date === today && values.active;

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="xs" fullWidth>
      <form onSubmit={submit} noValidate>
        <DialogTitle>{range ? 'Editar franja' : 'Agregar franja'}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="textSecondary" gutterBottom>{serviceName} · {date && longDate(date)}</Typography>
          {confirming ? (
            <Typography>
              ¿Desactivar la franja de {range.startTime} a {range.endTime}? El bot deja de ofrecer estos horarios. Podés reactivarla después.
            </Typography>
          ) : (
            <>
              <Grid container spacing={2}>
                <Grid item xs={6}><TimeField fullWidth label="Desde" value={form.startTime} onChange={set('startTime')} error={Boolean(errors.startTime)} helperText={errors.startTime || ' '} /></Grid>
                <Grid item xs={6}><TimeField fullWidth label="Hasta (cierre)" value={form.endTime} onChange={set('endTime')} error={Boolean(errors.endTime)} helperText={errors.endTime || ' '} /></Grid>
                <Grid item xs={6}>{number('intervalMinutes', 'Un turno cada (min)')}</Grid>
                <Grid item xs={6}>{number('durationMinutes', 'Duración (min)')}</Grid>
                <Grid item xs={6}>{number('capacity', 'Pacientes por horario')}</Grid>
                {range && (
                  <Grid item xs={6}>
                    <FormControlLabel control={<Switch checked={form.active} onChange={e => set('active')(e.target.checked)} color="primary" />} label={form.active ? 'Activa' : 'Inactiva'} />
                  </Grid>
                )}
              </Grid>
              <Typography variant="body2" color="textSecondary">
                {Object.keys(localErrors).length === 0 ? previewText(values) : 'Completá los datos para ver los horarios.'}
              </Typography>
              {goesLiveNow && <Typography variant="body2" style={{ marginTop: 8 }}>Es hoy: el bot empieza a ofrecer estos horarios apenas guardes.</Typography>}
            </>
          )}
          {serverError && <Typography variant="body2" color="error" role="alert" style={{ marginTop: 12 }}>{serverError}</Typography>}
        </DialogContent>
        <DialogActions>
          {confirming ? (
            <>
              <Button onClick={() => setConfirming(false)} disabled={saving}>Volver</Button>
              <Button color="primary" variant="contained" disabled={saving} onClick={() => attempt(() => onDeactivate(range))}>
                {saving ? 'Desactivando…' : 'Desactivar'}
              </Button>
            </>
          ) : (
            <>
              {range?.active && <Box flex={1}><Button onClick={() => setConfirming(true)} disabled={saving}>Desactivar horario</Button></Box>}
              <Button onClick={onClose} disabled={saving}>Cancelar</Button>
              <Button type="submit" color="primary" variant="contained" disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
            </>
          )}
        </DialogActions>
      </form>
    </Dialog>
  );
}
