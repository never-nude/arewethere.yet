import {checkpointWindow} from './checkpoint-schedule.js';

const minute = 60000;

// A checkpoint identifies a scheduled slot. Actual collection can finish later.
export function refreshPlan(edition, now, failed = false) {
  const window = checkpointWindow(now);
  const due = Date.parse(window.previous);
  const next = Date.parse(window.next);
  const pending = !Number.isFinite(Date.parse(edition)) || Date.parse(edition) < due;
  const late = pending && now - due >= 30 * minute;
  // Check soon after a scheduled run. A late result or an outage cannot leave
  // a foreground tab waiting until the following edition.
  const interval = failed ? 2 : pending ? (late ? 10 : 3) : 60;
  const delay = Math.min(interval * minute, next + 4 * minute - now);
  return {pending, late, due, next, delay};
}

export function editionKey(feed, minimumTime = null) {
  const {assessment, currentRecord, status} = feed ?? {};
  const issued = Date.parse(assessment?.checkpointAt);
  if (feed?.schemaVersion !== 2 || !['validated','commissioning'].includes(status) ||
      !Number.isFinite(issued) || currentRecord?.checkpointAt !== assessment.checkpointAt ||
      !/^[0-9a-f]{64}$/.test(currentRecord.sha256) || !Array.isArray(assessment.milestones) ||
      !Array.isArray(assessment.observations) || !Array.isArray(assessment.forecasts)) {
    throw new Error('Incomplete assessment.');
  }
  if (issued < Date.parse(minimumTime)) throw new Error('An older edition was returned.');
  return [currentRecord.sha256, feed.reporting?.checkedAt, feed.supplementalOutlook?.issuedAt, feed.supplementalPaceOutlook?.issuedAt].join('/');
}
