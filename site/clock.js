// The visual edition shared by the homepage and /clock reads the same feed as the rest
// of the site, redraws after each scheduled check and once an hour in between.
import {
  approxWhen, buildClock, dayMonthYear, dials, futures, monthYear, namedLabs, plainHours, rangeWhen, whatIfQuestions,
  whatIfShown, whatIfStart, whatIfView,
} from './clock-model.js';
import {drawField, drawLadder, fieldRows, ladderRows} from './clock-charts.js';
import {dialIcon, drawGauge, drawSquares} from './clock-visuals.js';
import {checkTimeZone} from './checkpoint-schedule.js';
import {editionKey, refreshPlan} from './edition-refresh.js';

const feedUrl = './data/observatory.json';
const byId = id => document.getElementById(id);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
};
const cells = row => {
  const line = el('tr');
  line.append(...row.map(value => el('td', '', value)));
  return line;
};

const editionTime = new Intl.DateTimeFormat('en-US', {
  timeZone: checkTimeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
});
const checkTime = new Intl.DateTimeFormat('en-US', {timeZone: checkTimeZone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short'});
const numberWords = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];

let afterEdition;
let loading = false, failed = false, currentKey = null;
const stampTime = byId('stamp')?.querySelector('time');
const publishedAt = stampTime?.dataset.checkpoint ?? stampTime?.dateTime;
let view = null, chart = null, tip = null, current = null;
let firstDraw = true, ladderSeen = false, drawnWidth = 0, loadedAt = 0, timer = 0;
let turned = whatIfStart(), asked = null, gauge = null;
let fieldChart = null, fieldTip = null, fieldAt = null, fieldWidth = 0, litLab = null, openOnly = false;
let future = 'reference', age = null, stopsKey = '';
let doubled = 0, workKey = '';

// The two pages share a reading. The homepage introduces the question first.
function renderHero() {
  const forecast = view.forecast, has = Boolean(forecast), big = byId('big');
  const home = document.body.classList.contains('homepage');
  const verdict = view.arrived ? 'Researchers have verified all the steps we track.' :
    (home ? 'So far, we haven’t seen clear evidence of the singularity.' : 'No clear evidence yet.');
  byId('reply').textContent = verdict;
  byId('status').hidden = !home && !has;
  if (!home) byId('answer').textContent = has ? 'When might the singularity arrive?' : 'Are we there yet?';
  big.textContent = has ? forecast.text : verdict;
  big.dataset.kind = !has ? 'words' : forecast.year === null ? 'long' : 'year';
  byId('call').hidden = !has;
  byId('big-away').textContent = forecast?.away ? ', ' + forecast.away : '';
  byId('also').hidden = !forecast?.faster;
  if (forecast?.faster) byId('also-year').textContent = forecast.faster.text;
  byId('meaning').hidden = !home && !has;
  // The count of milestones comes from the feed, as it does further down the page.
  const tracked = view.stops.filter(stop => stop.reference !== null || stop.low !== null).length;
  byId('meaning-count').hidden = tracked < 2;
  byId('meaning-link').textContent = (numberWords[tracked] ?? String(tracked)) + ' milestones';
  byId('forecast').hidden = false;
  renderStamp();
}

function describe(item) {
  if (item.kind === 'point') {
    const leading = item.point === view.ladder.record;
    return {head: plainHours(item.point.hours) + ' at 50% success', lines: [item.point.system, 'Released ' + dayMonthYear(item.point.time), leading ? 'Best test result so far' : 'Test result']};
  }
  if (item.kind === 'today') return {head: 'About ' + plainHours(item.hours), lines: ['Today’s estimate from the trend', 'Awaiting test results']};
  const stop = item.stop;
  if (stop.due || !stop.when) return {head: stop.name + ', ' + plainHours(stop.hours), lines: ['The trend suggested this by now.', 'Tests have yet to confirm it.']};
  const lines = ['Around ' + approxWhen(stop.when, Date.now()) + ' if the pace holds'];
  if (stop.earliest && stop.latest) lines.push('Could be ' + rangeWhen(stop.earliest, stop.latest));
  lines.push(stop.tested ? 'The trend has been tested this far ahead.' : 'The trend has yet to be tested this far ahead.');
  return {head: stop.name + ', ' + plainHours(stop.hours), lines};
}

function showTip(item, announce = false) {
  if (!chart || !tip || !item) return;
  if (item === current && !announce) return;
  current = item;
  chart.mark(item);
  const {head, lines} = describe(item);
  fillTip(byId('ladder-chart'), tip, item, head, lines);
  if (announce) byId('ladder-live').textContent = head + '. ' + lines.join('. ') + '.';
}

// A tooltip sits beside its mark and flips to stay inside the chart.
function fillTip(host, box, item, head, lines) {
  box.replaceChildren(el('b', '', head), ...lines.map(text => el('div', '', text)));
  box.hidden = false;
  const wide = box.offsetWidth, tall = box.offsetHeight;
  let left = item.x + 16;
  if (left + wide > host.clientWidth - 4) left = item.x - wide - 16;
  let top = item.y - tall - 14;
  if (top < 0) top = item.y + 18;
  box.style.transform = 'translate(' + Math.round(Math.max(4, left)) + 'px,' + Math.round(top) + 'px)';
}

function hideTip() {
  current = null;
  chart?.mark(null);
  if (tip) tip.hidden = true;
}

function renderTaskResults() {
  const results = view.taskResults;
  byId('task-results').replaceChildren(...results.map(result => {
    const item = el('li'), dots = el('span', 'task-dots');
    dots.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 10; i++) dots.append(el('i', i < result.success / 10 ? 'is-on' : ''));
    const label = el('span', 'task-chance', 'Succeeds about ' + result.success / 10 + ' times in 10 (' + result.success + '%)');
    const source = el(result.url ? 'a' : 'span', '', 'METR' + (result.published ? ', ' + result.published : ''));
    if (result.url) source.href = result.url;
    const credit = el('small');
    credit.append(result.system ? result.system + ' · ' : '', source);
    item.append(label, dots, el('b', '', result.duration), credit);
    return item;
  }));
  byId('task-note').textContent = results.length > 1
    ? 'These estimates come from different sets of computer tasks. The 80% test uses tasks with answers that can be checked.'
    : 'This estimate applies only to the computer tasks in this study.';
  const ranges = results.filter(result => result.range);
  byId('task-uncertainty').hidden = !ranges.length;
  byId('task-ranges').textContent = 'A wider range means researchers are less certain about the task length. ' +
    ranges.map(result => 'At ' + result.success + '% success, METR gives a 95% interval of ' + result.range + '.').join(' ');
  byId('key-band').hidden = !view.ladder.band;
  byId('key-projection').hidden = byId('projection-note').hidden = !view.ladder.trend;
}

function renderLadder() {
  const box = byId('ladder'), host = byId('ladder-chart');
  if (!view.ladder) { box.hidden = true; return; }
  box.hidden = false;
  byId('claim').textContent = view.lead?.claim ?? '';
  const width = Math.round(host.clientWidth);
  if (!width) return;
  const now = Date.now();
  current = null;
  chart = drawLadder(host, view.ladder, {width, now, animate: firstDraw});
  // The climb draws itself once, and holds until the chart is on screen to do it.
  if (firstDraw && !ladderSeen) host.firstElementChild.classList.add('is-waiting');
  firstDraw = false;
  drawnWidth = width;
  host.style.minHeight = chart.height + 'px';
  tip = el('div', 'tip');
  tip.hidden = true;
  host.append(tip);
  byId('ladder-rows').replaceChildren(...ladderRows(view.ladder, now).map(cells));
}

function wireLadder() {
  const host = byId('ladder-chart');
  const point = event => {
    if (chart) showTip(chart.nearest(event.clientX - host.getBoundingClientRect().left));
  };
  host.addEventListener('pointermove', point);
  host.addEventListener('pointerdown', point);
  host.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') hideTip(); });
  document.addEventListener('pointerdown', event => { if (!host.contains(event.target)) hideTip(); });
  host.addEventListener('blur', hideTip);
  host.addEventListener('keydown', event => {
    if (!chart?.items.length) return;
    const last = chart.items.length - 1;
    // The first key press lands on the record. After that the arrows walk the line.
    const start = Math.max(0, chart.items.findIndex(item => item.point === view.ladder.record));
    const here = current ? chart.items.indexOf(current) : null;
    const step = {
      ArrowRight: here === null ? start : Math.min(last, here + 1),
      ArrowLeft: here === null ? start : Math.max(0, here - 1),
      Home: 0, End: last,
    }[event.key];
    if (event.key === 'Escape') hideTip();
    if (step === undefined) return;
    event.preventDefault();
    showTip(chart.items[step], true);
  });
  new ResizeObserver(() => {
    const width = Math.round(host.clientWidth);
    if (!width) { drawnWidth = 0; return; }
    if (!view?.ladder || Math.abs(width - drawnWidth) < 4) return;
    hideTip();
    renderLadder();
  }).observe(host);
  if (!('IntersectionObserver' in window)) { ladderSeen = true; return; }
  const watch = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    ladderSeen = true;
    host.querySelector('.is-waiting')?.classList.remove('is-waiting');
    watch.disconnect();
  }, {threshold: 0.35});
  watch.observe(host);
}

// The field of every scored model. Pointing reaches the nearest dot in either
// direction, and the arrow keys walk the highlighted models in release order.
function showModel(item, announce = false) {
  if (!fieldChart || !fieldTip || !item) return;
  if (item === fieldAt && !announce) return;
  fieldAt = item;
  fieldChart.mark(item);
  const point = item.point, lines = [
    point.lab ?? 'Lab not listed',
    monthYear(point.time) + (point.lead ? ', a new top score' : ''),
    Number(point.score.toFixed(1)) + ' points' + (point.open ? ', downloadable model' : ''),
  ];
  fillTip(byId('field-chart'), fieldTip, item, point.system, lines);
  if (announce) byId('field-live').textContent = point.system + '. ' + lines.join('. ') + '.';
}

function hideModel() {
  fieldAt = null;
  fieldChart?.mark(null);
  if (fieldTip) fieldTip.hidden = true;
}

function drawFieldNow() {
  const host = byId('field-chart'), width = Math.round(host.clientWidth);
  if (!view?.field || !width) return;
  fieldAt = null;
  fieldChart = drawField(host, view.field, {width, lit: litLab, openOnly});
  fieldWidth = width;
  host.style.minHeight = fieldChart.height + 'px';
  fieldTip = el('div', 'tip');
  fieldTip.hidden = true;
  host.append(fieldTip);
  const selection = byId('field-selection'), picks = fieldChart.highlighted;
  const title = [litLab, openOnly ? 'Downloadable models' : null].filter(Boolean).join(' · ');
  const best = fieldChart.best;
  selection.textContent = (title ? title + ' · ' : '') + (best
    ? picks.length + (picks.length === 1 ? ' model. ' : ' models. ') +
      'Top score of ' + Number(best.score.toFixed(1)) + ' by ' + best.system + '.'
    : 'No matching models. Choose another lab or show all models.');
  for (const button of byId('field-labs').children) {
    const kind = button.dataset.pick;
    button.setAttribute('aria-pressed', String(kind === 'all' ? !litLab && !openOnly : kind === 'open' ? openOnly : litLab === button.dataset.name));
  }
}

function renderField() {
  const box = byId('field'), field = view.field;
  if (!field) { box.hidden = true; return; }
  box.hidden = false;
  if (litLab && !field.labs.some(lab => lab.name === litLab)) litLab = null;
  const chip = (text, count, pick, name) => {
    const button = el('button', 'chip');
    button.type = 'button';
    button.dataset.pick = pick;
    if (name) button.dataset.name = name;
    if (name && namedLabs.includes(name)) button.dataset.lab = name.toLowerCase();
    button.append(text + ' ', el('span', 'chip-count', String(count)));
    return button;
  };
  byId('field-labs').replaceChildren(
    chip('All models', field.points.length, 'all'),
    ...field.labs.slice(0, 8).map(lab => chip(lab.name, lab.models, 'lab', lab.name)),
    chip('Downloadable', field.points.filter(point => point.open).length, 'open'),
  );
  byId('field-answer').textContent = field.answer;
  byId('field-rows').replaceChildren(...fieldRows(field).map(cells));
  const credit = byId('field-source');
  credit.textContent = field.source.name;
  if (field.source.url) credit.href = field.source.url;
  drawFieldNow();
}

function wireField() {
  const host = byId('field-chart');
  const point = event => {
    if (!fieldChart) return;
    const box = host.getBoundingClientRect();
    showModel(fieldChart.nearest(event.clientX - box.left, event.clientY - box.top));
  };
  host.addEventListener('pointermove', point);
  host.addEventListener('pointerdown', point);
  host.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') hideModel(); });
  document.addEventListener('pointerdown', event => { if (!host.contains(event.target)) hideModel(); });
  host.addEventListener('blur', hideModel);
  host.addEventListener('keydown', event => {
    const steps = fieldChart?.highlighted ?? [];
    if (!steps.length) return;
    const last = steps.length - 1, here = fieldAt ? steps.indexOf(fieldAt) : -1;
    const step = {
      ArrowRight: here < 0 ? 0 : Math.min(last, here + 1),
      ArrowLeft: here < 0 ? last : Math.max(0, here - 1),
      Home: 0, End: last,
    }[event.key];
    if (event.key === 'Escape') hideModel();
    if (step === undefined) return;
    event.preventDefault();
    showModel(steps[step], true);
  });
  byId('field-labs').addEventListener('click', event => {
    const button = event.target.closest('[data-pick]');
    if (!button) return;
    if (button.dataset.pick === 'all') { litLab = null; openOnly = false; }
    else if (button.dataset.pick === 'open') openOnly = !openOnly;
    else litLab = litLab === button.dataset.name ? null : button.dataset.name;
    hideModel();
    drawFieldNow();
  });
  new ResizeObserver(() => {
    const width = Math.round(host.clientWidth);
    if (!width) { fieldWidth = 0; return; }
    if (!view?.field || Math.abs(width - fieldWidth) < 4) return;
    hideModel();
    drawFieldNow();
  }).observe(host);
}

function renderStamp() {
  if (!view) return;
  const stamp = byId('stamp');
  const {pending, late, due, next} = refreshPlan(view.edition, Date.now(), failed);
  const last = el('time', '', 'Last checked ' + editionTime.format(Date.parse(view.checkedAt)));
  last.dateTime = view.checkedAt;
  last.dataset.checkpoint = view.edition;
  const message = failed ? 'Update unavailable. Retrying automatically.'
    : late ? 'The ' + checkTime.format(due) + ' update is delayed. Checking again automatically.'
    : pending ? 'Waiting for the ' + checkTime.format(due) + ' update.'
    : 'Next check ' + checkTime.format(next);
  stamp.dataset.state = failed || late ? 'delayed' : pending ? 'pending' : 'current';
  if (stamp.textContent !== last.textContent + '. ' + message) stamp.replaceChildren(last, '. ', el('span', '', message));
}

// The what-if panel. Its arithmetic lives in clock-model.js. This only moves
// the dials and reports what they add up to.
function wireWhatIf() {
  const chips = whatIfQuestions.map(question => {
    const button = el('button', 'chip', question.ask);
    button.type = 'button';
    button.dataset.ask = question.id;
    return button;
  });
  // A few questions lead. The rest open on request.
  byId('asks').replaceChildren(...chips.slice(0, whatIfShown));
  byId('asks-more').replaceChildren(...chips.slice(whatIfShown));
  byId('asks-more-box').hidden = chips.length <= whatIfShown;
  byId('presets').addEventListener('click', event => {
    const question = whatIfQuestions.find(row => row.id === event.target.closest('[data-ask]')?.dataset.ask);
    if (!question) return;
    turned = {...whatIfStart(), ...question.set};
    asked = question.id;
    renderWhatIf();
  });
  byId('dials').replaceChildren(...dials.map(dial => {
    const row = el('div', 'dial'), name = el('label', 'dial-name'), value = el('output', 'dial-value');
    const input = el('input'), ticks = el('span', 'dial-ticks'), about = el('p', 'dial-about', dial.about);
    row.dataset.dial = dial.id;
    name.htmlFor = 'dial-' + dial.id;
    name.append(dialIcon(dial.id), el('span', '', dial.name));
    value.htmlFor = input.id = 'dial-' + dial.id;
    about.id = 'dial-' + dial.id + '-about';
    Object.assign(input, {type: 'range', min: 0, max: dial.stops.length - 1, step: 1, value: dial.start});
    input.setAttribute('aria-describedby', about.id);
    ticks.setAttribute('aria-hidden', 'true');
    ticks.append(...dial.stops.map((stop, index) => el('i', index === dial.start ? 'is-start' : '')));
    row.append(name, value, input, ticks, about);
    return row;
  }));
  byId('dials').addEventListener('input', event => {
    const id = event.target.closest('.dial')?.dataset.dial;
    if (!id) return;
    turned = {...turned, [id]: Number(event.target.value)};
    asked = null;
    renderWhatIf();
  });
  byId('whatif-reset').addEventListener('click', () => {
    turned = whatIfStart();
    asked = null;
    renderWhatIf();
  });
  gauge = drawGauge(byId('gauge'));
}

// A marker on a short road from now to a far year. The hollow one stays on the
// published date and the solid one follows the dials, so the published forecast
// is never out of sight while someone experiments.
function placeRoad(id, from, to, base, moved) {
  const road = byId(id), share = time => Math.min(1, Math.max(0, (time - from) / (to - from)));
  road.style.setProperty('--base', share(base).toFixed(4));
  road.style.setProperty('--at', (moved === null ? 1 : share(moved)).toFixed(4));
  road.dataset.off = String(moved === null || moved > to);
}

function renderWhatIf() {
  const box = byId('whatif');
  if (!view?.arrival || view.arrived || view.arrival.reference === null || !view.ladder?.trend) { box.hidden = true; return; }
  const now = Date.now(), out = whatIfView(view, turned, now), speed = out.reading.speed;
  for (const dial of dials) {
    const row = box.querySelector('[data-dial="' + dial.id + '"]'), input = row.querySelector('input'), stop = dial.stops[turned[dial.id]];
    input.value = turned[dial.id];
    input.setAttribute('aria-valuetext', stop.label);
    row.querySelector('output').textContent = stop.label;
    row.style.setProperty('--fill', (turned[dial.id] / (dial.stops.length - 1) * 100).toFixed(1) + '%');
    row.dataset.held = String(out.reading.limitedBy.includes(dial.id));
    row.dataset.moved = String(turned[dial.id] !== dial.start);
  }
  for (const button of byId('presets').querySelectorAll('[data-ask]')) button.setAttribute('aria-pressed', String(button.dataset.ask === asked));
  gauge.set(speed);
  byId('whatif-speed').textContent = Math.round(speed * 100) + '%';

  const yearStart = Date.UTC(view.nowYear, 0, 1), horizon = Date.UTC(view.horizonYear, 0, 1);
  const arrival = out.arrival, midYear = year => Date.UTC(year, 6, 1);
  byId('whatif-year').textContent = arrival.year === null ? 'Never' : arrival.beyond ? 'After ' + view.horizonYear : String(arrival.year);
  byId('whatif-year-shift').textContent = arrival.year === null ? 'in this scenario' : arrival.beyond ? 'beyond this forecast' : arrival.shift;
  byId('whatif-base').textContent = String(arrival.base);
  placeRoad('road-arrival', yearStart, horizon, midYear(arrival.base), arrival.year === null ? null : midYear(arrival.year));

  const next = out.next;
  byId('whatif-next-box').hidden = byId('road-next-box').hidden = !next;
  if (next) {
    const reach = now + 6 * 365.25 * 86400000;
    byId('whatif-next-name').textContent = '50% success on tasks taking ' + next.name.toLowerCase();
    byId('whatif-next').textContent = next.when === null ? 'Never' : approxWhen(next.when, now);
    byId('whatif-next-shift').textContent = next.when === null ? 'in this scenario' : next.shift;
    byId('whatif-next-base').textContent = approxWhen(next.base, now);
    placeRoad('road-next', now, reach, next.base, next.when);
    byId('road-next-end').textContent = String(new Date(reach).getUTCFullYear());
  }
  byId('road-arrival-end').textContent = String(view.horizonYear);
  const yearReadout = el('span', 'sr', 'Your estimated year for the singularity is ' + byId('whatif-year').textContent + '. ');
  byId('whatif-why').replaceChildren(yearReadout, out.sentences.join(' '));
  byId('whatif-reset').disabled = !out.reading.changed;
  box.dataset.state = !out.reading.changed ? 'today' : speed > 1 ? 'faster' : speed < 1 ? 'slower' : 'same';
  box.hidden = false;
}

function scaledBar(share) {
  const bar = el('span', 'bar');
  bar.style.setProperty('--share', Math.min(1, Math.max(0, share)).toFixed(4));
  return bar;
}

function renderPace() {
  const box = byId('pace'), pace = view.pace;
  if (!pace?.answer) { box.hidden = true; return; }
  byId('pace-answer').textContent = pace.answer;
  byId('pace-detail').textContent = pace.detail;
  byId('moments').replaceChildren(...pace.moments.map(moment => {
    const row = el('li'), who = el('span', 'who', moment.system), track = el('span', 'track');
    who.append(el('small', '', moment.when));
    track.append(scaledBar(moment.share), el('span', 'val', moment.text));
    row.append(who, track);
    return row;
  }));
  box.hidden = false;
  renderDoubling();
}

// One press, one doubling. The new squares are the bright ones.
function renderDoubling() {
  const box = byId('doubling'), plan = view.doubling;
  if (!plan) { box.hidden = true; return; }
  const last = plan.steps.length - 1, step = plan.steps[Math.min(doubled, last)], grid = byId('double-squares');
  if (grid.children.length !== plan.steps[last].squares) {
    grid.replaceChildren(...Array.from({length: plan.steps[last].squares}, (_, index) => {
      const cell = el('i');
      cell.style.setProperty('--n', index % 16);
      return cell;
    }));
  }
  [...grid.children].forEach((cell, index) => {
    cell.classList.toggle('is-on', index < step.squares);
    cell.toggleAttribute('data-gap', index < step.squares && index >= step.squares / 2);
  });
  const now = Date.now(), when = doubled ? 'By ' + approxWhen(step.time, now) : 'Today';
  byId('double-read').replaceChildren(el('b', '', when + ', the trend suggests about ' + plainHours(step.hours) + '.'), ' That is ' + step.text + '.');
  grid.setAttribute('aria-label', when + ', the estimated task length at 50% success would be about ' + plainHours(step.hours) + ', ' + step.text + '. ' +
    step.squares + (step.squares === 1 ? ' square.' : ' squares.'));
  byId('double-note').textContent = 'Each square represents today’s estimate at 50% success. Each press moves ahead ' + plan.days +
    ' days. ' + (step.tested ? 'These numbers come from extending the trend.' : 'This goes further ahead than the trend has been tested.');
  byId('double-go').disabled = doubled >= last;
  byId('double-back').disabled = doubled === 0;
  box.hidden = false;
}

function wireDoubling() {
  byId('double-go').addEventListener('click', () => { doubled = Math.min(doubled + 1, (view?.doubling?.steps.length ?? 1) - 1); renderDoubling(); });
  byId('double-back').addEventListener('click', () => { doubled = 0; renderDoubling(); });
  // The climb only replays where motion is welcome.
  const replay = byId('replay'), moving = matchMedia('(prefers-reduced-motion: no-preference)');
  const offer = () => { replay.hidden = !moving.matches; };
  offer();
  moving.addEventListener('change', offer);
  replay.addEventListener('click', () => {
    if (!view?.ladder) return;
    hideTip();
    ladderSeen = true;
    firstDraw = true;
    renderLadder();
  });
}

// The four milestones. The rows are built once for each edition. Picking a future
// or setting an age only slides the markers, so the movement can be seen.
function wireStops() {
  byId('futures').replaceChildren(...futures.map(item => {
    const button = el('button', 'chip', item.name);
    button.type = 'button';
    button.dataset.future = item.id;
    return button;
  }));
  byId('futures').addEventListener('click', event => {
    const id = event.target.closest('[data-future]')?.dataset.future;
    if (!id) return;
    future = id;
    placeStops(true);
  });
  const input = byId('age');
  try {
    const kept = Number(localStorage.getItem('clock-age'));
    if (Number.isInteger(kept) && kept >= 5 && kept <= 95) { age = kept; input.value = kept; }
  } catch { /* Private windows have no storage. The slider still works. */ }
  input.addEventListener('input', () => {
    age = Number(input.value);
    try { localStorage.setItem('clock-age', String(age)); } catch { /* as above */ }
    placeStops(true);
  });
}

function stopsRange() {
  const from = view.nowYear, to = Math.max(view.horizonYear, from + 10);
  return {from, to, at: year => Math.min(1, Math.max(0, (year - from) / (to - from)))};
}

function renderStops() {
  const box = byId('stops');
  const stops = view.stops.filter(stop => stop.reference !== null || stop.low !== null);
  if (!stops.length) { box.hidden = true; return; }
  const {from, to, at} = stopsRange();
  const key = JSON.stringify([from, to, stops.map(stop => [stop.id, stop.paths, stop.low, stop.high, stop.needs, stop.sign])]);
  if (key !== stopsKey) {
    stopsKey = key;
    const ticks = [];
    for (let year = Math.ceil((from + 6) / 20) * 20; year <= to; year += 20) ticks.push(year);
    const rows = stops.map(stop => {
      const row = el('div', 'stop'), name = el('div', 'stop-name'), track = el('div', 'stop-track');
      row.dataset.stop = stop.id;
      name.append(el('b', '', stop.name));
      if (stop.term) name.append(el('span', '', stop.term));
      track.setAttribute('role', 'img');
      for (const year of ticks) {
        const line = el('span', 'stop-tick');
        line.style.setProperty('--at', at(year).toFixed(4));
        track.append(line);
      }
      if (stop.low !== null) {
        const span = el('span', 'stop-span');
        span.style.setProperty('--from', at(stop.low).toFixed(4));
        span.style.setProperty('--to', at(stop.high ?? to).toFixed(4));
        track.append(span);
      }
      for (const year of new Set(Object.values(stop.paths).filter(Number.isInteger))) {
        const mark = el('span', 'stop-mark');
        mark.style.setProperty('--at', at(year).toFixed(4));
        track.append(mark);
      }
      const pin = el('span', 'pin');
      pin.append(el('i'), el('b'), el('small'));
      track.append(pin);
      row.append(name, track);
      if (stop.needs.length || stop.sign) {
        const more = el('details', 'needs'), shown = stop.needs.filter(need => need.met).length;
        more.append(el('summary', '', 'What evidence would count?'));
        if (stop.needs.length) {
          const list = el('ul');
          list.append(...stop.needs.map(need => {
            const line = el('li', need.met ? 'is-met' : '', need.text);
            line.prepend(el('i'), el('span', 'sr', need.met ? 'Confirmed. ' : 'Unconfirmed. '));
            return line;
          }));
          more.append(list, el('p', 'needs-count', (shown ? shown : 'None') + ' of ' + stop.needs.length + ' shown so far.'));
        }
        if (stop.sign) more.append(el('p', 'needs-sign', stop.sign));
        row.append(more);
      }
      return row;
    });
    const axis = el('div', 'stop-axis'), labels = el('div', 'stop-ticks');
    labels.setAttribute('aria-hidden', 'true');
    for (const [year, text] of [[from, 'Now'], ...ticks.map(year => [year, String(year)])]) {
      const label = el('span', '', text);
      label.style.setProperty('--at', at(year).toFixed(4));
      labels.append(label);
    }
    axis.append(labels);
    byId('stops-chart').replaceChildren(...rows, axis);
    const shown = futures.filter(item => item.id !== 'never' && stops.some(stop => Number.isInteger(stop.paths[item.id])));
    byId('stops-head').replaceChildren(el('th', '', 'Milestone'), ...shown.map(item => el('th', '', item.name)));
    for (const cell of byId('stops-head').children) cell.scope = 'col';
    byId('stops-rows').replaceChildren(...stops.map(stop => cells([stop.name, ...shown.map(item => stop.paths[item.id] ?? 'After ' + view.horizonYear)])));
  }

  const decades = stops.every(stop => stop.low !== null && (stop.high ?? to) - stop.low >= 20);
  byId('stops-answer').textContent = (numberWords[stops.length] ?? stops.length) + ' milestone' + (stops.length === 1 ? '' : 's') +
    '. The estimates ' + (decades ? 'span decades.' : 'vary.');
  const never = stops.filter(stop => stop.never).length;
  byId('stops-note').textContent = never === stops.length ? 'In one scenario, none of these milestones happen by ' + view.horizonYear + '.'
    : never ? 'Some scenarios put a milestone beyond ' + view.horizonYear + '.' : '';
  byId('stops-note').hidden = !never;
  box.hidden = false;
  placeStops();
}

function placeStops(announce = false) {
  if (!view) return;
  const summary = [];
  const {at} = stopsRange(), picked = futures.find(item => item.id === future) ?? futures[2];
  for (const button of byId('futures').children) {
    button.setAttribute('aria-pressed', String(button.dataset.future === picked.id));
    button.hidden = !view.stops.some(stop => button.dataset.future in stop.paths);
  }
  byId('age-out').textContent = age === null ? 'Slide to set' : String(age);
  byId('age').setAttribute('aria-valuetext', age === null ? 'Age not set' : age + ' years');
  for (const row of byId('stops-chart').querySelectorAll('.stop')) {
    const stop = view.stops.find(item => item.id === row.dataset.stop), pin = row.querySelector('.pin');
    if (!stop) continue;
    const known = picked.id in stop.paths, year = stop.paths[picked.id] ?? null, place = year === null ? 1 : at(year);
    pin.hidden = !known;
    pin.style.setProperty('--at', place.toFixed(4));
    pin.dataset.edge = place < 0.08 ? 'start' : place > 0.9 ? 'end' : 'mid';
    pin.dataset.off = String(year === null);
    const then = year !== null && age !== null ? age + year - view.nowYear : null;
    pin.querySelector('b').textContent = year === null ? 'beyond ' + view.horizonYear : String(year);
    pin.querySelector('small').textContent = then === null ? '' : 'you’d be ' + then;
    const timing = known ? year ?? 'beyond ' + view.horizonYear : 'no published year';
    summary.push(stop.name + ', ' + timing + (then === null ? '.' : ', age ' + then + '.'));
    const said = [stop.name + ', ' + picked.name.toLowerCase() + ', ' + timing + '.'];
    if (then !== null) said.push('You would be ' + then + '.');
    if (stop.low !== null) said.push('Published scenarios run from ' + stop.low + ' to ' + (stop.high ?? 'beyond ' + view.horizonYear) + '.');
    row.querySelector('.stop-track').setAttribute('aria-label', said.join(' '));
  }
  if (announce) byId('stops-live').textContent = picked.name + '. ' + summary.join(' ');
}

function renderWork() {
  const box = byId('work');
  if (!view.work.length) { box.hidden = true; return; }
  box.hidden = false;
  byId('work-pilot').hidden = !(Date.parse(view.edition) >= Date.parse('2026-11-30'));
  // An unchanged study should retain the reader’s comparison and open notes.
  const key = JSON.stringify(view.work);
  if (key === workKey) return;
  const seen = new Set(view.work.map(effect => effect.id));
  byId('work-answer').textContent = seen.has('service-issues-resolved') && seen.has('developer-completion-time')
    ? 'It depends on the job.' : 'What workplace studies found.';
  byId('effects').replaceChildren(...view.work.map(effect => {
    const tile = el('article', 'effect'), say = el('p', 'effect-say'), pair = el('div', 'pair');
    say.append(effect.say[0], el('b', '', effect.say[1]), effect.say[2]);
    // One square for each unit, and a switch between the two readings.
    const [before, after] = effect.rows, picture = el('div'), reading = el('p', 'pair-reading');
    const squares = drawSquares(picture, {before, after, unit: effect.unit});
    const flip = el('div', 'flip');
    flip.setAttribute('role', 'group');
    say.id = 'effect-' + effect.id;
    flip.setAttribute('aria-labelledby', say.id);
    reading.setAttribute('role', 'status');
    const show = row => {
      squares.show(row);
      reading.replaceChildren(el('b', '', row.text), ' ' + effect.unit);
      for (const button of flip.children) button.setAttribute('aria-pressed', String(button.dataset.row === row.label));
    };
    for (const row of effect.rows) {
      const button = el('button', '', row.label);
      button.type = 'button';
      button.dataset.row = row.label;
      button.addEventListener('click', () => show(row));
      flip.append(button);
    }
    pair.append(flip, picture, reading);
    show(after);
    const source = el('p', 'effect-source'), credit = effect.source + (effect.year ? ', ' + effect.year : '');
    if (effect.url) {
      const link = el('a', '', credit);
      link.href = effect.url;
      source.append(link);
    } else source.textContent = credit;
    tile.append(say, pair, source);
    if (effect.scope) {
      const more = el('details', 'numbers');
      more.append(el('summary', '', 'About this study'), el('p', '', effect.scope));
      tile.append(more);
    }
    return tile;
  }));
  workKey = key;
}

function render() {
  renderHero();
  if (view.ladder) renderTaskResults();
  renderLadder();
  renderStops();
  renderWhatIf();
  renderPace();
  renderField();
  renderWork();
}

function schedule() {
  clearTimeout(timer);
  if (document.hidden) return;
  timer = setTimeout(load, refreshPlan(view?.edition, Date.now(), failed).delay);
}

async function load() {
  if (loading || document.hidden) return;
  loading = true;
  try {
    const response = await fetch(feedUrl, {cache: 'no-cache', signal: AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error('The published assessment answered ' + response.status + '.');
    const feed = await response.json();
    const key = editionKey(feed, view?.edition ?? publishedAt);
    failed = false;
    if (currentKey !== key) {
      const nextView = buildClock(feed, Date.now());
      view = nextView;
      render();
      afterEdition?.(feed, view);
      currentKey = key;
    } else renderStamp();
    loadedAt = Date.now();
    byId('notice').hidden = true;
  } catch (error) {
    failed = true;
    console.warn('Assessment update:', error.message);
    if (view) renderStamp();
    else {
      const notice = byId('notice');
      notice.textContent = 'The latest data could not load. This page will try again automatically.';
      notice.hidden = false;
    }
  } finally {
    loading = false;
    schedule();
  }
}

export function startClock(onEdition) {
  afterEdition = onEdition;
  wireLadder();
  wireWhatIf();
  wireField();
  wireStops();
  wireDoubling();
  load();
  setInterval(() => { if (!document.hidden) renderStamp(); }, 30000);
  const resume = () => {
    if (document.hidden) { clearTimeout(timer); return; }
    const now = Date.now();
    if (failed || now - loadedAt > 30 * 60000 || refreshPlan(view?.edition, now).pending) load();
    else schedule();
  };
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('pageshow', event => { if (event.persisted) resume(); });
  window.addEventListener('online', load);
}

// The homepage starts this reader after resolving links to earlier editions.
if (!document.body.classList.contains('homepage')) startClock();
