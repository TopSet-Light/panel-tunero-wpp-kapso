import React from 'react';
import { TextField } from '@material-ui/core';

/** Normaliza lo escrito a HH:MM: "9" → "09:00", "930" → "09:30", "9:5" → "09:05". */
export function normalizeTime(raw) {
  const value = String(raw || '').trim();
  if (value === '') return '';
  let h; let m;
  if (value.includes(':')) [h, m = '0'] = value.split(':');
  else if (value.length <= 2) [h, m] = [value, '0'];
  else [h, m] = [value.slice(0, value.length - 2), value.slice(-2)];
  if (!/^\d{1,2}$/.test(h) || !/^\d{1,2}$/.test(m)) return value;
  return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
}

/** Hora en formato 24 h, igual en cualquier computadora (el selector nativo puede mostrar AM/PM). */
export function TimeField({ value, onChange, ...props }) {
  return (
    <TextField
      variant="outlined" size="small" placeholder="09:00" InputLabelProps={{ shrink: true }}
      value={value}
      onChange={event => onChange(event.target.value.replace(/[^\d:]/g, '').slice(0, 5))}
      onBlur={() => onChange(normalizeTime(value))}
      inputProps={{ inputMode: 'numeric', maxLength: 5 }}
      {...props}
    />
  );
}
