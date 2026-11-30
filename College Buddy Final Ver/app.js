/**
 * app.js — small controller for the minimal College Companion.
 *
 * storage.js  = data + dates + backup parsing
 * simulator.js = absence rules and hourly attendance maths
 * this file   = draws the screen and handles clicks
 */

import {
  DAY_NAMES, STYLES, loadState, saveState, exportState, parseImportedState,
  uid, todayKey, tomorrowKey, nextMondayKey, addDays, formatDate,
} from './storage.js';
import { PASS_MARK, attendancePercent, simulate } from './simulator.js';

const loaded = loadState();
let state = loaded.state;
const THEMES = ['charcoal', 'sunbaked', 'sage'];
const FONTS = ['lexend', 'fraunces', 'cabinet'];
const TABS = ['today', 'miss', 'setup', 'mind'];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// Keep the original drawn companion so uploaded art can be removed later.
const PET_MARKUP = $('#pet').innerHTML;

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}
const pct = (value) => `${Number(value).toFixed(1)}%`;
const subjectOf = (id) => state.subjects.find((s) => s.id === id) || null;
const subjectName = (id) => subjectOf(id)?.name || 'No subject';

/** Show a dash until a subject actually has hours on record. */
const shownPct = (subject) => (subject.hoursHeld > 0 ? pct(attendancePercent(subject.hoursAttended, subject.hoursHeld)) : '—');

function setInputValue(id, value) {
  const element = $(`#${id}`);
  if (element && document.activeElement !== element) element.value = value ?? '';
}

let toastTimer;
function toast(message, isError = false) {
  const element = $('#toast');
  element.textContent = message;
  element.className = `toast show ${isError ? 'error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { element.className = 'toast'; }, 2400);
}

let saveTimer = null;
function persist(immediate = false) {
  clearTimeout(saveTimer);
  const write = () => {
    saveTimer = null;
    const ok = saveState(state);
    $('#saveNote').textContent = ok ? 'Saved on this device' : 'Save failed — export a backup';
  };
  if (immediate) write();
  else saveTimer = setTimeout(write, 150);
}

/** Colour, type and style are stored separately, so they can be mixed freely. */
function applyLook() {
  const theme = THEMES.includes(state.settings.theme) ? state.settings.theme : 'sunbaked';
  const font = FONTS.includes(state.settings.font) ? state.settings.font : 'lexend';
  const style = STYLES.includes(state.settings.style) ? state.settings.style : 'regular';
  state.settings.theme = theme;
  state.settings.font = font;
  state.settings.style = style;

  document.documentElement.dataset.theme = theme;
  document.documentElement.dataset.font = font;

  // The style lives on <body> as .theme-regular / .theme-sketchy / .theme-technical.
  document.body.classList.remove(...STYLES.map((name) => `theme-${name}`));
  document.body.classList.add(`theme-${style}`);

  $$('.swatch').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.themeValue === theme));
  });
  $$('[data-font-value]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.fontValue === font));
  });
  $$('[data-style-value]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.styleValue === style));
  });
  $('meta[name="theme-color"]')?.setAttribute('content', {
    charcoal: '#201e1c', sunbaked: '#f6e3d5', sage: '#e6eee3',
  }[theme]);
}

/** Draw either the little CSS creature or the user's uploaded art. */
function paintPet(mood) {
  const pet = $('#pet');
  if (state.settings.companionArt) {
    pet.className = `pet custom ${mood}`;
    pet.innerHTML = `<img src="${state.settings.companionArt}" alt="">`;
  } else {
    pet.className = `pet ${mood}`;
    pet.innerHTML = PET_MARKUP;
  }
  $('#removeArt').classList.toggle('hidden', !state.settings.companionArt);
}

function getTodayCheckin() {
  const key = todayKey();
  let entry = state.checkins.find((item) => item.date === key);
  if (!entry) {
    entry = { date: key, energy: 3, clarity: 3, stress: 2, note: '' };
    state.checkins.push(entry);
    state.checkins.sort((a, b) => a.date.localeCompare(b.date));
  }
  return entry;
}

const isMinimumDay = (c) => c.energy + c.clarity <= 5 || c.stress >= 4;

/* =============================== TODAY =================================== */

function renderToday() {
  const checkin = getTodayCheckin();
  const minimum = isMinimumDay(checkin);
  const style = STYLES.includes(state.settings.style) ? state.settings.style : 'regular';
  const technical = style === 'technical';

  for (const key of ['energy', 'clarity', 'stress']) {
    setInputValue(key, checkin[key]);
    // Technical readouts are zero-padded: [ 03 ] instead of 3.
    $(`#${key}Val`).textContent = technical ? String(checkin[key]).padStart(2, '0') : String(checkin[key]);
  }
  setInputValue('checkinNote', checkin.note);
  $('#checkinStamp').textContent = checkin.savedAt ? `saved ${checkin.savedAt}` : '';

  const status = minimum ? 'MINIMUM VIABLE DAY' : 'HIGH FOCUS DAY';
  $('#modeText').textContent = technical
    ? `SYSTEM STATUS: ${status}`
    : minimum
      ? 'Minimum Viable Day — keep it small and gentle.'
      : 'High Focus Day — deep work fits today.';

  const mood = checkin.stress >= 4 ? 'alert' : minimum ? 'tired' : 'calm';
  paintPet(mood);
  $('#petLine').textContent = {
    calm: 'Feeling steady. One hour at a time.',
    tired: 'Low battery. Only the essentials.',
    alert: 'Too much noise. Let us slow down.',
  }[mood];

  // Hourly attendance with two simple actions. Labels follow the active style.
  const attendLabel = technical ? '[ATTEND +1]' : 'attend 1h';
  const missLabel = technical ? '[MISS -1]' : 'miss 1h';
  $('#hourList').innerHTML = state.subjects.length
    ? state.subjects.map((subject) => {
        const current = attendancePercent(subject.hoursAttended, subject.hoursHeld);
        const low = subject.hoursHeld > 0 && current < PASS_MARK;
        return `
          <div class="row">
            <div class="row-main">
              <strong>${esc(subject.name)}</strong>
              <small>${esc(subject.nextTopic || 'no next topic yet')}</small>
            </div>
            <span class="row-value">${esc(subject.hoursAttended)}/${esc(subject.hoursHeld)}h</span>
            <span class="row-pct ${low ? 'low' : subject.hoursHeld ? 'ok' : ''}">${shownPct(subject)}</span>
            <div class="row-acts">
              <button type="button" data-action="attendHour" data-id="${esc(subject.id)}">${attendLabel}</button>
              <button type="button" data-action="missHour" data-id="${esc(subject.id)}" class="quiet-btn">${missLabel}</button>
            </div>
          </div>`;
      }).join('')
    : '<p class="empty">Add a subject in Setup to start counting hours.</p>';

  // Tasks are sorted by what today can handle.
  const open = state.tasks.filter((task) => !task.done).slice().sort((a, b) => {
    const preferred = minimum ? 'Low Friction' : 'High Focus';
    if (a.load !== b.load) return a.load === preferred ? -1 : 1;
    return String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999'));
  }).slice(0, 5);

  $('#todayTasks').innerHTML = open.length
    ? open.map((task) => `
        <div class="row">
          <div class="row-main"><strong>${esc(task.title)}</strong><small>${esc(subjectName(task.subjectId))} · ${esc(task.load)}</small></div>
          <span class="row-value">${formatDate(task.dueDate || todayKey())}</span>
        </div>`).join('')
    : '<p class="empty">Nothing open. That is allowed.</p>';
}

/* =============================== MISS ==================================== */

function renderMiss() {
  const key = $('#simDate').value || tomorrowKey();
  const sim = simulate(state, key);
  const output = $('#missOutput');

  let lead = '';
  if (sim.status === 'no-classes') {
    lead = `<div class="sim-lead"><strong>No regular classes</strong><span class="quiet">${esc(sim.reason)}</span></div>`;
  } else if (sim.status === 'empty') {
    lead = `<div class="sim-lead"><strong>${esc(sim.day)} is empty</strong><span class="quiet">${esc(sim.reason)}</span></div>`;
  } else {
    const warning = sim.anyBelow75 ? 'Some subjects would slip below 75%.' : 'All subjects stay at or above 75%.';
    lead = `<div class="sim-lead ${sim.anyBelow75 ? 'bad' : ''}">
      <strong>${sim.slots.length} hour${sim.slots.length === 1 ? '' : 's'} on the ${esc(sim.day)} timetable</strong>
      <span class="quiet">${sim.override ? `${esc(sim.override.label || 'day swap')}. ` : ''}${esc(warning)}</span>
    </div>`;
  }

  const slots = sim.status === 'classes'
    ? sim.slots.map((slot) => `
        <div class="row">
          <span class="row-value">${esc(slot.time)}</span>
          <div class="row-main"><strong>${esc(slot.subject.name)}</strong><small>${esc(slot.subject.nextTopic || 'no next topic yet')}</small></div>
        </div>`).join('')
    : '';

  const impacts = sim.status === 'classes'
    ? sim.perSubject.map((item) => `
        <div class="row impact">
          <div class="row-main"><strong>${esc(item.subject.name)}</strong><small>${esc(item.subject.hoursAttended)}/${esc(item.subject.hoursHeld)} h · next: ${esc(item.subject.nextTopic || '—')}</small></div>
          <span class="cell">now <b>${pct(item.currentPct)}</b></span>
          <span class="cell ${item.below75 ? 'low' : ''}">if missed <b>${pct(item.newPct)}</b></span>
          <span class="cell">${item.below75 && Number.isFinite(item.needed) ? `${item.needed} h to recover` : 'still safe'}</span>
        </div>`).join('')
    : '<p class="empty">No attendance impact to calculate for this date.</p>';

  output.innerHTML = `${lead}
    <section class="block"><div class="head"><h2>Scheduled hours</h2><span class="quiet">${esc(sim.formattedDate)}</span></div><div class="rows">${slots || '<p class="empty">Nothing scheduled.</p>'}</div></section>
    <section class="block"><div class="head"><h2>Attendance impact</h2><span class="quiet">hours attended ÷ hours held</span></div>${impacts}</section>`;
}

/* =============================== SETUP =================================== */

function renderSetup() {
  $('#subjectRows').innerHTML = state.subjects.length
    ? state.subjects.map((subject) => `
        <div class="row subject-row">
          <input class="name" data-field="name" data-id="${esc(subject.id)}" value="${esc(subject.name)}" maxlength="60" aria-label="Subject name">
          <label>attended <input type="number" min="0" step="1" data-field="hoursAttended" data-id="${esc(subject.id)}" value="${esc(subject.hoursAttended)}"></label>
          <label>held <input type="number" min="0" step="1" data-field="hoursHeld" data-id="${esc(subject.id)}" value="${esc(subject.hoursHeld)}"></label>
          <input class="topic" data-field="nextTopic" data-id="${esc(subject.id)}" value="${esc(subject.nextTopic)}" placeholder="Next topic" maxlength="140" aria-label="Next topic">
          <button type="button" class="remove" data-action="removeSubject" data-id="${esc(subject.id)}" aria-label="Remove ${esc(subject.name)}">×</button>
        </div>`).join('')
    : '<p class="empty">No subjects yet. Add one above.</p>';

  const groups = DAY_NAMES.map((day) => {
    const slots = (state.timetable[day] || []).slice().sort((a, b) => String(a.time).localeCompare(String(b.time)));
    if (!slots.length) return '';
    return `<div class="mini-row"><strong>${day}</strong><span>${slots.length} h</span></div>
      ${slots.map((slot) => `
        <div class="row">
          <span class="row-value">${esc(slot.time)}</span>
          <div class="row-main"><strong>${esc(subjectName(slot.subjectId))}</strong></div>
          <button type="button" class="remove" data-action="deleteSlot" data-day="${esc(day)}" data-id="${esc(slot.id)}" aria-label="Remove slot">×</button>
        </div>`).join('')}`;
  }).join('');
  $('#timetableRows').innerHTML = groups || '<p class="empty">No hours timetabled yet.</p>';

  $('#slotSubject').innerHTML = state.subjects.length
    ? state.subjects.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')
    : '<option value="">Add a subject first</option>';

  setInputValue('semStart', state.calendar.semesterStart);
  setInputValue('semEnd', state.calendar.semesterEnd);

  $('#holidayRows').innerHTML = state.calendar.holidays.length
    ? state.calendar.holidays.map((h) => `
        <div class="mini-row"><span>${formatDate(h.date)} · ${esc(h.label)}</span>
        <button type="button" class="remove" data-action="deleteHoliday" data-id="${esc(h.id)}">×</button></div>`).join('')
    : '<p class="empty">None declared.</p>';

  $('#examRows').innerHTML = state.calendar.examWeeks.length
    ? state.calendar.examWeeks.map((e) => `
        <div class="mini-row"><span>${formatDate(e.start)} – ${formatDate(e.end)} · ${esc(e.label)}</span>
        <button type="button" class="remove" data-action="deleteExam" data-id="${esc(e.id)}">×</button></div>`).join('')
    : '<p class="empty">None added.</p>';

  $('#overrideRows').innerHTML = state.calendar.overrides.length
    ? state.calendar.overrides.map((o) => `
        <div class="mini-row"><span>${formatDate(o.date)} → ${esc(o.day)}</span>
        <button type="button" class="remove" data-action="deleteOverride" data-id="${esc(o.id)}">×</button></div>`).join('')
    : '<p class="empty">None added.</p>';
}

/* =============================== MIND ==================================== */

function renderMind() {
  const days = Array.from({ length: 14 }, (_, i) => addDays(todayKey(), i - 13));
  const byDate = new Map(state.checkins.map((item) => [item.date, item]));

  $('#chart').innerHTML = days.map((day, index) => {
    const entry = byDate.get(day);
    const bar = (key, colour) => `<div class="bar ${colour}" style="height:${entry ? Math.max(2, Number(entry[key]) * 18) : 2}px" title="${day} · ${key}: ${entry ? entry[key] : 'none'}"></div>`;
    return `<div class="chart-col"><div class="bars">${bar('energy', 'e')}${bar('clarity', 'c')}${bar('stress', 's')}</div><small>${index === 13 ? 'today' : day.slice(8)}</small></div>`;
  }).join('');

  const recent = state.checkins.slice().sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  $('#history').innerHTML = recent.length
    ? recent.map((entry) => `
        <div class="mini-row"><span>${formatDate(entry.date, { weekday: 'short', day: 'numeric', month: 'short' })} · ${esc(entry.energy)}/${esc(entry.clarity)}/${esc(entry.stress)}${entry.note ? ` · ${esc(entry.note)}` : ''}</span></div>`).join('')
    : '<p class="empty">No check-ins yet.</p>';

  $('#taskSubject').innerHTML = `<option value="">No subject</option>${state.subjects.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}`;
  $('#taskCount').textContent = `${state.tasks.filter((t) => !t.done).length} open`;

  const tasks = state.tasks.slice().sort((a, b) => Number(a.done) - Number(b.done));
  $('#taskRows').innerHTML = tasks.length
    ? tasks.map((task) => `
        <div class="row ${task.done ? 'muted' : ''}">
          <input type="checkbox" data-toggle-task="${esc(task.id)}" ${task.done ? 'checked' : ''} aria-label="Done: ${esc(task.title)}">
          <div class="row-main"><strong>${esc(task.title)}</strong><small>${esc(subjectName(task.subjectId))} · ${esc(task.load)} · due ${formatDate(task.dueDate)}</small></div>
          <button type="button" class="remove" data-action="deleteTask" data-id="${esc(task.id)}" aria-label="Remove task">×</button>
        </div>`).join('')
    : '<p class="empty">No tasks. Add one above.</p>';
}

function renderAll() {
  renderToday();
  renderMiss();
  renderSetup();
  renderMind();
}

function switchTab(name) {
  const tab = TABS.includes(name) ? name : 'today';
  state.settings.tab = tab;
  $$('.tab').forEach((button) => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  });
  $$('.panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${tab}`));
  renderAll();
  persist();
}

/* ============================== ACTIONS ================================== */

function handleClick(event) {
  const goto = event.target.closest('[data-goto]');
  if (goto) { switchTab(goto.dataset.goto); return; }

  const button = event.target.closest('[data-action]');
  if (!button) return;
  const { action, id, day } = button.dataset;
  const subject = subjectOf(id);

  if (action === 'attendHour' && subject) {
    subject.hoursHeld += 1;
    subject.hoursAttended += 1;
  } else if (action === 'missHour' && subject) {
    subject.hoursHeld += 1;
  } else if (action === 'removeSubject' && subject && confirm(`Remove "${subject.name}"?`)) {
    state.subjects = state.subjects.filter((s) => s.id !== id);
    for (const name of DAY_NAMES) state.timetable[name] = (state.timetable[name] || []).filter((s) => s.subjectId !== id);
    state.tasks.forEach((task) => { if (task.subjectId === id) task.subjectId = ''; });
  } else if (action === 'deleteSlot') {
    state.timetable[day] = (state.timetable[day] || []).filter((slot) => slot.id !== id);
  } else if (action === 'deleteHoliday') {
    state.calendar.holidays = state.calendar.holidays.filter((h) => h.id !== id);
  } else if (action === 'deleteExam') {
    state.calendar.examWeeks = state.calendar.examWeeks.filter((e) => e.id !== id);
  } else if (action === 'deleteOverride') {
    state.calendar.overrides = state.calendar.overrides.filter((o) => o.id !== id);
  } else if (action === 'deleteTask') {
    state.tasks = state.tasks.filter((t) => t.id !== id);
  } else {
    return;
  }

  renderAll();
  persist();
}

function handleChange(event) {
  const target = event.target;

  if (target.dataset.field) {
    const subject = subjectOf(target.dataset.id);
    if (!subject) return;
    const field = target.dataset.field;
    if (field === 'hoursAttended') {
      subject.hoursAttended = Math.min(Math.max(0, Number(target.value) || 0), subject.hoursHeld);
      target.value = subject.hoursAttended;
    } else if (field === 'hoursHeld') {
      subject.hoursHeld = Math.max(Number(target.value) || 0, subject.hoursAttended);
      target.value = subject.hoursHeld;
    } else {
      subject[field] = target.value;
    }
    renderToday();
    renderMiss();
    persist();
    return;
  }

  if (target.dataset.toggleTask) {
    const task = state.tasks.find((t) => t.id === target.dataset.toggleTask);
    if (task) task.done = target.checked;
    renderMind();
    renderToday();
    persist();
  }
}

function exportBackup() {
  const blob = new Blob([exportState(state)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `college-companion-${todayKey()}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Backup downloaded.');
}

function importBackup(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const restored = parseImportedState(reader.result);
      if (!confirm('Replace everything on this device with the backup?')) return;
      state = restored;
      applyLook();
      setInputValue('simDate', tomorrowKey());
      renderAll();
      persist(true);
      toast('Backup restored.');
    } catch (error) {
      toast(`Import failed: ${error.message}`, true);
    }
  };
  reader.readAsText(file);
}

function bindEvents() {
  $$('.tab').forEach((button) => button.addEventListener('click', () => switchTab(button.dataset.tab)));
  $$('.swatch').forEach((button) => button.addEventListener('click', () => {
    state.settings.theme = button.dataset.themeValue;
    applyLook();
    persist();
  }));
  $$('[data-font-value]').forEach((button) => button.addEventListener('click', () => {
    state.settings.font = button.dataset.fontValue;
    applyLook();
    persist();
  }));
  $$('[data-style-value]').forEach((button) => button.addEventListener('click', () => {
    state.settings.style = button.dataset.styleValue;
    applyLook();
    renderToday(); // refresh status banner, slider readouts and action labels
    persist();
  }));

  // Uploaded art is resized down before saving so localStorage stays small.
  $('#uploadArt').addEventListener('click', () => $('#artFile').click());
  $('#artFile').addEventListener('change', (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast('Choose an image file.', true); return; }
    if (file.size > 4 * 1024 * 1024) { toast('Image too large — max 4 MB.', true); return; }

    const reader = new FileReader();
    reader.onload = () => {
      const image = new Image();
      image.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 128;
        const ctx = canvas.getContext('2d');
        const side = Math.min(image.width, image.height);
        ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, 128, 128);
        state.settings.companionArt = canvas.toDataURL('image/png');
        paintPet($('#pet').className.split(' ').pop());
        persist(true);
        toast('Companion art saved.');
      };
      image.onerror = () => toast('Could not read that image.', true);
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  $('#removeArt').addEventListener('click', () => {
    state.settings.companionArt = '';
    paintPet($('#pet').className.split(' ').pop());
    persist(true);
    toast('Back to the drawn companion.');
  });

  document.addEventListener('click', handleClick);
  document.addEventListener('change', handleChange);

  for (const key of ['energy', 'clarity', 'stress']) {
    $(`#${key}`).addEventListener('input', (event) => {
      const checkin = getTodayCheckin();
      checkin[key] = Number(event.target.value);
      checkin.savedAt = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      $(`#${key}Val`).textContent = checkin[key];
      $('#checkinStamp').textContent = `saved ${checkin.savedAt}`;
      renderToday();
      renderMind();
      persist();
    });
  }
  $('#checkinNote').addEventListener('input', (event) => {
    const checkin = getTodayCheckin();
    checkin.note = event.target.value;
    checkin.savedAt = new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    $('#checkinStamp').textContent = `saved ${checkin.savedAt}`;
    renderMind();
    persist();
  });

  $('#btnTomorrow').addEventListener('click', () => { $('#simDate').value = tomorrowKey(); renderMiss(); });
  $('#btnMonday').addEventListener('click', () => { $('#simDate').value = nextMondayKey(); renderMiss(); });
  $('#simDate').addEventListener('change', renderMiss);

  $('#subjectForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const name = $('#newSubject').value.trim();
    if (!name) return;
    state.subjects.push({ id: uid('s'), name, hoursAttended: 0, hoursHeld: 0, nextTopic: '' });
    $('#newSubject').value = '';
    renderAll();
    persist();
  });

  $('#slotForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const subjectId = $('#slotSubject').value;
    if (!subjectId) { toast('Add a subject first.', true); return; }
    state.timetable[$('#slotDay').value].push({ id: uid('slot'), subjectId, time: $('#slotTime').value || '09:00' });
    renderSetup();
    renderMiss();
    persist();
  });

  $('#calendarForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const start = $('#semStart').value;
    const end = $('#semEnd').value;
    if (start > end) { toast('End date must follow start date.', true); return; }
    state.calendar.semesterStart = start;
    state.calendar.semesterEnd = end;
    renderMiss();
    persist();
  });
  $('#holidayForm').addEventListener('submit', (event) => {
    event.preventDefault();
    state.calendar.holidays.push({ id: uid('h'), date: $('#holidayDate').value, label: $('#holidayLabel').value.trim() });
    $('#holidayLabel').value = '';
    renderSetup(); renderMiss(); persist();
  });
  $('#examForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const start = $('#examStart').value;
    const end = $('#examEnd').value;
    if (start > end) { toast('End date must follow start date.', true); return; }
    state.calendar.examWeeks.push({ id: uid('e'), start, end, label: $('#examLabel').value.trim() });
    $('#examLabel').value = '';
    renderSetup(); renderMiss(); persist();
  });
  $('#overrideForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const date = $('#overrideDate').value;
    const day = $('#overrideDay').value;
    state.calendar.overrides.push({ id: uid('o'), date, day, label: `${date} follows ${day}` });
    renderSetup(); renderMiss(); persist();
  });

  $('#taskForm').addEventListener('submit', (event) => {
    event.preventDefault();
    const title = $('#taskTitle').value.trim();
    if (!title) return;
    state.tasks.push({
      id: uid('t'), title,
      subjectId: $('#taskSubject').value || null,
      dueDate: $('#taskDue').value || todayKey(),
      load: $('#taskLoad').value,
      done: false,
    });
    $('#taskTitle').value = '';
    renderMind(); renderToday(); persist();
  });

  $('#exportBtn').addEventListener('click', exportBackup);
  $('#importBtn').addEventListener('click', () => $('#importFile').click());
  $('#importFile').addEventListener('change', (event) => {
    importBackup(event.target.files[0]);
    event.target.value = '';
  });
}

/* ================================ START ================================== */

function registerServiceWorker() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((error) => console.warn('Offline support unavailable:', error));
  });
}

function init() {
  // The warm sunbaked palette and Lexend/Inter are the starting point.
  applyLook();
  paintPet('calm');
  setInputValue('simDate', tomorrowKey());
  setInputValue('taskDue', addDays(todayKey(), 3));
  bindEvents();
  switchTab(state.settings.tab);
  registerServiceWorker();

  // Only flush a debounced write. A stale tab must not overwrite newer data
  // from another tab just because it is closed or hidden.
  const flushPendingSave = () => {
    if (saveTimer === null) return;
    clearTimeout(saveTimer);
    saveTimer = null;
    saveState(state);
  };
  window.addEventListener('pagehide', flushPendingSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPendingSave();
  });
}

init();
