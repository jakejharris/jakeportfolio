'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { L0_TRACE_CLOUD, type ReciprocalPair } from './data/traceTypes';
import {
  attachSimpleOrbit,
  disposeObject3D,
  isWebGLAvailable,
  useExplainerTheme,
  useReducedMotion,
  type OrbitController,
} from './theme';
import { paletteCssVars, useExplainerStyles } from './styles';

type CloudLayerMode = 'l0' | 'l17';
type EvictionPolicy = 'standard' | 'witness';

const SNAPSHOT = L0_TRACE_CLOUD.l0_compaction_snapshot;
const DEEP_CLOUD = L0_TRACE_CLOUD.deep_layer_cloud;
const LAYER_PROFILE = L0_TRACE_CLOUD.layer_norm_profile;
const AUDIT_A = L0_TRACE_CLOUD.meta.locked_paper_metrics.audit_a_cf_witness;
const L0_VS_DEEP = L0_TRACE_CLOUD.meta.locked_paper_metrics.layer0_vs_deep;

const BASE_CAMERA_RADIUS = 8.6;

// Curated real reciprocal twin pairs from l0_trace_cloud.json (all both_deleted_standard === true)
const FEATURED_PAIR_IDS = [8, 2, 1, 14, 15, 16];

// Exact counts computed directly from the frozen exported points (83 pairs: 83 winners survive, 60 losers folded, 23 losers survive Witness)
const EXPORTED_DOUBLE_DELETED_STD = SNAPSHOT.reciprocal_pairs.filter((p) => p.both_deleted_standard).length;
const EXPORTED_LOSERS_DELETED_WITNESS = SNAPSHOT.reciprocal_pairs.filter(
  (p) => SNAPSHOT.points[p.loser_id]?.deleted_witness
).length;
const EXPORTED_LOSERS_SURVIVING_WITNESS =
  SNAPSHOT.reciprocal_pairs.length - EXPORTED_LOSERS_DELETED_WITNESS;

function cleanTokenDisplay(tok: string): string {
  return tok.replace(/\n/g, '\\n').replace(/\t/g, '\\t');
}

function formatPairChipLabel(tokA: string, posA: number, tokB: string, posB: number): string {
  const a = cleanTokenDisplay(tokA).trim();
  const b = cleanTokenDisplay(tokB).trim();
  if (a === b) {
    return `'${a}' @${posA}/${posB}`;
  }
  return `'${a}'/'${b}' @${posA}/${posB}`;
}

function normalizeL0Position(x: number, y: number, z: number): [number, number, number] {
  // Schematic centered-PCA projection of real Layer 0 keys (preserves PCA axis aspect ratio)
  const s = 0.255;
  return [x * s, y * s, z * s];
}

function normalizeL17Position(x: number, y: number, z: number): [number, number, number] {
  // Schematic centered-PCA projection of real Layer 17 KV head 1 keys inside an illustrative inner ball
  const s = 0.088;
  return [x * s, y * s, z * s];
}

export function TwinDeletionCloudScene() {
  useExplainerStyles();
  const palette = useExplainerTheme();
  const reducedMotion = useReducedMotion();

  const [layerMode, setLayerMode] = useState<CloudLayerMode>('l0');
  const [policy, setPolicy] = useState<EvictionPolicy>('witness');
  const [revealPct, setRevealPct] = useState<number>(100);
  const [selectedPairId, setSelectedPairId] = useState<number>(8); // ' deposits' <-> ' deposit'
  const [webglOk, setWebglOk] = useState<boolean>(true);

  const mountRef = useRef<HTMLDivElement>(null);
  const orbitRef = useRef<OrbitController | null>(null);
  const renderNowRef = useRef<(() => void) | null>(null);

  const stateRef = useRef({
    layerMode,
    policy,
    revealPct,
    selectedPairId,
    reducedMotion,
    palette,
  });
  stateRef.current = { layerMode, policy, revealPct, selectedPairId, reducedMotion, palette };

  useEffect(() => {
    renderNowRef.current?.();
  }, [layerMode, policy, revealPct, selectedPairId, reducedMotion, palette]);

  const featuredPairs = useMemo(() => {
    const byId = new Map<number, ReciprocalPair>();
    for (const pair of SNAPSHOT.reciprocal_pairs) {
      byId.set(pair.pair_id, pair);
    }
    return FEATURED_PAIR_IDS.map((id) => byId.get(id)).filter(
      (p): p is ReciprocalPair => Boolean(p)
    );
  }, []);

  const selectedPair = useMemo(() => {
    return (
      SNAPSHOT.reciprocal_pairs.find((p) => p.pair_id === selectedPairId) ??
      SNAPSHOT.reciprocal_pairs[0]
    );
  }, [selectedPairId]);

  const selectedEndpoints = useMemo(() => {
    const a = SNAPSHOT.points[selectedPair.i];
    const b = SNAPSHOT.points[selectedPair.j];
    return { a, b };
  }, [selectedPair]);

  // Illustrative price-ordered reveal over the 83 exported final reciprocal pairs (trace stores final decisions only)
  const pairOrderRank = useMemo(() => {
    const sorted = [...SNAPSHOT.reciprocal_pairs].sort(
      (u, v) => Math.min(u.price_i, u.price_j) - Math.min(v.price_i, v.price_j)
    );
    const rank = new Map<number, number>();
    sorted.forEach((p, idx) => {
      rank.set(p.pair_id, (idx + 1) / sorted.length);
    });
    return rank;
  }, []);

  const revealStats = useMemo(() => {
    const frac = revealPct / 100;
    let shownDoubleDeleted = 0;
    let shownCertified = 0;
    for (const pair of SNAPSHOT.reciprocal_pairs) {
      const threshold = pairOrderRank.get(pair.pair_id) ?? 1;
      if (threshold <= frac + 1e-9) {
        if (pair.both_deleted_standard) {
          shownDoubleDeleted += 1;
        }
        if (pair.preserved_by_witness) {
          shownCertified += 1;
        }
      }
    }
    return {
      shownDoubleDeleted: policy === 'standard' ? shownDoubleDeleted : 0,
      shownCertified,
    };
  }, [revealPct, policy, pairOrderRank]);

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

    const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 80);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.className = 'cf-exp-canvas';
    renderer.domElement.setAttribute(
      'aria-label',
      'Interactive schematic 3D centered-PCA point cloud of Layer 0 outlier keys and reciprocal twin deletions from real Qwen2.5-3B trace'
    );
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglOk(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let requestSingleFrame: () => void = () => {};
    const orbit = attachSimpleOrbit(renderer.domElement, {
      theta: 0.72,
      phi: 1.12,
      radius: BASE_CAMERA_RADIUS,
      target: [0, 0, 0],
      onChange: () => requestSingleFrame(),
    });
    orbitRef.current = orbit;
    orbit.applyToCamera(camera);

    // Lighting (HemisphereLight prevents dark underside shadows in Ivory light mode)
    const ambient = new THREE.AmbientLight(0xffffff, 0.62);
    scene.add(ambient);
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd8d3c8, 0.62);
    scene.add(hemiLight);
    const dirLight = new THREE.DirectionalLight(0xffffff, 0.72);
    dirLight.position.set(5, 7, 5);
    scene.add(dirLight);

    // Illustrative Reference Shells (schematic 2.43x visual shell ratio; actual p99 ratio is 7.34x)
    const outerShellMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.palette.accentHex,
      wireframe: true,
      transparent: true,
      opacity: 0.14,
    });
    const outerShell = new THREE.Mesh(new THREE.IcosahedronGeometry(2.72, 2), outerShellMat);
    scene.add(outerShell);

    const innerRefMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.palette.coolHex,
      wireframe: true,
      transparent: true,
      opacity: 0.24,
    });
    const innerRefShell = new THREE.Mesh(new THREE.IcosahedronGeometry(1.12, 2), innerRefMat);
    scene.add(innerRefShell);

    const axisMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.wireHex,
      transparent: true,
      opacity: 0.28,
    });
    const axisGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-2.9, 0, 0),
      new THREE.Vector3(2.9, 0, 0),
      new THREE.Vector3(0, -2.9, 0),
      new THREE.Vector3(0, 2.9, 0),
      new THREE.Vector3(0, 0, -2.9),
      new THREE.Vector3(0, 0, 2.9),
    ]);
    const axisLines = new THREE.LineSegments(axisGeo, axisMat);
    scene.add(axisLines);

    // InstancedMesh for 300 real Layer 0 tokens
    const nL0 = SNAPSHOT.points.length;
    const l0Geo = new THREE.SphereGeometry(0.068, 12, 12);
    const l0Mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.35,
      metalness: 0.06,
    });
    const l0Mesh = new THREE.InstancedMesh(l0Geo, l0Mat, nL0);
    l0Mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(l0Mesh);

    // InstancedMesh for 300 real Layer 17 KV head 1 tokens
    const nDeep = DEEP_CLOUD.points.length;
    const l17Geo = new THREE.SphereGeometry(0.052, 10, 10);
    const l17Mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.38,
      metalness: 0.05,
    });
    const l17Mesh = new THREE.InstancedMesh(l17Geo, l17Mat, nDeep);
    scene.add(l17Mesh);

    const dummy = new THREE.Object3D();
    for (let i = 0; i < nDeep; i++) {
      const pt = DEEP_CLOUD.points[i];
      const [px, py, pz] = normalizeL17Position(pt.x, pt.y, pt.z);
      dummy.position.set(px, py, pz);
      dummy.scale.setScalar(0.75 + (pt.norm / DEEP_CLOUD.norm_max) * 0.45);
      dummy.updateMatrix();
      l17Mesh.setMatrixAt(i, dummy.matrix);
    }
    l17Mesh.instanceMatrix.needsUpdate = true;

    // Reciprocal pair tethers (83 real exported pairs)
    const pairCount = SNAPSHOT.reciprocal_pairs.length;
    const tetherPositions = new Float32Array(pairCount * 2 * 3);
    const tetherColors = new Float32Array(pairCount * 2 * 3);
    for (let idx = 0; idx < pairCount; idx++) {
      const pair = SNAPSHOT.reciprocal_pairs[idx];
      const pA = SNAPSHOT.points[pair.i];
      const pB = SNAPSHOT.points[pair.j];
      const [ax, ay, az] = normalizeL0Position(pA.x, pA.y, pA.z);
      const [bx, by, bz] = normalizeL0Position(pB.x, pB.y, pB.z);
      tetherPositions[idx * 6 + 0] = ax;
      tetherPositions[idx * 6 + 1] = ay;
      tetherPositions[idx * 6 + 2] = az;
      tetherPositions[idx * 6 + 3] = bx;
      tetherPositions[idx * 6 + 4] = by;
      tetherPositions[idx * 6 + 5] = bz;
    }
    const tetherGeo = new THREE.BufferGeometry();
    tetherGeo.setAttribute('position', new THREE.BufferAttribute(tetherPositions, 3));
    tetherGeo.setAttribute('color', new THREE.BufferAttribute(tetherColors, 3));
    const tetherMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
    });
    const tetherLines = new THREE.LineSegments(tetherGeo, tetherMat);
    scene.add(tetherLines);

    const beaconMatA = new THREE.MeshBasicMaterial({
      color: stateRef.current.palette.positiveHex,
      wireframe: true,
    });
    const beaconA = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), beaconMatA);
    scene.add(beaconA);

    const beaconMatB = new THREE.MeshBasicMaterial({
      color: stateRef.current.palette.accentHex,
      wireframe: true,
    });
    const beaconB = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), beaconMatB);
    scene.add(beaconB);

    const focusRodMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.palette.positiveHex,
      transparent: true,
      opacity: 0.92,
    });
    const focusRod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1, 10), focusRodMat);
    scene.add(focusRod);

    const pointPairMap = new Map<number, ReciprocalPair>();
    for (const pair of SNAPSHOT.reciprocal_pairs) {
      pointPairMap.set(pair.i, pair);
      pointPairMap.set(pair.j, pair);
    }

    // Pre-allocated scratch colors & vectors (zero per-frame heap allocations)
    const tmpColor = new THREE.Color();
    const cNeutral = new THREE.Color();
    const cSurvivor = new THREE.Color();
    const cAccent = new THREE.Color();
    const cDanger = new THREE.Color();
    const cCool = new THREE.Color();
    const cInk = new THREE.Color();
    const cBg = new THREE.Color();
    const upY = new THREE.Vector3(0, 1, 0);
    const vecA = new THREE.Vector3();
    const vecB = new THREE.Vector3();
    const diffVec = new THREE.Vector3();
    const midVec = new THREE.Vector3();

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
          orbit.theta += 0.002;
        }
      }

      bgColor.setHex(p.canvasBgHex);
      hemiLight.groundColor.setHex(p.isDark ? 0x35342e : 0xd8d3c8);
      hemiLight.intensity = p.isDark ? 0.32 : 0.72;
      axisMat.color.setHex(p.wireHex);
      outerShellMat.color.setHex(st.layerMode === 'l0' ? p.accentHex : p.wireHex);
      outerShellMat.opacity = st.layerMode === 'l0' ? 0.16 : 0.09;
      innerRefMat.color.setHex(p.coolHex);
      innerRefMat.opacity = st.layerMode === 'l17' ? 0.28 : 0.14;

      orbit.applyToCamera(camera);

      const showL0 = st.layerMode === 'l0';
      l0Mesh.visible = showL0;
      tetherLines.visible = showL0;
      beaconA.visible = showL0;
      beaconB.visible = showL0;
      focusRod.visible = showL0;
      l17Mesh.visible = !showL0;

      cNeutral.setHex(p.mutedHex);
      cSurvivor.setHex(p.positiveHex);
      cAccent.setHex(p.accentHex);
      cDanger.setHex(p.dangerHex);
      cCool.setHex(p.coolHex);
      cInk.setHex(p.inkHex);
      cBg.setHex(p.canvasBgHex);

      // Dirty-check InstancedMesh uploads (avoid rewriting 300 matrices every frame when static)
      const isBlinking = showL0 && st.policy === 'standard' && !st.reducedMotion;
      const stateKey = `${st.layerMode}|${st.policy}|${st.revealPct}|${st.selectedPairId}|${p.mode}|${p.accentHex}|${st.reducedMotion}`;
      const needsUpload = isBlinking || stateKey !== lastUploadKey;

      if (!showL0) {
        if (needsUpload) {
          for (let i = 0; i < nDeep; i++) {
            const pt = DEEP_CLOUD.points[i];
            const normT = Math.min(1, Math.max(0, (pt.norm - 15) / 14));
            tmpColor.copy(cCool).lerp(cInk, normT * 0.45);
            l17Mesh.setColorAt(i, tmpColor);
          }
          if (l17Mesh.instanceColor) l17Mesh.instanceColor.needsUpdate = true;
          lastUploadKey = stateKey;
        }
      } else {
        const frac = st.revealPct / 100;
        const blink = st.reducedMotion ? 0.55 : 0.42 + 0.58 * Math.abs(Math.sin(time * 4.2));

        if (needsUpload) {
          for (let i = 0; i < nL0; i++) {
            const pt = SNAPSHOT.points[i];
            const [px, py, pz] = normalizeL0Position(pt.x, pt.y, pt.z);
            const pair = pointPairMap.get(pt.id);
            const rank = pair ? (pairOrderRank.get(pair.pair_id) ?? 1) : 1;
            const stepActive = rank <= frac + 1e-9;

            let scale = 0.72 + Math.min(0.65, Math.log1p(pt.mult) * 0.24);
            tmpColor.copy(cNeutral);

            if (pair && stepActive) {
              if (st.policy === 'standard') {
                if (pair.both_deleted_standard) {
                  scale *= 0.48 + 0.36 * blink;
                  tmpColor.copy(cDanger).lerp(cBg, 0.35 * (1 - blink));
                } else {
                  tmpColor.copy(pt.deleted_standard ? cNeutral : cCool);
                  scale *= pt.deleted_standard ? 0.55 : 0.95;
                }
              } else {
                // CF-Witness: respect actual deleted_witness per endpoint!
                // 83/83 winners survive (emerald), 60/83 losers fold (accent), 23/83 losers also survive Witness (cool)
                if (pt.id === pair.winner_id) {
                  tmpColor.copy(cSurvivor);
                  scale *= 1.24;
                } else if (pt.deleted_witness) {
                  tmpColor.copy(cAccent);
                  scale *= 0.72;
                } else {
                  tmpColor.copy(cCool);
                  scale *= 1.02;
                }
              }
            } else if (pair) {
              tmpColor.copy(cCool);
              scale *= 0.92;
            } else {
              const isDeleted =
                st.policy === 'standard' ? pt.deleted_standard : pt.deleted_witness;
              if (isDeleted && frac > 0.3) {
                scale *= 0.52;
                tmpColor.copy(cNeutral).lerp(cBg, 0.32);
              } else {
                tmpColor.copy(cNeutral);
              }
            }

            if (pair && pair.pair_id === st.selectedPairId) {
              scale = Math.max(scale, 1.48);
            }

            dummy.position.set(px, py, pz);
            dummy.scale.setScalar(scale);
            dummy.updateMatrix();
            l0Mesh.setMatrixAt(i, dummy.matrix);
            l0Mesh.setColorAt(i, tmpColor);
          }
          l0Mesh.instanceMatrix.needsUpdate = true;
          if (l0Mesh.instanceColor) l0Mesh.instanceColor.needsUpdate = true;

          const colAttr = tetherGeo.attributes.color as THREE.BufferAttribute;
          for (let idx = 0; idx < pairCount; idx++) {
            const pair = SNAPSHOT.reciprocal_pairs[idx];
            const rank = pairOrderRank.get(pair.pair_id) ?? 1;
            const active = rank <= frac + 1e-9;

            if (!active) {
              tmpColor.copy(cCool).lerp(cBg, 0.45);
            } else if (st.policy === 'standard') {
              if (pair.both_deleted_standard) {
                tmpColor.copy(cDanger);
              } else {
                tmpColor.copy(cNeutral).lerp(cBg, 0.4);
              }
            } else {
              const loserSurvives = !SNAPSHOT.points[pair.loser_id]?.deleted_witness;
              tmpColor.copy(loserSurvives ? cCool : cSurvivor);
            }

            if (pair.pair_id === st.selectedPairId) {
              tmpColor.copy(st.policy === 'standard' && active ? cDanger : cAccent);
            }

            colAttr.setXYZ(idx * 2, tmpColor.r, tmpColor.g, tmpColor.b);
            colAttr.setXYZ(idx * 2 + 1, tmpColor.r, tmpColor.g, tmpColor.b);
          }
          colAttr.needsUpdate = true;
          lastUploadKey = stateKey;
        }

        const activePair =
          SNAPSHOT.reciprocal_pairs.find((pr) => pr.pair_id === st.selectedPairId) ??
          SNAPSHOT.reciprocal_pairs[0];
        const ptA = SNAPSHOT.points[activePair.winner_id];
        const ptB = SNAPSHOT.points[activePair.loser_id];
        const [ax, ay, az] = normalizeL0Position(ptA.x, ptA.y, ptA.z);
        const [bx, by, bz] = normalizeL0Position(ptB.x, ptB.y, ptB.z);
        vecA.set(ax, ay, az);
        vecB.set(bx, by, bz);

        const selActive = (pairOrderRank.get(activePair.pair_id) ?? 1) <= frac + 1e-9;
        const pulse = st.reducedMotion ? 1.0 : 1.0 + 0.14 * Math.sin(time * 3.4);

        beaconA.position.copy(vecA);
        beaconA.scale.setScalar(pulse);
        beaconB.position.copy(vecB);
        beaconB.scale.setScalar(pulse);

        const isDoubleDeletedNow =
          selActive && st.policy === 'standard' && activePair.both_deleted_standard;
        const highlightHex = isDoubleDeletedNow ? p.dangerHex : p.positiveHex;
        beaconMatA.color.setHex(highlightHex);
        beaconMatB.color.setHex(
          isDoubleDeletedNow
            ? p.dangerHex
            : ptB.deleted_witness
              ? p.accentHex
              : p.coolHex
        );
        focusRodMat.color.setHex(highlightHex);

        diffVec.subVectors(vecB, vecA);
        const len = Math.max(0.001, diffVec.length());
        midVec.addVectors(vecA, vecB).multiplyScalar(0.5);
        focusRod.position.copy(midVec);
        focusRod.scale.set(1, len, 1);
        focusRod.quaternion.setFromUnitVectors(upY, diffVec.normalize());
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
      const responsiveRadius = BASE_CAMERA_RADIUS * Math.max(1, 1.48 / Math.max(0.75, aspect));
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
  }, [pairOrderRank]);

  const l0ToL17Ratio = (L0_VS_DEEP.l0_key_norm_p99 / DEEP_CLOUD.norm_p99).toFixed(2);

  return (
    <section
      className="cf-exp-root"
      style={paletteCssVars(palette)}
      aria-label="Scene 2: The Twin-Deletion Trap and Layer 0 Outliers"
    >
      <header className="cf-exp-header">
        <div>
          <p className="cf-exp-kicker">
            Scene 02 | Real RTX 3060 Qwen2.5-3B Trace ({L0_TRACE_CLOUD.provenance.n_l0_points} Tokens, 1 Doc Call #2)
          </p>
          <h3 className="cf-exp-title">
            The Twin-Deletion Trap &amp; Layer 0 Outliers (CF-Witness)
          </h3>
          <p className="cf-exp-subtitle">
            Paper-wide, Layer 0 post-RoPE keys reach p99 = {L0_VS_DEEP.l0_key_norm_p99} vs. Layers 1-35 p99 ={' '}
            {L0_VS_DEEP.l1_35_key_norm_p99} (in this single-doc trace, Layer 17 KV head 1 p99 ={' '}
            {DEEP_CLOUD.norm_p99.toFixed(1)}). Under standard top-k eviction, reciprocal twins price themselves
            off each other and both get deleted. CF-Witness locks every winner for 0 B extra.
          </p>
        </div>

        <div className="cf-exp-seg" role="group" aria-label="Layer view">
          <button
            type="button"
            className="cf-exp-btn"
            aria-pressed={layerMode === 'l0'}
            onClick={() => setLayerMode('l0')}
          >
            Layer 0 Shell (p99 = {L0_VS_DEEP.l0_key_norm_p99})
          </button>
          <button
            type="button"
            className="cf-exp-btn"
            aria-pressed={layerMode === 'l17'}
            onClick={() => setLayerMode('l17')}
          >
            Layer 17 Ball (Head 1 p99 = {DEEP_CLOUD.norm_p99.toFixed(1)})
          </button>
        </div>
      </header>

      <div className={`cf-exp-controls${layerMode === 'l17' ? ' cf-exp-controls-dimmed' : ''}`}>
        <div className="cf-exp-seg" role="group" aria-label="Eviction policy">
          <button
            type="button"
            className="cf-exp-btn"
            aria-pressed={layerMode === 'l0' && policy === 'standard'}
            onClick={() => {
              setLayerMode('l0');
              setPolicy('standard');
            }}
          >
            Standard Top-k
          </button>
          <button
            type="button"
            className="cf-exp-btn"
            aria-pressed={layerMode === 'l0' && policy === 'witness'}
            onClick={() => {
              setLayerMode('l0');
              setPolicy('witness');
            }}
          >
            CF-Witness (0 B extra)
          </button>
        </div>

        <label className="cf-exp-slider-wrap">
          <span className="cf-exp-slider-label">
            Illustrative Reveal {revealPct}% (price order)
          </span>
          <input
            className="cf-exp-range"
            type="range"
            min={0}
            max={100}
            step={1}
            value={revealPct}
            onChange={(e) => {
              setLayerMode('l0');
              setRevealPct(Number(e.target.value));
            }}
          />
        </label>

        {layerMode === 'l17' && (
          <span className="cf-exp-slider-label" style={{ color: palette.accent }}>
            Layer 0 controls (click any to return to L0)
          </span>
        )}
      </div>

      <div className="cf-exp-stage" ref={mountRef}>
        {!webglOk && (
          <div className="cf-exp-fallback">
            <strong>WebGL unavailable in this browser.</strong>
            <span>
              Real trace (1 doc, call #2): Layer 0 p99 = {L0_TRACE_CLOUD.provenance.doc_l0_norm_p99} vs Layer 17
              KV head 1 p99 = {DEEP_CLOUD.norm_p99} (paper L0 {L0_VS_DEEP.l0_key_norm_p99} vs L1-35{' '}
              {L0_VS_DEEP.l1_35_key_norm_p99}). Across Audit A ({AUDIT_A.n_docs} docs), CF-Witness cuts
              reciprocal pair deletions from {AUDIT_A.reciprocal_pair_deletions_before.toLocaleString()} to{' '}
              {AUDIT_A.reciprocal_pair_deletions_after} and L0 output error falls{' '}
              {Math.abs(AUDIT_A.l0_out_rel_l2_reduction_pct).toFixed(2)}% ({AUDIT_A.l0_out_rel_l2_before} to{' '}
              {AUDIT_A.l0_out_rel_l2_after}) for 0 B extra; Witness+Val reaches{' '}
              {AUDIT_A.cf_witness_val_l0_out_rel_l2} ({AUDIT_A.cf_witness_val_reduction_pct}% vs Realloc,{' '}
              {AUDIT_A.cf_witness_val_extra_bytes_per_head} B/head residuals).
            </span>
          </div>
        )}

        <div className="cf-exp-overlay-tl">
          {layerMode === 'l0' ? (
            <span className="cf-exp-pill cf-exp-mono">
              <span
                className="cf-exp-dot"
                style={{
                  background: policy === 'standard' ? palette.danger : palette.positive,
                }}
              />
              {policy === 'standard'
                ? revealPct === 100
                  ? `Exported double-deleted: ${EXPORTED_DOUBLE_DELETED_STD}/83 pairs (call #2 final: ${SNAPSHOT.reciprocal_pairs_both_deleted_standard})`
                  : `Illustrative reveal: ${revealStats.shownDoubleDeleted}/${EXPORTED_DOUBLE_DELETED_STD} exported double-deleted pairs (call #2 final: ${SNAPSHOT.reciprocal_pairs_both_deleted_standard})`
                : `Exported pairs: ${revealStats.shownCertified}/83 winners survive (${EXPORTED_LOSERS_DELETED_WITNESS} losers folded, ${EXPORTED_LOSERS_SURVIVING_WITNESS} losers survive Witness)`}
            </span>
          ) : (
            <span className="cf-exp-pill cf-exp-mono">
              <span className="cf-exp-dot" style={{ background: palette.cool }} />
              Layer 17 KV Head 1: 300 real tokens | p99 {DEEP_CLOUD.norm_p99.toFixed(1)} | stored in Q4 ({L0_VS_DEEP.l1_35_bytes_per_slot} B/slot)
            </span>
          )}
        </div>

        <div className="cf-exp-overlay-bl">
          <span className="cf-exp-pill cf-exp-mono">
            Schematic centered-PCA projection (shells illustrative; real L0/L17 p99 ratio {l0ToL17Ratio}x)
          </span>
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
        {layerMode === 'l0' ? (
          <span>
            Focus: &apos;{cleanTokenDisplay(selectedEndpoints.a.tok)}&apos;@{selectedEndpoints.a.tok_pos}{' '}
            &lt;-&gt; &apos;{cleanTokenDisplay(selectedEndpoints.b.tok)}&apos;@
            {selectedEndpoints.b.tok_pos} (cos {selectedPair.key_cos_sim.toFixed(4)})
          </span>
        ) : (
          <span>
            Layer 17 KV Head 1: norm of mean vector = {DEEP_CLOUD.mean_vec_norm.toFixed(2)} | p50 ={' '}
            {DEEP_CLOUD.norm_p50.toFixed(1)} | p99 = {DEEP_CLOUD.norm_p99.toFixed(1)} (paper L1-35 p99 ={' '}
            {L0_VS_DEEP.l1_35_key_norm_p99})
          </span>
        )}
        <span>Doc (1-doc trace): {L0_TRACE_CLOUD.provenance.doc_id}</span>
      </div>

      <div className="cf-exp-pair-bar" role="group" aria-label="Inspect real reciprocal twin pairs">
        <span className="cf-exp-slider-label">Twin Pairs:</span>
        {featuredPairs.map((pair) => {
          const pa = SNAPSHOT.points[pair.i];
          const pb = SNAPSHOT.points[pair.j];
          return (
            <button
              key={pair.pair_id}
              type="button"
              className="cf-exp-pair-chip cf-exp-mono"
              aria-pressed={layerMode === 'l0' && selectedPairId === pair.pair_id}
              onClick={() => {
                setLayerMode('l0');
                setSelectedPairId(pair.pair_id);
              }}
            >
              {formatPairChipLabel(pa.tok, pa.tok_pos, pb.tok, pb.tok_pos)}
            </button>
          );
        })}
      </div>

      <div className="cf-exp-metrics">
        {layerMode === 'l0' ? (
          <>
            <div className="cf-exp-metric">
              <p className="cf-exp-metric-label">Audit A Twin Deletions ({AUDIT_A.n_docs} Docs)</p>
              <p
                className="cf-exp-metric-value cf-exp-mono"
                style={{ color: policy === 'standard' ? palette.danger : palette.positive }}
              >
                {policy === 'standard'
                  ? `${AUDIT_A.reciprocal_pair_deletions_before.toLocaleString()} pairs`
                  : `${AUDIT_A.reciprocal_pair_deletions_after} pairs (-${AUDIT_A.reciprocal_pair_deletions_before.toLocaleString()})`}
              </p>
              <p className="cf-exp-metric-note">
                Call #2 (1 doc):{' '}
                {policy === 'standard'
                  ? `${SNAPSHOT.reciprocal_pairs_both_deleted_standard} pairs double-deleted`
                  : `${SNAPSHOT.reciprocal_pairs_both_deleted_standard} -> ${SNAPSHOT.reciprocal_pairs_both_deleted_witness} pairs`}
              </p>
            </div>

            <div className="cf-exp-metric">
              <p className="cf-exp-metric-label">L0 Output Error (Audit A, {AUDIT_A.n_docs} Docs)</p>
              <p
                className="cf-exp-metric-value cf-exp-mono"
                style={{ color: policy === 'witness' ? palette.positive : palette.danger }}
              >
                {policy === 'standard'
                  ? `${AUDIT_A.l0_out_rel_l2_before.toFixed(4)} (baseline)`
                  : `${AUDIT_A.l0_out_rel_l2_reduction_pct.toFixed(2)}% (${AUDIT_A.l0_out_rel_l2_after.toFixed(4)})`}
              </p>
              <p className="cf-exp-metric-note">
                {policy === 'standard'
                  ? 'Rel-L2 under Realloc (0.00% reduction)'
                  : `0 B extra | Witness+Val: ${AUDIT_A.cf_witness_val_l0_out_rel_l2.toFixed(4)} (${AUDIT_A.cf_witness_val_reduction_pct.toFixed(2)}%, ${AUDIT_A.cf_witness_val_extra_bytes_per_head} B/head)`}
              </p>
            </div>

            <div className="cf-exp-metric">
              <p className="cf-exp-metric-label">Selected Twin Jump (1 Doc)</p>
              <p
                className="cf-exp-metric-value cf-exp-mono"
                style={{ color: policy === 'standard' ? palette.danger : palette.positive }}
              >
                {policy === 'standard'
                  ? `${selectedPair.max_jump_standard.toFixed(2)}`
                  : `${selectedPair.max_jump_witness.toFixed(2)}`}
              </p>
              <p className="cf-exp-metric-note">
                norm {selectedEndpoints.a.norm.toFixed(2)} | cos {selectedPair.key_cos_sim.toFixed(4)}
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="cf-exp-metric">
              <p className="cf-exp-metric-label">L17 KV Head 1 p99 (1 Doc)</p>
              <p className="cf-exp-metric-value cf-exp-mono" style={{ color: palette.cool }}>
                {DEEP_CLOUD.norm_p99.toFixed(1)}
              </p>
              <p className="cf-exp-metric-note">
                Paper L1-35 p99 = {L0_VS_DEEP.l1_35_key_norm_p99} vs L0 {L0_VS_DEEP.l0_key_norm_p99}
              </p>
            </div>

            <div className="cf-exp-metric">
              <p className="cf-exp-metric-label">Norm of Mean Vector (L17 H1)</p>
              <p className="cf-exp-metric-value cf-exp-mono">
                {DEEP_CLOUD.mean_vec_norm.toFixed(2)}
              </p>
              <p className="cf-exp-metric-note">
                p50 {DEEP_CLOUD.norm_p50.toFixed(1)} | p90 {DEEP_CLOUD.norm_p90.toFixed(1)} | max{' '}
                {DEEP_CLOUD.norm_max.toFixed(1)}
              </p>
            </div>

            <div className="cf-exp-metric">
              <p className="cf-exp-metric-label">L1-35 Storage Format</p>
              <p className="cf-exp-metric-value cf-exp-mono" style={{ color: palette.positive }}>
                {L0_VS_DEEP.l1_35_bytes_per_slot} B/slot Q4
              </p>
              <p className="cf-exp-metric-note">
                Stored in 4-bit RHT Q4 vs {L0_VS_DEEP.l0_bytes_per_slot} B L0 BF16 ({L0_VS_DEEP.q4_raw_reduction_factor}x)
              </p>
            </div>
          </>
        )}

        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">36-Layer p99 Profile (1 Doc)</p>
          <div
            className="cf-exp-spark"
            aria-label={`Layer 0 p99 ${L0_TRACE_CLOUD.provenance.doc_l0_norm_p99} versus Layers 1 to 35 mean p99 ${L0_TRACE_CLOUD.provenance.doc_l1_35_mean_p99}`}
          >
            {LAYER_PROFILE.map((row) => {
              const pct = Math.max(8, Math.round((row.p99 / 200) * 100));
              const isL0 = row.layer === 0;
              const isL17 = row.layer === 17;
              return (
                <span
                  key={row.layer}
                  className="cf-exp-spark-bar"
                  title={`Layer ${row.layer}: p99 = ${row.p99.toFixed(1)}`}
                  style={{
                    height: `${pct}%`,
                    background: isL0
                      ? palette.accent
                      : isL17
                        ? palette.positive
                        : palette.cool,
                    opacity: isL0 || isL17 ? 1 : 0.55,
                  }}
                />
              );
            })}
          </div>
          <p className="cf-exp-metric-note">
            L0 BF16 ({L0_VS_DEEP.l0_bytes_per_slot} B) vs L1-35 Q4 ({L0_VS_DEEP.l1_35_bytes_per_slot} B)
          </p>
        </div>
      </div>

      <div className="cf-exp-strip">
        <strong>Verified provenance:</strong> Coordinates, norms, and final compaction decisions come from
        Qwen2.5-3B-Instruct (bfloat16, RTX 3060) on 1 document (call #2,{' '}
        <span className="cf-exp-mono">{L0_TRACE_CLOUD.provenance.doc_id}</span>; 3D clouds are schematic
        centered-PCA projections). Displaced tokens with coverage jumps &gt; 1e-4 drop from{' '}
        {SNAPSHOT.jump_gt_1e4_pct_standard}% to {SNAPSHOT.jump_gt_1e4_pct_witness}% in call #2 (and from{' '}
        {AUDIT_A.l0_distance_jumps_gt_1e4_before_pct}% to {AUDIT_A.l0_distance_jumps_gt_1e4_after_pct}% across
        Audit A, {AUDIT_A.n_docs} docs). Adding {AUDIT_A.cf_witness_val_extra_bytes_per_head} B/head residuals
        (Witness+Val) reduces L0 Rel-L2 error by {Math.abs(AUDIT_A.cf_witness_val_reduction_pct).toFixed(2)}% to{' '}
        {AUDIT_A.cf_witness_val_l0_out_rel_l2.toFixed(4)}.
      </div>
    </section>
  );
}

export default TwinDeletionCloudScene;
