/**
 * simulator.js — "What will I miss?" with hourly attendance.
 *
 * Pure logic: state + date in, plain result out. No DOM, no storage.
 *
 * Attendance rule:
 *   (hours attended / total hours held) * 100
 * Missing one hour adds 1 to total hours held and nothing to attended.
 */

import { DAY_NAMES, weekdayName, formatDate } from './storage.js';

export const PASS_MARK = 75;

/** Percentage for one subject. Zero hours held shows a dash in the UI. */
export function attendancePercent(hoursAttended, hoursHeld) {
  if (!hoursHeld || hoursHeld <= 0) return 0;
  return Math.min(100, Math.max(0, (Number(hoursAttended) / Number(hoursHeld)) * 100));
}

/**
 * Consecutive attended HOURS needed to climb back to the pass mark.
 * Solve (A + n) / (H + n) >= t  ->  n >= (tH - A) / (1 - t)
 */
export function hoursToRecover(hoursAttended, hoursHeld, target = PASS_MARK) {
  const ratio = target / 100;
  const attended = Math.max(0, Number(hoursAttended) || 0);
  const held = Math.max(0, Number(hoursHeld) || 0);
  if (ratio >= 1) return attended >= held ? 0 : Infinity;
  const needed = (ratio * held - attended) / (1 - ratio);
  if (needed <= 0) return 0;
  return Math.ceil(needed);
}

export function findHoliday(state, key) {
  return state.calendar.holidays.find((h) => h.date === key) || null;
}

export function findExamWeek(state, key) {
  return state.calendar.examWeeks.find((e) => key >= e.start && key <= e.end) || null;
}

export function findOverride(state, key) {
  return state.calendar.overrides.find((o) => o.date === key) || null;
}

export function timetableDayFor(state, key) {
  const override = findOverride(state, key);
  if (override && DAY_NAMES.includes(override.day)) return { day: override.day, override };
  return { day: weekdayName(key), override: null };
}

/**
 * @returns status 'no-classes' | 'empty' | 'classes'
 */
export function simulate(state, key) {
  const base = {
    date: key,
    formattedDate: formatDate(key, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    day: null,
    override: null,
    slots: [],
    perSubject: [],
    reason: '',
    anyBelow75: false,
  };

  // 1. Days with no regular classes.
  const date = new Date(`${key}T12:00:00`);
  if (date.getDay() === 0) {
    return { ...base, status: 'no-classes', reason: 'Sunday — no regular classes.' };
  }
  const holiday = findHoliday(state, key);
  if (holiday) {
    return { ...base, status: 'no-classes', reason: `${holiday.label} — no regular classes.` };
  }
  const exam = findExamWeek(state, key);
  if (exam) {
    return { ...base, status: 'no-classes', reason: `${exam.label} — no regular classes.` };
  }
  if (key < state.calendar.semesterStart || key > state.calendar.semesterEnd) {
    return { ...base, status: 'no-classes', reason: 'Outside the semester dates — no regular classes.' };
  }

  // 2. Override wins over the normal weekday.
  const { day, override } = timetableDayFor(state, key);

  // 3. Every slot is one hour of that subject.
  const slots = (state.timetable[day] || [])
    .slice()
    .sort((a, b) => String(a.time).localeCompare(String(b.time)))
    .map((slot) => ({ ...slot, subject: state.subjects.find((s) => s.id === slot.subjectId) || null }));

  const valid = slots.filter((slot) => slot.subject);
  if (!valid.length) {
    return { ...base, status: 'empty', day, override, slots, reason: `Nothing on the ${day} timetable.` };
  }

  // 4. Count missed hours per subject, then apply the hourly formula.
  const grouped = new Map();
  for (const slot of valid) {
    if (!grouped.has(slot.subject.id)) grouped.set(slot.subject.id, { subject: slot.subject, missedHours: 0, count: 0 });
    const entry = grouped.get(slot.subject.id);
    entry.missedHours += 1;
    entry.count += 1;
  }

  const perSubject = [...grouped.values()].map(({ subject, missedHours, count }) => {
    const currentPct = attendancePercent(subject.hoursAttended, subject.hoursHeld);
    const newHeld = (Number(subject.hoursHeld) || 0) + missedHours;
    const newPct = attendancePercent(subject.hoursAttended, newHeld);
    return {
      subject,
      count,
      missedHours,
      currentPct,
      newPct,
      drop: Math.max(0, currentPct - newPct),
      needed: hoursToRecover(subject.hoursAttended, newHeld),
      below75: newPct < PASS_MARK,
    };
  });

  return {
    ...base,
    status: 'classes',
    day,
    override,
    slots,
    perSubject,
    anyBelow75: perSubject.some((item) => item.below75),
  };
}
