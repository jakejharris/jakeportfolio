'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { L0_TRACE_CLOUD } from './data/traceTypes';
import {
  attachSimpleOrbit,
  disposeObject3D,
  isWebGLAvailable,
  useExplainerTheme,
  useReducedMotion,
  type OrbitController,
} from './theme';
import { paletteCssVars, useExplainerStyles } from './styles';

type QueryQuestion = 'aggregate' | 'replay';

const ARCH = L0_TRACE_CLOUD.meta.locked_paper_metrics.scene1_budget_and_architecture;
const L0_VS_DEEP = L0_TRACE_CLOUD.meta.locked_paper_metrics.layer0_vs_deep;

const TOTAL_CONTEXT_TOKENS = 16384;
const FOLDED_REGION_TOKENS = TOTAL_CONTEXT_TOKENS - ARCH.n_sinks - ARCH.local_window_16k; // 16,080
const REPLAY_SPAN_TOKENS = 24; // Hypothetical walkthrough span (within 384-tok 16K / 256-tok 4K replay caps)
const RAW_RING_BYTES = TOTAL_CONTEXT_TOKENS * ARCH.raw_id_ring_bytes_per_tok + ARCH.raw_id_ring_overhead_bytes;
const BASE_CAMERA_RADIUS = 10.9;

interface FoldedOrbSpec {
  x: number;
  z: number;
  baseHeight: number;
  isHotName: boolean;
  isVictim: boolean;
  nameLabel?: string;
}

function buildOrbField(): FoldedOrbSpec[] {
  const specs: FoldedOrbSpec[] = [];
  const cols = 10;
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      const x = -1.1 + (c / (cols - 1)) * 2.75;
      const z = -0.95 + (r / (rows - 1)) * 1.9;
      // Deterministic illustrative heights for the hypothetical walkthrough
      const hash = Math.sin(idx * 12.9898 + 78.233) * 43758.5453;
      const frac = hash - Math.floor(hash);
      const isHotName = idx === 14 || idx === 27 || idx === 42 || idx === 33;
      const isVictim = r === 5 && c >= 4 && c <= 8;
      const baseHeight = isHotName
        ? 0.72 + (idx === 27 ? 0.42 : 0.18)
        : 0.14 + frac * 0.34;
      specs.push({
        x,
        z,
        baseHeight,
        isHotName,
        isVictim,
        nameLabel: idx === 27 ? 'Ada' : idx === 14 ? 'Lin' : idx === 42 ? 'Omar' : undefined,
      });
    }
  }
  return specs;
}

const ORB_SPECS = buildOrbField();

const REPLAY_STAGES = [
  {
    label: '0. Lexical Scan',
    pct: 12,
    detail: 'Hypothetical lexical search on 3 B/tok ring (can miss non-overlapping spans like "Yours, Ada.")',
  },
  {
    label: '1. Pull Raw IDs',
    pct: 42,
    detail: 'Read 24 target IDs plus 64-token causal warm-up prefix from in-budget ring',
  },
  {
    label: '2. Re-encode Span',
    pct: 70,
    detail: 'Forward-pass with 64-tok causal warm-up at original positions (approximate, not exact full-context KV)',
  },
  {
    label: '3. Swap & Conserve',
    pct: 100,
    detail: 'Evict 24 Q4 victims, transfer multiplicity to neighbors, insert re-encoded span',
  },
] as const;

export function VramSlabReplayScene() {
  useExplainerStyles();
  const palette = useExplainerTheme();
  const reducedMotion = useReducedMotion();

  const [question, setQuestion] = useState<QueryQuestion>('replay');
  const [replayPct, setReplayPct] = useState<number>(100);
  const [showFullCage, setShowFullCage] = useState<boolean>(true);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [webglOk, setWebglOk] = useState<boolean>(true);

  const mountRef = useRef<HTMLDivElement>(null);
  const orbitRef = useRef<OrbitController | null>(null);
  const renderNowRef = useRef<(() => void) | null>(null);

  const stateRef = useRef({
    question,
    replayPct,
    showFullCage,
    reducedMotion,
    palette,
  });
  stateRef.current = { question, replayPct, showFullCage, reducedMotion, palette };

  useEffect(() => {
    renderNowRef.current?.();
  }, [question, replayPct, showFullCage, reducedMotion, palette]);

  useEffect(() => {
    if (!isPlaying || reducedMotion || question !== 'replay') return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setReplayPct((prev) => {
        const next = prev + dt * 28;
        return next > 100 ? 0 : next;
      });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying, reducedMotion, question]);

  // Illustrative accounting ledger distinguishing folded-region N (16,080) from total 16K context (16,384)
  const ledger = useMemo(() => {
    const t = question === 'replay' ? replayPct / 100 : 0;
    const swapped =
      question === 'replay' && t >= 0.78
        ? Math.round(((t - 0.78) / 0.22) * REPLAY_SPAN_TOKENS)
        : 0;
    const reopenedCount = Math.min(REPLAY_SPAN_TOKENS, Math.max(0, swapped));
    const fixedSinks = ARCH.n_sinks;
    const fixedLocal = ARCH.local_window_16k;
    const foldedMass = FOLDED_REGION_TOKENS - reopenedCount;
    const foldedRegionTotal = foldedMass + reopenedCount;
    const totalN = fixedSinks + fixedLocal + foldedRegionTotal;
    const stageIdx =
      question === 'aggregate'
        ? -1
        : replayPct < 26
          ? 0
          : replayPct < 56
            ? 1
            : replayPct < 82
              ? 2
              : 3;

    return {
      reopenedCount,
      foldedMass,
      foldedRegionTotal,
      totalN,
      deltaN: totalN - TOTAL_CONTEXT_TOKENS,
      stageIdx,
      slabMb: (ARCH.nominal_budget_bytes_16k / 1e6).toFixed(2),
      capMb: (ARCH.target_budget_bytes_16k / 1e6).toFixed(2),
      fullKvMb: ((ARCH.target_budget_bytes_16k * 8) / 1e6).toFixed(1),
      ringKib: (RAW_RING_BYTES / 1024).toFixed(1),
      spanDecoded: question === 'replay' && replayPct >= 82,
    };
  }, [question, replayPct]);

  useEffect(() => {
    if (!isWebGLAvailable()) {
      setWebglOk(false);
      return;
    }
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    const bgColor = new THREE.Color(stateRef.current.palette.canvasBgHex);
    scene.background = bgColor;

    const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.1, 80);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.className = 'cf-exp-canvas';
    renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D VRAM memory slab comparing 100% Full KV versus 12.5% Context Folding with hypothetical transactional replay'
    );
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglOk(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let requestSingleFrame: () => void = () => {};
    const orbit = attachSimpleOrbit(renderer.domElement, {
      theta: 0.68,
      phi: 1.04,
      radius: BASE_CAMERA_RADIUS,
      target: [0.1, 0.56, 0],
      onChange: () => requestSingleFrame(),
    });
    orbitRef.current = orbit;
    orbit.applyToCamera(camera);

    // Lighting (HemisphereLight lifts shadow faces cleanly in Ivory mode)
    const ambient = new THREE.AmbientLight(0xffffff, 0.58);
    scene.add(ambient);
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd8d3c8, 0.62);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.86);
    keyLight.position.set(5, 9, 6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0xffffff, 0.36);
    rimLight.position.set(-5, 3, -5);
    scene.add(rimLight);

    // 1) 100% Full KV Comparison Cage (8x volume outline around the 12.5% CF Slab)
    const fullCageGroup = new THREE.Group();
    const cageGeo = new THREE.BoxGeometry(6.8, 3.0, 3.8);
    const cageEdges = new THREE.EdgesGeometry(cageGeo);
    cageGeo.dispose();
    const cageMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.wireHex,
      transparent: true,
      opacity: 0.42,
    });
    const cageWire = new THREE.LineSegments(cageEdges, cageMat);
    cageWire.position.set(0.2, 0.72, 0);
    fullCageGroup.add(cageWire);
    scene.add(fullCageGroup);

    // 2) 12.5% Context Folding Slab Base Chassis
    const slabBaseMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.mutedHex,
      roughness: 0.72,
      metalness: 0.08,
      transparent: true,
      opacity: 0.22,
    });
    const slabBaseGeo = new THREE.BoxGeometry(5.2, 0.14, 2.55);
    const slabBase = new THREE.Mesh(slabBaseGeo, slabBaseMat);
    slabBase.position.set(0.15, -0.58, 0);
    scene.add(slabBase);

    const slabOutlineGeo = new THREE.EdgesGeometry(slabBaseGeo);
    const slabOutlineMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.inkHex,
      transparent: true,
      opacity: 0.48,
    });
    const slabOutline = new THREE.LineSegments(slabOutlineGeo, slabOutlineMat);
    slabOutline.position.copy(slabBase.position);
    scene.add(slabOutline);

    // 3) Attention Sinks Bank (48 slots, ink)
    const sinksMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.inkHex,
      roughness: 0.45,
      metalness: 0.1,
    });
    const sinksMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.72, 2.15), sinksMat);
    sinksMesh.position.set(-2.12, -0.14, 0);
    scene.add(sinksMesh);

    // 4) Local Window Bank (256 slots, distinct desaturated slate so it never collides with L1-35 Q4 blue)
    const localMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.slateHex,
      roughness: 0.4,
      metalness: 0.08,
    });
    const localMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 2.15), localMat);
    localMesh.position.set(-1.66, -0.19, 0);
    scene.add(localMesh);

    // 5) Layer 0 BF16 Outlier Bank (1,698 slots @ 1,024 B/slot, gold)
    const l0BankMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.goldHex,
      roughness: 0.3,
      metalness: 0.14,
    });
    const l0BankMesh = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.86, 2.15), l0BankMat);
    l0BankMesh.position.set(2.24, -0.07, 0);
    scene.add(l0BankMesh);

    // 6) Layers 1-35 RHT-Q4 Folded Leader Bank (6,181 slots per Q4 layer @ 264 B/slot)
    const nOrbs = ORB_SPECS.length;
    const pillarGeo = new THREE.CylinderGeometry(0.068, 0.082, 1.0, 12);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.08,
    });
    const pillarMesh = new THREE.InstancedMesh(pillarGeo, pillarMat, nOrbs);
    pillarMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(pillarMesh);

    const orbGeo = new THREE.SphereGeometry(0.095, 16, 16);
    const orbMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.25,
      metalness: 0.12,
    });
    const orbMesh = new THREE.InstancedMesh(orbGeo, orbMat, nOrbs);
    orbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(orbMesh);

    // 7) 3 B/tok Raw-ID Ring Track (dedicated ring color matching legend 1-to-1)
    const ringTrackPts: THREE.Vector3[] = [];
    const ringSegs = 64;
    for (let i = 0; i <= ringSegs; i++) {
      const a = (i / ringSegs) * Math.PI * 2;
      ringTrackPts.push(new THREE.Vector3(0.15 + Math.cos(a) * 2.48, -0.68, Math.sin(a) * 1.38));
    }
    const ringTrackMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.ringHex,
      transparent: true,
      opacity: 0.9,
    });
    const ringTrack = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(ringTrackPts),
      ringTrackMat
    );
    scene.add(ringTrack);

    // Raw-ID ring highlight arc (replayed span offset)
    const spanPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = 0.72 + (i / 16) * 0.62;
      spanPts.push(new THREE.Vector3(0.15 + Math.cos(a) * 2.48, -0.65, Math.sin(a) * 1.38));
    }
    const spanMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.accentHex,
      transparent: true,
      opacity: 0.96,
    });
    const spanArc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(spanPts), spanMat);
    scene.add(spanArc);

    // 8) Hypothetical Transactional Replay Packets + Elevated Re-encode Chamber (y = 1.68 clears Sinks/Local cleanly)
    const conduitCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.15 + Math.cos(1.03) * 2.48, -0.65, Math.sin(1.03) * 1.38),
      new THREE.Vector3(1.18, 0.45, 1.36),
      new THREE.Vector3(0.75, 1.68, 0.85),
      new THREE.Vector3(0.68, 0.48, 0.92),
    ]);
    const conduitMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.accentHex,
      transparent: true,
      opacity: 0.85,
    });
    const conduitLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(conduitCurve.getPoints(44)),
      conduitMat
    );
    scene.add(conduitLine);

    const chamberMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.accentHex,
      roughness: 0.25,
      metalness: 0.14,
      transparent: true,
      opacity: 0.26,
    });
    const chamberGeo = new THREE.BoxGeometry(1.38, 0.34, 0.44);
    const chamberMesh = new THREE.Mesh(chamberGeo, chamberMat);
    chamberMesh.position.set(0.75, 1.68, 0.85);
    scene.add(chamberMesh);

    const chamberEdgesGeo = new THREE.EdgesGeometry(chamberGeo);
    const chamberEdgesMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.accentHex,
      transparent: true,
      opacity: 0.9,
    });
    const chamberEdges = new THREE.LineSegments(chamberEdgesGeo, chamberEdgesMat);
    chamberEdges.position.copy(chamberMesh.position);
    scene.add(chamberEdges);

    // 5 animated data packets moving along conduitCurve during replay
    const packetMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.positiveHex,
      roughness: 0.2,
      metalness: 0.15,
    });
    const packetGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    const packets: THREE.Mesh[] = [];
    for (let i = 0; i < 5; i++) {
      const pkt = new THREE.Mesh(packetGeo, packetMat);
      scene.add(pkt);
      packets.push(pkt);
    }

    // Pre-allocated scratch objects (zero per-frame heap allocations)
    const dummy = new THREE.Object3D();
    const tmpColor = new THREE.Color();
    const cCool = new THREE.Color();
    const cAccent = new THREE.Color();
    const cPositive = new THREE.Color();
    const cDanger = new THREE.Color();
    const cMuted = new THREE.Color();

    let time = 0;
    let raf = 0;
    let isVisible = true;
    let disposed = false;
    let lastUploadKey = '';

    const renderFrame = (advanceTime: boolean) => {
      if (disposed) return;
      const st = stateRef.current;
      const p = st.palette;

      if (advanceTime && !st.reducedMotion) {
        time += 0.016;
        if (!orbit.isDragging) {
          orbit.theta += 0.0018;
        }
      }

      bgColor.setHex(p.canvasBgHex);
      hemiLight.groundColor.setHex(p.isDark ? 0x35342e : 0xd8d3c8);
      hemiLight.intensity = p.isDark ? 0.34 : 0.7;
      cageMat.color.setHex(p.wireHex);
      slabBaseMat.color.setHex(p.mutedHex);
      slabOutlineMat.color.setHex(p.inkHex);
      sinksMat.color.setHex(p.inkHex);
      localMat.color.setHex(p.slateHex);
      l0BankMat.color.setHex(p.goldHex);
      ringTrackMat.color.setHex(p.ringHex);
      spanMat.color.setHex(p.accentHex);
      conduitMat.color.setHex(p.accentHex);
      chamberMat.color.setHex(p.accentHex);
      chamberEdgesMat.color.setHex(p.accentHex);
      packetMat.color.setHex(p.positiveHex);

      fullCageGroup.visible = st.showFullCage;
      orbit.applyToCamera(camera);

      const isReplay = st.question === 'replay';
      const t = isReplay ? st.replayPct / 100 : 0;
      const pulse = st.reducedMotion ? 1.0 : 1.0 + 0.1 * Math.sin(time * 3.8);

      spanArc.visible = isReplay;
      conduitLine.visible = isReplay && t > 0.16;
      chamberMesh.visible = isReplay && t > 0.36;
      chamberEdges.visible = isReplay && t > 0.36;

      for (let i = 0; i < packets.length; i++) {
        const pkt = packets[i];
        if (!isReplay || t < 0.2) {
          pkt.visible = false;
        } else {
          pkt.visible = true;
          const u = Math.min(1, Math.max(0, (t - 0.18) / 0.82 - i * 0.055));
          conduitCurve.getPointAt(u, pkt.position);
          pkt.rotation.y = time * 1.4 + i;
          pkt.scale.setScalar(0.85 + 0.25 * Math.sin(u * Math.PI));
        }
      }

      // Dirty-check InstancedMesh uploads (only rewrite 120 matrices when state changes or aggregate pulse animates)
      const isPulsing = !isReplay && !st.reducedMotion;
      const stateKey = `${st.question}|${st.replayPct}|${p.mode}|${p.accentHex}|${st.reducedMotion}`;
      if (isPulsing || stateKey !== lastUploadKey) {
        cCool.setHex(p.coolHex);
        cAccent.setHex(p.accentHex);
        cPositive.setHex(p.positiveHex);
        cDanger.setHex(p.dangerHex);
        cMuted.setHex(p.mutedHex);

        const swapT = isReplay ? Math.min(1, Math.max(0, (t - 0.72) / 0.28)) : 0;

        for (let i = 0; i < nOrbs; i++) {
          const spec = ORB_SPECS[i];
          let h = spec.baseHeight;
          let orbScale = spec.isHotName ? 1.38 : 0.78;
          let yOffset = -0.5;

          if (!isReplay) {
            if (spec.isHotName) {
              h = spec.baseHeight * (1.28 + 0.14 * (pulse - 1));
              orbScale = 1.65 * pulse;
              tmpColor.copy(cAccent);
            } else {
              tmpColor.copy(cMuted);
            }
          } else {
            if (spec.isVictim) {
              if (t < 0.72) {
                tmpColor.copy(t > 0.45 ? cDanger : cMuted);
                h = spec.baseHeight * (t > 0.45 ? 0.78 : 1.0);
              } else {
                const dip = Math.sin(swapT * Math.PI);
                h = spec.baseHeight * (1 - swapT) + 0.62 * swapT;
                yOffset = -0.5 + dip * 0.16;
                orbScale = 0.8 + swapT * 0.55;
                tmpColor.copy(cDanger).lerp(cPositive, swapT);
              }
            } else if (spec.isHotName) {
              h = spec.baseHeight * (1 + 0.12 * swapT);
              tmpColor.copy(cCool).lerp(cAccent, 0.35);
            } else {
              tmpColor.copy(cCool);
            }
          }

          dummy.position.set(spec.x, yOffset + h * 0.5, spec.z);
          dummy.scale.set(1, h, 1);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          pillarMesh.setMatrixAt(i, dummy.matrix);
          pillarMesh.setColorAt(i, tmpColor);

          dummy.position.set(spec.x, yOffset + h + 0.08 * orbScale, spec.z);
          dummy.scale.setScalar(orbScale);
          dummy.updateMatrix();
          orbMesh.setMatrixAt(i, dummy.matrix);
          orbMesh.setColorAt(i, tmpColor);
        }

        pillarMesh.instanceMatrix.needsUpdate = true;
        if (pillarMesh.instanceColor) pillarMesh.instanceColor.needsUpdate = true;
        orbMesh.instanceMatrix.needsUpdate = true;
        if (orbMesh.instanceColor) orbMesh.instanceColor.needsUpdate = true;
        lastUploadKey = stateKey;
      }

      renderer.render(scene, camera);
    };

    const tickLoop = () => {
      raf = 0;
      if (disposed || !isVisible || stateRef.current.reducedMotion) return;
      renderFrame(true);
      raf = window.requestAnimationFrame(tickLoop);
    };

    const syncLoopState = () => {
      if (disposed) return;
      if (isVisible && !stateRef.current.reducedMotion) {
        if (!raf) {
          raf = window.requestAnimationFrame(tickLoop);
        }
      } else {
        if (raf) {
          window.cancelAnimationFrame(raf);
          raf = 0;
        }
        renderFrame(false);
      }
    };

    requestSingleFrame = () => renderFrame(false);
    renderNowRef.current = () => {
      renderFrame(false);
      syncLoopState();
    };

    const resize = () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w <= 0 || h <= 0) return;
      const aspect = w / h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      const responsiveRadius = BASE_CAMERA_RADIUS * Math.max(1, 1.52 / Math.max(0.75, aspect));
      orbit.setResponsiveRadius(responsiveRadius);
      renderer.setSize(w, h, false);
      renderFrame(false);
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries.some((entry) => entry.isIntersecting);
              syncLoopState();
            },
            { threshold: 0.01 }
          )
        : null;
    io?.observe(container);

    renderFrame(false);
    syncLoopState();

    return () => {
      disposed = true;
      renderNowRef.current = null;
      if (raf) window.cancelAnimationFrame(raf);
      io?.disconnect();
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      orbit.detach();
      orbitRef.current = null;
      disposeObject3D(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <section
      className="cf-exp-root"
      style={paletteCssVars(palette)}
      aria-label="Scene 3: Fold Once, Reopen on Demand Interactive VRAM Slab"
    >
      <header className="cf-exp-header">
        <div>
          <p className="cf-exp-kicker">
            Scene 03 | 12.5% Strict Single-Budget VRAM Slab (16K Layout, 8.0x Smaller)
          </p>
          <h3 className="cf-exp-title">Fold Once, Reopen on Demand: Interactive VRAM Slab</h3>
          <p className="cf-exp-subtitle">
            All retained banks ({ARCH.n_sinks} sinks, {ARCH.local_window_16k} local,{' '}
            {ARCH.l0_bf16_slots_16k.toLocaleString()} L0 BF16, {ARCH.l1_35_q4_slots_16k.toLocaleString()}{' '}
            slots per Q4 layer, plus the {ARCH.raw_id_ring_bytes_per_tok} B/tok raw-ID ring) fit inside the
            same 12.5% byte cap. Below is a hypothetical walkthrough of the paper&apos;s two opening questions.
          </p>
        </div>

        <div className="cf-exp-seg" role="group" aria-label="Opening question mode">
          <button
            type="button"
            className="cf-exp-btn"
            aria-pressed={question === 'aggregate'}
            onClick={() => {
              setIsPlaying(false);
              setQuestion('aggregate');
            }}
          >
            &quot;Which name appears most often?&quot;
          </button>
          <button
            type="button"
            className="cf-exp-btn"
            aria-pressed={question === 'replay'}
            onClick={() => setQuestion('replay')}
          >
            &quot;Who signed the first letter?&quot;
          </button>
        </div>
      </header>

      <div className="cf-exp-controls">
        <button
          type="button"
          className="cf-exp-btn-outline"
          aria-pressed={showFullCage}
          onClick={() => setShowFullCage((v) => !v)}
        >
          {showFullCage ? '100% Full KV Cage: On' : '100% Full KV Cage: Off'}
        </button>

        {question === 'replay' ? (
          <>
            <button
              type="button"
              className="cf-exp-btn-outline"
              aria-pressed={isPlaying}
              disabled={reducedMotion}
              onClick={() => setIsPlaying((v) => !v)}
            >
              {reducedMotion ? 'Static (Reduced Motion)' : isPlaying ? 'Pause Replay' : 'Animate Replay'}
            </button>

            <label className="cf-exp-slider-wrap">
              <span className="cf-exp-slider-label">
                Hypothetical Replay {Math.round(replayPct)}%
              </span>
              <input
                className="cf-exp-range"
                type="range"
                min={0}
                max={100}
                step={1}
                value={replayPct}
                onChange={(e) => {
                  setIsPlaying(false);
                  setReplayPct(Number(e.target.value));
                }}
              />
            </label>
          </>
        ) : (
          <span className="cf-exp-slider-label" style={{ color: palette.positive }}>
            Hypothetical direct folded-mass readout: 0 raw IDs replayed, 0 victim slots swapped
          </span>
        )}
      </div>

      <div className="cf-exp-stage" ref={mountRef}>
        {!webglOk && (
          <div className="cf-exp-fallback">
            <strong>WebGL unavailable in this browser.</strong>
            <span>
              12.5% CF Slab ({ledger.slabMb} MB vs {ledger.fullKvMb} MB Full KV): {ARCH.n_sinks} sinks,{' '}
              {ARCH.local_window_16k} local, {ARCH.l0_bf16_slots_16k.toLocaleString()} L0 BF16,{' '}
              {ARCH.l1_35_q4_slots_16k.toLocaleString()} slots per Q4 layer,{' '}
              {ARCH.raw_id_ring_bytes_per_tok} B/tok raw-ID ring ({ledger.ringKib} KiB). Context N ={' '}
              {ledger.totalN.toLocaleString()} ({FOLDED_REGION_TOKENS.toLocaleString()} folded region, delta N = 0).
            </span>
          </div>
        )}

        <div className="cf-exp-overlay-tl">
          {question === 'aggregate' ? (
            <span className="cf-exp-pill cf-exp-mono" style={{ borderColor: palette.accent }}>
              <span className="cf-exp-dot" style={{ background: palette.accent }} />
              Hypothetical Example: Ada (x42), Lin (x19), Omar (x11) | Log Untouched
            </span>
          ) : (
            <span
              className="cf-exp-pill cf-exp-mono"
              style={{ borderColor: ledger.spanDecoded ? palette.positive : palette.accent }}
            >
              <span
                className="cf-exp-dot"
                style={{ background: ledger.spanDecoded ? palette.positive : palette.accent }}
              />
              {ledger.spanDecoded
                ? 'Hypothetical 24-tok Replay: "Yours, Ada." (If Lexical Match Succeeds)'
                : `${REPLAY_STAGES[Math.max(0, ledger.stageIdx)].label} (Hypothetical)`}
            </span>
          )}
        </div>

        <div className="cf-exp-overlay-br">
          <button
            type="button"
            className="cf-exp-btn-outline"
            onClick={() => orbitRef.current?.reset()}
          >
            Reset View
          </button>
        </div>
      </div>

      <div className="cf-exp-subbar cf-exp-mono">
        <span>
          16K Layout: {ARCH.n_sinks} Sinks | {ARCH.local_window_16k} Local |{' '}
          {ARCH.l0_bf16_slots_16k.toLocaleString()} L0 BF16 |{' '}
          {ARCH.l1_35_q4_slots_16k.toLocaleString()}/layer Q4 | {ARCH.raw_id_ring_bytes_per_tok} B/tok Ring (
          {ledger.ringKib} KiB)
        </span>
        <span>
          {question === 'replay'
            ? REPLAY_STAGES[Math.max(0, ledger.stageIdx)].detail
            : 'Illustrative walkthrough (not a measured benchmark output)'}
        </span>
      </div>

      <div className="cf-exp-pair-bar" aria-label="Slab bank color legend">
        <span className="cf-exp-pill cf-exp-mono">
          <span className="cf-exp-dot" style={{ background: palette.ink }} />
          Sinks: {ARCH.n_sinks}
        </span>
        <span className="cf-exp-pill cf-exp-mono">
          <span className="cf-exp-dot" style={{ background: palette.slate }} />
          Local: {ARCH.local_window_16k}
        </span>
        <span className="cf-exp-pill cf-exp-mono">
          <span className="cf-exp-dot" style={{ background: palette.gold }} />
          L0 BF16: {ARCH.l0_bf16_slots_16k.toLocaleString()} ({L0_VS_DEEP.l0_bytes_per_slot} B/slot)
        </span>
        <span className="cf-exp-pill cf-exp-mono">
          <span className="cf-exp-dot" style={{ background: palette.cool }} />
          L1-35 Q4: {ARCH.l1_35_q4_slots_16k.toLocaleString()}/layer ({L0_VS_DEEP.l1_35_bytes_per_slot} B/slot)
        </span>
        <span className="cf-exp-pill cf-exp-mono">
          <span className="cf-exp-dot" style={{ background: palette.ring }} />
          Raw Ring: {ARCH.raw_id_ring_bytes_per_tok} B/tok ({ledger.ringKib} KiB)
        </span>
        {question === 'replay' ? (
          <>
            <span className="cf-exp-pill cf-exp-mono">
              <span className="cf-exp-dot" style={{ background: palette.positive }} />
              Reopened Span ({REPLAY_SPAN_TOKENS} tok)
            </span>
            <span className="cf-exp-pill cf-exp-mono">
              <span className="cf-exp-dot" style={{ background: palette.accent }} />
              Replay Conduit
            </span>
          </>
        ) : (
          <span className="cf-exp-pill cf-exp-mono">
            <span className="cf-exp-dot" style={{ background: palette.accent }} />
            Hot Folded Leaders (Hypothetical)
          </span>
        )}
      </div>

      {question === 'replay' && (
        <div className="cf-exp-pair-bar" role="group" aria-label="Transactional replay stages">
          <span className="cf-exp-slider-label">Walkthrough Steps:</span>
          {REPLAY_STAGES.map((st, idx) => (
            <button
              key={st.label}
              type="button"
              className="cf-exp-pair-chip cf-exp-mono"
              aria-pressed={ledger.stageIdx === idx}
              onClick={() => {
                setIsPlaying(false);
                setReplayPct(st.pct);
              }}
            >
              {st.label}
            </button>
          ))}
        </div>
      )}

      <div className="cf-exp-metrics">
        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">Context &amp; Folded Mass (16K)</p>
          <p className="cf-exp-metric-value cf-exp-mono" style={{ color: palette.positive }}>
            N = {ledger.totalN.toLocaleString()}
          </p>
          <p className="cf-exp-metric-note">
            delta N = {ledger.deltaN} | Folded region: {ledger.foldedRegionTotal.toLocaleString()} (excl.{' '}
            {ARCH.n_sinks} sinks + {ARCH.local_window_16k} local)
          </p>
        </div>

        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">Strict 12.5% Byte Cap</p>
          <p className="cf-exp-metric-value cf-exp-mono">
            {ledger.slabMb} / {ledger.capMb} MB
          </p>
          <p className="cf-exp-metric-note">
            8.0x smaller than {ledger.fullKvMb} MB Full KV BF16 (exact: 75,487,840 B)
          </p>
        </div>

        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">
            {question === 'aggregate' ? 'Replay Ring Reads' : 'Hypothetical Replay Swap'}
          </p>
          <p
            className="cf-exp-metric-value cf-exp-mono"
            style={{ color: question === 'aggregate' ? palette.positive : palette.accent }}
          >
            {question === 'aggregate'
              ? '0 tokens'
              : `${ledger.reopenedCount} / ${ARCH.replay_budget_tokens_16k} (16K cap)`}
          </p>
          <p className="cf-exp-metric-note">
            {question === 'aggregate'
              ? `Log untouched | Replay caps: ${ARCH.replay_budget_tokens_16k} (16K), ${ARCH.replay_budget_tokens_4k} (4K)`
              : `64-tok causal warm-up | 4K cap: ${ARCH.replay_budget_tokens_4k} tok`}
          </p>
        </div>

        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">Hypothetical Example Output</p>
          <p
            className="cf-exp-metric-value cf-exp-mono"
            style={{
              color:
                question === 'aggregate' || ledger.spanDecoded ? palette.positive : palette.muted,
            }}
          >
            {question === 'aggregate'
              ? 'Ada (x42, illus.)'
              : ledger.spanDecoded
                ? '"Yours, Ada." (illus.)'
                : 'Re-encoding...'}
          </p>
          <p className="cf-exp-metric-note">
            {question === 'aggregate'
              ? `Illustrative counts | Folded region ${ledger.foldedMass.toLocaleString()} tok`
              : `Folded ${ledger.foldedMass.toLocaleString()} + ${ledger.reopenedCount} reopened; lexical lookup can miss`}
          </p>
        </div>
      </div>

      <div className="cf-exp-strip">
        <strong>One budget, two memory jobs (hypothetical walkthrough):</strong> Folded leader multiplicities
        (paper conservation checks per-head folded sum, here {FOLDED_REGION_TOKENS.toLocaleString()} folded-region
        tokens inside a 16,384-token context) support aggregate queries without reading the raw ring. For exact
        spans, replay reads raw IDs off the {ARCH.raw_id_ring_bytes_per_tok} B/tok ring ({ledger.ringKib} KiB),
        re-encodes with a 64-token causal warm-up at original positions, and swaps Q4 victims in place. Re-encoding
        approximates rather than guarantees exact original full-context KV, and lexical search can miss spans like
        &quot;Yours, Ada.&quot; when query phrasing does not overlap the text.
      </div>
    </section>
  );
}

export default VramSlabReplayScene;
