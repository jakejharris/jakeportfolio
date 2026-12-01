import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { SUNDAY_COPY, SUNDAY_RUN_KEY } from '@/app/lib/tx-sunday';

const cssLoaded: string[] = [];
require.extensions['.css'] = (module: NodeModule, filename: string) => {
  cssLoaded.push(filename);
  module.exports = {};
};

async function render(name: string, props: object) {
  const React = await import('react');
  Object.assign(globalThis, { React });
  const { renderToStaticMarkup } = await import('react-dom/server');
  const mod = await import(`./${name}`);
  const Component = mod.default?.default ?? mod.default;
  return renderToStaticMarkup(React.createElement(Component, props));
}

const genericRun = {
  _type: 'runChart',
  _key: 'r',
  title: 'A Short Run',
  label: 'One Morning',
  caption: 'Each bar is one turn.',
  start: '09:05',
  timeZone: 'Local Time',
  legendTitle: 'Maker',
  fullLabel: 'Work',
  thinLabel: 'Review',
  groups: [
    { _key: 'g1', key: 'me', label: 'Me' },
    { _key: 'g2', key: 'p1', label: 'Part 1', heading: 'Parts Side by Side' },
    { _key: 'g3', key: 'ops', label: 'Alerts' },
  ],
  categories: [
    { _key: 'c1', key: 'a', label: 'Maker A' },
    { _key: 'c2', key: 'b', label: 'Maker B' },
  ],
  lanes: [
    { _key: 'l1', key: 'me', label: 'Me', group: 'me' },
    { _key: 'l2', key: 'p1-1', label: 'Agent 1', group: 'p1' },
    { _key: 'l3', key: 'p1-2', label: 'Agent 2', group: 'p1', thin: true },
    { _key: 'l4', key: 'ops-1', label: 'Alerts', group: 'ops' },
  ],
  spans: [
    { _key: 's1', lane: 'p1-1', start: '09:20', end: '10:05', category: 'a' },
    { _key: 's2', lane: 'p1-2', start: '10:10', end: '10:30', category: 'b' },
  ],
  markers: [
    { _key: 'm1', lane: 'me', time: '09:05', kind: 'accent', label: 'The Ask' },
    { _key: 'm2', lane: 'me', time: '10:40' },
    // Marker inside a group that ALSO has spans + marker in a second marker-only group
    { _key: 'm3', lane: 'p1-1', time: '09:50', label: 'Mid Check' },
    { _key: 'm4', lane: 'ops-1', time: '10:15', label: 'Deploy Ping' },
  ],
  milestones: [
    { _key: 'x1', time: '10:05', label: 'First Result' },
    { _key: 'x2', time: '15:00', label: 'Much Later' },
  ],
};

const sundayRun = {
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
    { _key: 't4', lane: 'i1', start: '03:10', end: '03:40', category: 'anthropic' },
    { _key: 't5', lane: 'i2', start: '03:10', end: '04:05', category: 'anthropic' },
    { _key: 't6', lane: 'ip', start: '04:06', end: '04:20', category: 'anthropic' },
    { _key: 't7', lane: 'ir', start: '04:21', end: '04:50', category: 'openai' },
    { _key: 't8', lane: 'i1', start: '05:00', end: '05:30', category: 'anthropic' },
    { _key: 't9', lane: 'ip', start: '05:31', end: '05:50', category: 'anthropic' },
    { _key: 't10', lane: 'ir', start: '05:51', end: '06:07', category: 'google' },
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

test('Sunday block renders single-layer t(x) expansion diagram with hero ratio, R1/R2 rounds, playhead, and full sr-only meaning', async () => {
  const html = await render('RunChart', { value: sundayRun });
  assert.match(html, /<figure class="post-figure" data-post-figure="runChart" data-pf-motion="">/);
  assert.equal(html.match(/data-pf-motion/g)?.length, 1, 'one motion root, the figure');
  assert.equal(html.match(/class="pf-tx-pip /g)?.length, 13, 'each span rendered once, zero duplicate layers');
  assert.match(html, /class="pf-tx-playhead"/);
  assert.match(html, /1 Plan/);
  assert.match(html, /about a page/);
  assert.match(html, /t\(\) in order · p\(\) in parallel/);
  assert.match(html, /pf-tx-rtag[^>]*>R1</);
  assert.match(html, /pf-tx-rtag[^>]*>R2</);
  assert.match(html, /class="pf-tx-wall"/);
  assert.match(html, /2:59 First Code/);
  assert.match(html, /10:21 Preview/);
  assert.match(html, /All 6: Ship After Fixes · 24 ordered/);
  assert.match(html, /class="pf-tx-narrow">6\/6: 24 fixes</, 'narrow cards name the fixes');
  assert.match(html, /USpassage handed over, working and tested/);
  assert.match(html, /869 unit \+ 164 browser tests/);
  assert.doesNotMatch(html, /5 makers/, 'does not conflate 4 companies + open model as 5 makers');
  assert.doesNotMatch(html, /2,031 B/, 'uses plain-language plan length');
  assert.ok(html.includes(SUNDAY_COPY.replacementCaption), 'replaces exact legacy caption');

  // Accessible summary carries the complete settled meaning
  const sr = html.slice(html.indexOf('class="sr-only"'));
  assert.match(sr, /about a page/);
  assert.match(sr, /Quiet from 1:55–9:41 AM \(7h 46m\)/);
  assert.match(sr, /24 ordered fixes/);
  assert.match(sr, /USpassage handed over, working and tested/);
  assert.match(sr, /869 unit \+ 164 browser tests/);
  assert.match(sr, /6:24 PM In Production, Behind a Password/);
  assert.match(sr, /First Code at 2:59 AM/);
  assert.match(sr, /Preview at 10:21 AM/);

  for (const part of ['pf-tx-hero', 'pf-tx-origin', 'pf-tx-stages', 'pf-tx-crucible', 'pf-tx-outcome', 'pf-tx-legend']) {
    assert.match(html, new RegExp(`class="${part}[^"]*"[^>]*aria-hidden="true"`), part);
  }
});

test('lookalike block with a different _key uses generic fallback and never inherits Sunday copy', async () => {
  const html = await render('RunChart', { value: { ...sundayRun, _key: 'other-sunday' } });
  assert.match(html, /class="pf-run"/);
  assert.doesNotMatch(html, /class="pf-tx"/);
  assert.doesNotMatch(html, /USpassage/);
  assert.doesNotMatch(html, /869 unit/);
  assert.doesNotMatch(html, /about a page/);
  assert.ok(html.includes(SUNDAY_COPY.legacyCaption), 'keeps block caption verbatim for non-Sunday key');
});

test('generic run chart preserves all markers across mixed and multiple marker-only groups in a single DOM layer', async () => {
  const html = await render('RunChart', { value: genericRun });
  assert.match(html, /class="pf-run"/);
  assert.equal(html.match(/class="pf-run-bar /g)?.length, 2, 'single DOM layer for bars');
  assert.equal(html.match(/class="pf-run-dot/g)?.length, 4, 'all four markers preserved across all groups');
  assert.match(html, /pf-run-dot is-accent/);
  assert.match(html, /<b>3:00 PM<\/b> Much Later/);
  const sr = html.slice(html.indexOf('class="sr-only"'));
  assert.match(sr, /9:50 AM/);
  assert.match(sr, /10:15 AM/);
  assert.match(sr, /Alerts/);
});

test('a run chart with nothing drawable renders nothing and never throws', async () => {
  assert.equal(await render('RunChart', { value: { _key: 'r', start: 'later' } }), '');
  assert.equal(await render('RunChart', { value: { _key: SUNDAY_RUN_KEY, start: 'later' } }), '');
  assert.equal(await render('RunChart', { value: { ...genericRun, spans: null, markers: 'x', lanes: [{}] } }), '');
  const odd = await render('RunChart', {
    value: { ...genericRun, categories: [{ key: 'a', label: 'Maker A' }], milestones: null, groups: [...genericRun.groups, null] },
  });
  assert.equal(odd.match(/class="pf-run-bar /g)?.length, 1, 'the span with an unknown category is dropped');
});

test('text fields that are not text are dropped, not thrown', async () => {
  const html = await render('RunChart', {
    value: { ...genericRun, title: { a: 1 }, caption: 7, legendTitle: ['x'], timeZone: null, countLabel: 3 },
  });
  assert.match(html, /of 2 Turns Done/);
  assert.doesNotMatch(html, /figcaption/);
  const video = await render('VideoLoop', {
    value: { _key: 'v', title: 5, alt: { x: 1 }, mp4: { asset: { _ref: 'file-abc-mp4' } } },
    project: { projectId: 'p', dataset: 'd' },
  });
  assert.match(video, /aria-label="Video clip"/);
  assert.match(video, /<video/);
});

test('a looping video renders a native player with a poster and no autoplay until its script runs', async () => {
  const html = await render('VideoLoop', {
    value: {
      _type: 'videoLoop',
      _key: 'v',
      title: 'A Clip',
      label: 'Six Seconds',
      caption: 'The clip loops while it is on screen.',
      alt: 'A square moves across the frame.',
      mp4: { asset: { _ref: 'file-abc123-mp4' } },
      webm: { asset: { _ref: 'file-def456-webm' } },
      poster: { asset: { _ref: 'image-f00-1080x1350-png' } },
    },
    project: { projectId: 'proj1', dataset: 'production' },
  });
  assert.match(html, /<figure class="post-figure" data-post-figure="videoLoop" data-pf-motion="">/);
  assert.match(html, /<video[^>]* data-pf-autoplay=""/, 'MotionGate plays it in view');
  assert.match(html, /aspect-ratio:1080 \/ 1350/);
  assert.match(html, /<video[^>]* controls=""/);
  assert.match(html, /preload="none"/);
  assert.match(html, /playsinline=""/);
  assert.match(html, /loop=""/);
  assert.doesNotMatch(html.replace(/data-pf-autoplay/g, ''), /autoplay/i, 'no native autoplay');
  assert.match(html, /poster="https:\/\/cdn\.sanity\.io\/images\/proj1\/production\/f00-1080x1350\.png\?auto=format&amp;q=80"/);
  assert.ok(html.indexOf('def456.webm') < html.indexOf('abc123.mp4'), 'WebM is offered first');
  assert.match(html, /aria-label="A square moves across the frame\."/);
  assert.doesNotMatch(html, /pf-toggle/, 'the button arrives with the script');
  assert.match(html, /<\/video><\/div><div class="pf-bar"><\/div>/, 'its row under the clip is reserved on the server');
  assert.match(html, /The clip loops while it is on screen\./);
});

test('a looping video with no playable source renders nothing', async () => {
  assert.equal(await render('VideoLoop', { value: { _key: 'v', alt: 'x', poster: {} }, project: { projectId: 'p', dataset: 'd' } }), '');
});

test('the table of contents ignores both blocks', async () => {
  const { getPostHeadings } = await import('@/app/lib/post-headings');
  const headings = getPostHeadings([
    { _type: 'block', _key: 'h', style: 'h2', children: [{ _type: 'span', _key: 's', text: 'A Heading' }] },
    { _type: 'runChart', _key: 'r' },
    { _type: 'videoLoop', _key: 'v' },
  ] as never);
  assert.deepEqual(headings.map((h) => h.text), ['A Heading']);
});

const longRun = {
  _type: 'runChart',
  _key: 'r24',
  start: '08:30',
  groups: [{ _key: 'g1', key: 'g1', label: 'Part 1' }],
  categories: [{ _key: 'c1', key: 'c1', label: 'Maker A' }],
  lanes: [{ _key: 'l1', key: 'l1', label: 'Agent 1', group: 'g1' }],
  spans: [{ _key: 's1', lane: 'l1', start: '09:00', end: '08:15', category: 'c1' }],
};

test('a run of a day or more renders without React key clashes', async () => {
  const errors: string[] = [];
  const original = console.error;
  console.error = (...args: unknown[]) => {
    errors.push(args.map(String).join(' '));
  };
  try {
    await render('RunChart', { value: longRun });
  } finally {
    console.error = original;
  }
  assert.deepEqual(errors.filter((e) => /same key/i.test(e)), []);
});

test('the figure frame brings its own stylesheet, so a run figure is styled on any page', async () => {
  await render('RunChart', { value: sundayRun });
  assert.ok(cssLoaded.some((file) => file.endsWith('post-figures.css')), `loaded: ${cssLoaded.join(', ') || 'none'}`);
});

test('a moving chart reserves a Play/Pause row on the server; the clip keeps its own single row', async () => {
  const chart = await render('RunChart', { value: sundayRun });
  assert.equal(chart.match(/<div class="pf-bar is-motion"><\/div>/g)?.length, 1, 'one empty row, filled by the script');
  assert.doesNotMatch(chart, /<button/, 'no button without the script');
  const clip = await render('VideoLoop', {
    value: { _key: 'v', alt: 'A clip.', mp4: { asset: { _ref: 'file-abc-mp4' } }, poster: { asset: { _ref: 'image-f00-640x360-png' } } },
    project: { projectId: 'p', dataset: 'd' },
  });
  assert.equal(clip.match(/class="pf-bar/g)?.length, 1);
  assert.doesNotMatch(clip, /is-motion/);
});

test('a clip without a poster loads its first frame instead of showing an empty box', async () => {
  const project = { projectId: 'p', dataset: 'd' };
  const mp4 = { asset: { _ref: 'file-abc-mp4' } };
  const bare = await render('VideoLoop', { value: { _key: 'v', alt: 'A clip.', mp4 }, project });
  assert.match(bare, /preload="metadata"/);
  const withPoster = await render('VideoLoop', { value: { _key: 'v', alt: 'A clip.', mp4, poster: { asset: { _ref: 'image-f00-640x360-png' } } }, project });
  assert.match(withPoster, /preload="none"/);
});

test('a file that is not the announced video type is never offered to the player', async () => {
  const html = await render('VideoLoop', {
    value: { _key: 'v', alt: 'Demo clip', mp4: { asset: { _ref: 'file-abc123-pdf' } }, poster: { asset: { _ref: 'image-abc123-1200x900-png' } } },
    project: { projectId: 'p', dataset: 'd' },
  });
  assert.equal(html, '', 'no playable source, no block');
});

test('the client components import no Studio checks or layout/data-builder code, which would ship it to the browser', () => {
  const clients = fs
    .readdirSync(__dirname)
    .filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
    .filter((file) => fs.readFileSync(path.join(__dirname, file), 'utf8').startsWith("'use client';"));
  assert.ok(
    clients.includes('VideoLoopPlayer.tsx') &&
      clients.includes('MotionToggle.tsx') &&
      clients.includes('TxSundayDiagram.tsx'),
    clients.join(', ')
  );
  for (const file of clients) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8');
    assert.doesNotMatch(source, /from '@\/app\/lib\/(video-loop|run-chart|tx-sunday|post-figures)'/, file);
  }
});

// ---- stylesheet contract ----

const css = fs.readFileSync(path.join(__dirname, '../../../css/run-figures.css'), 'utf8');

test('run figure styles use no uppercase transforms and no shadows', () => {
  assert.doesNotMatch(css, /text-transform:\s*uppercase/);
  assert.doesNotMatch(css, /(box|text)-shadow\s*:|drop-shadow\(/);
});

test('run chart animations touch only transform and opacity, stay lean, and start and end on the settled frame', () => {
  const blocks = [...css.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?)\n\}/g)];
  assert.equal(blocks.length, 22, '20 Sunday keyframes + 2 generic fallback keyframes');
  for (const [, name, body] of blocks) {
    const steps = [...body.matchAll(/([\d.%, ]+)\{([^}]*)\}/g)].map((m) => ({
      at: m[1].split(',').map((x) => x.trim()),
      decls: m[2].trim().replace(/\s+/g, ' '),
    }));
    for (const step of steps) {
      for (const property of step.decls.split(';').map((d) => d.split(':')[0].trim()).filter(Boolean)) {
        assert.ok(['transform', 'opacity'].includes(property), `${name} animates ${property}`);
      }
    }
    const first = steps.find((x) => x.at.includes('0%'));
    const last = steps.find((x) => x.at.includes('100%'));
    assert.ok(first && last, `${name} has a first and last frame`);
    assert.equal(first.decls, last.decls, `${name} loops without a jump`);
  }
});

test('clause highlights, playhead, and generic veil rest hidden at 0 opacity in static style', () => {
  const clBg = css.match(/\.pf-tx-cl-bg \{([^}]*)\}/)?.[1] ?? '';
  const playhead = css.match(/\.pf-tx-playhead \{([^}]*)\}/)?.[1] ?? '';
  const veil = css.match(/\.pf-run-veil \{([^}]*)\}/)?.[1] ?? '';
  assert.match(clBg, /opacity:\s*0;/);
  assert.match(playhead, /opacity:\s*0;/);
  assert.match(veil, /opacity:\s*0;/);
});

test('the generic replay veil covers every mark, accent dots included, until the sweep reaches it', async () => {
  // The veil is painted after the mark layer; a z-index on a dot must not lift it out of that layer.
  const rule = (selector: string) => css.match(new RegExp(`(?:^|\\n)${selector.replace(/[.]/g, '\\.')} \\{([^}]*)\\}`))?.[1] ?? '';
  const raised = [...css.matchAll(/\.pf-run-(?:dot|bar)[^{]*\{([^}]*)\}/g)].some((m) => /z-index/.test(m[1]));
  assert.ok(raised, 'fixture: the accent dot is raised within its layer');
  assert.match(rule('.pf-run-layer'), /isolation:\s*isolate/, 'the mark layer is its own stacking context');
  assert.doesNotMatch(rule('.pf-run-veil-wrap'), /z-index/, 'the veil wins by order, not by a z-index race');
  const html = await render('RunChart', { value: genericRun });
  const layer = html.indexOf('class="pf-run-layer"');
  const veil = html.indexOf('class="pf-run-veil-wrap"');
  const lastDot = html.lastIndexOf('pf-run-dot');
  assert.ok(layer >= 0 && layer < lastDot && lastDot < veil, 'every dot sits in the layer, and the veil follows it');
});

test('run chart animations run only without a reduced-motion preference, behind the gate', () => {
  const open = css.indexOf('@media (prefers-reduced-motion: no-preference) {');
  const gated = css.slice(open, css.indexOf('@media (forced-colors', open));
  const outside = css.replace(gated, '');
  assert.doesNotMatch(outside, /animation(-name)?:/, 'no animation is set outside the media block');
  const rules = [...gated.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*animation[^{}]*)\}/g)];
  assert.equal(rules.length, 22);
  for (const [, selector, body] of rules) {
    for (const part of selector.split(',')) {
      assert.match(part.trim(), /^\[data-pf-js\] \[data-pf-motion\]:not\(\[data-pf-paused\]\)/, part.trim());
    }
    assert.match(body, /animation-play-state: var\(--pf-play, paused\)/, selector.trim());
  }
});

test('forced-colors rules preserve hollow review pips, connectors, and swatches', () => {
  const fc = css.slice(css.indexOf('@media (forced-colors: active)'));
  assert.match(fc, /\.pf-tx-pip\.is-review\s*\{[^}]*background:\s*Canvas;/);
  assert.match(fc, /\.pf-tx-swatch\.is-work[\s\S]*background:\s*CanvasText;/);
  assert.match(fc, /\.pf-tx-swatch\.is-review\s*\{[^}]*background:\s*Canvas;/);
  assert.match(fc, /\.pf-tx-wall[\s\S]*border-color:\s*CanvasText;/);
});
