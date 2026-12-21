// The homepage uses the dates in the issued outlook, including its open cases.
// Neither the diagram nor the plain-language explanation produces new forecast years.
export function homeReading(view, outlook, fallbackRange = '') {
  const row = outlook?.milestones?.find(item => item.id === 'singularity');
  const input = outlook?.pace?.referenceInputs;
  const year = view.forecast?.year;
  const faster = view.forecast?.faster?.year;
  const from = view.nowYear;
  const end = view.horizonYear;
  const position = n => Number.isInteger(n) && n >= from && n <= end && end > from
    ? Math.round(10000 * (n - from) / (end - from)) / 100 : null;
  const range = row?.range;
  let spread = fallbackRange;
  if (!view.arrived && Number.isInteger(range?.low) && Number.isInteger(range.high) && range.high > range.low) {
    spread = 'Other estimates span ' + range.low + ' to ' + range.high + '.' +
      (row.beyondHorizonPathCount ? ' It might never happen.' : '');
  }
  let why = 'We compare expert surveys with tests of what AI can do. The dates depend on how quickly useful discoveries spread beyond research labs.';
  if (row?.status === 'Scenario estimate' && Number.isInteger(year) &&
      Number.isInteger(input?.agiYear) && Number.isFinite(input.speedupLagYears) &&
      Math.round(input.agiYear + input.speedupLagYears) === year) {
    why = 'Our main estimate assumes AI could handle many unfamiliar jobs as well as a skilled person by ' +
      input.agiYear + '. We then allow about ' + Math.round(input.speedupLagYears) +
      ' years for that progress to spread across society. Both numbers come from forecasts and could change.';
  }
  if (Number.isInteger(faster) && faster < year) {
    why += ' The ' + faster + ' estimate assumes AI research speeds up and its benefits spread sooner.';
  }
  return {from, end, main:position(year), alternative:position(faster), spread, why};
}

const reportDate = new Intl.DateTimeFormat('en-US', {
  weekday:'long', month:'long', day:'numeric', year:'numeric', timeZone:'America/New_York',
});

export function dailyBrief(view, outlook) {
  const row = outlook?.milestones?.find(item => item.id === 'singularity');
  const year = view.forecast?.year;
  const previous = row?.previousYear;
  const known = Number.isInteger(year) && Number.isInteger(previous);
  const headline = view.arrived ? 'The evidence meets our definition.' :
    !known ? 'A look at AI progress.' :
    year === previous ? 'The AI forecast is steady.' :
    year < previous ? 'The AI forecast moved earlier.' : 'The AI forecast moved later.';
  const comparison = view.arrived ? '' : !known ? 'The exact timing remains uncertain.' :
    year === previous ? (row?.change?.includes('scenario range changed')
      ? 'Our main estimate is the same, but the range of possible dates has changed.' :
        'Our main estimate is the same as it was at the last check.') :
      'Our main estimate moved from ' + previous + ' to ' + year + '. Dates this far out are uncertain.';
  const example = view.work?.find(row => row.id === 'service-issues-resolved');
  return {
    date:reportDate.format(Date.parse(view.checkedAt ?? view.edition)), headline, comparison,
    example:example && {
      improvement:example.say[1], rows:example.rows, year:example.year, url:example.url,
    },
  };
}
