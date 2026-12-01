import assert from 'node:assert/strict';
import test from 'node:test';

const cssLoaded: string[] = [];
require.extensions['.css'] = (module: NodeModule, filename: string) => {
  cssLoaded.push(filename);
  module.exports = {};
};

async function render(name: string, props: object) {
  const React = await import('react');
  Object.assign(globalThis, { React });
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { default: Component } = await import(`./${name}`);
  return renderToStaticMarkup(React.createElement(Component, props));
}

const run = {
  _type: 'runChart',
  _key: 'r',
  title: 'A Short Run',
  label: 'One Morning',
  caption: 'Each pip is one turn.',
  start: '09:05',
  timeZone: 'Local Time',
  legendTitle: 'Maker',
  fullLabel: 'Work',
  thinLabel: 'Review',
  groups: [
    { _key: 'g1', key: 'me', label: 'Me' },
    { _key: 'g2', key: 'p1', label: 'Part 1', heading: 'Parts Side by Side' },
  ],
  categories: [
    { _key: 'c1', key: 'a', label: 'Maker A' },
    { _key: 'c2', key: 'b', label: 'Maker B' },
  ],
  lanes: [
    { _key: 'l1', key: 'me', label: 'Me', group: 'me' },
    { _key: 'l2', key: 'p1-1', label: 'Agent 1', group: 'p1' },
    { _key: 'l3', key: 'p1-2', label: 'Agent 2', group: 'p1', thin: true },
  ],
  spans: [
    { _key: 's1', lane: 'p1-1', start: '09:20', end: '10:05', category: 'a' },
    { _key: 's2', lane: 'p1-2', start: '10:10', end: '10:30', category: 'b' },
  ],
  markers: [
    { _key: 'm1', lane: 'me', time: '09:05', kind: 'accent', label: 'The Ask' },
    { _key: 'm2', lane: 'me', time: '10:40' },
  ],
  milestones: [
    { _key: 'x1', time: '10:05', label: 'First Result' },
    { _key: 'x2', time: '15:00', label: 'Much Later' },
  ],
};

test('a run chart renders each turn once in a single DOM layer and opts into the motion gate', async () => {
  const html = await render('RunChart', { value: run });
  assert.match(html, /<figure class="post-figure" data-post-figure="runChart" data-pf-motion="">/);
  assert.equal(html.match(/data-pf-motion/g)?.length, 1, 'one motion root, the figure');
  assert.equal(html.match(/class="pf-tx-pip /g)?.length, 2, 'two spans rendered once, zero duplicate layers');
  assert.match(html, /pf-tx-pip pf-run-c1 pf-tx-w\d+ is-review/);
  assert.match(html, /pf-tx-dot is-accent/);
  assert.match(html, /10:05 AM · First Result/);
  assert.match(html, /<b>3:00 PM<\/b> Much Later/, 'a milestone after the axis is listed');
  assert.doesNotMatch(html, /USpassage|about a page/, 'generic key emits no Sunday literals');
  for (const text of ['A Short Run', 'One Morning', 'Each pip is one turn.', 'Maker A', 'Maker B', 'Work', 'Review', 'Local Time', 'Part 1', 'Parts Side by Side']) {
    assert.ok(html.includes(text), text);
  }
});

test('the Sunday key renders the abstracted plan, playhead, R1/R2 labels, and complete accessible summary', async () => {
  const sunday = {
    ...run,
    _key: 'cb196379931f',
    lanes: [
      { _key: 'l1', key: 'me', label: 'Me', group: 'me' },
      { _key: 'l2', key: 'p1-1', label: 'Builder 1', group: 'p1' },
      { _key: 'l3', key: 'p1-p', label: 'Pick', group: 'p1' },
      { _key: 'l4', key: 'p1-2', label: 'Reviewer 1', group: 'p1', thin: true },
    ],
    spans: [
      { _key: 's1', lane: 'p1-1', start: '09:10', end: '09:20', category: 'a' },
      { _key: 's2', lane: 'p1-1', start: '09:40', end: '09:50', category: 'a' },
      { _key: 's3', lane: 'p1-p', start: '09:22', end: '09:28', category: 'a' },
      { _key: 's4', lane: 'p1-p', start: '09:52', end: '09:58', category: 'a' },
      { _key: 's5', lane: 'p1-2', start: '09:30', end: '09:36', category: 'b' },
      { _key: 's6', lane: 'p1-2', start: '10:00', end: '10:06', category: 'b' },
    ],
  };
  const html = await render('RunChart', { value: sunday });
  assert.match(html, /1<\/strong> Plan/);
  assert.match(html, /\(about a page\)/);
  assert.match(html, /t\(\) in order · p\(\) in parallel/);
  assert.match(html, />R1<\/span>/);
  assert.match(html, />R2<\/span>/);
  assert.match(html, /class="pf-tx-wall"/);
  assert.match(html, /pf-tx-playhead is-sunday/);
  const sr = html.slice(html.indexOf('class="sr-only"'));
  assert.match(sr, /about a page/);
  assert.match(sr, /four companies and an open model at home/);
  assert.match(sr, /24 ordered fix rulings/);
  assert.match(sr, /USpassage at 12:58 PM, working and tested, with 869 unit and 164 browser tests/);
});

test('the run chart settles on its final readout and carries every fact as structured text', async () => {
  const html = await render('RunChart', { value: run });
  assert.match(html, /of 2 Turns Done/);
  const strip = html.slice(html.indexOf('pf-tx-odo is-count'));
  assert.match(strip, /<span>0<\/span>[\s\S]*<span>2<\/span><\/span><\/span>/, 'starts at 0 and settles on all done');
  const sr = html.slice(html.indexOf('class="sr-only"'));
  assert.match(sr, /2 agents and 2 turns, from 9:05 AM to 10:40 AM/);
  assert.match(sr, /Milestones: 10:05 AM First Result; 3:00 PM Much Later\./);
  assert.match(sr, /Me: 9:05 AM \(The Ask\), 10:40 AM\./);
  assert.match(sr, /Parts Side by Side\. Part 1: 1 builders, 1 reviews from different companies \(Maker A, Maker B; 9:20 to 10:30 AM\)\./);
  for (const part of ['pf-tx-headbar', 'pf-tx-origin', 'pf-tx-band', 'pf-tx-outcome', 'pf-tx-legend']) {
    assert.match(html, new RegExp(`class="${part}[^"]*"[^>]*aria-hidden="true"`), part);
  }
});

test('a run chart with nothing drawable renders nothing and never throws', async () => {
  assert.equal(await render('RunChart', { value: { _key: 'r', start: 'later' } }), '');
  assert.equal(await render('RunChart', { value: { ...run, spans: null, markers: 'x', lanes: [{}] } }), '');
  const odd = await render('RunChart', { value: { ...run, categories: [{ key: 'a', label: 'Maker A' }], milestones: null, groups: [...run.groups, null] } });
  assert.equal(odd.match(/class="pf-tx-pip /g)?.length, 1, 'the span with an unknown category is dropped');
});

test('text fields that are not text are dropped, not thrown', async () => {
  const html = await render('RunChart', { value: { ...run, title: { a: 1 }, caption: 7, legendTitle: ['x'], timeZone: null, countLabel: 3 } });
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

test('the run chart legend is drawn for the eye; screen readers get the summary', async () => {
  const html = await render('RunChart', { value: run });
  assert.match(html, /<div class="pf-tx-legend" aria-hidden="true">/);
  assert.ok(html.indexOf('class="sr-only"') > 0);
});

test('the figure frame brings its own stylesheet, so a run figure is styled on any page', async () => {
  await render('RunChart', { value: run });
  assert.ok(cssLoaded.some((file) => file.endsWith('post-figures.css')), `loaded: ${cssLoaded.join(', ') || 'none'}`);
});

test('a moving chart reserves a Play/Pause row on the server; the clip keeps its own single row', async () => {
  const chart = await render('RunChart', { value: run });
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

test('the client components import no Studio checks or layout code, which would ship it to the browser', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const clients = (fs.readdirSync(__dirname) as string[])
    .filter((file) => file.endsWith('.tsx') && !file.includes('.test.'))
    .filter((file) => fs.readFileSync(path.join(__dirname, file), 'utf8').startsWith("'use client';"));
  assert.ok(
    clients.includes('VideoLoopPlayer.tsx') &&
      clients.includes('MotionToggle.tsx') &&
      clients.includes('TxDiagram.tsx'),
    clients.join(', ')
  );
  for (const file of clients) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8') as string;
    assert.doesNotMatch(source, /from '@\/app\/lib\/(video-loop|run-chart|post-figures)'/, file);
  }
});

// ---- the stylesheet: the same motion, forced-colors and no-shadow contract

const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../../css/run-figures.css'), 'utf8') as string;

test('run figure styles use no uppercase transforms and no shadows', () => {
  assert.doesNotMatch(css, /text-transform:\s*uppercase/);
  assert.doesNotMatch(css, /(box|text)-shadow\s*:|drop-shadow\(/);
});

test('run chart animations touch only transform and opacity, and start and end on the settled frame', () => {
  const blocks = [...css.matchAll(/@keyframes ([\w-]+) \{([\s\S]*?)\n\}/g)];
  assert.equal(blocks.length, 18);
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

test('clause highlights, manifold pulses and playhead rest hidden at 0 opacity in static style', () => {
  const clBg = css.match(/\.pf-tx-cl-bg \{([^}]*)\}/)?.[1] ?? '';
  const pulse = css.match(/\.pf-tx-bus-pulse \{([^}]*)\}/)?.[1] ?? '';
  const playhead = css.match(/\.pf-tx-playhead \{([^}]*)\}/)?.[1] ?? '';
  assert.match(clBg, /opacity:\s*0;/);
  assert.match(pulse, /opacity:\s*0;/);
  assert.match(playhead, /opacity:\s*0;/);
});

test('forced-colors keeps hollow review pips on Canvas and structural wires on CanvasText', () => {
  const fc = css.slice(css.indexOf('@media (forced-colors: active)'));
  assert.match(fc, /\.pf-tx-pip\.is-review \{[\s\S]*?background:\s*Canvas;/);
  assert.match(fc, /\.pf-tx-bus-line \{[\s\S]*?stroke:\s*CanvasText;/);
  assert.match(fc, /\.pf-tx-swatch\.is-work \{[\s\S]*?background:\s*CanvasText;/);
});

test('run chart animations run only without a reduced-motion preference, behind the gate', () => {
  const open = css.indexOf('@media (prefers-reduced-motion: no-preference) {');
  const gated = css.slice(open, css.indexOf('@media (forced-colors', open));
  const outside = css.replace(gated, '');
  assert.doesNotMatch(outside, /animation(-name)?:/, 'no animation is set outside the media block');
  const rules = [...gated.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*animation[^{}]*)\}/g)];
  assert.ok(rules.length >= 16);
  for (const [, selector, body] of rules) {
    for (const part of selector.split(',')) {
      assert.match(part.trim(), /^\[data-pf-js\] \[data-pf-motion\]:not\(\[data-pf-paused\]\)/, part.trim());
    }
    assert.match(body, /animation-play-state: var\(--pf-play, paused\)/, selector.trim());
  }
});
