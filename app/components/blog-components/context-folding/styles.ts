'use client';

import { useEffect, type CSSProperties } from 'react';
import type { ExplainerPalette } from './theme';

const STYLE_ELEMENT_ID = 'cf-explainer-styles-v2';

const SCOPED_CSS = `
.cf-exp-root {
  box-sizing: border-box;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  color: var(--cf-ink);
  background: var(--cf-surface);
  border: 1px solid var(--cf-border);
  overflow: hidden;
  -webkit-font-smoothing: antialiased;
}
.cf-exp-root .cf-exp-root {
  border: 0;
}
.cf-exp-root *,
.cf-exp-root *::before,
.cf-exp-root *::after {
  box-sizing: border-box;
}
.cf-exp-mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  font-variant-numeric: tabular-nums;
}
.cf-exp-header {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--cf-border);
  background: var(--cf-bg);
}
.cf-exp-kicker {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--cf-accent);
  margin: 0 0 4px 0;
}
.cf-exp-title {
  font-size: 17px;
  font-weight: 650;
  line-height: 1.25;
  margin: 0;
  color: var(--cf-ink);
}
.cf-exp-subtitle {
  font-size: 13px;
  line-height: 1.45;
  margin: 4px 0 0 0;
  color: var(--cf-body);
  max-width: 68ch;
}
.cf-exp-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--cf-border);
  background: var(--cf-surface);
}
.cf-exp-controls-dimmed {
  opacity: 0.62;
}
.cf-exp-seg {
  display: inline-flex;
  flex-wrap: wrap;
  max-width: 100%;
  border: 1px solid var(--cf-border-strong);
  background: var(--cf-bg);
}
.cf-exp-btn {
  appearance: none;
  border: 0;
  border-right: 1px solid var(--cf-border);
  background: transparent;
  color: var(--cf-body);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  padding: 7px 11px;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
  white-space: nowrap;
}
.cf-exp-btn:last-child {
  border-right: 0;
}
.cf-exp-btn:hover {
  color: var(--cf-ink);
  background: var(--cf-panel);
}
.cf-exp-btn[aria-pressed="true"],
.cf-exp-btn[aria-selected="true"] {
  background: var(--cf-ink);
  color: var(--cf-bg);
}
.cf-exp-btn-outline {
  appearance: none;
  border: 1px solid var(--cf-border-strong);
  background: var(--cf-bg);
  color: var(--cf-ink);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  padding: 6px 10px;
  cursor: pointer;
  white-space: nowrap;
}
.cf-exp-btn-outline:hover {
  background: var(--cf-panel);
}
.cf-exp-btn-outline[aria-pressed="true"] {
  border-color: var(--cf-accent);
  color: var(--cf-accent);
}
.cf-exp-slider-wrap {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 4px;
  min-width: 150px;
  flex: 1 1 180px;
}
.cf-exp-slider-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--cf-muted);
  white-space: normal;
  line-height: 1.25;
}
.cf-exp-range {
  width: 100%;
  min-width: 110px;
  margin: 0;
  accent-color: var(--cf-accent);
  cursor: pointer;
}
.cf-exp-stage {
  position: relative;
  width: 100%;
  height: 390px;
  background: var(--cf-bg);
  overflow: hidden;
  touch-action: pan-y;
}
.cf-exp-canvas {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
  touch-action: pan-y;
}
.cf-exp-canvas:active {
  cursor: grabbing;
}
.cf-exp-overlay-tl {
  position: absolute;
  top: 10px;
  left: 10px;
  max-width: calc(100% - 20px);
  pointer-events: none;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.cf-exp-overlay-br {
  position: absolute;
  bottom: 10px;
  right: 10px;
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 6px;
}
.cf-exp-overlay-bl {
  position: absolute;
  bottom: 10px;
  left: 10px;
  max-width: calc(100% - 110px);
  pointer-events: none;
}
.cf-exp-subbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  padding: 7px 16px;
  border-top: 1px solid var(--cf-border);
  background: var(--cf-surface);
  font-size: 11px;
  line-height: 1.35;
  color: var(--cf-body);
}
.cf-exp-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.25;
  background: var(--cf-surface);
  color: var(--cf-ink);
  border: 1px solid var(--cf-border-strong);
}
.cf-exp-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  display: inline-block;
  flex: 0 0 auto;
}
.cf-exp-metrics {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  border-top: 1px solid var(--cf-border);
  background: var(--cf-surface);
}
.cf-exp-metric {
  padding: 11px 14px;
  border-right: 1px solid var(--cf-border);
  min-width: 0;
}
.cf-exp-metric:last-child {
  border-right: 0;
}
.cf-exp-metric-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--cf-muted);
  margin: 0 0 4px 0;
}
.cf-exp-metric-value {
  font-size: 17px;
  font-weight: 700;
  line-height: 1.15;
  color: var(--cf-ink);
  margin: 0;
  word-break: break-word;
}
.cf-exp-metric-note {
  font-size: 11px;
  line-height: 1.35;
  color: var(--cf-body);
  margin: 3px 0 0 0;
}
.cf-exp-strip {
  padding: 10px 16px;
  border-top: 1px solid var(--cf-border);
  background: var(--cf-bg);
  font-size: 12px;
  line-height: 1.45;
  color: var(--cf-body);
}
.cf-exp-pair-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 9px 16px;
  border-top: 1px solid var(--cf-border);
  background: var(--cf-bg);
  align-items: center;
}
.cf-exp-pair-chip {
  appearance: none;
  border: 1px solid var(--cf-border-strong);
  background: var(--cf-surface);
  color: var(--cf-ink);
  font-size: 11px;
  font-weight: 600;
  padding: 4px 7px;
  cursor: pointer;
  white-space: nowrap;
}
.cf-exp-pair-chip[aria-pressed="true"] {
  background: var(--cf-ink);
  color: var(--cf-bg);
  border-color: var(--cf-ink);
}
.cf-exp-tabs {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-bottom: 1px solid var(--cf-border);
  background: var(--cf-bg);
}
.cf-exp-tab {
  appearance: none;
  border: 0;
  border-right: 1px solid var(--cf-border);
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--cf-body);
  padding: 12px 14px;
  text-align: left;
  cursor: pointer;
  min-width: 0;
}
.cf-exp-tab:last-child {
  border-right: 0;
}
.cf-exp-tab:hover {
  background: var(--cf-panel);
  color: var(--cf-ink);
}
.cf-exp-tab[aria-selected="true"] {
  background: var(--cf-surface);
  color: var(--cf-ink);
  border-bottom-color: var(--cf-accent);
}
.cf-exp-tab-num {
  display: block;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--cf-accent);
  margin-bottom: 2px;
}
.cf-exp-tab-name {
  display: block;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.25;
}
.cf-exp-spark {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 36px;
  width: 100%;
  padding-top: 4px;
}
.cf-exp-spark-bar {
  flex: 1 1 0;
  min-width: 2px;
  background: var(--cf-cool);
  opacity: 0.72;
}
.cf-exp-fallback {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 8px;
  height: 100%;
  padding: 24px;
  text-align: center;
  color: var(--cf-body);
  font-size: 13px;
}
@media (prefers-reduced-motion: reduce) {
  .cf-exp-btn,
  .cf-exp-btn-outline,
  .cf-exp-pair-chip,
  .cf-exp-tab {
    transition: none;
  }
}
@media (max-width: 780px) {
  .cf-exp-metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .cf-exp-metric:nth-child(2n) {
    border-right: 0;
  }
  .cf-exp-metric:nth-child(n + 3) {
    border-top: 1px solid var(--cf-border);
  }
  .cf-exp-tabs {
    grid-template-columns: 1fr;
  }
  .cf-exp-tab {
    border-right: 0;
    border-bottom: 1px solid var(--cf-border);
    padding: 10px 14px;
  }
  .cf-exp-tab[aria-selected="true"] {
    border-left: 3px solid var(--cf-accent);
    border-bottom-color: var(--cf-border);
  }
}
@media (max-width: 520px) {
  .cf-exp-seg {
    width: 100%;
    flex-direction: column;
  }
  .cf-exp-btn {
    border-right: 0;
    border-bottom: 1px solid var(--cf-border);
    text-align: left;
    white-space: normal;
  }
  .cf-exp-btn:last-child {
    border-bottom: 0;
  }
  .cf-exp-header {
    padding: 12px;
  }
  .cf-exp-controls {
    padding: 10px 12px;
  }
  .cf-exp-title {
    font-size: 15px;
  }
  .cf-exp-stage {
    height: 330px;
  }
  .cf-exp-overlay-bl {
    display: none;
  }
  .cf-exp-pill {
    font-size: 10px;
    padding: 3px 6px;
  }
  .cf-exp-metric {
    padding: 9px 10px;
  }
  .cf-exp-metric-value {
    font-size: 15px;
  }
  .cf-exp-subbar,
  .cf-exp-strip,
  .cf-exp-pair-bar {
    padding: 8px 12px;
  }
}
`;

export function useExplainerStyles(): void {
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById(STYLE_ELEMENT_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ELEMENT_ID;
    style.textContent = SCOPED_CSS;
    document.head.appendChild(style);
  }, []);
}

export function paletteCssVars(p: ExplainerPalette): CSSProperties {
  return {
    '--cf-bg': p.bg,
    '--cf-surface': p.surface,
    '--cf-panel': p.panel,
    '--cf-ink': p.ink,
    '--cf-body': p.body,
    '--cf-muted': p.muted,
    '--cf-border': p.border,
    '--cf-border-strong': p.borderStrong,
    '--cf-accent': p.accent,
    '--cf-positive': p.positive,
    '--cf-danger': p.danger,
    '--cf-cool': p.cool,
    '--cf-gold': p.gold,
    '--cf-slate': p.slate,
    '--cf-ring': p.ring,
    '--cf-grid': p.grid,
  } as CSSProperties;
}
