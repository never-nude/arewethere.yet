import seeds from './reading-list.json' with { type: 'json' };

const feeds = [
  {
    name: 'Ars Technica', domain: 'arstechnica.com', url: 'https://feeds.arstechnica.com/arstechnica/index',
    writers: ['Samuel Axon', 'John Timmer', 'Ashley Belanger', 'Jon Brodkin', 'Andrew Cunningham', 'Jonathan M. Gitlin',
      'Dan Goodin', 'Scharon Harding', 'Beth Mole', 'Kyle Orland', 'Jennifer Ouellette', 'Ryan Whitwam',
      'Jeremy Hsu', 'Lee Hutchinson', 'Nate Anderson', 'Eric Berger', 'Stephen Clark'],
  },
  {
    name: 'WIRED', domain: 'wired.com', url: 'https://www.wired.com/feed/tag/ai/latest/rss',
    writers: ['Will Knight', 'Joel Khalili', 'Miles Klee', 'Reece Rogers', 'Molly Taft', 'Steven Levy', 'Lauren Goode', 'Paresh Dave',
      'Caroline Haskins', 'Matt Burgess', 'Lily Hay Newman'],
  },
  {
    name: 'MIT Technology Review', domain: 'technologyreview.com', url: 'https://www.technologyreview.com/topic/artificial-intelligence/feed/',
    writers: ['Will Douglas Heaven', "James O'Donnell", 'Michelle Kim', 'Grace Huckins', 'Rhiannon Williams', 'Jessica Hamzelou',
      'Eileen Guo', 'Casey Crownhart', 'Caiwei Chen', 'James Temple', 'Antonio Regalado', 'David Rotman', 'Charlotte Jee',
      'Mat Honan', 'Niall Firth', 'Amy Nordrum'],
  },
  {
    name: 'TechCrunch', domain: 'techcrunch.com', url: 'https://techcrunch.com/category/artificial-intelligence/feed/',
    fallback: 'https://techcrunch.com/feed/',
    writers: ['Connie Loizos', 'Kirsten Korosec', 'Sarah Perez', 'Zack Whittaker', 'Julie Bort', 'Russell Brandom', 'Tim De Chant',
      'Aisha Malik', 'Amanda Silberling', 'Rebecca Bellan', 'Tim Fernholz', 'Lucas Ropek', 'Aditya Mehta', 'Anna Heim',
      'Anthony Ha', 'Ivan Mehta', 'Jagmeet Singh', 'Kate Park', 'Lauren Forristal', 'Ram Iyer'],
  },
];

const topics = [
  ['oversight', /\b(?:safeguards?|safety|risks?(?! appetite)|self[- ]preservation|whistleblowers?|privacy|regulat\w+|lawsuits?|courts?|security|hack\w*|abuse|fraud|surveillance|oversight|audit\w*|deepfakes?|bias|polic(?:y|ies)|bans?|copyright|harm\w*|lawmakers?|sues?|misuse|ethics)\b/i],
  ['resources', /\b(?:data ?cent(?:er|re)s?|power (?:plants?|grids?|suppl\w+|demand)|electricity|energy|grid|chips?|GPUs?|funding|raises?|invest\w*|infrastructure|compute|water|semiconductors?|processors?)\b/i],
  ['work', /\b(?:workers?|labor|workplace|jobs?|hiring|productivity|layoffs?|automation|teachers?|schools?|education|employees?|doctors?|hospitals?|workforce|wages?|businesses|careers?|customer support)\b/i],
  ['research', /\b(?:research\w*|science|scientists?|stud(?:ies|y)|discover\w*|experiment\w*|medicine|breakthroughs?|mathematic\w*|biology|drug\w*|physics|chemistry|papers?)\b/i],
  ['ability', /\b(?:systems?|models?|agents?|chatbots?|benchmark\w*|tests?|ability|capabilit\w*|cod(?:e|ing)|reason\w*|robots?|generat\w+|videos?|images?|outperform\w*|translation|assistants?|GPT-?\d[\w.-]*)\b/i],
];
const ai = /\b(?:AI|artificial intelligence|machine learning|deep learning|neural net(?:work)?s?|LLMs?|language models?|OpenAI|ChatGPT|GPT-?\d[\w.-]*|Anthropic|Claude (?:Code|Opus|Sonnet|Haiku)|DeepMind|Google['’]s Gemini|Gemini \d+|DeepSeek|Grok|xAI|AI-powered)\b/i;
const excluded = /\b(?:sponsored|sponsorship|paid (?:post|content|partner)|advertorial|promoted|promos?|promotions?|promotional|partner content|opinion|op-ed|commentary|editorial|affiliates?|coupons?|discounts?|gift guide|best deals?|buy now|tickets?|register now|sign up|webinars?|podcasts?|newsletters?|livestream|the download|black friday)\b|% off\b/i;
// The short report covers evidence about how AI works. Avoid graphic or
// sensational headlines, celebrity items, and financial commentary. Continue
// to include safety tests and substantive coverage of human oversight.
const personnel = /\b(?:employee|executive|chief|scientist|researcher|engineer|founder|CEO|CTO|staffer)\s+(?:leaves|quits|joins|steps down|resigns|departs|is leaving)\b/i;
const outsideBrief = /\b(?:apocalypse|doomsday|nightmare|end of the world|extinction|their own existence|suicid\w*|self[- ]harm|SNL|late[- ]night show|celebrity|risk appetite|wall street (?:bets|is betting))\b/i;
const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—' };

function plain(text) {
  return text.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]*>/g, ' ')
    .replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (match, code) => {
      if (!code.startsWith('#')) return Object.hasOwn(entities, code) ? entities[code] : match;
      const n = code[1].toLowerCase() === 'x' ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
    }).replace(/\s+/g, ' ').trim();
}

function fields(item, tag) {
  return Array.from(item.matchAll(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'gi')), m => plain(m[1]));
}

function canonical(raw, feed) {
  if (!URL.canParse(raw)) return null;
  const url = new URL(raw);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port ||
      url.hostname.replace(/^www\./, '') !== feed.domain || url.pathname === '/' ||
      /\/(?:sponsored|opinion|advertorial|deals|brandlab|promo|events|podcasts|newsletters?|partner-content)\//i.test(url.pathname)) return null;
  const host = ['wired.com', 'technologyreview.com'].includes(feed.domain) ? 'www.' + feed.domain : feed.domain;
  return 'https://' + host + url.pathname;
}

function prepare(article, feed, cutoff) {
  const published = Date.parse(article.publishedAt);
  if (!Number.isFinite(published) || published > cutoff || cutoff - published > 10 * 86400000) return null;
  if (typeof article.title !== 'string' || typeof article.author !== 'string') return null;
  const title = plain(article.title);
  const url = canonical(article.url, feed);
  if (!url || !title || title.length > 300 || excluded.test(title) || outsideBrief.test(title)) return null;
  const authors = article.author.replaceAll('’', "'").split(/,\s*|\s+(?:and|&)\s+/i)
    .map(name => feed.writers.find(writer => writer.toLowerCase() === name.trim().toLowerCase()));
  if (!authors.every(Boolean)) return null;
  // A publisher's general tags alone can connect an unrelated headline to
  // the wrong forecast question. Recheck saved stories under this rule too.
  const topic = article.insight ? article.topic : topics.find(([, pattern]) => pattern.test(title))?.[0];
  if (!topics.some(([id]) => id === topic)) return null;
  if (personnel.test(title) && topic !== 'oversight') return null;
  // Keep an unknown publication hour unknown, especially across time zones.
  const publishedAt = /^\d{4}-\d{2}-\d{2}$/.test(article.publishedAt) ? article.publishedAt : new Date(published).toISOString();
  return { title, url, author: authors.join(', '), publisher: feed.name, publishedAt, topic,
    ...(article.insight && { insight: article.insight }) };
}

async function readFeed(feed, fetcher, cutoff) {
  const response = await fetcher(feed.url, {
    signal: AbortSignal.timeout(5000),
    headers: {'User-Agent':'SingularityWatch/1.0 (+https://arewethereyet.now/)', Accept:'application/rss+xml, application/xml, text/xml'},
  });
  if (!response.ok) throw new Error('Feed unavailable');
  // Discard article bodies before reading fields so embedded markup cannot supply a byline or link.
  const xml = (await response.text()).replace(/<(description|content:encoded|content|summary)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
  if (!/<rss\b/i.test(xml) || !/<\/rss>/i.test(xml)) throw new Error('Expected RSS');
  const articles = [];
  for (const [, item] of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const title = fields(item, 'title')[0] ?? '';
    const tags = fields(item, 'category').join(' ');
    if ((!ai.test(title) && !ai.test(tags)) || excluded.test(tags)) continue;
    const creators = fields(item, 'dc:creator');
    const links = [...fields(item, 'feedburner:origLink'), ...fields(item, 'link'), ...fields(item, 'guid')];
    const article = prepare({
      title, url: links.find(link => canonical(link, feed)),
      author: (creators.length ? creators : fields(item, 'author')).join(', '),
      publishedAt: fields(item, 'pubDate')[0] ?? fields(item, 'dc:date')[0],
    }, feed, cutoff);
    if (article) articles.push(article);
  }
  return articles;
}

export async function collectReporting({ now = new Date(), previous, fetcher = fetch } = {}) {
  const cutoff = now.getTime();
  const results = await Promise.allSettled(feeds.map(async feed => {
    try {
      return await readFeed(feed, fetcher, cutoff);
    } catch (error) {
      if (!feed.fallback) throw error;
      return readFeed({...feed, url:feed.fallback}, fetcher, cutoff);
    }
  }));
  const sources = feeds.map(({ name }, index) => ({
    name, status: results[index].status === 'fulfilled' ? 'live' : 'unavailable',
    matches: results[index].value?.length ?? 0,
  }));
  // Reviewed stories take priority. Recheck the dates and authors of saved stories during an outage.
  const articles = [];
  const seenUrls = new Set();
  const seenTitles = new Set();
  const incoming = results.flatMap(result => result.value ?? []);
  const saved = Array.isArray(previous?.articles) ? previous.articles : [];
  for (const entry of [...seeds, ...saved.filter(row => row?.insight), ...incoming, ...saved.filter(row => !row?.insight)]) {
    const feed = feeds.find(feed => feed.name === entry?.publisher);
    if (!feed) continue;
    const article = prepare(entry, feed, cutoff);
    if (!article) continue;
    const url = article.url.replace('https://www.', 'https://').replace(/\/$/, '');
    const title = article.title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ');
    if (seenUrls.has(url) || seenTitles.has(title)) continue;
    seenUrls.add(url);
    seenTitles.add(title);
    articles.push(article);
  }
  articles.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { checkedAt: now.toISOString(), sources, articles: articles.slice(0, 40) };
}
