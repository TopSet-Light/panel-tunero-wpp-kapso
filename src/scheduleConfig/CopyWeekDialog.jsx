import React, { useEffect, useMemo, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@material-ui/core';
import { addDays, daysBetween, formatDate, weekLabel } from './dates';
import { BatchSummary, useBatchCreate } from './BatchCreate';
import { MAX_PERIOD_DAYS } from './ranges';

const FIELDS = ['startTime', 'endTime', 'intervalMinutes', 'durationMinutes', 'capacity'];

/** Franjas activas de la semana visible, repetidas en las semanas siguientes hasta la fecha elegida. */
export function buildCopies(weekStart, byDate, until, today) {
  const out = [];
  for (let k = 1; addDays(weekStart, 7 * k) <= until; k++) {
    for (let i = 0; i < 7; i++) {
      const source = addDays(weekStart, i);
      const target = addDays(source, 7 * k);
      if (target > until || target < today) continue;
      for (const r of (byDate[source] || []).filter(x => x.active)) {
        out.push({ serviceId: r.serviceId, date: target, ...Object.fromEntries(FIELDS.map(f => [f, r[f]])) });
      }
    }
  }
  return out;
}

export function CopyWeekDialog({ open, api, weekStart, byDate, serviceName, today, onClose, onFinished }) {
  const [until, setUntil] = useState('');
  const [error, setError] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const batch = useBatchCreate(api);
  const { reset } = batch;

  useEffect(() => {
    if (!open) return;
    setUntil(addDays(weekStart, 27)); setError(''); setReviewing(false); reset();
  }, [open, weekStart, reset]);

  const sourceCount = useMemo(() => Object.values(byDate).flat().filter(r => r && r.active).length, [byDate]);
  const copies = useMemo(() => (until ? buildCopies(weekStart, byDate, until, today) : []), [weekStart, byDate, until, today]);

  const review = () => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < addDays(weekStart, 7)) { setError('Elegí una fecha a partir de la semana siguiente.'); return; }
    if (daysBetween(weekStart, until) > MAX_PERIOD_DAYS) { setError(`Copiá como máximo ${MAX_PERIOD_DAYS} días por vez.`); return; }
    if (copies.length === 0) { setError('No hay días para copiar en ese período.'); return; }
    setReviewing(true);
    batch.check(copies);
  };
  const create = async () => { await batch.run(); onFinished(); };
  const busy = batch.phase === 'running' || batch.phase === 'checking';

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Copiar esta semana</DialogTitle>
      <DialogContent dividers>
        {sourceCount === 0 ? (
          <Typography>Esta semana no tiene franjas activas para copiar.</Typography>
        ) : !reviewing ? (
          <Box>
            <Typography gutterBottom>
              Se repiten las {sourceCount} franjas de {serviceName} de la semana del {weekLabel(weekStart)}, cada una en el mismo día de la semana.
            </Typography>
            <TextField variant="outlined" size="small" type="date" label="Copiar hasta el" InputLabelProps={{ shrink: true }} style={{ marginTop: 8 }}
              value={until} onChange={e => { setUntil(e.target.value); setError(''); }} error={Boolean(error)} helperText={error || ' '} />
          </Box>
        ) : (
          <BatchSummary batch={batch} description={<Typography>Copia de la semana del {weekLabel(weekStart)} hasta el {formatDate(until)}.</Typography>} />
        )}
      </DialogContent>
      <DialogActions>
        {batch.phase === 'done' ? (
          <Button color="primary" variant="contained" onClick={onClose}>Listo</Button>
        ) : (
          <>
            {reviewing && !busy && <Box flex={1}><Button onClick={() => { setReviewing(false); reset(); }}>Volver</Button></Box>}
            <Button onClick={onClose} disabled={busy}>Cancelar</Button>
            {!reviewing && sourceCount > 0 && <Button color="primary" variant="contained" onClick={review}>Revisar</Button>}
            {reviewing && batch.phase === 'ready' && (
              <Button color="primary" variant="contained" onClick={create} disabled={batch.plan.toCreate.length === 0}>
                Crear {batch.plan.toCreate.length} {batch.plan.toCreate.length === 1 ? 'franja' : 'franjas'}
              </Button>
            )}
            {reviewing && batch.error && <Button color="primary" variant="contained" onClick={() => batch.check(copies)}>Reintentar</Button>}
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
