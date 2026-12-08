import React, { useState } from 'react';
import { Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Divider, IconButton, List, ListItem, ListItemSecondaryAction, ListItemText, Tooltip, Typography } from '@material-ui/core';
import AddIcon from '@material-ui/icons/Add';
import EditIcon from '@material-ui/icons/Edit';
import BlockIcon from '@material-ui/icons/Block';
import { longDate } from './dates';
import { slotStarts } from './ranges';

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Franjas de un día para un servicio, con agregar, editar y desactivar. */
export function DayPanel({ date, today, serviceName, ranges, loading, onAdd, onEdit, onDeactivate }) {
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const past = date < today;
  const sorted = [...(ranges || [])].sort((a, b) => (b.active - a.active) || a.startTime.localeCompare(b.startTime));
  const totalSlots = sorted.filter(r => r.active).reduce((sum, r) => sum + slotStarts(r).length, 0);
  const totalPlaces = sorted.filter(r => r.active).reduce((sum, r) => sum + slotStarts(r).length * r.capacity, 0);

  const confirmDeactivate = async () => {
    setBusy(true);
    await onDeactivate(confirming);
    setBusy(false);
    setConfirming(null);
  };

  return (
    <Box>
      <Box display="flex" alignItems="flex-start" justifyContent="space-between" mb={1}>
        <Box>
          <Typography variant="h6" component="h2">{longDate(date)}</Typography>
          <Typography variant="body2" color="textSecondary">
            {serviceName}{!loading && ranges && ` · ${plural(totalSlots, 'horario', 'horarios')} · ${plural(totalPlaces, 'turno', 'turnos')}`}
          </Typography>
        </Box>
        {!past && <Button color="primary" size="small" startIcon={<AddIcon />} onClick={onAdd} disabled={loading} style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>Agregar franja</Button>}
      </Box>
      <Divider />
      {loading && <Box py={4} textAlign="center"><CircularProgress size={28} /></Box>}
      {!loading && sorted.length === 0 && (
        <Box py={3}>
          <Typography color="textSecondary">
            {past ? 'Este día no tuvo horarios.' : 'Este día no tiene horarios. El bot no ofrecerá turnos de este servicio.'}
          </Typography>
        </Box>
      )}
      {!loading && sorted.length > 0 && (
        <List dense>
          {sorted.map(range => (
            <ListItem key={range.id} divider style={{ opacity: range.active ? 1 : 0.6, paddingRight: past ? 16 : 104 }}>
              <ListItemText
                primary={<>
                  {range.startTime} a {range.endTime}
                  {!range.active && <Chip label="Inactiva" size="small" style={{ marginLeft: 8 }} />}
                </>}
                secondary={`Cada ${range.intervalMinutes} min · sesión de ${range.durationMinutes} min · ${plural(range.capacity, 'paciente', 'pacientes')} por horario · ${plural(slotStarts(range).length, 'horario', 'horarios')}`}
              />
              {!past && (
                <ListItemSecondaryAction>
                  <Tooltip title={range.active ? 'Editar' : 'Editar o reactivar'}>
                    <IconButton edge="end" aria-label={`Editar ${range.startTime} a ${range.endTime}`} onClick={() => onEdit(range)}><EditIcon fontSize="small" /></IconButton>
                  </Tooltip>
                  {range.active && (
                    <Tooltip title="Desactivar horario">
                      <IconButton edge="end" aria-label={`Desactivar ${range.startTime} a ${range.endTime}`} onClick={() => setConfirming(range)} style={{ marginLeft: 4 }}><BlockIcon fontSize="small" /></IconButton>
                    </Tooltip>
                  )}
                </ListItemSecondaryAction>
              )}
            </ListItem>
          ))}
        </List>
      )}

      <Dialog open={Boolean(confirming)} onClose={busy ? undefined : () => setConfirming(null)} maxWidth="xs">
        <DialogTitle>Desactivar horario</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {confirming && `${serviceName}, ${longDate(date).toLowerCase()}, de ${confirming.startTime} a ${confirming.endTime}. El bot dejará de ofrecer estos horarios. Podés reactivarlo después.`}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(null)} disabled={busy}>Cancelar</Button>
          <Button onClick={confirmDeactivate} color="primary" variant="contained" disabled={busy}>{busy ? 'Desactivando…' : 'Desactivar'}</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
