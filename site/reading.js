import {glossaryEntries} from './front-glossary.js';

// Only original links and bylines come from publishers. Each reading question
// belongs to this site and points to the evidence it takes to change the outlook.
export const questions = {
  ability: ['AI skills', 'Can the same AI do well on different kinds of tests?', '#field'],
  work: ['Everyday use', 'Does the tool help people finish a real job?', '#work'],
  resources: ['Cost and power', 'Could the supply of chips or electricity slow progress?', '#whatif'],
  research: ['Research', 'Can AI help build a better version of itself?', '#stops'],
  oversight: ['Human checks', 'Can people spot and correct the mistakes?', './dashboard.html#oversight'],
};

const publishers = new Set(['arstechnica.com', 'www.wired.com', 'www.technologyreview.com', 'techcrunch.com']);
const html = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const date = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',year:'numeric',timeZone:'America/New_York'});
const dateOnly = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',year:'numeric',timeZone:'UTC'});
const checked = new Intl.DateTimeFormat('en-US', {month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'});

// Pick one related report per assumption. Topic matches are prompts for a
// reader to investigate. They carry no numerical weight in the forecast.
function relatedReading(stories) {
  const paths = [
    [['ability','oversight'], 'Can people count on AI to handle a range of unfamiliar jobs?', 'We look for independent tests of the same tool across different kinds of work.'],
    [['research'], 'Can AI keep improving itself?', 'We look for proof that one improvement helped produce the next. A single success leaves that question open.'],
    [['work','resources'], 'How quickly could improvements reach everyday life?', 'Equipment, energy and people’s willingness to use a tool all affect how quickly a discovery spreads.'],
  ];
  const rows = paths.flatMap(([topics, question, explanation]) => {
    const matches = stories.filter(s => topics.includes(s.topic));
    const story = matches.find(s => s.insight) ?? matches[0];
    if (!story) return [];
    return ['<li><strong>' + question + '</strong> ' + explanation +
      (story.insight ? '<p>' + html(story.insight) + '</p>' : '') +
      '<p>Related reporting by ' + html(story.author) + ' in ' + html(story.publisher) + '</p>' +
      '<a rel="external" href="' + html(story.url) + '">' + html(story.title) + '</a></li>'];
  });
  return rows.length ? '<p>These stories help us question our assumptions. We use published studies and surveys to work out dates.</p><ul>' +
    rows.join('') + '</ul><a href="#reporting">Browse all the reporting</a>' : '';
}

// Keep headlines intact, including when a term also has an inline definition.
const terms = glossaryEntries.filter(term => !['Model','Artificial intelligence (AI)','Estimate','Measurement','Persistence forecast'].includes(term.name))
  .map(term => ({...term,keys:term.aliases.map(alias=>alias.toLowerCase())}));
function explainHeadline(headline) {
  const words = ' ' + headline.toLowerCase().replace(/[^a-z0-9-]+/g, ' ') + ' ';
  const found = terms.filter(t=>t.keys.some(key => words.includes(' ' + key + ' '))).slice(0,3);
  if (!found.length) return '';
  const entries = found.map(t=>'<dt>' + html(t.name) + '</dt><dd>' + html(t.description) + '</dd>').join('');
  const label = found.length === 1 ? 'What does “' + html(found[0].name) + '” mean?' : 'Explain the terms in this headline';
  return '<details class="headline-terms"><summary>' + label + '</summary><dl>' + entries + '</dl></details>';
}

const localDay = new Intl.DateTimeFormat('sv-SE', {year:'numeric',month:'2-digit',day:'2-digit',timeZone:'America/New_York'});
function dayKey(story) {
  const time = Date.parse(story?.publishedAt);
  if (!Number.isFinite(time)) return '';
  return story.publishedAt.length === 10 ? story.publishedAt : localDay.format(time);
}

export function readingList(reporting) {
  const valid = [];
  const articles = [];
  // Readers see the latest New York day first. Within a day, lead with
  // explanatory notes while retaining the original order of other links.
  const ordered = [...(reporting?.articles ?? [])].filter(Boolean).sort((a,b) =>
    dayKey(b).localeCompare(dayKey(a)) || Number(Boolean(b.insight)) - Number(Boolean(a.insight)));
  for (const story of ordered) {
    if (!Object.hasOwn(questions, story.topic) || !story.author || !story.title || !story.publisher ||
        !Number.isFinite(Date.parse(story.publishedAt))) continue;
    let link;
    try { link = new URL(story.url); } catch { continue; }
    if (link.protocol !== 'https:' || link.username || link.password || link.port || !publishers.has(link.hostname)) continue;
    valid.push({...story,url:link.href});
    const [topic, question, destination] = questions[story.topic];
    const day = (story.publishedAt.length === 10 ? dateOnly : date).format(Date.parse(story.publishedAt));
    articles.push(`<li data-topic="${story.topic}">
      <p class="byline"><time datetime="${html(story.publishedAt)}">${day}</time> · ${html(story.author)} · ${html(story.publisher)}</p>
      <h3><a href="${html(link.href)}" rel="external">${html(story.title)}</a></h3>
      <p class="insight"><strong>${html(topic)}</strong> · ${html(story.insight || question)} <a href="${destination}">Explore ${topic === 'AI skills' ? topic : html(topic.toLowerCase())}</a></p>
      ${explainHeadline(story.title)}
    </li>`);
  }
  const live = reporting?.sources?.filter(source => source.status === 'live').length ?? 0;
  const now = Date.parse(reporting?.checkedAt);
  const today = Number.isFinite(now) ? valid.filter(s => dayKey(s) === localDay.format(now)).length : 0;
  let status = 'Selected reporting from recent days.';
  if (Number.isFinite(Date.parse(reporting?.checkedAt))) {
    const sources = reporting.sources?.length ?? 0;
    status = live ? 'Articles checked ' + checked.format(now) + '. ' +
      (today ? today + ' published that day. ' : '') +
      (live < sources ? 'We reached ' + live + ' of ' + sources + ' news sources and will retry the others.' : '') :
      'News feeds are temporarily unavailable. Showing previously collected articles.';
  }
  return {
    count: articles.length,
    related: relatedReading(valid),
    label: articles.length === 1 ? '1 article' : articles.length + ' articles',
    markup: '<p class="reading-status">' + status + '</p>' + (articles.length ?
      '<ol class="story-list">' + articles.join('') + '</ol>' :
      '<p>No recent articles with a confirmed reporter byline. We’ll check again next hour.</p>'),
  };
}

export function connectReading() {
  const list = document.getElementById('reading-list');
  const count = document.getElementById('reading-count');
  const related = document.getElementById('forecast-stories');
  const select = document.getElementById('reading-topic');
  const empty = document.getElementById('reading-empty');
  const more = document.getElementById('reading-more');
  const apply = () => {
    const choices = [...list.querySelectorAll('li')];
    let matches = 0;
    for (const row of choices) {
      const match = !select.value || row.dataset.topic === select.value;
      if (match) matches++;
      row.hidden = !match || (matches > 5 && more.getAttribute('aria-expanded') !== 'true');
    }
    empty.hidden = matches > 0;
    more.hidden = matches <= 5;
    more.textContent = more.getAttribute('aria-expanded') === 'true' ? 'Show fewer articles' : 'Show all ' + matches + ' articles';
  };
  for (const [key, [name]] of Object.entries(questions)) select.add(new Option(name,key));
  document.getElementById('reading-picker').hidden = false;
  select.addEventListener('change', () => { more.setAttribute('aria-expanded', 'false'); apply(); });
  more.addEventListener('click', () => {
    more.setAttribute('aria-expanded', String(more.getAttribute('aria-expanded') !== 'true'));
    apply();
  });
  apply();
  // Preserve the selected topic and position if an edition arrives while reading.
  return reporting => {
    if (!reporting) return;
    const result = readingList(reporting);
    const focused = document.activeElement;
    const rowUrl = el => el.closest('li')?.querySelector('h3 a')?.href;
    const inList = list.contains(focused);
    const inRelated = related.contains(focused);
    const current = rowUrl(focused);
    const open = new Set([...list.querySelectorAll('details[open]')].map(rowUrl));
    list.innerHTML = result.markup;
    for (const details of list.querySelectorAll('details')) details.open = open.has(rowUrl(details));
    related.innerHTML = result.related;
    related.parentElement.hidden = !result.related;
    count.textContent = result.label;
    apply();
    if (inList || inRelated) {
      const root = inList ? list : related;
      const target = [...root.querySelectorAll('a, summary')].find(node =>
        (!inList || rowUrl(node) === current) && node.tagName === focused.tagName &&
        node.href === focused.href && !node.closest('[hidden]'));
      const fallback = inList || !result.related ? select : root.parentElement.querySelector('summary');
      (target ?? fallback).focus({preventScroll:true});
    }
  };
}
