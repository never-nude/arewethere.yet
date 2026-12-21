import test from 'node:test';
import assert from 'node:assert/strict';
import {editionKey, refreshPlan} from '../site/edition-refresh.js';
import {readingList} from '../site/reading.js';
import {dailyBrief} from '../site/home-reading.js';
import {reviewedResults} from '../site/reviewed-results.js';
import {hourlyStart} from '../site/checkpoint-schedule.js';
import seeds from '../src/reading-list.json' with {type:'json'};
import ledger from '../src/observatory-ledger.json' with {type:'json'};

test('an open tab retries pending, delayed and offline editions, then resumes the normal schedule', () => {
  const stamp = Date.parse(hourlyStart);
  const minutes = n => n * 60000;
  const previous = '2026-12-21T14:30:00Z';
  assert.equal(refreshPlan(previous,stamp - minutes(10)).pending, false);
  assert.equal(refreshPlan(previous,stamp + minutes(1)).delay, minutes(3));
  assert.equal(refreshPlan(previous,stamp + minutes(32)).late, true);
  assert.equal(refreshPlan(previous,stamp + minutes(32),true).delay, minutes(2));
  assert.equal(refreshPlan(hourlyStart,stamp + minutes(32)).pending, false);
  assert.equal(refreshPlan(hourlyStart,stamp + minutes(32)).delay, minutes(32));
});

test('the reader retains a verified record on stale, incomplete or invalid responses and sees a new reading list', () => {
  const feed = {schemaVersion:2,status:'validated',currentRecord:{checkpointAt:hourlyStart,sha256:'a'.repeat(64)},
    assessment:{checkpointAt:hourlyStart,forecasts:[],observations:[],milestones:[]}};
  assert.throws(() => editionKey(feed,'2026-12-21T18:47:00Z'), /older/);
  assert.throws(() => editionKey({...feed,status:'invalid'}), /Incomplete/);
  assert.throws(() => editionKey({...feed,assessment:{}}), /Incomplete/);
  assert.notEqual(editionKey(feed),editionKey({...feed,reporting:{checkedAt:hourlyStart}}));
});

test('the front page distinguishes changes in the estimate from the timing of each check', () => {
  const view = {edition:hourlyStart,forecast:{year:2062}};
  const brief = previousYear => dailyBrief(view,{milestones:[{id:'singularity',previousYear}]});
  assert.equal(brief(2062).headline,'The AI forecast is steady.');
  assert.doesNotMatch(brief(2062).comparison,/2062/);
  assert.match(brief(2064).headline,/earlier/);
  assert.match(brief(2060).headline,/later/);
  assert.match(brief(null).headline,/look at AI/);
});

test('reading links show attributed stories, dates and our take without publishing unsafe URLs or markup', () => {
  const story = seeds[0];
  const badLinks = ['#', 'https://example.net/', 'javascript:alert(1)', 'https://user@techcrunch.com/path'];
  const list = readingList({articles:[...seeds,...badLinks.map(url=>({...story,url})),{...story,author:''}]});
  assert.equal(list.count,seeds.length);
  assert.ok(list.markup.includes(story.author));
  assert.ok(list.markup.includes(story.insight));
  const escaped = readingList({articles:[{...story,title:'<img src=x> & "quotes"'}]});
  assert.doesNotMatch(escaped.markup,/<img/);
  assert.match(escaped.markup,/&lt;img src=x&gt;/);
});

test('paired results require matching dates and systems, including when reviewing archived data', () => {
  const {puzzles,math} = reviewedResults(ledger.observations);
  assert.ok(puzzles.standard.value !== puzzles.adapter.value && Number.isInteger(math.jointSolutions));
  assert.equal(reviewedResults([puzzles.standard,{...puzzles.adapter,system:'another'}]).puzzles,undefined);
  assert.equal(reviewedResults([puzzles.standard,{...puzzles.adapter,referenceOn:'2025-01-01'}]).puzzles,undefined);
});

test('stories connect to forecast questions and definitions without changing quoted headlines', () => {
  const item = {...seeds[0],title:'What could an AI agent do?',topic:'work'};
  const list = readingList({articles:[item,{...item,topic:'ability',url:'https://example.com/'}]});
  assert.ok(list.related.includes(item.author) && list.related.includes(item.url));
  assert.doesNotMatch(list.related,/example.com/);
  assert.match(list.markup,/What could an AI agent do[?]<\/a>/);
  assert.match(list.markup,/What does “AI agent” mean/);
  assert.equal(readingList().related,'');
});

test('plain-language notes lead each New York news day without displacing newer days', () => {
  const story = seeds[0];
  const list = readingList({articles:[
    {...story,title:'Late headline',publishedAt:'2026-12-22T03:30:00Z',insight:undefined},
    {...story,title:'Next morning',publishedAt:'2026-12-22T13:00:00Z',insight:undefined},
    {...story,title:'Reviewed headline',publishedAt:'2026-12-21'},
  ]});
  assert.ok(list.markup.indexOf('Next morning') < list.markup.indexOf('Reviewed headline'));
  assert.ok(list.markup.indexOf('Reviewed headline') < list.markup.indexOf('Late headline'));
});
