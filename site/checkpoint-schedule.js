export const checkTimeZone = 'America/New_York';
const originalCheckTimes = ['00:00', '09:30', '16:00'];
const fourCheckTimes = ['00:00', '06:00', '09:30', '16:00'];
// The first additional morning slot follows the November 25 schedule change.
// Older archive pages continue to report the windows that applied at issuance.
export const fourCheckStartDay = '2026-11-26';
export const hourlyStart = '2026-12-21T17:47:00.000Z';
const hourlyStartMs = Date.parse(hourlyStart);
const minute = hourlyStart.slice(14, 16);
const hourMs = 3_600_000;
export const checkTimes = Object.freeze(Array.from({length: 24}, (_, hour) =>
  String(hour).padStart(2, '0') + ':' + minute));
const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: checkTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const dayMs = 86400000;

export function editionLabel(record) {
  if (record.kind === 'commissioning') return 'Launch baseline';
  if (record.trigger?.type === 'initial-measurement') return record.trigger.label || 'Launch test';
  return 'Scheduled assessment';
}

function parts(instant) {
  return Object.fromEntries(formatter.formatToParts(instant)
    .filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
}

// Convert local civil time to an instant with the offset on that particular date.
// The chosen local times exist exactly once on both DST transition days.
function localInstant(utcDay, clock) {
  const [hour, minute] = clock.split(':').map(Number);
  const wall = utcDay + hour * 3600000 + minute * 60000;
  let instant = wall;
  for (let pass = 0; pass < 3; pass++) {
    const p = parts(instant);
    const localAsUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
    if (localAsUTC === wall) return new Date(instant).toISOString();
    instant += wall - localAsUTC;
  }
  throw new Error('Unable to resolve the New York checkpoint time.');
}

export function checkpointWindow(now = new Date()) {
  const instant = new Date(now);
  const ms = instant.getTime();
  if (!Number.isFinite(ms)) throw new TypeError('Invalid checkpoint timestamp');
  // Each hourly record is aligned to elapsed UTC hours, including both instances
  // of the repeated local hour in November. No time zone lookup per new record.
  if (ms >= hourlyStartMs) {
    const previous = ms - (ms - hourlyStartMs) % hourMs;
    return { previous: new Date(previous).toISOString(), next: new Date(previous + hourMs).toISOString() };
  }
  const local = parts(instant);
  const day = Date.UTC(local.year, local.month - 1, local.day);
  const slots = [-1, 0, 1].flatMap(offset => {
    const localDay = day + offset * dayMs;
    const times = localDay < Date.parse(fourCheckStartDay) ? originalCheckTimes : fourCheckTimes;
    return times.map(time => localInstant(localDay, time));
  });
  const stamp = instant.toISOString();
  const next = slots.find(slot => slot > stamp);
  return { previous: slots.findLast(slot => slot <= stamp), next: next < hourlyStart ? next : hourlyStart };
}

// Creation time belongs to the original workflow run, including on retries.
// A late job can finish verification in its own interval. It cannot backfill an expired one.
export function checkpointForRun({ event, cron, createdAt, now = new Date() }) {
  if (event !== 'schedule' || !createdAt) return null;
  const created = new Date(createdAt);
  if (!Number.isFinite(created.getTime()) || created.getTime() > new Date(now).getTime()) return null;
  const slot = checkpointWindow(created).previous;
  if (slot >= hourlyStart) {
    if (cron !== minute + ' * * * *') return null;
  } else {
    const p = parts(new Date(slot));
    if (cron !== p.minute + ' ' + p.hour + ' * * *') return null;
  }
  return slot === checkpointWindow(now).previous ? slot : null;
}
