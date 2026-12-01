import assert from 'node:assert/strict';
import test from 'node:test';

import { buildTxRun, compactRange, formatDuration, isLegacyRunCaption } from './tx-run';

let n = 0;
const k = () => `k${++n}`;

function sampleRun(overrides: Record<string, unknown> = {}) {
  return {
    _type: 'runChart',
    _key: 'sample',
    start: '01:49',
    timeZone: 'Central Time',
    groups: [
      { _key: k(), key: 'me', label: 'Me' },
      { _key: k(), key: 'scouts', label: 'Scouts' },
      { _key: k(), key: 'design', label: 'Design' },
      { _key: k(), key: 'pick', label: 'Pick' },
      { _key: k(), key: 'part-a', label: 'Part A', heading: 'Two Parts, Built Side by Side' },
      { _key: k(), key: 'part-b', label: 'Part B' },
      { _key: k(), key: 'assemble', label: 'Assemble' },
      { _key: k(), key: 'final', label: 'Final Reviews' },
      { _key: k(), key: 'fix', label: 'Fix' },
    ],
    categories: [
      { _key: k(), key: 'm1', label: 'Maker One' },
      { _key: k(), key: 'm2', label: 'Maker Two' },
      { _key: k(), key: 'm3', label: 'Maker Three' },
    ],
    lanes: [
      { _key: k(), key: 'me', label: 'Me', group: 'me' },
      { _key: k(), key: 's1', label: 'Scout 1', group: 'scouts' },
      { _key: k(), key: 's2', label: 'Scout 2', group: 'scouts' },
      { _key: k(), key: 'd1', label: 'Architect', group: 'design' },
      { _key: k(), key: 'd2', label: 'Designer', group: 'design' },
      { _key: k(), key: 'pk', label: 'Pick', group: 'pick' },
      { _key: k(), key: 'a-b1', label: 'Builder 1', group: 'part-a' },
      { _key: k(), key: 'a-b2', label: 'Builder 2', group: 'part-a' },
      { _key: k(), key: 'a-pk', label: 'Pick', group: 'part-a' },
      { _key: k(), key: 'a-r1', label: 'Reviewer 1', group: 'part-a', thin: true },
      { _key: k(), key: 'a-r2', label: 'Reviewer 2', group: 'part-a', thin: true },
      { _key: k(), key: 'b-b1', label: 'Builder 1', group: 'part-b' },
      { _key: k(), key: 'b-b2', label: 'Builder 2', group: 'part-b' },
      { _key: k(), key: 'b-pk', label: 'Pick', group: 'part-b' },
      { _key: k(), key: 'b-r1', label: 'Reviewer 1', group: 'part-b', thin: true },
      { _key: k(), key: 'b-r2', label: 'Reviewer 2', group: 'part-b', thin: true },
      { _key: k(), key: 'asm', label: 'Assemble', group: 'assemble' },
      { _key: k(), key: 'f1', label: 'Reviewer 1', group: 'final', thin: true },
      { _key: k(), key: 'f2', label: 'Reviewer 2', group: 'final', thin: true },
      { _key: k(), key: 'fx', label: 'Fix', group: 'fix' },
    ],
    spans: [
      { _key: k(), lane: 's1', start: '01:57', end: '02:13', category: 'm2' },
      { _key: k(), lane: 's2', start: '01:58', end: '02:15', category: 'm3' },
      { _key: k(), lane: 'd1', start: '02:27', end: '02:46', category: 'm1' },
      { _key: k(), lane: 'd2', start: '02:27', end: '02:43', category: 'm3' },
      { _key: k(), lane: 'pk', start: '02:51', end: '03:01', category: 'm1' },
      // Part A — 2 rounds, m1 builds, m2+m3 review (cross-company)
      { _key: k(), lane: 'a-b1', start: '03:10', end: '03:38', category: 'm1' },
      { _key: k(), lane: 'a-b2', start: '03:10', end: '03:40', category: 'm1' },
      { _key: k(), lane: 'a-pk', start: '03:48', end: '04:00', category: 'm1' },
      { _key: k(), lane: 'a-r1', start: '04:03', end: '04:10', category: 'm2' },
      { _key: k(), lane: 'a-r2', start: '04:15', end: '04:28', category: 'm3' },
      { _key: k(), lane: 'a-b1', start: '04:54', end: '05:13', category: 'm1' },
      { _key: k(), lane: 'a-b2', start: '05:03', end: '05:27', category: 'm1' },
      { _key: k(), lane: 'a-pk', start: '05:39', end: '05:46', category: 'm1' },
      { _key: k(), lane: 'a-r1', start: '05:49', end: '05:54', category: 'm2' },
      { _key: k(), lane: 'a-r2', start: '05:50', end: '06:07', category: 'm3' },
      // Part B — 2 rounds, m3 builds, m1+m2 review (cross-company flip)
      { _key: k(), lane: 'b-b1', start: '03:10', end: '03:33', category: 'm3' },
      { _key: k(), lane: 'b-b2', start: '03:10', end: '03:42', category: 'm3' },
      { _key: k(), lane: 'b-pk', start: '03:48', end: '04:16', category: 'm3' },
      { _key: k(), lane: 'b-r1', start: '04:42', end: '04:46', category: 'm2' },
      { _key: k(), lane: 'b-r2', start: '05:02', end: '05:08', category: 'm1' },
      { _key: k(), lane: 'b-b1', start: '06:14', end: '06:42', category: 'm3' },
      { _key: k(), lane: 'b-b2', start: '06:45', end: '07:00', category: 'm3' },
      { _key: k(), lane: 'b-pk', start: '07:10', end: '07:27', category: 'm3' },
      { _key: k(), lane: 'b-r1', start: '07:32', end: '07:35', category: 'm1' },
      { _key: k(), lane: 'b-r2', start: '07:38', end: '07:41', category: 'm2' },
      // Closing
      { _key: k(), lane: 'asm', start: '09:32', end: '10:14', category: 'm1' },
      { _key: k(), lane: 'f1', start: '10:14', end: '10:33', category: 'm2' },
      { _key: k(), lane: 'f2', start: '10:14', end: '10:58', category: 'm3' },
      { _key: k(), lane: 'fx', start: '11:00', end: '12:34', category: 'm1' },
    ],
    markers: [
      { _key: k(), lane: 'me', time: '01:49', kind: 'accent', label: 'The Prompt' },
      { _key: k(), lane: 'me', time: '01:55', kind: 'dot' },
      { _key: k(), lane: 'me', time: '09:41', kind: 'dot' },
      { _key: k(), lane: 'me', time: '11:23', kind: 'dot' },
    ],
    milestones: [
      { _key: k(), time: '01:49', label: 'The Prompt' },
      { _key: k(), time: '02:59', label: 'First Code' },
      { _key: k(), time: '10:21', label: 'Private Preview' },
      { _key: k(), time: '12:58', label: 'Delivered' },
      { _key: k(), time: '18:24', label: 'In Production' },
    ],
    ...overrides,
  };
}

test('formatDuration and compactRange format clocks cleanly', () => {
  assert.equal(formatDuration(669), '11h 09m');
  assert.equal(formatDuration(466), '7h 46m');
  assert.equal(formatDuration(45), '45m');
  assert.equal(compactRange(190, 367), '3:10–6:07');
  assert.equal(compactRange(660, 754), '11:00–12:34');
});

test('buildTxRun derives expansion structure, cross-company reviews, quiet gap, and readout', () => {
  const model = buildTxRun(sampleRun())!;
  assert.ok(model);
  assert.equal(model.agentCount, 19);
  assert.equal(model.turnCount, 29);
  assert.equal(model.workTurns, 19);
  assert.equal(model.reviewTurns, 10);
  assert.equal(model.durationLabel, '11h 09m');
  assert.equal(model.startLabel, '1:49 AM');
  assert.equal(model.endLabel, '12:58 PM');

  assert.deepEqual(model.openStages.map((s) => [s.label, s.agents]), [
    ['Scouts', 2],
    ['Design', 2],
    ['Pick', 1],
  ]);
  assert.equal(model.parts.length, 2);
  assert.equal(model.partRounds, 2);
  assert.equal(model.allPartsCrossCompany, true);
  assert.deepEqual(model.parts[0].builderMakers, ['Maker One']);
  assert.deepEqual(model.parts[0].reviewerMakers, ['Maker Two', 'Maker Three']);
  assert.deepEqual(model.parts[1].builderMakers, ['Maker Three']);
  assert.deepEqual(model.parts[1].reviewerMakers, ['Maker One', 'Maker Two']);

  assert.deepEqual(model.closeStages.map((s) => [s.label, s.agents, s.allReview]), [
    ['Assemble', 1, false],
    ['Final Reviews', 2, true],
    ['Fix', 1, false],
  ]);

  assert.ok(model.quietGap);
  assert.equal(model.quietGap.durationLabel, '7h 46m');
  assert.equal(model.quietGap.turnsDoneBeforeEnd, 25);

  assert.equal(model.delivered?.label, 'Delivered');
  assert.equal(model.delivered?.timeLabel, '12:58 PM');
  assert.deepEqual(model.later, [{ timeLabel: '6:24 PM', label: 'In Production' }]);

  // Abstracted grammar expression derives counts without exposing private goals or model names
  assert.deepEqual(model.expression.open.map((t) => t.text), ['p(2 scouts)', 'p(2 design)', 'pick']);
  assert.equal(model.expression.parts?.text, 'p(2 parts × t(2, p(2 rivals), pick, p(2 review)))');
  assert.deepEqual(model.expression.close.map((t) => t.text), ['assemble', 'p(2 final reviews)', 'fix']);

  // Odometer starts at 0 and ends on all turns done at exact delivery time
  assert.equal(model.readout[0].clock, '1:49 AM');
  assert.equal(model.readout[0].done, 0);
  assert.equal(model.readout.at(-1)?.clock, '12:58 PM');
  assert.equal(model.readout.at(-1)?.done, 29);

  // Every span has one unique trace bar (never duplicated)
  assert.equal(model.traceBars.length, 29);
});

test('buildTxRun detects same-company overlap inside a part honestly', () => {
  const base = sampleRun();
  // Make Part A's Reviewer 1 use Maker One (same as its builders)
  const spans = base.spans.map((s) => (s.lane === 'a-r1' ? { ...s, category: 'm1' } : s));
  const model = buildTxRun({ ...base, spans })!;
  assert.equal(model.parts[0].crossCompany, false);
  assert.equal(model.parts[1].crossCompany, true);
  assert.equal(model.allPartsCrossCompany, false);
});

test('buildTxRun handles simple single-group runs and malformed inputs without throwing', () => {
  for (const bad of [null, undefined, 0, 'bad', {}, { start: 'nope' }, { start: '08:00', spans: [] }]) {
    assert.equal(buildTxRun(bad), null);
  }
  const tiny = buildTxRun({
    _type: 'runChart',
    _key: 'tiny',
    start: '08:30',
    groups: [{ _key: 'g1', key: 'g1', label: 'Build' }],
    categories: [{ _key: 'c1', key: 'c1', label: 'Maker A' }],
    lanes: [{ _key: 'l1', key: 'l1', label: 'Agent 1', group: 'g1' }],
    spans: [{ _key: 's1', lane: 'l1', start: '09:00', end: '08:15', category: 'c1' }],
  })!;
  assert.ok(tiny);
  assert.equal(tiny.agentCount, 1);
  assert.equal(tiny.turnCount, 1);
  assert.equal(tiny.parts.length, 0);
  assert.equal(tiny.openStages.length, 1);
  assert.equal(tiny.readout.at(-1)?.done, 1);
});

test('isLegacyRunCaption spots the old row-per-agent Gantt caption and preserves custom captions', () => {
  assert.equal(
    isLegacyRunCaption(
      'cb196379931f',
      'Each row is one agent from the plan, and each bar is one of its turns, drawn at its real start and finish.'
    ),
    true
  );
  assert.equal(isLegacyRunCaption('cb196379931f', 'Custom author caption.'), false);
  assert.equal(isLegacyRunCaption('other', 'Each bar is one turn.'), false);
});
