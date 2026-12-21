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

export function readingList(reporting) {
  const articles = [];
  for (const story of reporting?.articles ?? []) {
    if (!Object.hasOwn(questions, story.topic) || !story.author || !story.title || !story.publisher ||
        !Number.isFinite(Date.parse(story.publishedAt))) continue;
    let link;
    try { link = new URL(story.url); } catch { continue; }
    if (link.protocol !== 'https:' || link.username || link.password || link.port || !publishers.has(link.hostname)) continue;
    const [topic, question, destination] = questions[story.topic];
    const day = (story.publishedAt.length === 10 ? dateOnly : date).format(Date.parse(story.publishedAt));
    articles.push(`<li data-topic="${story.topic}">
      <p class="byline"><time datetime="${html(story.publishedAt)}">${day}</time> · ${html(story.author)} · ${html(story.publisher)}</p>
      <h3><a href="${html(link.href)}" rel="external">${html(story.title)}</a></h3>
      <p class="insight"><strong>${html(topic)}</strong> · ${html(story.insight || question)} <a href="${destination}">Explore ${html(topic.toLowerCase())}</a></p>
    </li>`);
  }
  const live = reporting?.sources?.filter(source => source.status === 'live').length ?? 0;
  let status = 'Selected reporting from recent days.';
  if (Number.isFinite(Date.parse(reporting?.checkedAt))) {
    status = live ? 'Articles checked ' + checked.format(Date.parse(reporting.checkedAt)) + '.' :
      'News feeds are temporarily unavailable. Showing previously collected articles.';
  }
  return {
    count: articles.length,
    label: articles.length === 1 ? '1 article' : articles.length + ' articles',
    markup: '<p class="reading-status">' + status + '</p>' + (articles.length ?
      '<ol class="story-list">' + articles.join('') + '</ol>' :
      '<p>No recent articles with a confirmed reporter byline. We’ll check again next hour.</p>'),
  };
}

export function connectReading() {
  const list = document.getElementById('reading-list');
  const count = document.getElementById('reading-count');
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
    const focused = list.contains(document.activeElement) ? document.activeElement.href : null;
    list.innerHTML = result.markup;
    count.textContent = result.label;
    apply();
    if (focused) {
      const link = [...list.querySelectorAll('a')].find(a => a.href === focused && !a.closest('[hidden]'));
      (link ?? select).focus({preventScroll:true});
    }
  };
}
