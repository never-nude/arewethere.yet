import {connectReading} from './reading.js';
import {homeReading, dailyBrief} from './home-reading.js';
import {startClock} from './clock.js';
import {installHomeLinks, settleHomeFragment} from './home-links.js';
import {selectOutlook} from './observatory-acceleration.js';
import {singularityReference} from './observatory-reference.js';
import {countdownParts, countdownUnits, formatCountdownPart, referenceInstant} from './observatory-clock.js';
import {installBriefingGlossary} from './front-glossary.js';
import {protectEditionTerms} from './translation-terms.js';

function connectDictionary() {
  const search = document.getElementById('term-query');
  const list = document.getElementById('full-dictionary');
  const terms = [...document.querySelectorAll('#all-terms > div')];
  const count = document.getElementById('term-count');
  const filter = () => {
    const query = search.value.trim().toLowerCase();
    document.getElementById('first-terms').hidden = !!query;
    const exact = terms.filter(item => item.dataset.aliases.toLowerCase().split('|').includes(query));
    let found = 0;
    for (const item of terms) {
      const name = item.querySelector('dt').textContent;
      const matches = exact.length ? exact.includes(item) : (name + ' ' + item.dataset.aliases).toLowerCase().includes(query);
      item.hidden = !!query && !matches;
      if (!item.hidden) found++;
    }
    list.hidden = !found;
    list.open = !!query;
    list.querySelector('summary').textContent = query ? 'Search results' : 'Browse all terms from A to Z';
    count.textContent = !query ? '' : found ? found + (found === 1 ? ' definition' : ' definitions') : 'No match. Try a shorter word or clear your search.';
  };
  document.getElementById('lookup').hidden = false;
  search.addEventListener('input', filter);
  if (search.value) filter();
}

function updateBrief(brief) {
  document.getElementById('report-date').textContent = brief.date;
  document.getElementById('answer').textContent = brief.headline;
  document.getElementById('comparison').textContent = brief.comparison;
  const example = brief.example;
  document.getElementById('daily-example').hidden = !example;
  if (!example) return;
  document.getElementById('example-difference').textContent = example.improvement;
  document.getElementById('example-year').textContent = example.year;
  if (example.url) document.getElementById('example-link').href = example.url;
  document.getElementById('example-bars').replaceChildren(...example.rows.map(row => {
    const line = document.createElement('div');
    const label = document.createElement('span');
    label.textContent = row.label;
    const bar = document.createElement('i');
    bar.setAttribute('aria-hidden','true');
    bar.style.setProperty('--share', row.share * 100 + '%');
    const value = document.createElement('b');
    value.textContent = row.value;
    line.append(label, bar, value);
    return line;
  }));
}

function startHome() {
  connectDictionary();
  const showArticles = connectReading();
  const board = document.getElementById('home-countdown');
  const parts = board.querySelector('.home-time-parts');
  const note = board.querySelector('.home-clock-note');
  const yearNote = note.textContent;
  const range = document.getElementById('home-range');
  const cells = countdownUnits.map(() => {
    const cell = document.createElement('span');
    const digits = document.createElement('b');
    const unit = document.createElement('span');
    cell.translate = false;
    cell.append(digits, ' ', unit);
    parts.append(cell);
    return {digits, unit};
  });
  let target;
  let firstEdition = true;

  function tick() {
    if (document.hidden) return;
    const remaining = countdownParts(Date.now(), target);
    board.hidden = !remaining;
    if (!remaining || !board.open || !board.parentElement.closest('details').open) return;
    remaining.forEach((value, index) => {
      const {digits, label} = formatCountdownPart(document.documentElement.lang, index, value);
      const cell = cells[index];
      if (cell.digits.textContent !== digits) cell.digits.textContent = digits;
      if (cell.unit.textContent !== label) cell.unit.textContent = label;
    });
  }

  for (const element of document.querySelectorAll('.chart, .sr, #stamp, #status, #forecast, #home-countdown')) {
    element.setAttribute('data-glossary-exclude', '');
  }
  installBriefingGlossary(document.getElementById('main'));
  document.getElementById('outlook-details').addEventListener('toggle', tick);
  board.addEventListener('toggle', tick);
  setInterval(() => { if (board.open) tick(); }, 1000);
  document.addEventListener('visibilitychange', tick);

  startClock((feed, view) => {
    const assessment = feed.assessment;
    showArticles(feed.reporting);
    const {outlook} = selectOutlook(assessment, feed);
    const reference = singularityReference(assessment, outlook);
    const reading = homeReading(view, outlook, reference.range);
    const axis = document.getElementById('home-axis');
    axis.hidden = reading.main == null;
    if (!axis.hidden) axis.style.setProperty('--decade', (1000 / (reading.end - reading.from)) + '%');
    document.getElementById('axis-start').textContent = reading.from;
    document.getElementById('axis-end').textContent = reading.end;
    for (const [node, value] of [[document.querySelector('.home-primary'), reading.main],
        [document.getElementById('also'), reading.alternative]]) {
      node.style.setProperty('--position', (value ?? 0) + '%');
    }
    document.getElementById('home-why').textContent = reading.why;
    document.querySelector('.home-reason').hidden = !view.forecast;
    updateBrief(dailyBrief(view, outlook));
    range.textContent = reading.spread;
    range.hidden = !reading.spread;
    document.getElementById('meaning-link').hash = view.stops.length ? 'stops' : 'definitions';
    if (!view.forecast) {
      // Confirmed, undated and pre-scenario editions retain their published wording.
      const headline = document.getElementById('big');
      headline.textContent = reference.headline;
      headline.dataset.kind = 'summary';
    }
    const exact = assessment.forecasts?.find(row => row.id === 'singularity');
    const year = view.forecast?.year;
    target = NaN;
    if (!view.arrived) {
      if (Number.isInteger(year)) target = referenceInstant(year);
      else if (!view.arrival) target = Date.parse(exact?.centralDate);
    }
    const explanation = Number.isInteger(year) ? yearNote : 'The clock uses the assessment’s published reference date.';
    if (note.textContent !== explanation) note.textContent = explanation;
    tick();
    protectEditionTerms(document.body, assessment.observations ?? []);
    if (firstEdition) {
      firstEdition = false;
      if (location.hash === '#home-countdown') board.open = true;
      settleHomeFragment();
    }
  });
}

if (installHomeLinks()) startHome();
