// Explicit browser-test process only. No application endpoint can change these states.
import { readFileSync, watchFile } from 'node:fs';
import { examples } from './answer-keys.mjs';

if (process.env.NODE_ENV !== 'development' || process.env.MAHAVIRAA_RESULTS_BROWSER_CHECKS !== '1' ||
    !process.env.MAHAVIRAA_RESULTS_HOMEPAGE_FIXTURE) throw new Error('Local fictional homepage tests only');

const complete = { examEndsAt: '2026-12-20T13:00:00+05:30' }; // Fictional test boundary only.
const post = '2026-12-20T15:00:00+05:30';
const scenarios = {
  pre: { at: '2026-12-19T10:00:00+05:30', publication: 'off' },
  day: { at: '2026-12-20T10:00:00+05:30', publication: 'off' },
  'date-passed': { at: '2026-12-21T10:00:00+05:30', publication: 'off' },
  completed: { at: post, schedule: complete, publication: 'off', hall: true },
  provisional: { at: post, schedule: complete, publication: 'provisional', hall: true, keys: true },
  final: { at: post, schedule: complete, publication: 'final', hall: true, keys: true },
  unavailable: { at: post, schedule: complete, publication: 'invalid-fixture', hall: true, keys: true },
  withdrawn: { at: post, schedule: complete, publication: 'off', hall: true, keys: true },
  'results-only': { at: post, schedule: complete, publication: 'provisional' },
  'pre-provisional': { at: '2026-12-19T10:00:00+05:30', publication: 'provisional' },
};
let epoch;
function update() {
  const { state } = JSON.parse(readFileSync(process.env.MAHAVIRAA_RESULTS_HOMEPAGE_FIXTURE, 'utf8'));
  if (!Object.hasOwn(scenarios, state)) throw new Error('Unknown fictional state');
  const fixture = scenarios[state];
  process.env.MAHAVIRAA_RESULTS_PUBLICATION = 'off';
  process.env.MAHAVIRAA_RESULTS_DEMO_PUBLICATION = fixture.publication;
  process.env.MAHAVIRAA_EXAM_LIFECYCLE_CONFIG = fixture.schedule ? JSON.stringify(fixture.schedule) : '';
  process.env.MAHAVIRAA_ANSWER_KEYS_CONFIG = JSON.stringify(fixture.keys ? examples.multiple : examples.unreleased);
  process.env.MAHAVIRAA_DEMO = String(!!fixture.hall);
  process.env.MAHAVIRAA_HALL_TICKET_MODE = fixture.hall ? 'mock' : 'off';
  epoch = Date.parse(fixture.at);
}
update(); Date.now = () => epoch;
watchFile(process.env.MAHAVIRAA_RESULTS_HOMEPAGE_FIXTURE, { interval: 100 }, update);
