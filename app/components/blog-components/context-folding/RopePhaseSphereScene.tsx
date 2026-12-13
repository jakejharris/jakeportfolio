'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  attachSimpleOrbit,
  disposeObject3D,
  isWebGLAvailable,
  useExplainerTheme,
  useReducedMotion,
  type OrbitController,
} from './theme';
import { paletteCssVars, useExplainerStyles } from './styles';

type PhaseMode = 'merging' | 'folding';

const SHELL_RADIUS = 2.05;
const BASE_ANGLE_A = -0.35; // radians
const BASE_CAMERA_RADIUS = 6.8;

interface ContextAnchor {
  angle: number;
  y: number;
  label: string;
}

const CONTEXT_ANCHORS: ContextAnchor[] = [
  { angle: 1.95, y: 0.42, label: 'sink' },
  { angle: 2.55, y: -0.38, label: 'header' },
  { angle: -2.25, y: 0.55, label: 'date' },
  { angle: -1.55, y: -0.52, label: 'clause' },
  { angle: 0.92, y: -0.78, label: 'note' },
];

interface MergeVectorState {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  vx: number;
  vz: number;
  norm: number;
  phaseErrDeg: number;
  qDotRatio: number;
  fullMergeNorm: number;
}

/**
 * Single source of truth for Vector Merging trajectory v(t) = (1 - 0.5t) k_a + (0.5t) k_b.
 * Guarantees rendered sphere position, retained norm, phase drift, and query alignment match identically at every t.
 */
function computeMergeVector(deltaDeg: number, t: number): MergeVectorState {
  const rad = (deltaDeg * Math.PI) / 180;
  const ax = Math.cos(BASE_ANGLE_A);
  const az = Math.sin(BASE_ANGLE_A);
  const bx = Math.cos(BASE_ANGLE_A + rad);
  const bz = Math.sin(BASE_ANGLE_A + rad);
  const mx = (ax + bx) * 0.5;
  const mz = (az + bz) * 0.5;

  const vx = ax + (mx - ax) * t;
  const vz = az + (mz - az) * t;
  const norm = Math.hypot(vx, vz);

  // Signed angle from k_a to v(t) on the equatorial RoPE plane
  const dot = ax * vx + az * vz;
  const cross = ax * vz - az * vx;
  const phaseErrDeg = norm > 1e-6 ? Math.abs((Math.atan2(cross, dot) * 180) / Math.PI) : deltaDeg * 0.5;

  return {
    ax,
    az,
    bx,
    bz,
    vx,
    vz,
    norm,
    phaseErrDeg,
    qDotRatio: dot,
    fullMergeNorm: Math.cos(rad * 0.5),
  };
}

export function RopePhaseSphereScene() {
  useExplainerStyles();
  const palette = useExplainerTheme();
  const reducedMotion = useReducedMotion();

  const [mode, setMode] = useState<PhaseMode>('folding');
  const [progress, setProgress] = useState<number>(1);
  const [deltaDeg, setDeltaDeg] = useState<number>(112);
  const [betaH, setBetaH] = useState<number>(0.72);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [webglOk, setWebglOk] = useState<boolean>(true);

  const mountRef = useRef<HTMLDivElement>(null);
  const orbitRef = useRef<OrbitController | null>(null);
  const renderNowRef = useRef<(() => void) | null>(null);

  // Sync live interactive state into Three.js renderer without rebuilding WebGL context
  const stateRef = useRef({
    mode,
    progress,
    deltaDeg,
    betaH,
    reducedMotion,
    palette,
  });
  stateRef.current = { mode, progress, deltaDeg, betaH, reducedMotion, palette };

  useEffect(() => {
    renderNowRef.current?.();
  }, [mode, progress, deltaDeg, betaH, reducedMotion, palette]);

  useEffect(() => {
    if (!isPlaying || reducedMotion) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      setProgress((prev) => {
        const next = prev + dt * 0.34;
        return next > 1 ? 0 : next;
      });
      raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying, reducedMotion]);

  // Exact analytical RoPE geometry calculations derived from the exact rendered vector
  const metrics = useMemo(() => {
    const mv = computeMergeVector(deltaDeg, progress);
    const retainedNorm = mode === 'merging' ? mv.norm : 1.0;
    const phaseErrDeg = mode === 'merging' ? mv.phaseErrDeg : 0.0;
    const multiplicity = mode === 'folding' ? Math.max(1, Math.round(1 + progress * 3)) : 1;
    // Exact paper count-bias formula (lines 261-267): Delta_i = ln(1 + (n_i - 1) * exp(beta_h))
    const logitBonus =
      mode === 'folding' ? Math.log(1 + (multiplicity - 1) * Math.exp(betaH)) : 0;
    const qDotRatio = mode === 'merging' ? mv.qDotRatio : 1.0;

    return {
      retainedNorm,
      phaseErrDeg,
      multiplicity,
      logitBonus,
      qDotRatio,
      fullMergeNorm: mv.fullMergeNorm,
    };
  }, [mode, progress, deltaDeg, betaH]);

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

    const camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 60);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.className = 'cf-exp-canvas';
    renderer.domElement.setAttribute(
      'aria-label',
      'Interactive 3D RoPE phase cylinder comparing vector merging versus Context Folding'
    );
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglOk(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);

    let requestSingleFrame: () => void = () => {};
    const orbit = attachSimpleOrbit(renderer.domElement, {
      theta: 1.05,
      phi: 1.04,
      radius: BASE_CAMERA_RADIUS,
      target: [0, 0.05, 0],
      onChange: () => requestSingleFrame(),
    });
    orbitRef.current = orbit;
    orbit.applyToCamera(camera);

    // Lighting (HemisphereLight lifts shadow faces cleanly in Ivory light mode)
    const ambient = new THREE.AmbientLight(0xffffff, 0.58);
    scene.add(ambient);
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xd8d3c8, 0.65);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight(0xffffff, 0.85);
    keyLight.position.set(4.5, 6.5, 5.0);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xffffff, 0.4);
    fillLight.position.set(-4.0, -2.5, -3.5);
    scene.add(fillLight);

    // Rotary Phase Sphere + Cylinder Wireframe Architecture
    const cageGroup = new THREE.Group();
    scene.add(cageGroup);

    const wireMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.wireHex,
      transparent: true,
      opacity: 0.34,
    });
    const equatorMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.inkHex,
      transparent: true,
      opacity: 0.55,
    });

    const makeCircle = (radius: number, y: number, segments: number, mat: THREE.LineBasicMaterial) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * radius, y, Math.sin(a) * radius));
      }
      return new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
    };

    cageGroup.add(makeCircle(SHELL_RADIUS, 0, 96, equatorMat));
    cageGroup.add(makeCircle(SHELL_RADIUS, 1.05, 72, wireMat));
    cageGroup.add(makeCircle(SHELL_RADIUS, -1.05, 72, wireMat));
    cageGroup.add(makeCircle(SHELL_RADIUS * 0.5, 0, 64, wireMat));

    for (let m = 0; m < 6; m++) {
      const ang = (m / 6) * Math.PI;
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 48; i++) {
        const lat = -0.52 + (i / 48) * 1.04;
        const r = Math.cos(lat) * SHELL_RADIUS;
        const y = Math.sin(lat) * SHELL_RADIUS;
        pts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
      }
      cageGroup.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }

    const originMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.mutedHex,
      roughness: 0.55,
    });
    const originMesh = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 16), originMat);
    cageGroup.add(originMesh);

    const anchorMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.mutedHex,
      roughness: 0.45,
      transparent: true,
      opacity: 0.62,
    });
    for (const anc of CONTEXT_ANCHORS) {
      const r = Math.sqrt(Math.max(0.2, SHELL_RADIUS * SHELL_RADIUS - anc.y * anc.y));
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.085, 14, 14), anchorMat);
      m.position.set(Math.cos(anc.angle) * r, anc.y, Math.sin(anc.angle) * r);
      cageGroup.add(m);
    }

    // Dynamic actors
    const keyAMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.positiveHex,
      emissive: stateRef.current.palette.positiveHex,
      emissiveIntensity: 0.18,
      roughness: 0.28,
      metalness: 0.08,
    });
    const keyAMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 24), keyAMat);
    scene.add(keyAMesh);

    const keyBMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.coolHex,
      emissive: stateRef.current.palette.coolHex,
      emissiveIntensity: 0.15,
      roughness: 0.3,
      metalness: 0.08,
      transparent: true,
      opacity: 0.95,
    });
    const keyBMesh = new THREE.Mesh(new THREE.SphereGeometry(0.145, 24, 24), keyBMat);
    scene.add(keyBMesh);

    // Ghost ring marker anchored at theta_b in folding mode so starting angle remains visible at 100%
    const ghostBMat = new THREE.MeshBasicMaterial({
      color: stateRef.current.palette.coolHex,
      wireframe: true,
      transparent: true,
      opacity: 0.48,
    });
    const ghostBMesh = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 12), ghostBMat);
    scene.add(ghostBMesh);

    // Extra twin tokens (k_c, k_d) demonstrating illustrative n_i -> 4 group
    const extraOrbMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.coolHex,
      emissive: stateRef.current.palette.coolHex,
      emissiveIntensity: 0.14,
      roughness: 0.35,
      transparent: true,
      opacity: 0.85,
    });
    const extraOrb1 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 18), extraOrbMat);
    const extraOrb2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 18), extraOrbMat);
    scene.add(extraOrb1, extraOrb2);

    const mergeMat = new THREE.MeshStandardMaterial({
      color: stateRef.current.palette.dangerHex,
      emissive: stateRef.current.palette.dangerHex,
      emissiveIntensity: 0.18,
      roughness: 0.32,
      metalness: 0.08,
      transparent: true,
      opacity: 0.96,
    });
    const mergeMesh = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 24), mergeMat);
    scene.add(mergeMesh);

    const haloMat1 = new THREE.MeshBasicMaterial({
      color: stateRef.current.palette.accentHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.55,
    });
    const haloRing1 = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.31, 40), haloMat1);
    scene.add(haloRing1);

    const haloMat2 = new THREE.MeshBasicMaterial({
      color: stateRef.current.palette.positiveHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35,
    });
    const haloRing2 = new THREE.Mesh(new THREE.RingGeometry(0.37, 0.43, 40), haloMat2);
    scene.add(haloRing2);

    // Rays from origin
    const rayAGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(SHELL_RADIUS, 0, 0),
    ]);
    const rayAMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.positiveHex,
      transparent: true,
      opacity: 0.85,
    });
    const rayA = new THREE.Line(rayAGeo, rayAMat);
    scene.add(rayA);

    const rayBGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, SHELL_RADIUS),
    ]);
    const rayBMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.coolHex,
      transparent: true,
      opacity: 0.72,
    });
    const rayB = new THREE.Line(rayBGeo, rayBMat);
    scene.add(rayB);

    const rayResultGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1, 0, 0),
    ]);
    const rayResultMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.dangerHex,
      transparent: true,
      opacity: 0.95,
    });
    const rayResult = new THREE.Line(rayResultGeo, rayResultMat);
    scene.add(rayResult);

    const pathMaxPts = 48;
    const pathPositions = new Float32Array(pathMaxPts * 3);
    const pathGeo = new THREE.BufferGeometry();
    pathGeo.setAttribute('position', new THREE.BufferAttribute(pathPositions, 3));
    const pathMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.accentHex,
      transparent: true,
      opacity: 0.85,
    });
    const pathLine = new THREE.Line(pathGeo, pathMat);
    scene.add(pathLine);

    const lossGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(1, 0, 0),
    ]);
    const lossMat = new THREE.LineBasicMaterial({
      color: stateRef.current.palette.dangerHex,
      transparent: true,
      opacity: 0.55,
    });
    const lossLine = new THREE.Line(lossGeo, lossMat);
    scene.add(lossLine);

    // Pre-allocated scratch vectors (zero per-frame allocations)
    const upVec = new THREE.Vector3(0, 0, 1);
    const dirVec = new THREE.Vector3();
    const posA = new THREE.Vector3();
    const posB = new THREE.Vector3();
    const curMerged = new THREE.Vector3();
    const shellProj = new THREE.Vector3();
    const tmpPt = new THREE.Vector3();

    let time = 0;
    let raf = 0;
    let isVisible = true;
    let disposed = false;

    const renderFrame = (advanceTime: boolean) => {
      if (disposed) return;
      const st = stateRef.current;
      const p = st.palette;

      if (advanceTime && !st.reducedMotion) {
        time += 0.016;
        if (!orbit.isDragging) {
          orbit.theta += 0.0022;
        }
      }

      bgColor.setHex(p.canvasBgHex);
      hemiLight.groundColor.setHex(p.isDark ? 0x35342e : 0xd8d3c8);
      hemiLight.intensity = p.isDark ? 0.35 : 0.7;
      wireMat.color.setHex(p.wireHex);
      equatorMat.color.setHex(p.inkHex);
      originMat.color.setHex(p.mutedHex);
      anchorMat.color.setHex(p.mutedHex);
      keyAMat.color.setHex(p.positiveHex);
      keyAMat.emissive.setHex(p.positiveHex);
      keyAMat.emissiveIntensity = p.isDark ? 0.14 : 0.2;
      keyBMat.color.setHex(p.coolHex);
      keyBMat.emissive.setHex(p.coolHex);
      ghostBMat.color.setHex(p.coolHex);
      extraOrbMat.color.setHex(p.coolHex);
      extraOrbMat.emissive.setHex(p.coolHex);
      mergeMat.color.setHex(p.dangerHex);
      mergeMat.emissive.setHex(p.dangerHex);
      haloMat1.color.setHex(p.accentHex);
      haloMat2.color.setHex(p.positiveHex);
      rayAMat.color.setHex(p.positiveHex);
      rayBMat.color.setHex(p.coolHex);
      rayResultMat.color.setHex(p.dangerHex);
      lossMat.color.setHex(p.dangerHex);

      orbit.applyToCamera(camera);

      const deltaRad = (st.deltaDeg * Math.PI) / 180;
      const angleA = BASE_ANGLE_A;
      const angleB = BASE_ANGLE_A + deltaRad;
      const t = st.progress;
      const mv = computeMergeVector(st.deltaDeg, t);

      posA.set(mv.ax * SHELL_RADIUS, 0, mv.az * SHELL_RADIUS);
      posB.set(mv.bx * SHELL_RADIUS, 0, mv.bz * SHELL_RADIUS);

      if (st.mode === 'merging') {
        ghostBMesh.visible = false;
        keyAMesh.position.copy(posA);
        keyAMesh.scale.setScalar(0.85);
        keyAMat.opacity = 0.45;
        keyAMat.transparent = true;

        keyBMesh.position.copy(posB);
        keyBMesh.scale.setScalar(0.85);
        keyBMat.opacity = 0.45;

        extraOrb1.visible = false;
        extraOrb2.visible = false;
        haloRing1.visible = false;
        haloRing2.visible = false;

        // Exact rendered vector v(t) = (1 - 0.5t) k_a + (0.5t) k_b on chord from posA to midpoint
        curMerged.set(mv.vx * SHELL_RADIUS, 0, mv.vz * SHELL_RADIUS);
        mergeMesh.visible = true;
        mergeMesh.position.copy(curMerged);
        const shrink = 1.0 - 0.26 * (1 - mv.norm);
        mergeMesh.scale.setScalar(shrink);

        const rAPos = rayAGeo.attributes.position as THREE.BufferAttribute;
        rAPos.setXYZ(1, posA.x, posA.y, posA.z);
        rAPos.needsUpdate = true;

        const rBPos = rayBGeo.attributes.position as THREE.BufferAttribute;
        rBPos.setXYZ(1, posB.x, posB.y, posB.z);
        rBPos.needsUpdate = true;

        rayResult.visible = true;
        const rRPos = rayResultGeo.attributes.position as THREE.BufferAttribute;
        rRPos.setXYZ(1, curMerged.x, curMerged.y, curMerged.z);
        rRPos.needsUpdate = true;

        // Radial lost-norm gap from rendered vector v(t) out to unit shell along v(t)'s own angle
        lossLine.visible = t > 0.04 && mv.norm < 0.995;
        if (mv.norm > 1e-5) {
          shellProj.set((mv.vx / mv.norm) * SHELL_RADIUS, 0, (mv.vz / mv.norm) * SHELL_RADIUS);
        } else {
          const midAng = angleA + deltaRad * 0.5;
          shellProj.set(Math.cos(midAng) * SHELL_RADIUS, 0, Math.sin(midAng) * SHELL_RADIUS);
        }
        const lPos = lossGeo.attributes.position as THREE.BufferAttribute;
        lPos.setXYZ(0, curMerged.x, curMerged.y, curMerged.z);
        lPos.setXYZ(1, shellProj.x, shellProj.y, shellProj.z);
        lPos.needsUpdate = true;

        // Straight chord path connecting A and B
        pathMat.color.setHex(p.dangerHex);
        const pAttr = pathGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pathMaxPts; i++) {
          const u = i / (pathMaxPts - 1);
          tmpPt.copy(posA).lerp(posB, u);
          pAttr.setXYZ(i, tmpPt.x, tmpPt.y, tmpPt.z);
        }
        pAttr.needsUpdate = true;
      } else {
        mergeMesh.visible = false;
        rayResult.visible = false;
        lossLine.visible = false;

        // Subtle ghost marker at theta_b so starting angle stays visible at progress = 1
        ghostBMesh.visible = t > 0.05;
        ghostBMesh.position.copy(posB);

        keyAMesh.position.copy(posA);
        keyAMat.transparent = false;
        keyAMat.opacity = 1.0;

        // Map beta_h in [-1.5, 1.0] to normalized visual halo strength [0, 1]
        const betaNorm = Math.min(1, Math.max(0, (st.betaH + 1.5) / 2.5));
        const pulse = st.reducedMotion ? 0 : Math.sin(time * 2.6) * 0.04 * t;
        const swell = 1.0 + t * (0.34 + betaNorm * 0.44) + pulse;
        keyAMesh.scale.setScalar(swell);

        const easeT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        const curAngB = angleB + (angleA - angleB) * easeT;
        const liftB = Math.sin(easeT * Math.PI) * 0.34;
        const curR = Math.sqrt(Math.max(0.25, SHELL_RADIUS * SHELL_RADIUS - liftB * liftB));
        keyBMesh.position.set(Math.cos(curAngB) * curR, liftB, Math.sin(curAngB) * curR);
        keyBMesh.scale.setScalar(Math.max(0.18, 1.0 - easeT * 0.82));
        keyBMat.opacity = Math.max(0.12, 1.0 - easeT * 0.85);

        const ang1 = angleA + deltaRad * 0.58;
        const t1 = Math.min(1, Math.max(0, (t - 0.15) / 0.85));
        const curAng1 = ang1 + (angleA - ang1) * t1;
        const y1 = 0.28 * (1 - t1);
        extraOrb1.visible = t1 < 0.98;
        extraOrb1.position.set(
          Math.cos(curAng1) * SHELL_RADIUS * 0.99,
          y1,
          Math.sin(curAng1) * SHELL_RADIUS * 0.99
        );
        extraOrb1.scale.setScalar(Math.max(0.15, 1 - t1 * 0.85));

        const ang2 = angleA - deltaRad * 0.36;
        const t2 = Math.min(1, Math.max(0, (t - 0.3) / 0.7));
        const curAng2 = ang2 + (angleA - ang2) * t2;
        const y2 = -0.26 * (1 - t2);
        extraOrb2.visible = t2 < 0.98;
        extraOrb2.position.set(
          Math.cos(curAng2) * SHELL_RADIUS * 0.99,
          y2,
          Math.sin(curAng2) * SHELL_RADIUS * 0.99
        );
        extraOrb2.scale.setScalar(Math.max(0.15, 1 - t2 * 0.85));

        // Concentric halos around survivor tangent plane
        dirVec.copy(posA).normalize();
        const haloScale = 0.78 + t * (0.28 + betaNorm * 0.56);
        haloRing1.visible = t > 0.05;
        haloRing1.position.copy(posA);
        haloRing1.quaternion.setFromUnitVectors(upVec, dirVec);
        haloRing1.scale.setScalar(haloScale);
        haloMat1.opacity = Math.min(0.84, 0.22 + t * (0.14 + betaNorm * 0.48));

        haloRing2.visible = t > 0.2 && betaNorm > 0.22;
        haloRing2.position.copy(posA);
        haloRing2.quaternion.setFromUnitVectors(upVec, dirVec);
        haloRing2.scale.setScalar(haloScale * 1.18);
        haloMat2.opacity = Math.min(0.58, t * (0.12 + betaNorm * 0.42));

        const rAPos = rayAGeo.attributes.position as THREE.BufferAttribute;
        rAPos.setXYZ(1, posA.x, posA.y, posA.z);
        rAPos.needsUpdate = true;

        const rBPos = rayBGeo.attributes.position as THREE.BufferAttribute;
        rBPos.setXYZ(1, posB.x, posB.y, posB.z);
        rBPos.needsUpdate = true;

        pathMat.color.setHex(p.accentHex);
        const pAttr = pathGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pathMaxPts; i++) {
          const u = i / (pathMaxPts - 1);
          const a = angleB + (angleA - angleB) * u;
          const lift = Math.sin(u * Math.PI) * 0.34;
          const r = Math.sqrt(Math.max(0.25, SHELL_RADIUS * SHELL_RADIUS - lift * lift));
          pAttr.setXYZ(i, Math.cos(a) * r, lift, Math.sin(a) * r);
        }
        pAttr.needsUpdate = true;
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

    requestSingleFrame = () => {
      renderFrame(false);
    };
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
  }, []);

  return (
    <section
      className="cf-exp-root"
      style={paletteCssVars(palette)}
      aria-label="Scene 1: The RoPE Phase Sphere"
    >
      <header className="cf-exp-header">
        <div>
          <p className="cf-exp-kicker">Scene 01 | Illustrative Rotary Phase Geometry</p>
          <h3 className="cf-exp-title">The RoPE Phase Sphere: Vector Merging vs. Context Folding</h3>
          <p className="cf-exp-subtitle">
            Illustrative geometry (112 deg gap, n_i = 4 group, beta_h in [-1.5, 1.0]): averaging two rotated
            keys pulls the vector inward and shifts its angle. Context Folding keeps one intact real key on the
            shell and adds an exact log-multiplicity bias ln(1 + (n_i - 1) e^beta_h).
          </p>
        </div>
        <div className="cf-exp-seg" role="group" aria-label="Compression mode">
          <button
            type="button"
            className="cf-exp-btn"
            aria-pressed={mode === 'merging'}
            onClick={() => setMode('merging')}
          >
            Vector Merging
          </button>
          <button
            type="button"
            className="cf-exp-btn"
            aria-pressed={mode === 'folding'}
            onClick={() => setMode('folding')}
          >
            Context Folding
          </button>
        </div>
      </header>

      <div className="cf-exp-controls">
        <button
          type="button"
          className="cf-exp-btn-outline"
          aria-pressed={isPlaying}
          disabled={reducedMotion}
          onClick={() => setIsPlaying((v) => !v)}
          title={reducedMotion ? 'Auto-play disabled by prefers-reduced-motion' : 'Animate fold transition'}
        >
          {reducedMotion ? 'Static (Reduced Motion)' : isPlaying ? 'Pause' : 'Play Fold'}
        </button>

        <label className="cf-exp-slider-wrap">
          <span className="cf-exp-slider-label">Fold {Math.round(progress * 100)}%</span>
          <input
            className="cf-exp-range"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={progress}
            onChange={(e) => {
              setIsPlaying(false);
              setProgress(Number(e.target.value));
            }}
          />
        </label>

        <label className="cf-exp-slider-wrap">
          <span className="cf-exp-slider-label">Phase Gap {deltaDeg} deg</span>
          <input
            className="cf-exp-range"
            type="range"
            min={20}
            max={165}
            step={1}
            value={deltaDeg}
            onChange={(e) => setDeltaDeg(Number(e.target.value))}
          />
        </label>

        <label className="cf-exp-slider-wrap">
          <span className="cf-exp-slider-label">Illustrative beta_h {betaH.toFixed(2)}</span>
          <input
            className="cf-exp-range"
            type="range"
            min={-1.5}
            max={1.0}
            step={0.02}
            value={betaH}
            onChange={(e) => setBetaH(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="cf-exp-stage" ref={mountRef}>
        {!webglOk && (
          <div className="cf-exp-fallback">
            <strong>WebGL unavailable in this browser.</strong>
            <span>
              At {deltaDeg} deg rotary separation, Vector Merging collapses key norm to{' '}
              {(metrics.fullMergeNorm * 100).toFixed(1)}% with {(deltaDeg / 2).toFixed(1)} deg phase drift,
              while Context Folding keeps 100.0% norm and 0.0 deg drift.
            </span>
          </div>
        )}
        <div className="cf-exp-overlay-tl">
          <span className="cf-exp-pill">
            <span className="cf-exp-dot" style={{ background: palette.positive }} />
            Surviving Key (theta_a)
          </span>
          {mode === 'merging' ? (
            <span className="cf-exp-pill">
              <span className="cf-exp-dot" style={{ background: palette.danger }} />
              Blended Chord Vector
            </span>
          ) : (
            <span className="cf-exp-pill">
              <span className="cf-exp-dot" style={{ background: palette.accent }} />
              Halo (n_i = {metrics.multiplicity}, beta_h = {betaH.toFixed(2)})
            </span>
          )}
        </div>

        <div className="cf-exp-overlay-bl">
          <span className="cf-exp-pill cf-exp-mono">Drag horizontally to orbit | Ghost marks theta_b</span>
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

      <div className="cf-exp-metrics">
        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">Retained Key Norm</p>
          <p
            className="cf-exp-metric-value cf-exp-mono"
            style={{ color: mode === 'merging' && progress > 0.25 ? palette.danger : palette.positive }}
          >
            {(metrics.retainedNorm * 100).toFixed(1)}%
          </p>
          <p className="cf-exp-metric-note">
            {mode === 'merging'
              ? `Full merge cos(${(deltaDeg / 2).toFixed(1)} deg) = ${(metrics.fullMergeNorm * 100).toFixed(1)}%`
              : 'Exact real key stays on unit RoPE shell'}
          </p>
        </div>

        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">Rotary Phase Drift</p>
          <p
            className="cf-exp-metric-value cf-exp-mono"
            style={{ color: mode === 'merging' && progress > 0.25 ? palette.danger : palette.positive }}
          >
            {metrics.phaseErrDeg.toFixed(1)} deg
          </p>
          <p className="cf-exp-metric-note">
            {mode === 'merging'
              ? 'Angle of rendered chord vector vs. theta_a'
              : 'Zero angle distortion; key remains authentic'}
          </p>
        </div>

        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">Illustrative Mass n_i</p>
          <p className="cf-exp-metric-value cf-exp-mono" style={{ color: palette.accent }}>
            x{metrics.multiplicity}
          </p>
          <p className="cf-exp-metric-note">
            {mode === 'folding'
              ? `Logit bias +${metrics.logitBonus.toFixed(2)} = ln(1 + (n_i - 1)e^beta_h)`
              : 'Multiplicity lost during vector averaging'}
          </p>
        </div>

        <div className="cf-exp-metric">
          <p className="cf-exp-metric-label">Query Alignment (q = k_a)</p>
          <p className="cf-exp-metric-value cf-exp-mono">
            {(metrics.qDotRatio * 100).toFixed(1)}%
          </p>
          <p className="cf-exp-metric-note">
            {mode === 'folding'
              ? 'Unit dot product plus head-calibrated count bias'
              : 'Dot product k_a . v(t) degrades along chord'}
          </p>
        </div>
      </div>

      <div className="cf-exp-strip">
        <strong>Why this matters without retraining:</strong> Pretrained RoPE attention heads expect keys on
        valid rotary angles. Context Folding never invents synthetic averaged keys; it retains one real example
        on the shell and adds Delta_i = ln(1 + (n_i - 1)e^beta_h) with per-head beta_h calibrated over [-1.5, 1.0].
        Default controls (112 deg, n_i = 4, beta_h = 0.72) are an illustrative geometry example.
      </div>
    </section>
  );
}

export default RopePhaseSphereScene;
