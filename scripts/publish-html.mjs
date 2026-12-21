import {readingList} from '../site/reading.js';
import {glossaryEntries} from '../site/front-glossary.js';
import {homeReading, dailyBrief} from '../site/home-reading.js';
import {reviewedResults} from '../site/reviewed-results.js';
import ledger from '../src/observatory-ledger.json' with {type:'json'};
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, readdir, writeFile} from 'node:fs/promises';
import {buildClock} from '../site/clock-model.js';
import {selectOutlook} from '../site/observatory-acceleration.js';
import {singularityReference} from '../site/observatory-reference.js';

const origin = 'https://arewethereyet.now/';
const editionTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York', timeZoneName: 'short', year: 'numeric', month: 'short',
  day: 'numeric', hour: 'numeric', minute: '2-digit',
});

const htmlText = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const scriptJson = value => JSON.stringify(value).replaceAll('<', '\\u003c');

function replaceSlot(html, name, content) {
  const slot = new RegExp('<!-- ' + name + ' -->[\\s\\S]*?<!-- /' + name + ' -->');
  assert.ok(slot.test(html), 'Missing publication slot: ' + name);
  return html.replace(slot, () => content);
}

// Keep the dates readable even before the live charts load.
function homeForecast(forecast, headline, reading) {
  const kind = !forecast ? 'summary' : forecast.year === null ? 'long' : 'year';
  return `<div class="home-axis" id="home-axis" aria-hidden="true"${reading.main == null ? ' hidden' : ''}>
            <span id="axis-start">${reading.from}</span><span id="axis-end">${reading.end}</span>
          </div>
          <div class="home-primary" style="--position:${reading.main ?? 0}%">
            <p class="big" id="big" data-kind="${kind}">${htmlText(forecast?.text ?? headline)}</p>
            <p class="call" id="call"${forecast ? '' : ' hidden'}><b>Main estimate</b><span id="big-away">${forecast?.away ? ', ' + htmlText(forecast.away) : ''}</span></p>
          </div>
          <p class="also" id="also" style="--position:${reading.alternative ?? 0}%"${forecast?.faster ? '' : ' hidden'}><b id="also-year">${htmlText(forecast?.faster?.text ?? '')}</b> <span>If progress keeps speeding up</span></p>`;
}

// Dated editorial notes can appear between scheduled assessments without
// changing a single byte of the current forecast or its historical archive.
function reviewedNotes() {
  const {puzzles, math} = reviewedResults(ledger.observations);
  if (!puzzles || !math || !Number.isInteger(math.jointSolutions)) return '';
  const {standard, adapter} = puzzles;
  const reviewedOn = new Intl.DateTimeFormat('en-US', {month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
  const date = result => reviewedOn.format(Date.parse(result.retrievedAt));
  return `<div class="review-columns">
    <article><h3>Same AI, different scores</h3>
    <p>${htmlText(standard.system)} scored <b>${standard.value}%</b> on interactive puzzles with the standard setup and <b>${adapter.value}%</b> with the maker’s custom setup. How people set up a test can change the result.</p>
    <p><a href="${htmlText(standard.sourceUrl)}">ARC Prize results</a> · Reviewed ${date(standard)}</p></article>
    <article><h3>Who solved the math problem?</h3>
    <p>Researchers credit AI alone with solving <b>${math.value} ${htmlText(math.unit)}</b>. People working with AI solved another <b>${math.jointSolutions}</b>. These results tell us little about how AI would do in other fields.</p>
    <p><a href="${htmlText(math.sourceUrl)}">Epoch AI’s problem list</a> · Reviewed ${date(math)}</p></article>
  </div>`;
}

function publishForecast(html, page, feed) {
  const {assessment} = feed;
  const {outlook, bulletin} = selectOutlook(assessment, feed);
  const {headline, range} = singularityReference(assessment, outlook);
  const summary = [headline + '.', range].filter(Boolean).join(' ');
  if (page === 'index.html') {
    const view = buildClock(feed, Date.parse(assessment.checkpointAt));
    const reading = homeReading(view, outlook, range);
    const brief = dailyBrief(view, outlook);
    const stories = readingList(feed.reporting);
    html = replaceSlot(html, 'reading-count', stories.label);
    html = replaceSlot(html, 'reading-list', stories.markup);
    html = replaceSlot(html, 'forecast-stories', stories.related);
    if (!stories.related) html = html.replace('id="forecast-context"', 'id="forecast-context" hidden');
    html = replaceSlot(html, 'report-date', htmlText(brief.date));
    html = replaceSlot(html, 'report-headline', htmlText(brief.headline));
    html = replaceSlot(html, 'comparison', htmlText(brief.comparison));
    html = replaceSlot(html, 'published-answer', view.arrived ? 'Researchers have verified all the steps we track.' : 'So far, we haven’t seen clear evidence of the singularity.');
    if (brief.example?.url) html = html.replace(/(id="example-link" href=")[^"]+"/, (_, prefix) => prefix + htmlText(brief.example.url) + '"');
    if (!brief.example) html = html.replace('id="daily-example"', 'id="daily-example" hidden');
    html = replaceSlot(html, 'example-difference', htmlText(brief.example?.improvement ?? ''));
    html = replaceSlot(html, 'example-year', htmlText(String(brief.example?.year ?? '')));
    html = replaceSlot(html, 'example-bars', (brief.example?.rows ?? []).map(row =>
      `<div><span>${htmlText(row.label)}</span><i aria-hidden="true" style="--share:${row.share*100}%"></i><b>${row.value}</b></div>`).join(''));
    html = replaceSlot(html, 'dictionary', glossaryEntries.map(({name, aliases, description}) =>
      `<div data-aliases="${htmlText(aliases.join('|'))}"><dt>${htmlText(name)}</dt><dd>${htmlText(description)}</dd></div>`).join(''));
    html = replaceSlot(html, 'published-forecast', homeForecast(view.forecast, headline, reading));
    html = replaceSlot(html, 'published-range', htmlText(reading.spread));
    html = replaceSlot(html, 'published-why', htmlText(reading.why));
    html = replaceSlot(html, 'reviewed-results', reviewedNotes());
  } else {
    html = replaceSlot(html, 'published-forecast', htmlText(summary));
  }
  const edition = assessment.checkpointAt;
  const checkedAt = page === 'index.html' ? assessment.validatedAt || edition : edition;
  const label = page === 'index.html' ? 'Last checked ' : 'Edition ';
  html = replaceSlot(html, 'edition-time', label + '<time datetime="' + htmlText(checkedAt) +
    '" data-checkpoint="' + htmlText(edition) + '">' + editionTime.format(new Date(checkedAt)) + '</time>');

  const jsonUrl = origin + 'data/observatory.json';
  const modified = [assessment.validatedAt || edition, bulletin?.issuedAt].filter(Boolean).sort().at(-1);
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      {'@type': 'WebSite', '@id': origin + '#website', url: origin, name: 'Singularity Watch'},
      {'@type': 'Dataset', '@id': jsonUrl + '#dataset', url: jsonUrl,
        name: 'Singularity Observatory assessments', description: 'Published AI milestone forecasts, observations and checkpoint history. ' + summary,
        dateModified: modified, isPartOf: {'@id': origin + '#website'},
        distribution: {'@type': 'DataDownload', contentUrl: jsonUrl, encodingFormat: 'application/json'}},
    ],
  };
  if (page !== 'index.html') html = html.replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")/g,
    (_, prefix) => prefix + htmlText(headline) + '. ');
  return html.replace('</head>', '  <script type="application/ld+json">' + scriptJson(graph) + '</script>\n</head>');
}

// Import maps stamp transitive browser requests without rewriting module contents.
// This preserves the bytes that the published methodology hashes are meant to identify.
async function assetVersion(target, files, recordHash) {
  const assets = files.filter(file => /\.(?:m?js|css)$/.test(file)).sort();
  const sources = await Promise.all(assets.map(name => readFile(new URL(name, target))));
  const digest = createHash('sha256').update(recordHash);
  assets.forEach((name, index) => {
    const source = sources[index];
    digest.update('\0' + name + '\0').update(source);
  });
  const stamp = '?v=' + digest.digest('hex').slice(0, 16);
  const modules = assets.filter(name => /\.m?js$/.test(name));
  const imports = Object.fromEntries(modules.map(name => ['./' + name, './' + name + stamp]));
  return {stamp, imports};
}

export async function createPageRenderer(target, feed) {
  const files = await readdir(target, {recursive: true});
  const {stamp, imports} = await assetVersion(target, files, feed.currentRecord.sha256);
  // The standalone clock owns the interaction markup. Inline those same sections
  // at publication so both routes work with one set of controls and listeners.
  const clock = await readFile(new URL('clock.html', target), 'utf8');
  const sections = new Map([...clock.matchAll(/<section\b[^>]*\bid="([^"]+)"[^>]*>[\s\S]*?<\/section>/g)]
    .map(([section, id]) => [id, section]));
  return (page, html) => {
    if (page === 'index.html') {
      html = html.replace(/<!-- clock-section ([a-z-]+) -->/g, (_, id) => {
        assert.ok(sections.has(id), 'Missing clock section: ' + id);
        return sections.get(id);
      });
    }
    if (['index.html', 'dashboard.html'].includes(page)) html = publishForecast(html, page, feed);
    html = html.replace(/(<(?:link|script)\b[^>]*?\s(?:href|src)=["'])([^"']+)(["'])/gi,
      (tag, start, url, end) => {
        if (/^(?:[a-z]+:|\/\/)/i.test(url)) return tag;
        const resource = url.match(/^([^?#]+\.(?:m?js|css))(?:\?v=[^#]*)?(#.*)?$/i);
        return resource ? start + resource[1] + stamp + (resource[2] || '') + end : tag;
      });
    if (/<script\b[^>]*type="module"/.test(html)) {
      html = html.replace(/<script\b[^>]*type="module"/, match =>
        '<script type="importmap">' + scriptJson({imports}) + '</script>\n  ' + match);
    }
    return html;
  };
}

export async function publishHtml(target, feed) {
  const render = await createPageRenderer(target, feed);
  for (const page of (await readdir(target)).filter(name => name.endsWith('.html'))) {
    const file = new URL(page, target);
    await writeFile(file, render(page, await readFile(file, 'utf8')));
  }
}
