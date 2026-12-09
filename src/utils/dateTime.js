'use strict';

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const isValidTime = (value) => TIME_PATTERN.test(String(value || '').slice(0, 5));
const isValidDate = (value) => DATE_PATTERN.test(String(value || ''));

const normalizeTime = (value) => {
  const raw = String(value || '');
  return TIME_PATTERN.test(raw) ? raw.slice(0, 5) : raw;
};

const toMinutes = (time) => {
  const [hours, minutes] = normalizeTime(time).split(':').map(Number);
  return hours * 60 + minutes;
};

const toTime = (minutes) => {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const dayOfWeek = (dateString) => new Date(`${dateString}T00:00:00Z`).getUTCDay();

/** Build bookable reservation slots between opening and closing time. */
const buildSlots = ({ openTime, closeTime, slotDuration = 30, step = null }) => {
  if (!openTime || !closeTime) return [];
  const start = toMinutes(openTime);
  const end = toMinutes(closeTime);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return [];

  const duration = Math.max(Number(slotDuration) || 30, 15);
  const increment = Math.max(Number(step) || duration, 15);
  const slots = [];

  for (let minute = start; minute + duration <= end; minute += increment) {
    slots.push(toTime(minute));
  }
  return slots;
};

const isFutureOrToday = (dateString) => {
  const today = new Date();
  const todayUtc = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const target = Date.parse(`${dateString}T00:00:00Z`);
  return Number.isFinite(target) && target >= todayUtc;
};

const hoursUntil = (dateString, timeString) => {
  const target = new Date(`${dateString}T${normalizeTime(timeString)}:00Z`);
  return (target.getTime() - Date.now()) / (1000 * 60 * 60);
};

module.exports = {
  isValidTime,
  isValidDate,
  normalizeTime,
  toMinutes,
  toTime,
  dayOfWeek,
  buildSlots,
  isFutureOrToday,
  hoursUntil,
};
