import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { UltronMode } from '../types';
import { createUltronTextures } from '../three/textures';
import { buildUltronHead } from '../three/buildUltronHead';

interface UltronViewportProps {
  mode: UltronMode;
  audioLevelRef: React.MutableRefObject<number>;
  speechPulseRef: React.MutableRefObject<number>;
  onWakeComplete?: () => void;
}

interface ExpressionPreset {
  eyeColor: number;
  glowColor: number;
  irisColor: number;
  accentColor: number;
  haloColor: number;
  eyeIntensity: number;
  glowOpacity: number;
  accentIntensity: number;
  haloOpacity: number;
  browTilt: number; // positive = inner lowered (focused/intense)
  browHeight: number;
  lidRestOpen: number; // 0 = closed, 1 = wide open
  lowerLidLift: number;
  headPitch: number;
  scanOpacity: number;
}

const EXPRESSIONS: Record<UltronMode, ExpressionPreset> = {
  WAKE_UP: {
    eyeColor: 0xff1a36,
    glowColor: 0xff1a36,
    irisColor: 0xffc6cf,
    accentColor: 0xff1a36,
    haloColor: 0xff1a36,
    eyeIntensity: 2.9,
    glowOpacity: 0.72,
    accentIntensity: 1.5,
    haloOpacity: 0.18,
    browTilt: 0.04,
    browHeight: 0.39,
    lidRestOpen: 1.0,
    lowerLidLift: 0.06,
    headPitch: 0.0,
    scanOpacity: 0.0,
  },
  IDLE: {
    eyeColor: 0xff1a36,
    glowColor: 0xff1a36,
    irisColor: 0xffb8c4,
    accentColor: 0xe11d38,
    haloColor: 0xe11d38,
    eyeIntensity: 2.6,
    glowOpacity: 0.62,
    accentIntensity: 1.15,
    haloOpacity: 0.12,
    browTilt: 0.04,
    browHeight: 0.385,
    lidRestOpen: 0.96,
    lowerLidLift: 0.08,
    headPitch: 0.015,
    scanOpacity: 0.0,
  },
  LISTENING: {
    eyeColor: 0xff2644,
    glowColor: 0x22d3ee,
    irisColor: 0xdffbff,
    accentColor: 0x22d3ee,
    haloColor: 0x22d3ee,
    eyeIntensity: 3.1,
    glowOpacity: 0.72,
    accentIntensity: 2.0,
    haloOpacity: 0.28,
    browTilt: -0.04,
    browHeight: 0.405,
    lidRestOpen: 1.0,
    lowerLidLift: 0.04,
    headPitch: -0.025,
    scanOpacity: 0.0,
  },
  THINKING: {
    eyeColor: 0xe11d38,
    glowColor: 0x22d3ee,
    irisColor: 0x99f0ff,
    accentColor: 0x22d3ee,
    haloColor: 0x22d3ee,
    eyeIntensity: 2.8,
    glowOpacity: 0.65,
    accentIntensity: 1.85,
    haloOpacity: 0.24,
    browTilt: 0.11,
    browHeight: 0.365,
    lidRestOpen: 0.72,
    lowerLidLift: 0.26,
    headPitch: -0.04,
    scanOpacity: 0.58,
  },
  SPEAKING: {
    eyeColor: 0xff1f3c,
    glowColor: 0xff1f3c,
    irisColor: 0xffdce1,
    accentColor: 0xff2a48,
    haloColor: 0xff1f3c,
    eyeIntensity: 3.3,
    glowOpacity: 0.80,
    accentIntensity: 1.9,
    haloOpacity: 0.22,
    browTilt: 0.02,
    browHeight: 0.395,
    lidRestOpen: 0.98,
    lowerLidLift: 0.06,
    headPitch: 0.0,
    scanOpacity: 0.0,
  },
  SUCCESS: {
    eyeColor: 0xff3b56,
    glowColor: 0x22d3ee,
    irisColor: 0xffffff,
    accentColor: 0x22d3ee,
    haloColor: 0x22d3ee,
    eyeIntensity: 3.6,
    glowOpacity: 0.86,
    accentIntensity: 2.2,
    haloOpacity: 0.30,
    browTilt: -0.06,
    browHeight: 0.415,
    lidRestOpen: 1.0,
    lowerLidLift: 0.02,
    headPitch: -0.02,
    scanOpacity: 0.0,
  },
  WARNING: {
    eyeColor: 0xff5a1f,
    glowColor: 0xff5a1f,
    irisColor: 0xffe0b2,
    accentColor: 0xff5a1f,
    haloColor: 0xff5a1f,
    eyeIntensity: 3.2,
    glowOpacity: 0.76,
    accentIntensity: 2.0,
    haloOpacity: 0.24,
    browTilt: 0.14,
    browHeight: 0.36,
    lidRestOpen: 0.78,
    lowerLidLift: 0.22,
    headPitch: 0.03,
    scanOpacity: 0.0,
  },
  ERROR: {
    eyeColor: 0xdc0e26,
    glowColor: 0xff1730,
    irisColor: 0xff9aa6,
    accentColor: 0xdc0e26,
    haloColor: 0xdc0e26,
    eyeIntensity: 3.4,
    glowOpacity: 0.78,
    accentIntensity: 2.1,
    haloOpacity: 0.25,
    browTilt: 0.16,
    browHeight: 0.355,
    lidRestOpen: 0.74,
    lowerLidLift: 0.24,
    headPitch: 0.045,
    scanOpacity: 0.0,
  },
  SLEEPING: {
    eyeColor: 0x450b14,
    glowColor: 0x450b14,
    irisColor: 0x6b1522,
    accentColor: 0x26080d,
    haloColor: 0x26080d,
    eyeIntensity: 0.42,
    glowOpacity: 0.08,
    accentIntensity: 0.16,
    haloOpacity: 0.03,
    browTilt: 0.01,
    browHeight: 0.375,
    lidRestOpen: 0.10,
    lowerLidLift: 0.42,
    headPitch: 0.19,
    scanOpacity: 0.0,
  },
};

// Reusable color helpers allocated once outside the animation loop (zero GC)
const _eyeColor = new THREE.Color();
const _glowColor = new THREE.Color();
const _irisColor = new THREE.Color();
const _accentColor = new THREE.Color();
const _haloColor = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function UltronViewport({
  mode,
  audioLevelRef,
  speechPulseRef,
  onWakeComplete,
}: UltronViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const modeRef = useRef<UltronMode>(mode);
  const onWakeCompleteRef = useRef(onWakeComplete);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    onWakeCompleteRef.current = onWakeComplete;
  }, [onWakeComplete]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    const isSoftwareGl = detectSoftwareGl();

    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = false;
    renderer.setClearColor(0x000000, 0);

    const canvas = renderer.domElement;
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const handleContextRestored = () => {
      setWebglFailed(false);
    };
    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050608, 0.085);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTex = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    scene.environment = envTex;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 40);
    camera.position.set(0, 0.20, 4.9);
    camera.lookAt(0, 0.08, 0);

    // === Studio Lighting Rig for Black Chrome Specular Reflections ===
    const hemi = new THREE.HemisphereLight(0xa5bbd8, 0x1a0a0e, 0.65);
    scene.add(hemi);

    // Primary travelling metallic sweep key light
    const keyLight = new THREE.DirectionalLight(0xeef3fa, 2.8);
    keyLight.position.set(2.4, 3.8, 3.6);
    scene.add(keyLight);

    // Opposite restrained cool steel/cyan rim light defining black chrome silhouette
    const rimCyan = new THREE.DirectionalLight(0x47d4f5, 2.1);
    rimCyan.position.set(-3.8, 1.8, -1.6);
    scene.add(rimCyan);

    // Subtle right crimson edge accent light
    const rimCrimson = new THREE.DirectionalLight(0xff2442, 1.35);
    rimCrimson.position.set(3.8, -0.4, -1.2);
    scene.add(rimCrimson);

    // Gentle low frontal metallic fill light
    const frontFill = new THREE.DirectionalLight(0xc2cad6, 0.85);
    frontFill.position.set(0, -1.8, 3.2);
    scene.add(frontFill);

    // === Build Procedural 3D Black Chrome ULTRON Head ===
    const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const textures = createUltronTextures(maxAniso);
    const rig = buildUltronHead(textures);
    scene.add(rig.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // === Responsive Framing ===
    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      // Frame the character cleanly above the bottom microphone dock on both portrait and desktop
      if (camera.aspect < 0.78) {
        camera.position.z = 5.9;
        rig.root.position.y = 0.24;
      } else if (camera.aspect < 1.15) {
        camera.position.z = 5.3;
        rig.root.position.y = 0.16;
      } else {
        camera.position.z = 4.75;
        rig.root.position.y = 0.18;
      }
      camera.updateProjectionMatrix();
    };
    updateSize();
    const resizeObserver = new ResizeObserver(updateSize);
    resizeObserver.observe(container);

    // === Pointer / Touch Gaze Tracking ===
    const targetGaze = { x: 0, y: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetGaze.x = THREE.MathUtils.clamp(nx, -1, 1);
      targetGaze.y = THREE.MathUtils.clamp(ny, -1, 1);
    };
    const handlePointerLeave = () => {
      targetGaze.x = 0;
      targetGaze.y = 0;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave);

    // === Live Animation State ===
    let disposed = false;
    let frameId = 0;
    let paused = document.visibilityState === 'hidden';
    let lastTime = performance.now();
    let elapsed = 0;

    // Wake-up sequence state
    let wakeProgress = modeRef.current === 'WAKE_UP' ? 0 : 1;
    let lastMode: UltronMode = modeRef.current;

    // Natural varied blinking scheduler
    let nextBlinkIn = 2.6 + Math.random() * 2.8;
    let blinkTimer = 0;
    let blinkDuration = 0.16;
    let doubleBlinkPending = false;

    // Eye micro-saccade state
    let saccadeX = 0;
    let saccadeY = 0;
    let nextSaccadeIn = 1.4 + Math.random() * 2.2;

    // Smoothed kinematic variables
    let curHeadYaw = 0;
    let curHeadPitch = 0.24;
    let curHeadRoll = 0;
    let curJaw = 0;
    let curBrowTilt = 0.04;
    let curBrowY = 0.385;
    let curUpperLid = 0.92;
    let curLowerLid = 0.40;
    let curEyeIntensity = 0.2;
    let curGlowOpacity = 0.05;
    let curAccentIntensity = 0.15;
    let curHaloOpacity = 0.04;
    let curHaloScale = 0.92;
    let curScanOpacity = 0;
    let curAudio = 0;
    let speakEnv = 0;

    // If initial mode is WAKE_UP start dim so the face rises cinematically out of darkness
    if (modeRef.current === 'WAKE_UP') {
      rig.headPivot.rotation.x = 0.24;
      rig.eyeMat.emissiveIntensity = 0.05;
      rig.eyeGlowMat.opacity = 0.02;
      rig.accentStripMat.emissiveIntensity = 0.05;
      rig.haloMat.opacity = 0.0;
    }

    const handleVisibilityChange = () => {
      paused = document.visibilityState === 'hidden';
      if (!paused && !disposed) {
        lastTime = performance.now();
        scheduleNext();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed || paused) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 6);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 6);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const scheduleNext = () => {
      if (disposed || paused) return;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    const tick = () => {
      if (disposed || paused) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      elapsed += dt;

      const currentMode = modeRef.current;
      if (currentMode !== lastMode) {
        if (currentMode === 'WAKE_UP') {
          wakeProgress = 0;
        }
        lastMode = currentMode;
      }

      if (currentMode === 'WAKE_UP') {
        wakeProgress = Math.min(1, wakeProgress + dt / 2.2);
        if (wakeProgress >= 1) {
          onWakeCompleteRef.current?.();
        }
      } else if (wakeProgress < 1) {
        wakeProgress = Math.min(1, wakeProgress + dt * 1.4);
      }

      const preset = EXPRESSIONS[currentMode];
      const motionScale = prefersReducedMotion ? 0.2 : 1.0;

      // === Travelling metallic sheen sweep across the black chrome ===
      const sweepSpeed = currentMode === 'SLEEPING' ? 0.12 : currentMode === 'THINKING' ? 0.55 : 0.28;
      keyLight.position.x = Math.sin(elapsed * sweepSpeed) * 3.8;
      keyLight.position.y = 3.2 + Math.cos(elapsed * sweepSpeed * 0.7) * 0.9;
      keyLight.position.z = 3.4 + Math.cos(elapsed * sweepSpeed * 0.5) * 0.7;

      // === Live Audio & Speech Cadence Signal ===
      const rawMic = THREE.MathUtils.clamp(audioLevelRef.current, 0, 1);
      curAudio = THREE.MathUtils.damp(curAudio, rawMic, 16, dt);

      if (currentMode === 'SPEAKING') {
        // Decay word-boundary pulses smoothly while adding layered syllable modulation
        speechPulseRef.current = Math.max(0, speechPulseRef.current - dt * 3.2);
        const cadence =
          0.42 +
          0.32 * Math.sin(elapsed * 13.5) +
          0.22 * Math.sin(elapsed * 7.8 + 1.1) +
          0.16 * Math.cos(elapsed * 21.3);
        const burst = speechPulseRef.current * 0.55;
        speakEnv = THREE.MathUtils.damp(
          speakEnv,
          THREE.MathUtils.clamp(cadence * 0.78 + burst, 0.08, 1.0),
          20,
          dt
        );
      } else {
        speechPulseRef.current = Math.max(0, speechPulseRef.current - dt * 4);
        speakEnv = THREE.MathUtils.damp(speakEnv, 0, 12, dt);
      }

      // === Natural Varied Blinking Scheduler ===
      let blinkCloseFactor = 0;
      if (currentMode !== 'SLEEPING' && !prefersReducedMotion) {
        nextBlinkIn -= dt;
        if (nextBlinkIn <= 0 && blinkTimer <= 0) {
          blinkTimer = blinkDuration;
          if (!doubleBlinkPending && Math.random() < 0.16) {
            doubleBlinkPending = true;
          } else {
            doubleBlinkPending = false;
            const speedMul = currentMode === 'SPEAKING' ? 0.78 : currentMode === 'LISTENING' ? 1.25 : 1.0;
            nextBlinkIn = (2.4 + Math.random() * 3.6) * speedMul;
          }
        }
        if (blinkTimer > 0) {
          blinkTimer -= dt;
          const progress = 1 - Math.max(0, blinkTimer) / blinkDuration;
          // Crisp close, softer reopen
          blinkCloseFactor = Math.sin(progress * Math.PI);
          if (blinkTimer <= 0 && doubleBlinkPending) {
            nextBlinkIn = 0.13;
          }
        }
      }

      // === Micro-Saccades (human-like subtle gaze darts) ===
      nextSaccadeIn -= dt;
      if (nextSaccadeIn <= 0) {
        nextSaccadeIn = currentMode === 'LISTENING' ? 2.2 + Math.random() * 2 : 1.2 + Math.random() * 2.5;
        if (currentMode === 'LISTENING' || currentMode === 'SLEEPING') {
          saccadeX = (Math.random() - 0.5) * 0.012;
          saccadeY = (Math.random() - 0.5) * 0.008;
        } else if (currentMode === 'THINKING') {
          saccadeX = (Math.random() - 0.5) * 0.055;
          saccadeY = 0.015 + (Math.random() - 0.5) * 0.025;
        } else {
          saccadeX = (Math.random() - 0.5) * 0.035;
          saccadeY = (Math.random() - 0.5) * 0.018;
        }
      }

      // === Head Movement, Breathing & Micro-Adjustments ===
      const breathPhase = Math.sin(elapsed * (currentMode === 'SLEEPING' ? 0.9 : 1.45));
      rig.root.position.y = (camera.aspect < 0.78 ? 0.24 : 0.18) + breathPhase * 0.028 * motionScale;

      let targetYaw = 0;
      let targetPitch = preset.headPitch;
      let targetRoll = 0;

      if (currentMode === 'WAKE_UP') {
        const eased = 1 - Math.pow(1 - wakeProgress, 3);
        targetPitch = THREE.MathUtils.lerp(0.24, 0, eased);
        targetYaw = Math.sin((1 - eased) * Math.PI) * 0.06;
      } else if (currentMode === 'SLEEPING') {
        targetYaw = Math.sin(elapsed * 0.25) * 0.025 * motionScale;
        targetPitch = 0.19 + breathPhase * 0.012 * motionScale;
      } else if (currentMode === 'LISTENING') {
        targetYaw = targetGaze.x * 0.10 + Math.sin(elapsed * 0.7) * 0.02 * motionScale;
        targetPitch = -0.025 + targetGaze.y * 0.06;
        targetRoll = -targetGaze.x * 0.03 + Math.sin(elapsed * 0.45) * 0.018 * motionScale;
      } else if (currentMode === 'THINKING') {
        targetYaw = Math.sin(elapsed * 0.65) * 0.11 * motionScale + targetGaze.x * 0.05;
        targetPitch = -0.045 + Math.cos(elapsed * 0.5) * 0.035 * motionScale;
        targetRoll = Math.sin(elapsed * 0.55) * 0.045 * motionScale;
      } else if (currentMode === 'SPEAKING') {
        targetYaw = targetGaze.x * 0.12 + Math.sin(elapsed * 1.9) * 0.045 * motionScale;
        targetPitch =
          Math.sin(elapsed * 2.8) * 0.025 * speakEnv * motionScale +
          targetGaze.y * 0.05 -
          speakEnv * 0.035 * motionScale;
        targetRoll = Math.sin(elapsed * 1.35) * 0.032 * motionScale;
      } else {
        targetYaw =
          targetGaze.x * 0.18 +
          (Math.sin(elapsed * 0.37) * 0.055 + Math.sin(elapsed * 0.91) * 0.018) * motionScale;
        targetPitch =
          preset.headPitch +
          targetGaze.y * 0.10 +
          (Math.sin(elapsed * 0.48) * 0.022 + breathPhase * 0.012) * motionScale;
        targetRoll = Math.sin(elapsed * 0.31) * 0.028 * motionScale;
      }

      curHeadYaw = THREE.MathUtils.damp(curHeadYaw, targetYaw, 5.2, dt);
      curHeadPitch = THREE.MathUtils.damp(curHeadPitch, targetPitch, 5.2, dt);
      curHeadRoll = THREE.MathUtils.damp(curHeadRoll, targetRoll, 4.8, dt);

      rig.headPivot.rotation.y = curHeadYaw;
      rig.headPivot.rotation.x = curHeadPitch;
      rig.headPivot.rotation.z = curHeadRoll;

      // Subtle neck counter-lean
      rig.neckGroup.rotation.y = curHeadYaw * 0.22;

      // === Eye Gaze Inside Socket ===
      const eyeTargetX =
        THREE.MathUtils.clamp(targetGaze.x * 0.022 + saccadeX * motionScale, -0.04, 0.04);
      const eyeTargetY =
        THREE.MathUtils.clamp(-targetGaze.y * 0.014 + saccadeY * motionScale, -0.025, 0.025);
      rig.eyeLeftGroup.children[1].position.x = THREE.MathUtils.damp(
        rig.eyeLeftGroup.children[1].position.x,
        eyeTargetX,
        14,
        dt
      );
      rig.eyeRightGroup.children[1].position.x = THREE.MathUtils.damp(
        rig.eyeRightGroup.children[1].position.x,
        eyeTargetX,
        14,
        dt
      );
      rig.eyeLeftGroup.children[2].position.x = rig.eyeLeftGroup.children[1].position.x;
      rig.eyeRightGroup.children[2].position.x = rig.eyeRightGroup.children[1].position.x;
      rig.eyeLeftGroup.children[2].position.y = THREE.MathUtils.damp(
        rig.eyeLeftGroup.children[2].position.y,
        eyeTargetY,
        14,
        dt
      );
      rig.eyeRightGroup.children[2].position.y = rig.eyeLeftGroup.children[2].position.y;

      // === Articulated Eyelids (expression + natural blink) ===
      const wakeLidMul = currentMode === 'WAKE_UP' ? THREE.MathUtils.smoothstep(wakeProgress, 0.15, 0.72) : 1;
      const effectiveOpen = Math.max(0, preset.lidRestOpen * wakeLidMul * (1 - blinkCloseFactor));
      const targetUpperScale = THREE.MathUtils.lerp(1.06, 0.06, effectiveOpen);
      const targetLowerScale = THREE.MathUtils.lerp(
        0.58,
        0.04,
        THREE.MathUtils.clamp(1 - preset.lowerLidLift - blinkCloseFactor * 0.4, 0, 1)
      );

      curUpperLid = THREE.MathUtils.damp(curUpperLid, targetUpperScale, 24, dt);
      curLowerLid = THREE.MathUtils.damp(curLowerLid, targetLowerScale, 18, dt);
      rig.upperLidLeft.scale.y = curUpperLid;
      rig.upperLidRight.scale.y = curUpperLid;
      rig.lowerLidLeft.scale.y = curLowerLid;
      rig.lowerLidRight.scale.y = curLowerLid;

      // === Articulated Brows (expression tilts) ===
      curBrowTilt = THREE.MathUtils.damp(curBrowTilt, preset.browTilt, 6.5, dt);
      curBrowY = THREE.MathUtils.damp(
        curBrowY,
        preset.browHeight + speakEnv * 0.015 * motionScale,
        7.5,
        dt
      );
      rig.browLeft.rotation.z = -curBrowTilt;
      rig.browRight.rotation.z = curBrowTilt;
      rig.browLeft.position.y = curBrowY;
      rig.browRight.position.y = curBrowY;

      // === Articulated Lower Jaw & Vocal Equalizer Bars ===
      const targetJaw =
        currentMode === 'SPEAKING'
          ? 0.03 + speakEnv * 0.19 * motionScale
          : currentMode === 'LISTENING'
            ? curAudio * 0.035 * motionScale
            : Math.max(0, breathPhase) * 0.008 * motionScale;
      curJaw = THREE.MathUtils.damp(curJaw, targetJaw, 20, dt);
      rig.jawPivot.rotation.x = curJaw;

      for (let i = 0; i < rig.vocalBars.length; i++) {
        const bar = rig.vocalBars[i];
        const centerDist = Math.abs(i - (rig.vocalBars.length - 1) / 2);
        const weight = 1 - centerDist * 0.22;
        let level = 0.08;
        if (currentMode === 'SPEAKING') {
          const wave = 0.55 + 0.45 * Math.sin(elapsed * 16 + i * 0.85);
          level = 0.2 + speakEnv * wave * weight * 1.15;
        } else if (currentMode === 'LISTENING') {
          const wave = 0.6 + 0.4 * Math.sin(elapsed * 10 + i * 0.7);
          level = 0.12 + curAudio * wave * weight * 0.9;
        } else if (currentMode === 'THINKING') {
          level = 0.14 + Math.max(0, Math.sin(elapsed * 5.2 - i * 0.55)) * 0.28 * weight;
        } else if (currentMode !== 'SLEEPING') {
          level = 0.08 + Math.max(0, breathPhase) * 0.05 * weight;
        }
        bar.scale.y = THREE.MathUtils.damp(bar.scale.y, level, 18, dt);
      }

      // === Dynamic Eye & Intelligence Accent Colors ===
      const wakeGlowMul = currentMode === 'WAKE_UP' ? THREE.MathUtils.smoothstep(wakeProgress, 0.1, 0.9) : 1;
      const idleBreathGlow = currentMode === 'IDLE' ? 0.92 + Math.sin(elapsed * 1.8) * 0.08 : 1;
      const alertFlicker =
        currentMode === 'WARNING' || currentMode === 'ERROR'
          ? 0.86 + Math.sin(elapsed * 6.5) * 0.14
          : 1;
      const liveBoost =
        currentMode === 'LISTENING'
          ? 1 + curAudio * 0.45
          : currentMode === 'SPEAKING'
            ? 1 + speakEnv * 0.28
            : 1;

      _eyeColor.setHex(preset.eyeColor);
      _glowColor.setHex(preset.glowColor);
      _irisColor.setHex(preset.irisColor);
      _accentColor.setHex(preset.accentColor);
      _haloColor.setHex(preset.haloColor);

      rig.eyeMat.emissive.lerp(_eyeColor, Math.min(1, dt * 6));
      rig.eyeMat.color.lerp(_eyeColor, Math.min(1, dt * 6));
      rig.eyeGlowMat.color.lerp(_glowColor, Math.min(1, dt * 6));
      rig.irisCoreMat.color.lerp(_irisColor, Math.min(1, dt * 6));
      rig.accentStripMat.emissive.lerp(_accentColor, Math.min(1, dt * 6));
      rig.vocalBarMat.emissive.lerp(
        currentMode === 'LISTENING' || currentMode === 'THINKING' ? _accentColor : _eyeColor,
        Math.min(1, dt * 6)
      );
      rig.haloMat.color.lerp(_haloColor, Math.min(1, dt * 6));
      rig.eyePointLight.color.lerp(_eyeColor, Math.min(1, dt * 6));
      rig.vocalCoreLight.color.lerp(
        currentMode === 'LISTENING' ? _accentColor : _eyeColor,
        Math.min(1, dt * 6)
      );

      curEyeIntensity = THREE.MathUtils.damp(
        curEyeIntensity,
        preset.eyeIntensity * wakeGlowMul * idleBreathGlow * alertFlicker * liveBoost,
        8,
        dt
      );
      curGlowOpacity = THREE.MathUtils.damp(
        curGlowOpacity,
        preset.glowOpacity * wakeGlowMul * idleBreathGlow * alertFlicker,
        8,
        dt
      );
      curAccentIntensity = THREE.MathUtils.damp(
        curAccentIntensity,
        preset.accentIntensity * wakeGlowMul * liveBoost,
        7,
        dt
      );
      curHaloOpacity = THREE.MathUtils.damp(
        curHaloOpacity,
        preset.haloOpacity * wakeGlowMul * (currentMode === 'LISTENING' ? 0.9 + curAudio * 0.7 : 1),
        7,
        dt
      );
      curHaloScale = THREE.MathUtils.damp(
        curHaloScale,
        1.0 +
          (currentMode === 'LISTENING'
            ? curAudio * 0.08
            : currentMode === 'SPEAKING'
              ? speakEnv * 0.045
              : breathPhase * 0.012),
        10,
        dt
      );

      rig.eyeMat.emissiveIntensity = curEyeIntensity;
      rig.eyeGlowMat.opacity = curGlowOpacity;
      rig.eyePointLight.intensity = curEyeIntensity * 0.45;
      rig.accentStripMat.emissiveIntensity = curAccentIntensity;
      rig.vocalBarMat.emissiveIntensity =
        currentMode === 'SPEAKING'
          ? 2.2 + speakEnv * 1.4
          : currentMode === 'LISTENING'
            ? 1.2 + curAudio * 1.5
            : currentMode === 'SLEEPING'
              ? 0.08
              : 0.75;
      rig.vocalCoreLight.intensity =
        currentMode === 'SPEAKING'
          ? 0.8 + speakEnv * 1.2
          : currentMode === 'LISTENING'
            ? 0.35 + curAudio * 0.8
            : 0.12;
      rig.haloMat.opacity = curHaloOpacity;
      rig.haloGroup.scale.setScalar(curHaloScale);
      rig.haloGroup.rotation.z +=
        dt * (currentMode === 'THINKING' ? 0.35 : currentMode === 'LISTENING' ? 0.12 : 0.03) * motionScale;

      // === Visor Scan Sweep (Thinking State Only) ===
      curScanOpacity = THREE.MathUtils.damp(curScanOpacity, preset.scanOpacity, 8, dt);
      rig.scanBeamMat.opacity = curScanOpacity;
      if (curScanOpacity > 0.02) {
        rig.scanBeamMesh.position.y = 0.21 + Math.sin(elapsed * 3.1) * 0.14;
      }

      renderer.render(scene, camera);
      scheduleNext();
    };

    scheduleNext();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      resizeObserver.disconnect();
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      rig.dispose();
      textures.dispose();
      envTex.dispose();
      renderer.dispose();
      if (canvas.parentNode === container) {
        container.removeChild(canvas);
      }
    };
  }, [audioLevelRef, speechPulseRef]);

  return (
    <div className="relative h-full w-full select-none overflow-hidden">
      {/* Atmospheric obsidian & metallic vignette stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            mode === 'LISTENING' || mode === 'THINKING'
              ? 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(34,211,238,0.10) 0%, rgba(16,20,28,0.72) 45%, #040507 100%)'
              : mode === 'WARNING'
                ? 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(255,90,31,0.12) 0%, rgba(16,12,12,0.78) 45%, #040507 100%)'
                : mode === 'SLEEPING'
                  ? 'radial-gradient(ellipse 60% 50% at 50% 42%, rgba(40,12,18,0.22) 0%, rgba(7,8,12,0.88) 48%, #020304 100%)'
                  : 'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(225,29,56,0.11) 0%, rgba(16,18,24,0.75) 45%, #040507 100%)',
        }}
      />

      {/* Dedicated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0" aria-hidden="true" />

      {/* Graceful fallback if WebGL is unavailable */}
      {webglFailed && (
        <div className="absolute inset-0 flex items-center justify-center pb-28">
          <svg
            viewBox="0 0 240 280"
            className="h-64 w-56 opacity-90 sm:h-80 sm:w-72"
            role="img"
            aria-label="ULTRON black chrome face"
          >
            <defs>
              <linearGradient id="chromePlate" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#3a414e" />
                <stop offset="45%" stopColor="#14171d" />
                <stop offset="100%" stopColor="#07080b" />
              </linearGradient>
            </defs>
            <path
              d="M120 18 L178 46 L192 118 L176 196 L146 238 L120 248 L94 238 L64 196 L48 118 L62 46 Z"
              fill="url(#chromePlate)"
              stroke="#4b5563"
              strokeWidth="1.5"
            />
            <polygon
              points="70,112 108,122 102,134 72,126"
              fill={mode === 'SLEEPING' ? '#3b0b12' : mode === 'WARNING' ? '#ff5a1f' : '#ff1f3c'}
            />
            <polygon
              points="170,112 132,122 138,134 168,126"
              fill={mode === 'SLEEPING' ? '#3b0b12' : mode === 'WARNING' ? '#ff5a1f' : '#ff1f3c'}
            />
            <rect
              x="92"
              y="188"
              width="56"
              height="6"
              rx="3"
              fill={mode === 'LISTENING' || mode === 'THINKING' ? '#22d3ee' : '#e11d38'}
              opacity={mode === 'SLEEPING' ? '0.25' : '0.85'}
            />
          </svg>
        </div>
      )}
    </div>
  );
}
