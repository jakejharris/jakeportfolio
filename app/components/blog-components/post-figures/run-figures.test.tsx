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
  const mod = await import(`./${name}`);
  const Component = mod.default?.default ?? mod.default;
  return renderToStaticMarkup(React.createElement(Component, props));
}

const run = {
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
  countLabel: 'Turns',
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
    { _key: 'x2', time: '10:40', label: 'Delivered' },
    { _key: 'x3', time: '15:00', label: 'Much Later' },
  ],
};

test('the t(x) run illustration renders one single-layer trace (no duplicate bars) and opts into MotionGate', async () => {
  const html = await render('RunChart', { value: run });
  assert.match(html, /<figure class="post-figure" data-post-figure="runChart" data-pf-motion="">/);
  assert.equal(html.match(/data-pf-motion/g)?.length, 1, 'one motion root, the figure');
  assert.equal(html.match(/<path /g)?.length, 2, 'one grouped SVG path per maker, never duplicated');
  assert.equal(html.match(/class="pf-tx-veil"/g)?.length, 1, 'one veil replaces duplicated bar layers');
  assert.match(html, /class="c1 t"/);
  assert.match(html, /pf-tx-dot is-accent/);
  assert.match(html, /<b>10:05 AM<\/b> First Result/);
  assert.match(html, /<b>3:00 PM<\/b> Much Later/, 'a milestone after the axis is listed');
  for (const text of [
    'A Short Run',
    'One Morning',
    'Each bar is one turn.',
    'Maker A',
    'Maker B',
    'Work',
    'Review',
    'Local Time',
    'Part 1',
    'Parts Side by Side',
    'one-page goal',
  ]) {
    assert.ok(html.includes(text), text);
  }
});

test('the t(x) illustration settles on its final readout and carries a concise complete text alternative', async () => {
  const html = await render('RunChart', { value: run });
  assert.match(html, /\/2 Turns/);
  const strip = html.slice(html.indexOf('pf-tx-odo is-count'));
  assert.match(strip, /<span>0<\/span>[\s\S]*<span>2<\/span><\/span>/, 'ends on all turns done');
  const sr = html.slice(html.indexOf('class="sr-only"'));
  assert.match(sr, /2 agents and 2 turns \(1 work, 1 review\)/);
  assert.match(sr, /Maker A 1 agents \(1 turns\); Maker B 1 agents \(1 turns\)/);
  assert.match(sr, /Part 1: 2 agents, 2 turns across 1 round/);
  assert.match(sr, /Milestones: 10:05 AM First Result; 10:40 AM Delivered; 3:00 PM Much Later\./);
  for (const part of ['pf-tx-top', 'pf-tx-seed', 'pf-tx-parts-wrap', 'pf-tx-clock', 'pf-tx-legend']) {
    assert.match(html, new RegExp(`class="${part}[^"]*"[^>]*aria-hidden="true"`), part);
  }
});

test('the legacy Gantt caption on cb196379931f is replaced with an accurate t(x) caption', async () => {
  const legacy = {
    ...run,
    _key: 'cb196379931f',
    caption: 'Each row is one agent from the plan, and each bar is one of its turns, drawn at its real start and finish.',
  };
  const html = await render('RunChart', { value: legacy });
  assert.doesNotMatch(html, /Each row is one agent from the plan/);
  assert.match(html, /One written t\(x\) plan unfolded into 2 agents and 2 turns/);
});

test('a run chart with nothing drawable renders nothing and never throws', async () => {
  assert.equal(await render('RunChart', { value: { _key: 'r', start: 'later' } }), '');
  assert.equal(await render('RunChart', { value: { ...run, spans: null, markers: 'x', lanes: [{}] } }), '');
  const odd = await render('RunChart', {
    value: { ...run, categories: [{ key: 'a', label: 'Maker A' }], milestones: null, groups: [...run.groups, null] },
  });
  assert.equal(odd.match(/<path /g)?.length, 1, 'the span with an unknown category is dropped');
});

test('text fields that are not text are dropped, not thrown', async () => {
  const html = await render('RunChart', {
    value: { ...run, title: { a: 1 }, caption: 7, legendTitle: ['x'], timeZone: null, countLabel: 3 },
  });
  assert.match(html, /\/2 Turns/);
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
  const html = await render('RunChart', { value: longRun });
  assert.match(html, /23h 45m/);
});

test('the run figure legend is drawn for the eye; screen readers get the summary', async () => {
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
  assert.ok(clients.includes('VideoLoopPlayer.tsx') && clients.includes('MotionToggle.tsx'), clients.join(', '));
  for (const file of clients) {
    const source = fs.readFileSync(path.join(__dirname, file), 'utf8') as string;
    assert.doesNotMatch(source, /from '@\/app\/lib\/(video-loop|run-chart|tx-run|post-figures)'/, file);
  }
});

// ---- the stylesheet: the same motion contract as post-figures.css

const css = require('node:fs').readFileSync(require('node:path').join(__dirname, '../../../css/run-figures.css'), 'utf8') as string;

test('run figure stylesheet has no uppercase transforms and no shadows', () => {
  assert.doesNotMatch(css, /text-transform:\s*uppercase/);
  assert.doesNotMatch(css, /(box|text)-shadow:|drop-shadow\(/);
});

test('run figure animations touch only transform and opacity, and start and end on the settled frame', () => {
  const blocks = [...css.matchAll(/@keyframes ([\w-]+)\s*\{([\s\S]*?)\}\s*(?=\n@|\n\/\*|\n\n|$)/g)];
  // Parse each @keyframes line or block reliably
  const parsed: Array<{ name: string; body: string }> = [];
  const kfRe = /@keyframes ([\w-]+)\s*\{/g;
  let match: RegExpExecArray | null;
  while ((match = kfRe.exec(css))) {
    let depth = 1;
    let i = match.index + match[0].length;
    while (i < css.length && depth > 0) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
      i++;
    }
    parsed.push({ name: match[1], body: css.slice(match.index + match[0].length, i - 1) });
  }
  assert.ok(parsed.length >= 4 && blocks.length >= 0, `found ${parsed.length} keyframes`);
  for (const { name, body } of parsed) {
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

test('the sweep veil is hidden in its static style, so a cancelled loop shows the settled figure', () => {
  const rule = css.match(/\.pf-tx-veil \{([^}]*)\}/)?.[1] ?? '';
  assert.match(rule, /opacity: 0;/);
});

test('run figure animations run only without a reduced-motion preference, behind the gate', () => {
  const open = css.indexOf('@media (prefers-reduced-motion: no-preference) {');
  const gated = css.slice(open, css.indexOf('@media (forced-colors', open));
  const outside = css.replace(gated, '');
  assert.doesNotMatch(outside, /animation(-name|-duration)?:/, 'no animation is set outside the media block');
  const rules = [...gated.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*animation[^{}]*)\}/g)];
  assert.ok(rules.length >= 5);
  for (const [, selector, body] of rules) {
    assert.match(selector.trim(), /^\[data-pf-js\] \[data-pf-motion\]:not\(\[data-pf-paused\]\)/, selector.trim());
    if (!/animation-name:/.test(body)) {
      assert.match(body, /animation-play-state: var\(--pf-play, paused\)/, selector.trim());
    }
  }
});
