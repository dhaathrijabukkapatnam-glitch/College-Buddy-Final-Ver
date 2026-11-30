/**
 * storage.js — data for the minimal College Companion.
 *
 * Everything is stored in one localStorage key as JSON. The key ends in v2
 * because attendance is now counted in HOURS rather than weighted classes.
 * Old v1 data is left untouched in the browser, not silently overwritten.
 */

export const STORAGE_KEY = 'collegeCompanion.state.v2';
export const DATA_VERSION = 2;
export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Visual styles are independent of the colour and font packs.
export const STYLES = ['regular', 'sketchy', 'technical'];

/* ----------------------------- date helpers ------------------------------ */

export function dateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function keyToDate(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function addDays(key, amount) {
  const date = keyToDate(key);
  date.setDate(date.getDate() + amount);
  return dateKey(date);
}

export function todayKey() {
  return dateKey(new Date());
}

export function tomorrowKey() {
  return addDays(todayKey(), 1);
}

/** Next Monday after today (not today itself). */
export function nextMondayKey() {
  const date = keyToDate(todayKey());
  let offset = (8 - date.getDay()) % 7;
  if (offset === 0) offset = 7;
  date.setDate(date.getDate() + offset);
  return dateKey(date);
}

export function weekdayName(key) {
  return DAY_NAMES[(keyToDate(key).getDay() + 6) % 7] || 'Sunday';
}

export function formatDate(key, options = { day: 'numeric', month: 'short' }) {
  return keyToDate(key).toLocaleDateString(undefined, options);
}

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/* --------------------------- first-run sample ---------------------------- */

export function createDefaultState() {
  const today = todayKey();

  return {
    version: DATA_VERSION,

    // Hours are the only attendance unit now. No codes, no weights, no types.
    subjects: [
      { id: 'c', name: 'C Programming', hoursAttended: 34, hoursHeld: 42, nextTopic: 'Pointers and dynamic memory' },
      { id: 'c-lab', name: 'C Programming Lab', hoursAttended: 11, hoursHeld: 14, nextTopic: 'Arrays and string handling' },
      { id: 'workshop', name: 'Engineering Workshop', hoursAttended: 9, hoursHeld: 14, nextTopic: 'Lathe operations and safety' },
      { id: 'chemistry', name: 'Engineering Chemistry', hoursAttended: 31, hoursHeld: 40, nextTopic: 'Electrochemistry and corrosion' },
      { id: 'math', name: 'Mathematics', hoursAttended: 30, hoursHeld: 42, nextTopic: 'Double and triple integrals' },
      { id: 'english', name: 'English', hoursAttended: 27, hoursHeld: 30, nextTopic: 'Technical report writing' },
    ],

    // Each slot represents ONE hour of that subject.
    timetable: {
      Monday: [
        { id: 'm1', subjectId: 'c', time: '09:00' },
        { id: 'm2', subjectId: 'math', time: '11:00' },
        { id: 'm3', subjectId: 'c-lab', time: '14:00' },
      ],
      Tuesday: [
        { id: 't1', subjectId: 'chemistry', time: '09:00' },
        { id: 't2', subjectId: 'english', time: '11:00' },
        { id: 't3', subjectId: 'workshop', time: '14:00' },
      ],
      Wednesday: [
        { id: 'w1', subjectId: 'math', time: '09:00' },
        { id: 'w2', subjectId: 'c', time: '11:00' },
        { id: 'w3', subjectId: 'chemistry', time: '14:00' },
      ],
      Thursday: [
        { id: 'th1', subjectId: 'english', time: '09:00' },
        { id: 'th2', subjectId: 'math', time: '11:00' },
        { id: 'th3', subjectId: 'c-lab', time: '14:00' },
      ],
      Friday: [
        { id: 'f1', subjectId: 'c', time: '09:00' },
        { id: 'f2', subjectId: 'chemistry', time: '11:00' },
        { id: 'f3', subjectId: 'workshop', time: '14:00' },
      ],
      Saturday: [
        { id: 's1', subjectId: 'math', time: '09:00' },
        { id: 's2', subjectId: 'english', time: '11:00' },
      ],
    },

    calendar: {
      semesterStart: '2026-07-20',
      semesterEnd: '2026-12-18',
      holidays: [
        { id: 'h1', date: '2026-08-15', label: 'Independence Day' },
        { id: 'h2', date: '2026-11-09', label: 'Diwali break' },
        { id: 'h3', date: '2026-12-02', label: 'Foundation day' },
      ],
      examWeeks: [
        { id: 'e1', start: '2026-09-21', end: '2026-09-26', label: 'Mid-semester exams' },
        { id: 'e2', start: '2026-12-07', end: '2026-12-18', label: 'End-semester exams' },
      ],
      overrides: [
        { id: 'o1', date: '2026-11-30', day: 'Wednesday', label: 'Monday follows Wednesday order' },
      ],
    },

    tasks: [
      { id: 'k1', title: 'Lab record: arrays and strings', subjectId: 'c-lab', dueDate: addDays(today, 2), load: 'High Focus', done: false },
      { id: 'k2', title: 'Revise double integrals', subjectId: 'math', dueDate: addDays(today, 1), load: 'High Focus', done: false },
      { id: 'k3', title: 'Send report draft', subjectId: 'english', dueDate: addDays(today, 4), load: 'Low Friction', done: false },
      { id: 'k4', title: 'Chemistry viva prep', subjectId: 'chemistry', dueDate: addDays(today, 5), load: 'Low Friction', done: false },
    ],

    checkins: [
      { date: addDays(today, -4), energy: 3, clarity: 3, stress: 2, note: 'Steady day.' },
      { date: addDays(today, -3), energy: 4, clarity: 4, stress: 2, note: 'Good lab.' },
      { date: addDays(today, -2), energy: 2, clarity: 2, stress: 4, note: 'Poor sleep.' },
      { date: addDays(today, -1), energy: 4, clarity: 3, stress: 2, note: 'Recovered.' },
    ],

    // Looks are independent: colour, font and style can be mixed freely.
    settings: { theme: 'sunbaked', font: 'lexend', style: 'regular', tab: 'today', companionArt: '' },
  };
}

/* ------------------------- load / save / backup -------------------------- */

export function normaliseState(data) {
  const base = createDefaultState();
  if (!data || typeof data !== 'object') return base;

  const timetable = {};
  for (const day of DAY_NAMES) {
    timetable[day] = data.timetable && Array.isArray(data.timetable[day]) ? data.timetable[day] : [];
  }
  const calendar = data.calendar && typeof data.calendar === 'object' ? data.calendar : {};

  const settings = { ...base.settings, ...(data.settings || {}) };
  // Old look names from the previous build map onto the new packs.
  const legacyThemes = { peach: 'sunbaked', clay: 'sunbaked', night: 'charcoal' };
  if (legacyThemes[settings.theme]) settings.theme = legacyThemes[settings.theme];
  if (!['charcoal', 'sunbaked', 'sage'].includes(settings.theme)) settings.theme = base.settings.theme;
  if (!['lexend', 'fraunces', 'cabinet'].includes(settings.font)) settings.font = base.settings.font;
  if (!STYLES.includes(settings.style)) settings.style = base.settings.style;

  return {
    version: DATA_VERSION,
    subjects: Array.isArray(data.subjects)
      ? data.subjects.map((s) => ({
          id: s.id || uid('s'),
          name: String(s.name || 'Untitled subject'),
          hoursAttended: Math.max(0, Number(s.hoursAttended ?? s.attended ?? 0) || 0),
          hoursHeld: Math.max(0, Number(s.hoursHeld ?? s.totalHeld ?? 0) || 0),
          nextTopic: String(s.nextTopic || ''),
        }))
      : base.subjects,
    timetable,
    calendar: {
      semesterStart: calendar.semesterStart || base.calendar.semesterStart,
      semesterEnd: calendar.semesterEnd || base.calendar.semesterEnd,
      holidays: Array.isArray(calendar.holidays) ? calendar.holidays : base.calendar.holidays,
      examWeeks: Array.isArray(calendar.examWeeks) ? calendar.examWeeks : base.calendar.examWeeks,
      overrides: Array.isArray(calendar.overrides) ? calendar.overrides : base.calendar.overrides,
    },
    tasks: Array.isArray(data.tasks) ? data.tasks : base.tasks,
    checkins: Array.isArray(data.checkins) ? data.checkins : base.checkins,
    settings,
  };
}

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { state: createDefaultState(), created: true };
    return { state: normaliseState(JSON.parse(raw)), created: false };
  } catch (error) {
    console.warn('Could not read saved data; using sample data.', error);
    return { state: createDefaultState(), created: true };
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch (error) {
    console.error('Could not save to localStorage.', error);
    return false;
  }
}

export function exportState(state) {
  return JSON.stringify(state, null, 2);
}

export function parseImportedState(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file is not valid JSON.');
  }
  if (!data || typeof data !== 'object' || !Array.isArray(data.subjects)) {
    throw new Error('That file is not a College Companion backup.');
  }
  return normaliseState(data);
}
