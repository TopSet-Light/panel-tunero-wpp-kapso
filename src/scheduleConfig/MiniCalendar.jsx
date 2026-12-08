import React, { useEffect, useState } from 'react';
import DayPicker from 'react-day-picker';
import 'react-day-picker/lib/style.css';
import { makeStyles } from '@material-ui/core/styles';
import { addDays, isoToLocalDate, localDateToIso, MONTHS, startOfWeek, WEEKDAYS_LONG, WEEKDAYS_SHORT } from './dates';

const useStyles = makeStyles(theme => ({
  root: {
    '& .DayPicker': { fontSize: '0.95rem', width: '100%' },
    '& .DayPicker-Month table, & .DayPicker-Month': { tableLayout: 'fixed' },
    '& .DayPicker-wrapper': { outline: 'none', paddingBottom: 0 },
    '& .DayPicker-Month': { margin: 0, width: '100%' },
    '& .DayPicker-Caption': { marginBottom: 4 },
    '& .DayPicker-Caption > div': { fontSize: '0.95rem', fontWeight: 500 },
    '& .DayPicker-NavBar': { position: 'relative' },
    '& .DayPicker-NavButton': { top: '-0.1em', right: 0 },
    '& .DayPicker-Day': { padding: '0.45em 0', borderRadius: 0 },
    '& .DayPicker-Day--selected:not(.DayPicker-Day--outside)': {
      backgroundColor: `${theme.palette.primary.light} !important`, color: theme.palette.primary.contrastText,
    },
    '& .DayPicker-Day--weekStart': { borderTopLeftRadius: 999, borderBottomLeftRadius: 999 },
    '& .DayPicker-Day--weekEnd': { borderTopRightRadius: 999, borderBottomRightRadius: 999 },
    '& .DayPicker-Day--today': { color: theme.palette.primary.main },
    '& .DayPicker-Day--selected.DayPicker-Day--today': { color: theme.palette.primary.contrastText, fontWeight: 700 },
  },
}));

/** Calendario chico para saltar de semana: tocar cualquier día lleva a su semana. */
export function MiniCalendar({ weekStart, onPick }) {
  const classes = useStyles();
  const [month, setMonth] = useState(weekStart.slice(0, 7));
  useEffect(() => { setMonth(weekStart.slice(0, 7)); }, [weekStart]);
  const weekEnd = addDays(weekStart, 6);

  return (
    <div className={classes.root}>
      <DayPicker
        month={isoToLocalDate(`${month}-01`)}
        onMonthChange={date => setMonth(localDateToIso(date).slice(0, 7))}
        locale="es" months={MONTHS} weekdaysLong={WEEKDAYS_LONG} weekdaysShort={WEEKDAYS_SHORT} firstDayOfWeek={1}
        showOutsideDays
        selectedDays={{ from: isoToLocalDate(weekStart), to: isoToLocalDate(weekEnd) }}
        modifiers={{ weekStart: isoToLocalDate(weekStart), weekEnd: isoToLocalDate(weekEnd) }}
        onDayClick={date => onPick(startOfWeek(localDateToIso(date)))}
        labels={{ previousMonth: 'Mes anterior', nextMonth: 'Mes siguiente' }}
      />
    </div>
  );
}
