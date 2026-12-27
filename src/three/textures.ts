import * as THREE from 'three';

export interface UltronTextures {
  brushedRoughness: THREE.CanvasTexture;
  brushedBump: THREE.CanvasTexture;
  carbonWeaveBump: THREE.CanvasTexture;
  eyeGlow: THREE.CanvasTexture;
  scanBeam: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function createUltronTextures(maxAnisotropy: number): UltronTextures {
  // 1. Brushed black-chrome roughness map (linear data map)
  const roughCanvas = makeCanvas(512, 512);
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = '#383838';
  rctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y++) {
    const base = 36 + Math.sin(y * 0.27) * 6 + Math.random() * 18;
    const v = Math.max(18, Math.min(92, Math.round(base)));
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(0, y, 512, 1);
  }
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const w = 40 + Math.random() * 180;
    const v = 24 + Math.floor(Math.random() * 55);
    rctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    rctx.fillRect(x, y, w, 1);
  }
  const brushedRoughness = new THREE.CanvasTexture(roughCanvas);
  brushedRoughness.wrapS = THREE.RepeatWrapping;
  brushedRoughness.wrapT = THREE.RepeatWrapping;
  brushedRoughness.repeat.set(2, 2);
  brushedRoughness.anisotropy = maxAnisotropy;

  // 2. Micro-machined bump map with fine brushed grain and panel micro-seams
  const bumpCanvas = makeCanvas(512, 512);
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 2) {
    const v = 122 + Math.floor(Math.random() * 14);
    bctx.fillStyle = `rgb(${v},${v},${v})`;
    bctx.fillRect(0, y, 512, 1);
  }
  bctx.strokeStyle = 'rgba(42,42,42,0.45)';
  bctx.lineWidth = 2;
  bctx.beginPath();
  bctx.moveTo(0, 170);
  bctx.lineTo(512, 170);
  bctx.moveTo(0, 342);
  bctx.lineTo(512, 342);
  bctx.stroke();
  const brushedBump = new THREE.CanvasTexture(bumpCanvas);
  brushedBump.wrapS = THREE.RepeatWrapping;
  brushedBump.wrapT = THREE.RepeatWrapping;
  brushedBump.repeat.set(2, 2);
  brushedBump.anisotropy = maxAnisotropy;

  // 3. Carbon/hex micro-weave bump for inner recessed dark graphite skeleton
  const weaveCanvas = makeCanvas(256, 256);
  const wctx = weaveCanvas.getContext('2d')!;
  wctx.fillStyle = '#555555';
  wctx.fillRect(0, 0, 256, 256);
  const cell = 16;
  for (let y = 0; y < 256; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      const checker = ((x / cell) + (y / cell)) % 2 === 0;
      const g = wctx.createLinearGradient(x, y, x + cell, y + cell);
      if (checker) {
        g.addColorStop(0, '#444');
        g.addColorStop(0.5, '#aaa');
        g.addColorStop(1, '#444');
      } else {
        g.addColorStop(0, '#888');
        g.addColorStop(0.5, '#333');
        g.addColorStop(1, '#888');
      }
      wctx.fillStyle = g;
      wctx.fillRect(x, y, cell - 1, cell - 1);
    }
  }
  const carbonWeaveBump = new THREE.CanvasTexture(weaveCanvas);
  carbonWeaveBump.wrapS = THREE.RepeatWrapping;
  carbonWeaveBump.wrapT = THREE.RepeatWrapping;
  carbonWeaveBump.repeat.set(5, 5);
  carbonWeaveBump.anisotropy = maxAnisotropy;

  // 4. Soft luminous eye bloom sprite (SRGB color texture)
  const glowCanvas = makeCanvas(256, 256);
  const gctx = glowCanvas.getContext('2d')!;
  const radial = gctx.createRadialGradient(128, 128, 4, 128, 128, 128);
  radial.addColorStop(0, 'rgba(255,255,255,1.0)');
  radial.addColorStop(0.18, 'rgba(255,255,255,0.68)');
  radial.addColorStop(0.45, 'rgba(255,255,255,0.18)');
  radial.addColorStop(1, 'rgba(255,255,255,0.0)');
  gctx.fillStyle = radial;
  gctx.fillRect(0, 0, 256, 256);
  const eyeGlow = new THREE.CanvasTexture(glowCanvas);
  eyeGlow.colorSpace = THREE.SRGBColorSpace;

  // 5. Horizontal visor scan gradient texture (for thinking state)
  const scanCanvas = makeCanvas(256, 64);
  const sctx = scanCanvas.getContext('2d')!;
  const sgrad = sctx.createLinearGradient(0, 0, 0, 64);
  sgrad.addColorStop(0, 'rgba(255,255,255,0)');
  sgrad.addColorStop(0.42, 'rgba(255,255,255,0.22)');
  sgrad.addColorStop(0.5, 'rgba(255,255,255,0.92)');
  sgrad.addColorStop(0.58, 'rgba(255,255,255,0.22)');
  sgrad.addColorStop(1, 'rgba(255,255,255,0)');
  sctx.fillStyle = sgrad;
  sctx.fillRect(0, 0, 256, 64);
  const hMask = sctx.createLinearGradient(0, 0, 256, 0);
  hMask.addColorStop(0, 'rgba(0,0,0,1)');
  hMask.addColorStop(0.15, 'rgba(0,0,0,0)');
  hMask.addColorStop(0.85, 'rgba(0,0,0,0)');
  hMask.addColorStop(1, 'rgba(0,0,0,1)');
  sctx.globalCompositeOperation = 'destination-out';
  sctx.fillStyle = hMask;
  sctx.fillRect(0, 0, 256, 64);
  const scanBeam = new THREE.CanvasTexture(scanCanvas);
  scanBeam.colorSpace = THREE.SRGBColorSpace;

  return {
    brushedRoughness,
    brushedBump,
    carbonWeaveBump,
    eyeGlow,
    scanBeam,
    dispose: () => {
      brushedRoughness.dispose();
      brushedBump.dispose();
      carbonWeaveBump.dispose();
      eyeGlow.dispose();
      scanBeam.dispose();
    },
  };
}
