'use client';

import { useEffect, useState } from 'react';
import * as THREE from 'three';

export interface ExplainerPalette {
  mode: 'ivory' | 'carbon';
  isDark: boolean;
  bg: string;
  surface: string;
  panel: string;
  ink: string;
  body: string;
  muted: string;
  border: string;
  borderStrong: string;
  accent: string;
  positive: string;
  danger: string;
  cool: string;
  gold: string;
  slate: string;
  ring: string;
  grid: string;
  canvasBgHex: number;
  wireHex: number;
  inkHex: number;
  mutedHex: number;
  accentHex: number;
  positiveHex: number;
  dangerHex: number;
  coolHex: number;
  goldHex: number;
  slateHex: number;
  ringHex: number;
}

export const IVORY_PALETTE: ExplainerPalette = {
  mode: 'ivory',
  isDark: false,
  bg: '#f6f4ee',
  surface: '#fbfaf6',
  panel: '#eeebe2',
  ink: '#292722',
  body: '#5a564d',
  muted: '#746f64',
  border: 'rgba(41, 39, 34, 0.17)',
  borderStrong: 'rgba(41, 39, 34, 0.34)',
  accent: '#963e2c',
  positive: '#22634e',
  danger: '#b83227',
  cool: '#2a5a8a',
  gold: '#9c6812',
  slate: '#586f73',
  ring: '#6d5087',
  grid: 'rgba(41, 39, 34, 0.08)',
  canvasBgHex: 0xf6f4ee,
  wireHex: 0x8a8478,
  inkHex: 0x292722,
  mutedHex: 0x8f897c,
  accentHex: 0x963e2c,
  positiveHex: 0x22634e,
  dangerHex: 0xc03227,
  coolHex: 0x2a5a8a,
  goldHex: 0xb07414,
  slateHex: 0x586f73,
  ringHex: 0x6d5087,
};

export const CARBON_PALETTE: ExplainerPalette = {
  mode: 'carbon',
  isDark: true,
  bg: '#252522',
  surface: '#1d1d1a',
  panel: '#2e2e29',
  ink: '#f0ecdf',
  body: '#c2beaf',
  muted: '#9b9789',
  border: 'rgba(240, 236, 223, 0.16)',
  borderStrong: 'rgba(240, 236, 223, 0.34)',
  accent: '#eabc79',
  positive: '#56c79a',
  danger: '#ef6459',
  cool: '#7bb2e8',
  gold: '#f0c474',
  slate: '#7ea1a6',
  ring: '#b798d6',
  grid: 'rgba(240, 236, 223, 0.08)',
  canvasBgHex: 0x1d1d1a,
  wireHex: 0x767267,
  inkHex: 0xf0ecdf,
  mutedHex: 0x848073,
  accentHex: 0xeabc79,
  positiveHex: 0x56c79a,
  dangerHex: 0xef6459,
  coolHex: 0x7bb2e8,
  goldHex: 0xf0c474,
  slateHex: 0x7ea1a6,
  ringHex: 0xb798d6,
};

const DARK_PALETTE_INDICES = new Set(['1', '4', '6', '9', '12']);

function parseCssColorToHex(color: string): number | null {
  if (!color || color === 'transparent') return null;
  const trimmed = color.trim();
  if (trimmed.startsWith('#')) {
    const clean = trimmed.slice(1);
    if (clean.length === 6) {
      const n = Number.parseInt(clean, 16);
      return Number.isNaN(n) ? null : n;
    }
    if (clean.length === 3) {
      const expanded = clean
        .split('')
        .map((c) => c + c)
        .join('');
      const n = Number.parseInt(expanded, 16);
      return Number.isNaN(n) ? null : n;
    }
  }
  const rgbMatch = trimmed.match(/rgba?\(\s*([.\d]+)[,\s]+([.\d]+)[,\s]+([.\d]+)/i);
  if (rgbMatch) {
    const r = Math.min(255, Math.max(0, Math.round(Number(rgbMatch[1]))));
    const g = Math.min(255, Math.max(0, Math.round(Number(rgbMatch[2]))));
    const b = Math.min(255, Math.max(0, Math.round(Number(rgbMatch[3]))));
    return (r << 16) | (g << 8) | b;
  }
  return null;
}

function relativeLuminance(hex: number): number {
  const r = ((hex >> 16) & 255) / 255;
  const g = ((hex >> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function isValidCssColorValue(value: string): boolean {
  if (!value) return false;
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function') {
    return CSS.supports('color', value);
  }
  return true;
}

function detectThemeFromDocument(): ExplainerPalette {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return IVORY_PALETTE;
  }

  const root = document.documentElement;
  const dataPalette = root.getAttribute('data-palette');
  const dataTheme = root.getAttribute('data-theme');
  let isDark =
    root.classList.contains('dark') ||
    dataTheme === 'dark' ||
    dataTheme === 'carbon' ||
    (dataPalette !== null && DARK_PALETTE_INDICES.has(dataPalette));

  // Probe CSS custom properties if jakeportfolio or jjhdigital-site defines them
  const styles = getComputedStyle(root);
  const hpBg = styles.getPropertyValue('--homepage-background').trim();
  const hpAccent = styles.getPropertyValue('--homepage-accent').trim();
  const accentVar = styles.getPropertyValue('--accent-color').trim();

  if (!isDark && dataTheme !== 'light' && dataTheme !== 'ivory' && !dataPalette) {
    const bgHex = parseCssColorToHex(hpBg);
    if (bgHex !== null && relativeLuminance(bgHex) < 0.35) {
      isDark = true;
    }
  }

  const base = isDark ? { ...CARBON_PALETTE } : { ...IVORY_PALETTE };

  // Respect host accent color when explicitly provided, valid CSS color (rejecting bare HSL triplets), and high contrast
  const hostAccentRaw = hpAccent || accentVar;
  if (
    hostAccentRaw &&
    isValidCssColorValue(hostAccentRaw) &&
    typeof document.body !== 'undefined' &&
    document.body
  ) {
    const probe = document.createElement('span');
    probe.style.position = 'absolute';
    probe.style.visibility = 'hidden';
    probe.style.color = hostAccentRaw;
    if (probe.style.color !== '') {
      document.body.appendChild(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      const accentHex = parseCssColorToHex(resolved);
      if (accentHex !== null) {
        const lum = relativeLuminance(accentHex);
        const acceptable = isDark ? lum > 0.28 : lum < 0.62;
        if (acceptable) {
          base.accent = resolved;
          base.accentHex = accentHex;
        }
      }
    }
  }

  return base;
}

export function useExplainerTheme(): ExplainerPalette {
  // Initialize with IVORY_PALETTE for deterministic SSR hydration, then sync in useEffect
  const [palette, setPalette] = useState<ExplainerPalette>(IVORY_PALETTE);

  useEffect(() => {
    let raf = 0;
    const sync = () => {
      const next = detectThemeFromDocument();
      setPalette((prev) =>
        prev.mode === next.mode &&
        prev.accent === next.accent &&
        prev.accentHex === next.accentHex
          ? prev
          : next
      );
    };
    sync();
    raf = window.requestAnimationFrame(sync);

    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class', 'data-palette', 'data-theme', 'data-accent', 'style'],
    });

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(raf);
    };
  }, []);

  return palette;
}

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);

    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  return reduced;
}

let cachedWebGLAvailability: boolean | null = null;

export function isWebGLAvailable(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (cachedWebGLAvailability !== null) return cachedWebGLAvailability;
  try {
    const canvas = document.createElement('canvas');
    const gl =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    const available = Boolean(gl);
    if (gl) {
      const loseCtx = gl.getExtension('WEBGL_lose_context');
      if (loseCtx) {
        loseCtx.loseContext();
      }
    }
    cachedWebGLAvailability = available;
    return available;
  } catch {
    cachedWebGLAvailability = false;
    return false;
  }
}

export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = (mesh as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) {
      mat.forEach((m) => m.dispose());
    } else if (mat) {
      mat.dispose();
    }
  });
}

export interface OrbitController {
  theta: number;
  phi: number;
  radius: number;
  target: THREE.Vector3;
  isDragging: boolean;
  setResponsiveRadius: (nextRadius: number) => void;
  reset: () => void;
  applyToCamera: (camera: THREE.PerspectiveCamera) => void;
  detach: () => void;
}

export function attachSimpleOrbit(
  domElement: HTMLElement,
  defaults: {
    theta: number;
    phi: number;
    radius: number;
    target?: [number, number, number];
    onChange?: () => void;
  }
): OrbitController {
  const target = new THREE.Vector3(...(defaults.target ?? [0, 0, 0]));
  let currentDefaultRadius = defaults.radius;

  const state: OrbitController = {
    theta: defaults.theta,
    phi: defaults.phi,
    radius: defaults.radius,
    target,
    isDragging: false,
    setResponsiveRadius(nextRadius: number) {
      currentDefaultRadius = nextRadius;
      state.radius = nextRadius;
    },
    reset() {
      state.theta = defaults.theta;
      state.phi = defaults.phi;
      state.radius = currentDefaultRadius;
      state.target.set(...(defaults.target ?? [0, 0, 0]));
      defaults.onChange?.();
    },
    applyToCamera(camera: THREE.PerspectiveCamera) {
      const sinPhi = Math.sin(state.phi);
      camera.position.set(
        state.target.x + state.radius * sinPhi * Math.sin(state.theta),
        state.target.y + state.radius * Math.cos(state.phi),
        state.target.z + state.radius * sinPhi * Math.cos(state.theta)
      );
      camera.lookAt(state.target);
    },
    detach() {},
  };

  let startX = 0;
  let startY = 0;
  let lastX = 0;
  let lastY = 0;
  let activePointerId: number | null = null;
  let pendingTouchIntent = false;

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    activePointerId = e.pointerId;
    startX = e.clientX;
    startY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (e.pointerType === 'touch') {
      // Allow vertical page scroll on touch; only capture if drag intent is horizontal
      pendingTouchIntent = true;
      state.isDragging = false;
    } else {
      pendingTouchIntent = false;
      state.isDragging = true;
      try {
        domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture errors on synthetic events
      }
    }
  };

  const onPointerMove = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId) return;

    if (pendingTouchIntent) {
      const totalDx = Math.abs(e.clientX - startX);
      const totalDy = Math.abs(e.clientY - startY);
      if (totalDx < 6 && totalDy < 6) return;
      if (totalDy >= totalDx) {
        // Vertical scroll gesture: release to browser scroll
        pendingTouchIntent = false;
        activePointerId = null;
        state.isDragging = false;
        return;
      }
      pendingTouchIntent = false;
      state.isDragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        domElement.setPointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }

    if (!state.isDragging) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    state.theta -= dx * 0.0085;
    state.phi = Math.min(Math.PI - 0.16, Math.max(0.16, state.phi - dy * 0.0075));
    defaults.onChange?.();
  };

  const endDrag = (e: PointerEvent) => {
    if (activePointerId !== e.pointerId) return;
    const wasDragging = state.isDragging;
    state.isDragging = false;
    pendingTouchIntent = false;
    activePointerId = null;
    if (wasDragging) {
      try {
        domElement.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore
      }
    }
  };

  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerup', endDrag);
  domElement.addEventListener('pointercancel', endDrag);

  state.detach = () => {
    domElement.removeEventListener('pointerdown', onPointerDown);
    domElement.removeEventListener('pointermove', onPointerMove);
    domElement.removeEventListener('pointerup', endDrag);
    domElement.removeEventListener('pointercancel', endDrag);
  };

  return state;
}
