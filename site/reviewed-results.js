// A comparison needs both setups for the same model, test and release.
// Use the assessment's dated observations, including when replaying an older edition.
export function reviewedResults(observations = []) {
  const newest = (a, b) => b.referenceOn.localeCompare(a.referenceOn);
  const usable = observations.filter(o => o.referenceOn && Number.isFinite(o.value) && /^https:\/\//.test(o.sourceUrl));
  const math = usable.filter(o => o.id?.startsWith('frontiermath-open-problems-')).sort(newest)[0];
  const standard = usable.filter(o => /^arc-agi-3-.*-standard$/.test(o.id)).sort(newest);
  let puzzles;
  for (const row of standard) {
    const adapter = usable.find(o => o.id === row.id.replace(/-standard$/, '-adapter') &&
      o.referenceOn === row.referenceOn && o.system === row.system && o.sourceUrl === row.sourceUrl);
    if (adapter) { puzzles = {standard: row, adapter}; break; }
  }
  return {math, puzzles};
}

export function reviewedSources(sources, observations) {
  const {math, puzzles} = reviewedResults(observations);
  return sources.map(source => {
    if (source.id === 'epoch-frontiermath' && Number.isInteger(math?.jointSolutions)) {
      return {...source, dataThrough:math.referenceOn, locator:'Status filters on the public problem list',
        finding:'Epoch AI credits AI alone with ' + math.value + ' ' + math.unit + '. People working with AI solved another ' + math.jointSolutions + '.'};
    }
    if (source.id === 'arc-agi-3' && puzzles && puzzles.standard.referenceOn > source.modelReleaseOn) {
      const {standard, adapter} = puzzles;
      const date = standard.retrievedAt?.slice(0, 10) ?? standard.referenceOn;
      return {...source, title:'ARC Prize · ' + standard.system + ' on interactive puzzles', url:standard.sourceUrl,
        availableBy:date, dataThrough:date, modelReleaseOn:standard.referenceOn,
        finding:standard.system + ' scored ' + standard.value + '% on ARC-AGI-3 in the standard setup and ' +
          adapter.value + '% with the maker’s custom setup. Both used the highest reasoning setting.'};
    }
    return source;
  });
}
