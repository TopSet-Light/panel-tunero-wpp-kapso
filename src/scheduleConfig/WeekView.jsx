import React from 'react';
import { Typography } from '@material-ui/core';
import { alpha, makeStyles } from '@material-ui/core/styles';
import { shortDay } from './dates';
import { fromMinutes, slotStarts, toMinutes } from './ranges';

const SCALE = { normal: 0.9, large: 1.1 }; // px por minuto: 54 o 66 px por hora
const SNAP = 30;

const useStyles = makeStyles(theme => ({
  grid: { display: 'grid', gridTemplateColumns: '44px repeat(7, minmax(0, 1fr))', columnGap: 8 },
  head: { textAlign: 'center', padding: '4px 0 10px', color: theme.palette.text.secondary, lineHeight: 1.2 },
  headDay: { fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: 0.5 },
  headNum: { fontSize: '1.5rem', color: theme.palette.text.primary },
  headNote: { fontSize: '0.7rem', color: theme.palette.text.disabled, display: 'block', minHeight: '1.2em' },
  today: { '& $headDay, & $headNum': { color: theme.palette.primary.main, fontWeight: 500 } },
  hours: { position: 'relative' },
  hour: { position: 'absolute', right: 6, transform: 'translateY(-50%)', fontSize: '0.8rem', color: theme.palette.text.secondary },
  col: {
    position: 'relative', borderRadius: theme.shape.borderRadius, background: theme.palette.background.paper,
    border: `1px solid ${theme.palette.divider}`, cursor: 'copy',
    '&:hover $hint': { opacity: 1 },
  },
  past: { background: theme.palette.action.hover, cursor: 'default' },
  loading: { background: theme.palette.action.hover, cursor: 'progress' },
  line: { position: 'absolute', left: 0, right: 0, borderTop: `1px dashed ${theme.palette.divider}` },
  hint: {
    position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.6,
    pointerEvents: 'none', fontSize: '0.85rem', color: theme.palette.text.secondary, textAlign: 'center', transition: 'opacity .15s',
  },
  block: {
    position: 'absolute', left: 3, right: 3, borderRadius: 6, padding: '4px 6px', overflow: 'hidden', textAlign: 'left',
    display: 'flex', flexDirection: 'column', justifyContent: 'flex-start', alignItems: 'flex-start',
    background: alpha(theme.palette.primary.main, 0.12), border: `1px solid ${alpha(theme.palette.primary.main, 0.45)}`,
    color: theme.palette.primary.dark, font: 'inherit', cursor: 'pointer',
    '&:hover, &:focus-visible': { background: alpha(theme.palette.primary.main, 0.2), outline: 'none' },
  },
  inactive: {
    left: '50%', background: theme.palette.background.paper, border: `1px dashed ${theme.palette.text.disabled}`, color: theme.palette.text.secondary,
  },
  blockPast: { cursor: 'default', opacity: 0.6 },
  time: { fontSize: '0.9rem', fontWeight: 500, lineHeight: 1.3, whiteSpace: 'nowrap' },
  meta: { fontSize: '0.8rem', lineHeight: 1.35, color: theme.palette.text.secondary },
}));

/** Rango horario visible: el de las franjas de la semana, como mínimo de 08 a 20. */
function hourBounds(ranges) {
  let start = 8 * 60;
  let end = 20 * 60;
  for (const r of ranges) {
    start = Math.min(start, Math.floor(toMinutes(r.startTime) / 60) * 60);
    end = Math.max(end, Math.ceil(toMinutes(r.endTime) / 60) * 60);
  }
  return [start, Math.min(end, 24 * 60)];
}

/**
 * Semana de un servicio. Tocar una franja la abre; tocar un hueco crea una franja desde esa hora.
 * byDate: { iso: ranges[] | null (cargando) }.
 */
export function WeekView({ dates, today, lastBotDay, byDate, large, onOpen, onCreateAt }) {
  const PX_PER_MIN = large ? SCALE.large : SCALE.normal;
  const classes = useStyles();
  const all = dates.flatMap(d => byDate[d] || []);
  const [from, to] = hourBounds(all);
  const height = (to - from) * PX_PER_MIN;
  const hours = [];
  for (let m = from; m <= to; m += 60) hours.push(m);

  const clickEmpty = (date, event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const minutes = from + Math.floor((event.clientY - rect.top) / PX_PER_MIN / SNAP) * SNAP;
    onCreateAt(date, fromMinutes(Math.min(Math.max(minutes, from), to - SNAP)));
  };

  return (
    <div>
      <div className={classes.grid}>
        <div />
        {dates.map(date => (
          <div key={date} className={`${classes.head} ${date === today ? classes.today : ''}`}>
            <span className={classes.headDay}>{date === today ? 'Hoy' : shortDay(date).split(' ')[0]}</span>
            <span className={classes.headNum} style={{ display: 'block' }}>{Number(date.slice(8, 10))}</span>
            <span className={classes.headNote}>{lastBotDay && date > lastBotDay ? 'Fuera del plazo del bot' : ''}</span>
          </div>
        ))}
      </div>
      <div className={classes.grid}>
        <div className={classes.hours} style={{ height }}>
          {hours.map(m => <span key={m} className={classes.hour} style={{ top: (m - from) * PX_PER_MIN }}>{fromMinutes(m).slice(0, 2)}</span>)}
        </div>
        {dates.map(date => {
          const ranges = byDate[date];
          const past = date < today;
          const loading = ranges === null || ranges === undefined;
          const active = (ranges || []).filter(r => r.active);
          return (
            <div
              key={date}
              className={`${classes.col} ${past ? classes.past : ''} ${loading ? classes.loading : ''}`}
              style={{ height }}
              onClick={past || loading ? undefined : event => clickEmpty(date, event)}
              title={past ? 'Día pasado' : undefined}
            >
              {hours.slice(1, -1).map(m => <div key={m} className={classes.line} style={{ top: (m - from) * PX_PER_MIN }} />)}
              {!loading && !past && active.length === 0 && <div className={classes.hint}>Sin horarios<br />Tocá para agregar</div>}
              {[...(ranges || [])].sort((a, b) => a.active - b.active).map(range => {
                const top = (toMinutes(range.startTime) - from) * PX_PER_MIN;
                const h = (toMinutes(range.endTime) - toMinutes(range.startTime)) * PX_PER_MIN;
                const slots = slotStarts(range).length;
                return (
                  <button
                    type="button" key={range.id}
                    className={`${classes.block} ${range.active ? '' : classes.inactive} ${past ? classes.blockPast : ''}`}
                    style={{ top: top + 1, height: Math.max(h - 2, 18) }}
                    onClick={event => { event.stopPropagation(); if (!past) onOpen(range); }}
                    aria-label={`${shortDay(date)}, ${range.startTime} a ${range.endTime}${range.active ? '' : ', inactiva'}`}
                  >
                    <div className={classes.time}>{range.startTime}–{range.endTime}</div>
                    {h > 40 && (
                      <div className={classes.meta}>
                        {range.active ? `${slots * range.capacity} turnos · ${range.capacity} x horario` : 'Inactiva'}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
      <Typography variant="caption" color="textSecondary" style={{ display: 'block', marginTop: 8 }}>
        Tocá una franja para editarla, o un espacio libre para agregar una desde esa hora.
      </Typography>
    </div>
  );
}
