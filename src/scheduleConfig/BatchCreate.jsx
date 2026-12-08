import React, { useCallback, useState } from 'react';
import { Box, CircularProgress, LinearProgress, Typography } from '@material-ui/core';
import { formatDate } from './dates';
import { mapLimit, overlaps } from './ranges';
import { errorMessage } from './messages';

const GET_CONCURRENCY = 6;
const POST_CONCURRENCY = 4;

/**
 * Alta de muchas franjas. La API no tiene alta masiva: antes de crear se consulta cada fecha para
 * separar las franjas que chocarían con un horario activo, y se crean las demás de a una.
 * Fases: idle → checking → ready → running → done.
 */
export function useBatchCreate(api) {
  const [phase, setPhase] = useState('idle');
  const [plan, setPlan] = useState({ toCreate: [], skipped: [] });
  const [progress, setProgress] = useState(0);
  const [results, setResults] = useState([]);
  const [error, setError] = useState(null);

  const reset = useCallback(() => {
    setPhase('idle'); setPlan({ toCreate: [], skipped: [] }); setProgress(0); setResults([]); setError(null);
  }, []);

  const check = useCallback(async inputs => {
    setPhase('checking');
    setError(null);
    try {
      const keys = [...new Set(inputs.map(i => `${i.serviceId}|${i.date}`))];
      const pairs = await mapLimit(keys, GET_CONCURRENCY, async key => {
        const [serviceId, date] = key.split('|');
        return [key, (await api.listRanges(date, serviceId)).filter(r => r.active)];
      });
      const existing = Object.fromEntries(pairs);
      const toCreate = [];
      const skipped = [];
      for (const input of inputs) (existing[`${input.serviceId}|${input.date}`].some(r => overlaps(r, input)) ? skipped : toCreate).push(input);
      setPlan({ toCreate, skipped });
      setPhase('ready');
    } catch (e) {
      setError(e);
      setPhase('idle');
    }
  }, [api]);

  const run = useCallback(async () => {
    setPhase('running');
    let done = 0;
    const out = await mapLimit(plan.toCreate, POST_CONCURRENCY, async input => {
      try {
        await api.createRange(input);
        return { input, ok: true };
      } catch (e) {
        return { input, ok: false, error: e };
      } finally {
        done += 1;
        setProgress(Math.round((done / plan.toCreate.length) * 100));
      }
    });
    setResults(out);
    setPhase('done');
    return out;
  }, [api, plan]);

  return { phase, plan, progress, results, error, check, run, reset };
}

const item = input => `${formatDate(input.date).slice(0, 5)} ${input.startTime}–${input.endTime}`;

function ItemList({ items }) {
  return <Typography variant="body2" color="textSecondary">{items.map(item).join(' · ')}</Typography>;
}

/** Resumen de cada fase del lote. `description` es el texto propio de quien lo usa. */
export function BatchSummary({ batch, description }) {
  const { phase, plan, progress, results, error } = batch;

  if (error) return <Typography color="error" role="alert">{errorMessage(error)}</Typography>;
  if (phase === 'checking') {
    return <Box display="flex" alignItems="center" style={{ gap: 12 }} py={2}><CircularProgress size={22} /><Typography>Revisando qué días ya tienen horarios…</Typography></Box>;
  }
  if (phase === 'ready') {
    return (
      <Box>
        {description}
        <Typography style={{ marginTop: 12 }}>
          {plan.toCreate.length > 0 ? <>Se van a crear <strong>{plan.toCreate.length} {plan.toCreate.length === 1 ? 'franja' : 'franjas'}</strong>.</> : 'No hay franjas nuevas para crear.'}
        </Typography>
        {plan.skipped.length > 0 && (
          <Box mt={1}>
            <Typography variant="body2">{plan.skipped.length} se saltean porque ese día ya tiene un horario que se superpone:</Typography>
            <ItemList items={plan.skipped} />
          </Box>
        )}
      </Box>
    );
  }
  if (phase === 'running') {
    return <Box py={2}><Typography gutterBottom>Creando horarios… no cierres esta ventana.</Typography><LinearProgress variant="determinate" value={progress} /></Box>;
  }
  if (phase === 'done') {
    const failed = results.filter(r => !r.ok);
    const groups = failed.reduce((acc, { input, error: e }) => { const reason = errorMessage(e); (acc[reason] = acc[reason] || []).push(input); return acc; }, {});
    return (
      <Box>
        <Typography><strong>{results.length - failed.length}</strong> {results.length - failed.length === 1 ? 'franja creada' : 'franjas creadas'}{plan.skipped.length > 0 && `, ${plan.skipped.length} salteadas por superposición`}.</Typography>
        {Object.entries(groups).map(([reason, items]) => (
          <Box key={reason} mt={1}><Typography variant="body2" color="error">{reason}</Typography><ItemList items={items} /></Box>
        ))}
      </Box>
    );
  }
  return null;
}
