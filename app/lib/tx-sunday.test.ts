import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import type { TxSundayPayload } from '@/app/types/tx-sunday';

import { parseClock } from './post-figures';
import { runMinutes } from './run-chart';
import {
  buildSundayPayload,
  formatDuration,
  isSundayRunBlock,
  resolveSundayCaption,
  SUNDAY_COPY,
  SUNDAY_RUN_KEY,
  TX_STEP_COUNT,
} from './tx-sunday';

/**
 * Optional audit against the archived run's stored block. Off by default (the
 * file is not in this repo); set TX_SUNDAY_BLOCK to the path of a copy of the
 * stored runChart block JSON to run it.
 */
const REAL_BLOCK_PATH = process.env.TX_SUNDAY_BLOCK ?? '';

/** Self-contained Sunday-shaped fixture so CI passes anywhere without external files. */
const sampleSundayBlock = {
  _type: 'runChart',
  _key: SUNDAY_RUN_KEY,
  title: 'One Prompt, One Sunday',
  label: 'Sunday, November 8',
  caption: SUNDAY_COPY.legacyCaption,
  start: '01:49',
  timeZone: 'Central Time',
  countLabel: 'Turns Done',
  legendTitle: 'Model Maker',
  fullLabel: 'Work',
  thinLabel: 'Review',
  groups: [
    { _key: 'gm', key: 'me', label: 'Me' },
    { _key: 'gs', key: 'scouts', label: 'Scouts' },
    { _key: 'gd', key: 'design', label: 'Design' },
    { _key: 'gp', key: 'pick', label: 'Pick' },
    { _key: 'g1', key: 'intake', label: 'Intake', heading: 'Six Parts, Built Side by Side' },
    { _key: 'ga', key: 'assemble', label: 'Assemble' },
    { _key: 'gf', key: 'final', label: 'Final Reviews' },
    { _key: 'gx', key: 'fix', label: 'Fix' },
  ],
  categories: [
    { _key: 'c0', key: 'anthropic', label: 'Anthropic' },
    { _key: 'c1', key: 'openai', label: 'OpenAI' },
    { _key: 'c2', key: 'google', label: 'Google' },
    { _key: 'c3', key: 'open', label: 'Open Model on My Own Hardware' },
    { _key: 'c4', key: 'xai', label: 'xAI' },
  ],
  lanes: [
    { _key: 'lm', key: 'me', label: 'Me', group: 'me' },
    { _key: 'ls1', key: 's1', label: 'Scout 1', group: 'scouts' },
    { _key: 'ld1', key: 'd1', label: 'Design 1', group: 'design' },
    { _key: 'lp1', key: 'p1', label: 'Pick', group: 'pick' },
    { _key: 'li1', key: 'i1', label: 'Builder 1', group: 'intake' },
    { _key: 'li2', key: 'i2', label: 'Builder 2', group: 'intake' },
    { _key: 'lip', key: 'ip', label: 'Pick', group: 'intake' },
    { _key: 'lir', key: 'ir', label: 'Review 1', group: 'intake', thin: true },
    { _key: 'la1', key: 'a1', label: 'Assemble', group: 'assemble' },
    { _key: 'lf1', key: 'f1', label: 'Final 1', group: 'final', thin: true },
    { _key: 'lx1', key: 'x1', label: 'Fix', group: 'fix' },
  ],
  spans: [
    { _key: 't1', lane: 's1', start: '01:57', end: '02:22', category: 'openai' },
    { _key: 't2', lane: 'd1', start: '02:27', end: '02:46', category: 'anthropic' },
    { _key: 't3', lane: 'p1', start: '02:51', end: '03:01', category: 'anthropic' },
    // Intake R1 and R2: start before step boundary, end after, testing end-based counting
    { _key: 't4', lane: 'i1', start: '03:10', end: '03:40', category: 'anthropic' },
    { _key: 't5', lane: 'i2', start: '03:10', end: '04:05', category: 'anthropic' },
    { _key: 't6', lane: 'ip', start: '04:06', end: '04:20', category: 'anthropic' },
    { _key: 't7', lane: 'ir', start: '04:21', end: '04:50', category: 'openai' },
    { _key: 't8', lane: 'i1', start: '05:00', end: '05:30', category: 'anthropic' },
    { _key: 't9', lane: 'ip', start: '05:31', end: '05:50', category: 'anthropic' },
    { _key: 't10', lane: 'ir', start: '05:51', end: '06:07', category: 'google' },
    // Post-crucible: Fix runs until 12:34 so steps before 12:34 never show all done
    { _key: 't11', lane: 'a1', start: '09:32', end: '10:14', category: 'anthropic' },
    { _key: 't12', lane: 'f1', start: '10:14', end: '10:58', category: 'openai' },
    { _key: 't13', lane: 'x1', start: '11:00', end: '12:34', category: 'anthropic' },
  ],
  markers: [
    { _key: 'm0', lane: 'me', time: '01:49', kind: 'accent', label: 'The Prompt' },
    { _key: 'm1', lane: 'me', time: '01:55' },
    { _key: 'm2', lane: 'me', time: '09:41' },
    { _key: 'm3', lane: 'me', time: '12:11' },
  ],
  milestones: [
    { _key: 'ms1', time: '02:59', label: 'First Code' },
    { _key: 'ms2', time: '10:21', label: 'Preview' },
    { _key: 'ms3', time: '12:58', label: 'Delivered' },
    { _key: 'ms4', time: '18:24', label: 'In Production, Behind a Password' },
  ],
};

function assertAllStepsExact(block: Record<string, unknown>): TxSundayPayload {
  const payload = buildSundayPayload(block);
  assert.ok(payload, 'payload built');
  assert.equal(payload.steps.length, TX_STEP_COUNT + 1);

  const start = parseClock(block.start)!;
  const rawSpans = (block.spans as Array<{ lane: string; start: string; end: string }>).map((s) => ({
    lane: s.lane,
    start: runMinutes(s.start, start)!,
    end: runMinutes(s.end, start)!,
  }));
  const endMoment = runMinutes('12:58', start)!;

  const allPips = [
    ...payload.pre.flatMap((s) => s[4]),
    ...payload.parts.flatMap((part) =>
      part[4].flatMap((r) => [...r[1], ...(r[2] ? [r[2]] : []), ...r[3]])
    ),
    ...payload.post.flatMap((s) => s[4]),
  ];
  assert.equal(allPips.length, rawSpans.length, 'every span represented once');

  for (let k = 0; k <= TX_STEP_COUNT; k++) {
    const minute = k === TX_STEP_COUNT ? endMoment : Math.round(start + ((endMoment - start) * k) / TX_STEP_COUNT);
    const expectedTurns = rawSpans.filter((s) => s.end <= minute).length;
    const expectedAgents = new Set(rawSpans.filter((s) => s.end <= minute).map((s) => s.lane)).size;
    const litPips = allPips.filter((p) => p[1] <= k).length;
    const step = payload.steps[k];
    const clock: string = step[0];
    const shownTurns: number = step[1];
    const shownAgents: number = step[2];

    assert.equal(shownTurns, expectedTurns, `step ${k} (${clock}): turnsDone`);
    assert.equal(shownAgents, expectedAgents, `step ${k} (${clock}): agentsDone`);
    assert.equal(litPips, expectedTurns, `step ${k} (${clock}): lit pips match ended turns`);
  }

  return payload;
}

test('exact block-key gating: only cb196379931f matches Sunday, never lookalike keys', () => {
  assert.equal(isSundayRunBlock(sampleSundayBlock), true);
  assert.equal(isSundayRunBlock({ ...sampleSundayBlock, _key: 'other' }), false);
  assert.equal(buildSundayPayload({ ...sampleSundayBlock, _key: 'other' }), null);
  assert.equal(isSundayRunBlock(null), false);
  assert.equal(isSundayRunBlock({ _key: '' }), false);
});

test('caption override replaces only the exact stored legacy caption so Studio edits win', () => {
  const resolved = resolveSundayCaption(sampleSundayBlock);
  assert.equal(resolved, SUNDAY_COPY.replacementCaption);
  assert.doesNotMatch(resolved, /—/, 'no em dashes');
  assert.match(resolved, /four companies and an open model at home/);

  // Adding even a word in Studio preserves the editor's custom caption
  const edited = `${SUNDAY_COPY.legacyCaption} Edited in Studio.`;
  assert.equal(resolveSundayCaption({ ...sampleSundayBlock, caption: edited }), edited);
  assert.equal(resolveSundayCaption({ ...sampleSundayBlock, _key: 'other' }), sampleSundayBlock.caption);
  assert.equal(resolveSundayCaption(null), '');
});

test('all 18 clock steps count strictly ended turns and ended agents in lockstep with lit pips', () => {
  const payload = assertAllStepsExact(sampleSundayBlock);
  assert.equal(payload.steps[0][0], '1:49 AM');
  assert.equal(payload.steps[0][1], 0);
  // At 3:47 AM (step 3), i2 started at 3:10 but ends at 4:05 -> must NOT be counted yet
  assert.equal(payload.steps[3][0], '3:47 AM');
  assert.equal(payload.steps[3][1], 4);
  // Step 12 lands on 9:41 AM with quiet stretch count matching turnsDone
  assert.equal(payload.steps[12][0], '9:41 AM');
  assert.equal(payload.steps[12][1], payload.quiet?.done);
  // Step 16 (12:19 PM) still has Fix running until 12:34 PM -> 12/13, not 13/13
  assert.equal(payload.steps[16][0], '12:19 PM');
  assert.equal(payload.steps[16][1], 12);
  // Step 17 (12:58 PM) reaches full completion
  assert.equal(payload.steps[17][0], '12:58 PM');
  assert.equal(payload.steps[17][1], 13);
});

test('accessible summary and formatDuration carry full settled Sunday facts', () => {
  assert.equal(formatDuration(45), '45m');
  assert.equal(formatDuration(466), '7h 46m');
  assert.equal(formatDuration(669), '11h 09m');

  const payload = buildSundayPayload(sampleSundayBlock)!;
  assert.match(payload.srSummary.overview, /about a page/);
  assert.match(payload.srSummary.human, /7h 46m/);
  assert.match(payload.srSummary.outcome, /USpassage handed over, working and tested/);
  assert.match(payload.srSummary.outcome, /869 unit \+ 164 browser tests/);
  assert.match(payload.srSummary.outcome, /6:24 PM In Production, Behind a Password/);
  assert.ok(payload.srSummary.stages.some((s) => /24 ordered fixes/.test(s)));
  assert.ok(payload.srSummary.stages.some((s) => /^Pick:.*First Code at 2:59 AM/.test(s)));
  assert.ok(payload.srSummary.stages.some((s) => /^Assemble:.*Preview at 10:21 AM/.test(s)));
});

test('malformed Sunday payload never throws and returns null safely', () => {
  assert.equal(buildSundayPayload({ _key: SUNDAY_RUN_KEY, start: 'bad' }), null);
  assert.equal(buildSundayPayload({ _key: SUNDAY_RUN_KEY, start: '01:49', spans: [] }), null);
});

test(
  'stored Sunday run-block.json matches all 18 steps, 51 agents, 85 turns, and 77/85 quiet',
  { skip: REAL_BLOCK_PATH ? false : 'opt-in: set TX_SUNDAY_BLOCK to a copy of the stored block JSON' },
  () => {
    assert.ok(existsSync(REAL_BLOCK_PATH), `TX_SUNDAY_BLOCK not found: ${REAL_BLOCK_PATH}`);
    const real = JSON.parse(readFileSync(REAL_BLOCK_PATH, 'utf8')) as Record<string, unknown>;
    const payload = assertAllStepsExact(real);

    assert.equal(payload.agents, 51);
    assert.equal(payload.turns, 85);
    assert.equal(payload.workTurns, 55);
    assert.equal(payload.reviewTurns, 30);
    assert.equal(payload.durationLabel, '11h 09m');
    assert.equal(payload.crucibleAgents, 34);
    assert.equal(payload.crucibleTurns, 68);
    assert.equal(payload.parts.length, 6);
    for (const part of payload.parts) {
      assert.equal(part[4].length, 2, `${part[1]} has 2 rounds`);
    }
    assert.deepEqual(
      payload.makers.map((m) => [m[1], m[3], m[4]]),
      [
        ['Anthropic', 24, 44],
        ['OpenAI', 13, 19],
        ['Google', 11, 19],
        ['Open Model on My Own Hardware', 2, 2],
        ['xAI', 1, 1],
      ]
    );
    assert.equal(payload.quiet?.done, 77);
    assert.equal(payload.quiet?.shortRange, '7h 46m');
    assert.equal(payload.quiet?.endLabel, '9:41 AM');

    assert.deepEqual(payload.steps[0], ['1:49 AM', 0, 0]);
    assert.deepEqual(payload.steps[2], ['3:08 AM', 9, 9]);
    assert.deepEqual(payload.steps[7], ['6:24 AM', 41, 32]);
    assert.deepEqual(payload.steps[12], ['9:41 AM', 77, 43]);
    assert.deepEqual(payload.steps[13], ['10:21 AM', 78, 44]);
    assert.deepEqual(payload.steps[14], ['11:00 AM', 84, 50]);
    assert.deepEqual(payload.steps[16], ['12:19 PM', 84, 50]);
    assert.deepEqual(payload.steps[17], ['12:58 PM', 85, 51]);
    assert.ok(payload.srSummary.stages.some((s) => /First Code at 2:59 AM/.test(s)));
    assert.ok(payload.srSummary.stages.some((s) => /Private Preview at 10:21 AM/.test(s)));
  }
);
