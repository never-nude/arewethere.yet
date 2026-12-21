import { entries, installGlossary } from './glossary.js';

const briefingTerms = [
  ['superhuman AI researcher|superhuman AI researchers|SAR', 'Superhuman AI researcher', 'For this forecast, an AI would automate all coding on an AI research project and choose experiments as well as its best human researchers.'],
  ['evidence score|evidence index|evidence points', 'Evidence score', 'A milestone can earn a score after independent reviewers assess every required criterion for the same system or lineage. Each criterion counts equally.'],
  ['compute|training compute|computing power|training computation', 'Compute', 'The computing work used to train or run AI. The Watch tracks how much calculation went into training a leading model.'],
  ['play-money market|play-money forecast|prediction market', 'Prediction market', 'People trade on whether a future event will happen. The play-money market tracked here uses virtual money, and its price records participants’ expectations.'],
  ['50/50 date|50/50 dates|median forecast|median forecasts|median date|median dates', 'A forecaster’s median date', 'The forecaster thinks the event is equally likely to happen before or after this date. Each forecaster can choose a different date.'],
];

// Common words belong in search without a distracting button on every mention.
const lookupOnly = [
  ['forecast|forecasts|prediction|predictions', 'Forecast', 'An estimate of what could happen based on the information available now. A new result can change it.'],
  ['estimate|estimates', 'Estimate', 'A best approximation when the exact answer is unknown. A forecast year is always uncertain.'],
  ['measurement|measurements|observation|observations', 'Measurement', 'Something researchers recorded in a test or study, such as how many questions an AI answered correctly.'],
  ['assumption|assumptions', 'Assumption', 'An idea taken as a starting point for a calculation, such as how quickly people will adopt a new technology.'],
  ['scenario|scenarios', 'Scenario', 'One possible future. You can change a starting assumption, like how much electricity is available, to see how the result changes.'],
  ['milestone|milestones', 'Milestone', 'A major step in what AI can do. The Watch checks evidence against a set of requirements before calling a step complete.'],
  ['edition|editions|checkpoint|checkpoints', 'Edition', 'A saved assessment from one check of the evidence. You can revisit past editions to see what changed.'],
  ['training|train', 'Training', 'The process of teaching an AI to recognize patterns by giving it examples and adjusting how it responds.'],
  ['success rate|success rates', 'Success rate', 'How often an AI completes a task correctly. At an 80% success rate, you would expect about eight successes in ten similar attempts.'],
  ['reliability', 'Reliability', 'How consistently a system succeeds when asked to do similar work again. One impressive result tells us very little about reliability.'],
  ['median', 'Median', 'The middle value after arranging a set of numbers in order. For 2, 4 and 15, the median is 4.'],
  ['persistence|baseline', 'Persistence forecast', 'A simple comparison that predicts the next reading will match the last one. It helps check whether a more complex method improves predictions.'],
  ['projection|projections|extrapolation', 'Projection', 'A calculation that carries a pattern into the future. It depends on that pattern continuing.'],
  ['threshold|thresholds', 'Threshold', 'A level that has to be reached, such as a target of eight correct answers out of ten.'],
  ['model|models', 'Model', 'An AI model is a program that learns from examples. A forecasting model is a set of rules for turning information into an estimate.'],
  ['epoch ai|epoch', 'Epoch AI', 'A research organization that tracks AI tests, computing resources and costs. It publishes the combined scores shown on this site.'],
  ['scenario simulator|simulator', 'Scenario simulator', 'The controls that let you try different assumptions. They change your example while leaving the published forecast alone.'],
];

export const glossaryEntries = [...entries, ...briefingTerms, ...lookupOnly].map(([aliases, name, description]) => ({
  name, description, aliases: aliases === 'artificial intelligence' ? ['AI', aliases] : aliases.split('|'),
})).sort((a, b) => a.name.localeCompare(b.name, 'en'));

export function installBriefingGlossary(root) {
  installGlossary(root, {
    additionalEntries: briefingTerms,
    inlineButtons: true,
    // Keep links, checklist toggles, and the publication’s name single-purpose.
    skipSelector: 'h1, h2, h3, h4, a, button, summary, label, .front-term-hint, .observatory-field, .mc-sr, .mc-catalog-table thead, #edition, #next-check',
  });
}
