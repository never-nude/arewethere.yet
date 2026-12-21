import assert from 'node:assert/strict';
import test from 'node:test';
import { getSignals } from '../src/signals.mjs';

const day = '2026-12-21';
const report = 'https://metr.org/blog/2026-12-10-december/';
const scores = [
  'Display name,date,eci,eci_ci_low,eci_ci_high,Accessibility group,Organization',
  'Leader,2026-12-11,174.7,171,178,Closed weights,Lab A',
  'Other,2026-12-09,163,161,165,Open weights,Lab B',
  'Newer,2026-12-17,151,149,153,Open weights,Lab C',
  'Future,2026-12-22,198,196,200,Closed weights,Lab A',
];
const item = (date, title, url, html = '') =>
  `<item><title>${title}</title><link>${url}</link><pubDate>${date}</pubDate>${html}</item>`;
const charts = [
  '<a href="/assets/images/december/a.json" download="headline-panel2.json"></a>',
  '<a href="/assets/images/december/b.json" download="th-trends-separate-task-sets-p80.json"></a>',
].join('');
const source = (data, id) => data.sources.find(entry => entry.id === id);
const metric = (data, id) => data.metrics.find(entry => entry.id === id);

function collect({ news, rows = scores, previous, failSecond = false, date = day } = {}) {
  const fetcher = async url => {
    if (url === 'https://metr.org/feed.xml' && news) return new Response(`<rss>${news}</rss>`);
    if (url.endsWith('eci_scores.csv')) return new Response(rows.join('\n'));
    if (url.startsWith('https://metr.org/assets/images/')) {
      const update = url.includes('/december/');
      const high = url.endsWith('b.json') || url.endsWith('1dfa453dcd603b2d.json');
      if (update && high && failSecond) throw new Error('Chart offline');
      const row = {
        released: '2026-09-03', model: 'Example', frontier: true,
        series: high ? 'TH2 (Verifiable)' : 'TH1.1 and TH2',
        horizon_minutes: (high ? 300 : 2400) + (update ? 60 : 0),
      };
      return Response.json({ panels: [{ tables: [{ name: 'models', rows: [row] }] }] });
    }
    throw new Error('Other sources offline');
  };
  return getSignals({ fetcher, now: new Date(date + 'T14:30:00Z'), previous });
}

test('METR research notes remain readable without triggering a false chart review', async () => {
  const data = await collect({ news:
    item('2026-12-05', 'A trend break in agentic capability measures like ECI and MCI', 'https://metr.org/notes/trend-break/') +
    item('2026-12-22', 'New time horizons', 'https://metr.org/blog/later/'),
  });
  assert.equal(data.events.find(entry => entry.url.endsWith('/trend-break/')).category, 'Research');
  assert.equal(source(data, 'metr-news').asOf, '2026-12-05');
  assert.equal(source(data, 'metr').pendingReport, undefined);
  assert.equal(metric(data, 'horizon').asOf, '2026-11-20');
});

test('a real update still prompts review until both METR charts can be read', async () => {
  for (const html of ['', charts]) {
    const data = await collect({ news: item('2026-12-10', 'Quarterly capability update', report, html), failSecond: true });
    assert.equal(source(data, 'metr').pendingReport.url, report);
    assert.deepEqual([metric(data, 'horizon').value, metric(data, 'reliability').value], [40, 5]);
  }
});

test('comparable downloads advance both series even under a new headline and survive feed outages', async () => {
  const news = item('2026-12-10', 'December results', report, charts);
  const fresh = await collect({ news });
  assert.equal(source(fresh, 'metr').url, report);
  assert.equal(source(fresh, 'metr').pendingReport, undefined);
  assert.deepEqual([metric(fresh, 'horizon').value, metric(fresh, 'reliability').value], [41, 6]);
  const saved = await collect({ previous: fresh, date: '2026-12-22' });
  assert.equal(source(saved, 'metr').status, 'snapshot');
  assert.equal(source(saved, 'metr').asOf, '2026-12-10');
  assert.equal(source(saved, 'metr').url, report);
  for (const id of ['horizon', 'reliability']) {
    assert.deepEqual(metric(saved, id), { ...metric(fresh, id), status: 'snapshot' });
  }
  const resumed = await collect({ news, previous: saved, date: '2026-12-23' });
  assert.equal(source(resumed, 'metr').status, 'live');
  assert.equal(metric(resumed, 'horizon').retrievedAt, resumed.checkedAt);
});

test('Epoch coverage tracks the latest eligible release, independently of the leading score', async () => {
  const data = await collect();
  assert.equal(source(data, 'epoch-eci').asOf, '2026-12-17');
  assert.equal(metric(data, 'breadth').model, 'Leader');
  assert.equal(metric(data, 'breadth').asOf, '2026-12-11');
  assert.equal(metric(data, 'breadth').observations.length, 3);
  const saved = await collect({ previous: data, date: '2026-12-22', rows: scores.slice(0, 3) });
  assert.equal(source(saved, 'epoch-eci').status, 'snapshot');
  assert.equal(source(saved, 'epoch-eci').asOf, '2026-12-17');
  assert.equal(metric(saved, 'breadth').retrievedAt, data.checkedAt);
  const next = await collect({ previous: saved, date: '2026-12-23' });
  assert.equal(source(next, 'epoch-eci').asOf, '2026-12-22');
  assert.equal(metric(next, 'breadth').model, 'Future');
});
