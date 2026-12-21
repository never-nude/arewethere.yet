import test from 'node:test';
import assert from 'node:assert/strict';
import { collectReporting } from '../src/reporting.mjs';
import seeds from '../src/reading-list.json' with { type: 'json' };

const now = new Date('2027-02-10T12:00:00Z');
function story({ title = 'AI models work better', url = 'https://techcrunch.com/test/', author = 'Sarah Perez',
  date = now.toISOString(), more = '' } = {}) {
  return `<item><title><![CDATA[${title}]]></title><link>${url}</link><pubDate>${date}</pubDate>
    <dc:creator><![CDATA[${author}]]></dc:creator>${more}</item>`;
}
const rss = items => new Response('<rss version="2.0"><channel>' + items.join('') + '</channel></rss>');
const feed = items => async url => url.includes('techcrunch.com') ? rss(items) : new Response('Offline', {status: 503});

test('RSS checks all four sources with timeouts, handles escaped bylines, and returns only article metadata', async () => {
  const seen = new Set();
  const result = await collectReporting({ now, fetcher: async (url, { signal }) => {
    assert.ok(signal instanceof AbortSignal);
    seen.add(url);
    if (url.includes('technologyreview.com')) return rss([story({
      title: 'AI researchers discover a new material', author: 'James O&#8217;Donnell',
      url: 'https://www.technologyreview.com/science/?utm_source=feed#tracking',
      more: '<content:encoded><![CDATA[Body text <dc:creator>Untrusted</dc:creator>]]></content:encoded>',
    })]);
    if (url.includes('arstechnica.com')) return rss([story({author: 'Samuel Axon', url: 'https://feeds.arstechnica.com/tracker/',
      more: '<feedburner:origLink>https://arstechnica.com/ai/news/?x=1</feedburner:origLink>'})]);
    if (url.includes('wired.com')) return rss([story({author: 'Will Knight', url: 'https://www.wired.com/story/regulation/', title: 'AI safety safeguards'})]);
    throw new Error('Offline');
  }});
  assert.equal(seen.size, 5);
  assert.equal(result.sources.filter(s => s.status === 'live').length, 3);
  assert.equal(result.articles.length, 3);
  assert.deepEqual(result.articles.find(s => s.topic === 'research'), {
    title: 'AI researchers discover a new material', url: 'https://www.technologyreview.com/science/',
    author: "James O'Donnell", publisher: 'MIT Technology Review', publishedAt: now.toISOString(), topic: 'research',
  });
  assert.equal(result.articles.find(s => s.topic === 'ability').url, 'https://arstechnica.com/ai/news/');
  assert.equal(result.articles.find(s => s.topic === 'oversight').publisher, 'WIRED');
});

test('unapproved authors, unrelated news, promotions, opinion, unsafe links, old and future reports are rejected', async () => {
  const bad = [{ author: '' }, { author: 'Will Knight' }, { author: 'Sarah Perez and Guest' },
    { title: 'Power grid upgrades' }, { title: 'Opinion: AI systems' }, { more: '<category>Sponsored</category>' },
    { url: 'https://techcrunch.com.example.net/post' }, { url: 'javascript:void(0)' },
    { date: '2027-01-31T11:59:59Z' }, { date: '2027-02-10T12:00:01Z' }];
  const result = await collectReporting({now, fetcher: feed(bad.map(story))});
  assert.deepEqual(result.articles, []);
});

test('deduplicates by URL and headline, keeps the newest 40, and expires saved stories during an outage', async () => {
  const items = Array.from({length: 45}, (_, i) => story({
    title: 'AI chips ' + i, url: 'https://techcrunch.com/chips/' + i, date: new Date(+now - (45-i)*60000).toISOString(),
  }));
  items.push(story({title: 'AI chips 44'}), story({title: 'AI news about chips', url: 'https://www.techcrunch.com/chips/44/?utm_source=foo'}));
  const previous = await collectReporting({now, fetcher: feed(items)});
  assert.equal(previous.articles.length, 40);
  assert.equal(previous.articles[0].title, 'AI chips 44');
  assert.equal(previous.articles.at(-1).title, 'AI chips 5');
  const fetcher = async () => new Response('<html>Error</html>');
  const saved = await collectReporting({now, previous, fetcher});
  assert.deepEqual(saved.articles, previous.articles);
  assert.ok(saved.sources.every(row => row.status === 'unavailable'));
  const expired = await collectReporting({now: new Date(+now + 10 * 86400000), previous: saved, fetcher});
  assert.deepEqual(expired.articles, []);
});

test('an RSS duplicate keeps the reviewed explanation', async () => {
  const seed = seeds.find(s => s.publisher === 'TechCrunch' && s.insight);
  const result = await collectReporting({ now: new Date(seed.publishedAt), fetcher: feed([
    story({ ...seed, date: seed.publishedAt, title: 'AI model update', url: seed.url + '?utm_source=feed' }),
  ]) });
  const stories = result.articles.filter(row => row.url === seed.url);
  assert.equal(stories.length, 1);
  assert.equal(stories[0].insight, seed.insight);
});

test('the general TechCrunch feed backs up the AI section and still enforces the byline filter', async () => {
  const calls = [];
  const result = await collectReporting({now,fetcher:async url => {
    if (!url.startsWith('https://techcrunch.com/')) return rss([]);
    calls.push(url);
    if (url.includes('artificial-intelligence')) return new Response('Service unavailable', {status:503});
    return rss([story(),story({author:'Staff', title:'AI regulation'})]);
  }});
  assert.equal(calls.length,2);
  assert.equal(result.articles.length,1);
  assert.equal(result.sources.find(s=>s.name==='TechCrunch').matches,1);
});

test('headline topics need a direct link to the evidence and saved links also get rechecked', async () => {
  const items = [story({title:'AI agents try to preserve their own existence while testing chips'}),
    story({title:'A new executive starts Monday',more:'<category>AI safety</category>'}),
    story({title:'The risk appetite of AI investors'}),
    story({title:'AI employee leaves a company for another job'}),
    story({title:'Researchers test AI safety',url:'https://techcrunch.com/safety/'})];
  const previous = {articles:[{publisher:'TechCrunch',author:'Sarah Perez',publishedAt:now.toISOString(),
    title:'Celebrity AI models',url:'https://techcrunch.com/old/',topic:'ability'}]};
  const result = await collectReporting({now,previous,fetcher:feed(items)});
  assert.deepEqual(result.articles.map(t=>t.topic),['oversight']);
});
