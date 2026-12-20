import type { MassSchedule } from '../payload-types'

/**
 * The Mass times of version 3 of the chapel schedule, Sunday 20 to Sunday 27
 * December 2026: one row per Mass, in date order. The weekday alone would read
 * the same for Sunday 20 and Sunday 27, so every row carries its date at the
 * start of the description ("20 Dec"). Confessions, the Rosary and the feast go
 * in the note.
 */
export const CHRISTMAS_WEEK_MASS_TIMES: NonNullable<MassSchedule['masses']> = [
  {
    day: 'Sunday',
    time: '9:00',
    description: '20 Dec: Sung Mass',
    note: '4th Sunday of Advent · Confessions 8:00-8:45 · Rosary 8:20',
    highlight: true,
  },
  { day: 'Monday', time: '8:00', description: '21 Dec: Low Mass', note: 'St Thomas, Apostle, Martyr' },
  { day: 'Tuesday', time: '8:00', description: '22 Dec: Low Mass' },
  {
    day: 'Wednesday',
    time: '8:00',
    description: '23 Dec: Low Mass',
    note: 'Rosary in the Chapel 10:30 (all welcome) · Decorating the Chapel in the afternoon',
  },
  { day: 'Thursday', time: '8:00', description: '24 Dec: Low Mass', note: 'Vigil of the Nativity of Our Lord' },
  {
    day: 'Thursday',
    time: '00:00',
    description: '24 Dec: 1st Mass at Midnight',
    note: 'Rosary and Confessions 22:30-23:00 · Christmas Carols and Confessions until 23:45',
    highlight: true,
  },
  { day: 'Friday', time: '7:30', description: '25 Dec: 2nd Mass at Dawn', note: 'Christmas Day · Confessions 8:15', highlight: true },
  { day: 'Friday', time: '9:00', description: '25 Dec: 3rd Mass, Sung Mass', note: 'The Nativity of Our Lord', highlight: true },
  { day: 'Saturday', time: '8:00', description: '26 Dec: Low Mass', note: 'St Stephen, First Martyr' },
  {
    day: 'Sunday',
    time: '9:00',
    description: '27 Dec: Sung Mass',
    note: 'Benediction & Confessions 8:00-8:45 · Rosary 8:20 · St John Blessing of Wine after Mass',
    highlight: true,
  },
]
