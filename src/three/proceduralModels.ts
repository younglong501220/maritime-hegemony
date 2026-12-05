import * as THREE from "three";

export type PorterCarryStyle = "front" | "shoulder" | "hip";

export interface SailorAgent {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  crate: THREE.Object3D;
  carryStyle: PorterCarryStyle;
  dir: 1 | -1;
  speed: number;
  phase: number;
  minZ: number;
  maxZ: number;
}

export interface SeagullAgent {
  mesh: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  centerX: number;
  centerZ: number;
  radius: number;
  height: number;
  angle: number;
  speed: number;
  flapPhase: number;
}

/* ============================================================================
   Procedural Canvas Textures (sRGB, zero external 404s)
   ============================================================================ */

function createWoodPlankTexture(
  baseColor: string,
  grainColor: string,
  seamColor: string,
  repeatX = 2,
  repeatY = 2
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  const plankRows = 8;
  const rowH = 256 / plankRows;

  for (let r = 0; r < plankRows; r++) {
    const y = r * rowH;
    // Slight per-plank tonal variation
    ctx.fillStyle = r % 2 === 0 ? "rgba(255,255,255,0.03)" : "rgba(0,0,0,0.05)";
    ctx.fillRect(0, y, 256, rowH);

    // Subtle wood grain lines
    ctx.strokeStyle = grainColor;
    ctx.lineWidth = 1;
    for (let g = 0; g < 5; g++) {
      const gy = y + 4 + ((g * 6 + r * 3) % (rowH - 6));
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(85, gy + (g % 2 === 0 ? 1.5 : -1.5), 170, gy - 1, 256, gy);
      ctx.stroke();
    }

    // Horizontal plank seam
    ctx.fillStyle = seamColor;
    ctx.fillRect(0, y, 256, 2);

    // Staggered vertical plank joint + wooden treenail pegs
    const jointX = ((r * 97 + 40) % 210) + 20;
    ctx.fillRect(jointX, y, 2, rowH);
    ctx.fillStyle = "rgba(20, 10, 4, 0.45)";
    ctx.fillRect(jointX - 6, y + rowH * 0.3, 2, 2);
    ctx.fillRect(jointX - 6, y + rowH * 0.7, 2, 2);
    ctx.fillRect(jointX + 6, y + rowH * 0.3, 2, 2);
    ctx.fillRect(jointX + 6, y + rowH * 0.7, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createSailClothTexture(
  baseColor: string,
  seamColor: string,
  emblem?: "cross" | "skull"
): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 256, 256);

  // Woven canvas vertical cloth panels
  ctx.strokeStyle = seamColor;
  ctx.lineWidth = 2;
  for (let x = 32; x < 256; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 256);
    ctx.stroke();
  }

  // Horizontal reef bands & stitching
  ctx.lineWidth = 1.5;
  for (let y = 48; y < 256; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    ctx.fillStyle = seamColor;
    for (let x = 16; x < 256; x += 32) {
      ctx.fillRect(x - 1, y - 5, 2, 10);
    }
  }

  if (emblem === "cross") {
    // Classic Mediterranean maritime merchant cross emblem
    ctx.fillStyle = "rgba(28, 88, 168, 0.72)";
    ctx.fillRect(114, 62, 28, 132);
    ctx.fillRect(72, 108, 112, 28);
    ctx.fillStyle = "rgba(212, 166, 58, 0.65)";
    ctx.fillRect(122, 70, 12, 116);
    ctx.fillRect(80, 116, 96, 12);
  } else if (emblem === "skull") {
    ctx.fillStyle = "rgba(235, 228, 212, 0.88)";
    ctx.beginPath();
    ctx.arc(128, 110, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(110, 132, 36, 22);
    ctx.fillStyle = "#1c1514";
    ctx.beginPath();
    ctx.arc(114, 108, 8, 0, Math.PI * 2);
    ctx.arc(142, 108, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(124, 122, 8, 10);
    // Crossed cutlasses beneath
    ctx.strokeStyle = "rgba(235, 228, 212, 0.88)";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(76, 186);
    ctx.lineTo(180, 146);
    ctx.moveTo(180, 186);
    ctx.lineTo(76, 146);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createWaterNormalTexture(): THREE.DataTexture {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const tau = Math.PI * 2;

  const heightAt = (u: number, v: number): number => {
    const a = u * tau;
    const b = v * tau;
    return (
      Math.sin(a * 2 + b * 1) * 0.35 +
      Math.cos(a * 3 - b * 2) * 0.25 +
      Math.sin(a * 5 + b * 4) * 0.16 +
      Math.cos(a * 7 - b * 6) * 0.1 +
      Math.sin(a * 11 + b * 9) * 0.06
    );
  };

  const eps = 1 / size;
  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const v = y / size;
      const hL = heightAt(u - eps, v);
      const hR = heightAt(u + eps, v);
      const hD = heightAt(u, v - eps);
      const hU = heightAt(u, v + eps);

      let nx = (hL - hR) * strength;
      let ny = (hD - hU) * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * size + x) * 4;
      data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      data[idx + 3] = 255;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createSeafoamTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, size, size);

  // Soft radial feathered base glow
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  grad.addColorStop(0, "rgba(245, 252, 255, 0.72)");
  grad.addColorStop(0.45, "rgba(225, 245, 255, 0.42)");
  grad.addColorStop(0.8, "rgba(205, 238, 255, 0.12)");
  grad.addColorStop(1, "rgba(205, 238, 255, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Organic frothy cellular bubbles & lacy seafoam filaments
  for (let i = 0; i < 160; i++) {
    const angle = (i * 2.39996) % (Math.PI * 2);
    const dist = Math.sqrt((i + 0.5) / 160) * 104;
    const cx = 128 + Math.cos(angle) * dist + ((i % 7) - 3) * 2.5;
    const cy = 128 + Math.sin(angle) * dist + ((i % 5) - 2) * 2.5;
    const r = 4 + ((i * 13) % 14) * (1 - dist / 140);
    const alpha = (0.18 + ((i * 7) % 10) * 0.03) * (1 - dist / 118);
    if (alpha <= 0.01) continue;
    ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.5, r), 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWakeStreakTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;

  ctx.clearRect(0, 0, w, h);

  // Tapered frothy streak along X, soft falloff at edges
  const hGrad = ctx.createLinearGradient(0, 0, w, 0);
  hGrad.addColorStop(0, "rgba(255,255,255,0.0)");
  hGrad.addColorStop(0.18, "rgba(245,252,255,0.75)");
  hGrad.addColorStop(0.55, "rgba(235,248,255,0.55)");
  hGrad.addColorStop(1, "rgba(220,242,255,0.0)");

  const vGrad = ctx.createLinearGradient(0, 0, 0, h);
  vGrad.addColorStop(0, "rgba(255,255,255,0)");
  vGrad.addColorStop(0.32, "rgba(255,255,255,0.8)");
  vGrad.addColorStop(0.5, "rgba(255,255,255,1)");
  vGrad.addColorStop(0.68, "rgba(255,255,255,0.8)");
  vGrad.addColorStop(1, "rgba(255,255,255,0)");

  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "destination-in";
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = "source-over";

  // Foamy whitewater flecks along the wake crest
  for (let i = 0; i < 110; i++) {
    const px = 20 + ((i * 37) % (w - 40));
    const py = h * 0.5 + (((i * 23) % 44) - 22);
    const rx = 6 + (i % 12);
    const ry = 2 + (i % 5);
    const edgeFade = Math.sin((px / w) * Math.PI) * (1 - Math.abs(py - h * 0.5) / (h * 0.45));
    if (edgeFade <= 0.05) continue;
    ctx.fillStyle = `rgba(255, 255, 255, ${(edgeFade * 0.42).toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeBox(
  w: number,
  h: number,
  d: number,
  color: number,
  cast = true,
  receive = true,
  roughness = 0.78,
  metalness = 0.06
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness, metalness })
  );
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

export function createBillowedSail(
  w: number,
  h: number,
  color = 0xfaf7ef,
  texture?: THREE.Texture
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(w, h, 7, 7);
  const pos = geo.attributes.position.array as Float32Array;
  for (let i = 0; i < pos.length; i += 3) {
    const nx = pos[i] / (w * 0.5);
    const ny = pos[i + 1] / (h * 0.5);
    const bulge = (1 - nx * nx * 0.45) * (1 - ny * ny * 0.52) * (w * 0.25);
    pos[i + 2] += bulge;
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color,
    map: texture ?? null,
    roughness: 0.82,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function createLateenSail(w: number, h: number, texture?: THREE.Texture): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(w, h * 0.16);
  shape.lineTo(0.2, h);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 8);
  const pos = geo.attributes.position.array as Float32Array;
  for (let i = 0; i < pos.length; i += 3) {
    const u = pos[i] / Math.max(0.1, w);
    const v = pos[i + 1] / Math.max(0.1, h);
    pos[i + 2] += Math.sin(u * Math.PI) * Math.sin(v * Math.PI) * 0.65;
  }
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf7f1e3,
    map: texture ?? null,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

/* ============================================================================
   Lofted Curved Ancient Wooden Hull & Deck Builders
   ============================================================================ */

function hullBeamAt(u: number, halfBeam: number): number {
  // u = 0 (rounded stern transom) -> u = 0.45 (widest belly) -> u = 1.0 (pointed bow)
  if (u < 0.45) {
    const t = u / 0.45;
    return halfBeam * (0.58 + 0.42 * Math.sin(t * Math.PI * 0.5));
  }
  const t = (u - 0.45) / 0.55;
  return halfBeam * Math.max(0.025, Math.cos(t * Math.PI * 0.5) * (1 - 0.14 * t));
}

function hullSheerAt(u: number, sheerAmp: number): number {
  const d = (u - 0.46) / 0.54;
  return sheerAmp * d * d;
}

function createCurvedHullGeometry(
  length: number,
  halfBeam: number,
  depth: number,
  draft: number,
  sheerAmp: number
): THREE.BufferGeometry {
  const uCount = 18;
  const vCount = 14;
  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= uCount; iu++) {
    const u = iu / uCount;
    const z = (u - 0.5) * length;
    const w = hullBeamAt(u, halfBeam);
    const sheer = hullSheerAt(u, sheerAmp);

    for (let iv = 0; iv <= vCount; iv++) {
      const v = (iv / vCount) * 2 - 1; // -1 (port rail) -> 0 (keel) -> +1 (starboard rail)
      const av = Math.abs(v);
      const sign = v < 0 ? -1 : 1;

      const x = sign * w * Math.pow(Math.sin(av * Math.PI * 0.5), 0.72);
      const y = -draft + (depth + draft) * Math.pow(av, 1.5) + sheer * av;

      vertices.push(x, y, z);
      uvs.push(u * 2.5, (v + 1) * 0.5);
    }
  }

  const stride = vCount + 1;
  for (let iu = 0; iu < uCount; iu++) {
    for (let iv = 0; iv < vCount; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  // Cap stern transom (iu = 0)
  const sternCenterIdx = vertices.length / 3;
  vertices.push(0, depth * 0.55, -length * 0.5);
  uvs.push(0.5, 0.5);
  for (let iv = 0; iv < vCount; iv++) {
    indices.push(sternCenterIdx, iv + 1, iv);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedDeckMesh(
  length: number,
  halfBeam: number,
  deckY: number,
  sheerAmp: number,
  material: THREE.Material
): THREE.Mesh {
  const uCount = 16;
  const vertices: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= uCount; iu++) {
    const u = iu / uCount;
    const z = (u - 0.5) * length * 0.97;
    const w = hullBeamAt(u, halfBeam) * 0.94;
    const y = deckY + hullSheerAt(u, sheerAmp) * 0.85;

    vertices.push(-w, y, z);
    vertices.push(0, y + 0.14, z); // subtle deck camber for drainage
    vertices.push(w, y, z);

    uvs.push(0, u * 3);
    uvs.push(0.5, u * 3);
    uvs.push(1, u * 3);
  }

  for (let iu = 0; iu < uCount; iu++) {
    const r0 = iu * 3;
    const r1 = (iu + 1) * 3;
    indices.push(r0, r1, r0 + 1);
    indices.push(r0 + 1, r1, r1 + 1);
    indices.push(r0 + 1, r1 + 1, r0 + 2);
    indices.push(r0 + 2, r1 + 1, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  return mesh;
}

function createSideRailTube(
  length: number,
  halfBeam: number,
  railY: number,
  sheerAmp: number,
  side: -1 | 1,
  radius: number,
  material: THREE.Material
): THREE.Mesh {
  const pts: THREE.Vector3[] = [];
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const z = (u - 0.5) * length;
    const x = side * hullBeamAt(u, halfBeam);
    const y = railY + hullSheerAt(u, sheerAmp);
    pts.push(new THREE.Vector3(x, y, z));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const geo = new THREE.TubeGeometry(curve, 24, radius, 6, false);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = true;
  return mesh;
}

function createLatheBarrel(scale = 1): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.32 * scale, 0),
    new THREE.Vector2(0.42 * scale, 0.45 * scale),
    new THREE.Vector2(0.32 * scale, 0.9 * scale),
    new THREE.Vector2(0.01, 0.9 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0x6f4020, roughness: 0.85, metalness: 0.08 })
  );
  mesh.castShadow = true;
  return mesh;
}

function createLatheAmphora(scale = 1): THREE.Mesh {
  const pts = [
    new THREE.Vector2(0.01, 0),
    new THREE.Vector2(0.11 * scale, 0.04 * scale),
    new THREE.Vector2(0.24 * scale, 0.34 * scale),
    new THREE.Vector2(0.18 * scale, 0.56 * scale),
    new THREE.Vector2(0.08 * scale, 0.68 * scale),
    new THREE.Vector2(0.12 * scale, 0.76 * scale),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ color: 0xc26c42, roughness: 0.72, metalness: 0.04 })
  );
  mesh.castShadow = true;
  return mesh;
}

function addRiggingRope(
  parent: THREE.Group,
  p1: THREE.Vector3,
  p2: THREE.Vector3,
  radius: number,
  mat: THREE.Material
): void {
  const dist = p1.distanceTo(p2);
  const geo = new THREE.CylinderGeometry(radius, radius, dist, 5);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    p2.clone().sub(p1).normalize()
  );
  parent.add(mesh);
}

/* ============================================================================
   Harbor Environment & Realistic Human Dock Porters
   ============================================================================ */

export interface HarborSceneData {
  harborGroup: THREE.Group;
  lighthouseBeamPivot: THREE.Group;
  lighthousePointLight: THREE.PointLight;
  lighthouseBeamMat: THREE.MeshBasicMaterial;
  lighthouseLampMat: THREE.MeshStandardMaterial;
  sailors: SailorAgent[];
}

function createRealisticHumanPorter(
  startZ: number,
  speed: number,
  laneX: number,
  variant: number
): SailorAgent {
  const root = new THREE.Group();
  root.position.set(laneX, 2.23, startZ);

  const skinTones = [0xe8bc96, 0xdba67e, 0xf0c7a4, 0xc98f68];
  const vestColors = [0x1f4978, 0x7c4328, 0x355c42, 0x6b2d2d];
  const trouserColors = [0x2d3440, 0x473d33, 0x2f3b33, 0x3b3532];
  const hairColors = [0x2a1b12, 0x4a2e1b, 0x1a1716, 0x5c4228];

  const skinMat = new THREE.MeshStandardMaterial({
    color: skinTones[variant % skinTones.length],
    roughness: 0.68,
    metalness: 0.02,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0xebe3d3,
    roughness: 0.9,
    metalness: 0.01,
  });
  const vestMat = new THREE.MeshStandardMaterial({
    color: vestColors[variant % vestColors.length],
    roughness: 0.85,
    metalness: 0.04,
  });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: trouserColors[variant % trouserColors.length],
    roughness: 0.88,
    metalness: 0.02,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: 0x2b190f,
    roughness: 0.58,
    metalness: 0.12,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: 0x3a2110,
    roughness: 0.52,
    metalness: 0.15,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: hairColors[variant % hairColors.length],
    roughness: 0.88,
  });

  // Articulated Legs (Hip at y = 0.86 down to boot sole at y = 0)
  const buildLeg = (xOffset: number): THREE.Group => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.86, 0);

    const thigh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.095, 0.08, 0.42, 10),
      trouserMat
    );
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    legPivot.add(thigh);

    const shin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.076, 0.062, 0.36, 10),
      trouserMat
    );
    shin.position.y = -0.56;
    shin.castShadow = true;
    legPivot.add(shin);

    // Boot shaft + sculpted toe
    const bootShaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.064, 0.16, 10),
      bootMat
    );
    bootShaft.position.y = -0.76;
    bootShaft.castShadow = true;
    legPivot.add(bootShaft);

    const bootFoot = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.06, 0.14, 6, 10),
      bootMat
    );
    bootFoot.rotation.x = Math.PI * 0.5;
    bootFoot.position.set(0, -0.81, 0.05);
    bootFoot.castShadow = true;
    legPivot.add(bootFoot);

    return legPivot;
  };

  const legL = buildLeg(-0.11);
  const legR = buildLeg(0.11);
  root.add(legL, legR);

  // Torso & Period Merchant Sailor Clothing
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.86, 0);
  root.add(torsoGroup);

  // Pelvis
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.16, 0.16, 12),
    trouserMat
  );
  pelvis.scale.set(1.12, 1, 0.72);
  pelvis.position.y = 0.04;
  pelvis.castShadow = true;
  torsoGroup.add(pelvis);

  // Linen Shirt Torso
  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.215, 0.165, 0.46, 12),
    shirtMat
  );
  chest.scale.set(1.18, 1, 0.72);
  chest.position.y = 0.33;
  chest.castShadow = true;
  torsoGroup.add(chest);

  // Sleeveless Sailor Vest / Tunic (open front look via slightly narrower chest overlay + collar trim)
  const vest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.223, 0.175, 0.39, 12),
    vestMat
  );
  vest.scale.set(1.16, 1, 0.74);
  vest.position.set(0, 0.31, -0.01);
  vest.castShadow = true;
  torsoGroup.add(vest);

  // Linen Collar V-opening
  const collar = new THREE.Mesh(
    new THREE.ConeGeometry(0.1, 0.22, 8),
    shirtMat
  );
  collar.rotation.x = Math.PI;
  collar.scale.set(1, 1, 0.45);
  collar.position.set(0, 0.44, 0.14);
  torsoGroup.add(collar);

  // Leather Waist Belt & Brass Buckle
  const belt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.185, 0.185, 0.07, 12),
    beltMat
  );
  belt.scale.set(1.16, 1, 0.75);
  belt.position.y = 0.13;
  torsoGroup.add(belt);

  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.075, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xd9ad43, roughness: 0.25, metalness: 0.85 })
  );
  buckle.position.set(0, 0.13, 0.14);
  torsoGroup.add(buckle);

  // Shoulders
  const shoulders = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.085, 0.34, 6, 10),
    shirtMat
  );
  shoulders.rotation.z = Math.PI * 0.5;
  shoulders.position.y = 0.53;
  torsoGroup.add(shoulders);

  // Head & Neck & Period Headwear
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.58, 0);
  torsoGroup.add(headGroup);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.062, 0.075, 0.12, 10),
    skinMat
  );
  neck.position.y = 0.05;
  headGroup.add(neck);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 14, 12),
    skinMat
  );
  head.scale.set(0.88, 1.08, 0.96);
  head.position.y = 0.21;
  head.castShadow = true;
  headGroup.add(head);

  const nose = new THREE.Mesh(
    new THREE.ConeGeometry(0.025, 0.06, 6),
    skinMat
  );
  nose.rotation.x = Math.PI * 0.42;
  nose.position.set(0, 0.20, 0.14);
  headGroup.add(nose);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.149, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hair.scale.set(0.9, 1.05, 0.98);
  hair.rotation.x = -0.35;
  hair.position.set(0, 0.22, -0.01);
  headGroup.add(hair);

  // Period Hats (knitted sailor cap, straw sun hat, or cloth bandana)
  const hatType = variant % 3;
  if (hatType === 0) {
    // Sailor's knitted wool beanie
    const capMat = new THREE.MeshStandardMaterial({ color: 0xa63a2b, roughness: 0.9 });
    const crown = new THREE.Mesh(
      new THREE.SphereGeometry(0.155, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
      capMat
    );
    crown.position.y = 0.26;
    const brim = new THREE.Mesh(
      new THREE.TorusGeometry(0.145, 0.03, 8, 16),
      capMat
    );
    brim.rotation.x = Math.PI * 0.5;
    brim.position.y = 0.26;
    headGroup.add(crown, brim);
  } else if (hatType === 1) {
    // Wide-brimmed Mediterranean straw hat
    const strawMat = new THREE.MeshStandardMaterial({ color: 0xd9b86c, roughness: 0.92 });
    const hatBrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.34, 0.025, 16),
      strawMat
    );
    hatBrim.position.y = 0.31;
    const hatCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 0.12, 14),
      strawMat
    );
    hatCrown.position.y = 0.37;
    const ribbon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.153, 0.153, 0.03, 14),
      vestMat
    );
    ribbon.position.y = 0.33;
    headGroup.add(hatBrim, hatCrown, ribbon);
  } else {
    // Cloth headscarf / dockworker bandana
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xc99f49, roughness: 0.88 });
    const wrap = new THREE.Mesh(
      new THREE.SphereGeometry(0.153, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
      scarfMat
    );
    wrap.position.y = 0.24;
    const knot = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.14, 6),
      scarfMat
    );
    knot.rotation.x = -Math.PI * 0.65;
    knot.position.set(0, 0.22, -0.17);
    headGroup.add(wrap, knot);
  }

  // Articulated Arms (Shoulder -> rolled linen sleeve -> bare forearm -> hand)
  const buildArm = (xOffset: number): THREE.Group => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 0.52, 0);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.058, 0.25, 10),
      shirtMat
    );
    upperArm.position.y = -0.13;
    upperArm.castShadow = true;
    armPivot.add(upperArm);

    const forearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.048, 0.18, 6, 10),
      skinMat
    );
    forearm.position.set(0, -0.34, 0.04);
    forearm.rotation.x = -0.25;
    forearm.castShadow = true;
    armPivot.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 8, 8),
      skinMat
    );
    hand.position.set(0, -0.46, 0.07);
    armPivot.add(hand);

    return armPivot;
  };

  const armL = buildArm(-0.25);
  const armR = buildArm(0.25);
  torsoGroup.add(armL, armR);

  // Varied Realistic Cargo Prop
  const carryStyles: PorterCarryStyle[] = ["front", "shoulder", "hip", "front"];
  const carryStyle = carryStyles[variant % carryStyles.length];
  let cargoProp: THREE.Object3D;

  if (carryStyle === "shoulder") {
    // Burlap grain/spice sack slung over shoulder
    const sackGroup = new THREE.Group();
    const sack = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xb89c72, roughness: 0.94 })
    );
    sack.scale.set(0.88, 1.32, 0.82);
    sack.rotation.x = 0.45;
    sack.castShadow = true;
    sackGroup.add(sack);
    sackGroup.position.set(0.22, 0.64, 0.02);
    torsoGroup.add(sackGroup);
    cargoProp = sackGroup;
  } else if (carryStyle === "hip") {
    // Terracotta Mediterranean amphora cradled at hip
    const jarGroup = new THREE.Group();
    const amphora = createLatheAmphora(0.85);
    amphora.rotation.z = 0.25;
    amphora.rotation.x = 0.2;
    jarGroup.add(amphora);
    jarGroup.position.set(0.22, 0.18, 0.22);
    torsoGroup.add(jarGroup);
    cargoProp = jarGroup;
  } else {
    // Strapped wooden merchant crate carried in front
    const crateGroup = new THREE.Group();
    const wood = makeBox(0.56, 0.46, 0.48, 0xb87e42, true, true, 0.85, 0.04);
    const strap1 = makeBox(0.58, 0.48, 0.07, 0x5c3818, false, false, 0.9, 0.05);
    strap1.position.z = 0.14;
    const strap2 = strap1.clone();
    strap2.position.z = -0.14;
    crateGroup.add(wood, strap1, strap2);
    crateGroup.position.set(0, 0.26, 0.34);
    torsoGroup.add(crateGroup);
    cargoProp = crateGroup;
  }

  return {
    root,
    torsoGroup,
    headGroup,
    legL,
    legR,
    armL,
    armR,
    crate: cargoProp,
    carryStyle,
    dir: 1,
    speed,
    phase: Math.random() * Math.PI * 2,
    minZ: -27,
    maxZ: 4,
  };
}

export function buildHarborEnvironment(): HarborSceneData {
  const harborGroup = new THREE.Group();
  const sailors: SailorAgent[] = [];

  // 1. Terraced Mediterranean Terrain
  const sandColor = 0xe9cf96;
  const grassColor = 0x62a84f;
  const stoneColor = 0xc5bca8;
  const cliffColor = 0x8f887b;

  const beach = makeBox(115, 2.2, 42, sandColor, false, true, 0.92, 0.02);
  beach.position.set(-14, 0.6, -42);
  harborGroup.add(beach);

  const terrace1 = makeBox(92, 4.0, 32, stoneColor, true, true, 0.88, 0.04);
  terrace1.position.set(-18, 2.5, -48);
  harborGroup.add(terrace1);

  const terrace2 = makeBox(66, 5.5, 22, grassColor, true, true, 0.9, 0.02);
  terrace2.position.set(-24, 5.5, -56);
  harborGroup.add(terrace2);

  const terrace3 = makeBox(32, 4.5, 16, grassColor, true, true, 0.9, 0.02);
  terrace3.position.set(-28, 9.0, -58);
  harborGroup.add(terrace3);

  const cape1 = makeBox(24, 3.8, 22, cliffColor, true, true, 0.9, 0.05);
  cape1.position.set(34, 1.5, -26);
  harborGroup.add(cape1);

  const cape2 = makeBox(15, 3.2, 15, stoneColor, true, true, 0.85, 0.05);
  cape2.position.set(34, 4.2, -26);
  harborGroup.add(cape2);

  for (let i = 0; i < 6; i++) {
    const step = makeBox(6, 0.7, 1.4, 0xdad2c0, true, true, 0.85, 0.04);
    step.position.set(-12, 1.8 + i * 0.52, -32 - i * 1.1);
    harborGroup.add(step);
  }

  // 2. White-walled Blue-domed Mediterranean Town Houses
  const buildMedHouse = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    roofType: "dome" | "tier"
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const walls = makeBox(w, h, d, 0xf7f5ef, true, true, 0.85, 0.02);
    walls.position.y = h / 2;
    g.add(walls);

    const door = makeBox(w * 0.24, h * 0.38, 0.3, 0x2a69b5, false, false, 0.45, 0.15);
    door.position.set(0, h * 0.2, d / 2 + 0.12);
    g.add(door);

    const win1 = makeBox(w * 0.18, h * 0.2, 0.3, 0x2a69b5, false, false, 0.35, 0.2);
    win1.position.set(-w * 0.26, h * 0.65, d / 2 + 0.12);
    g.add(win1);

    const win2 = win1.clone();
    win2.position.x = w * 0.26;
    g.add(win2);

    if (roofType === "dome") {
      const trim = makeBox(w + 0.5, 0.5, d + 0.5, 0x1d63b8, true, true, 0.5, 0.12);
      trim.position.y = h + 0.25;
      g.add(trim);

      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(w, d) * 0.42, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x1b74d1, roughness: 0.42, metalness: 0.1 })
      );
      dome.position.y = h + 0.45;
      dome.castShadow = true;
      g.add(dome);
    } else {
      for (let i = 0; i < 3; i++) {
        const layer = makeBox(
          w - i * 1.4,
          0.9,
          d - i * 1.4,
          i % 2 === 0 ? 0x1f6bc2 : 0x2e80db,
          true,
          true,
          0.5,
          0.1
        );
        layer.position.y = h + 0.45 + i * 0.9;
        g.add(layer);
      }
    }
    harborGroup.add(g);
  };

  buildMedHouse(-42, 4.5, -45, 7, 5.5, 6.5, "dome");
  buildMedHouse(-31, 4.5, -43, 6.5, 5.0, 6.0, "tier");
  buildMedHouse(-20, 4.5, -46, 8, 5.8, 7.0, "dome");
  buildMedHouse(-4, 4.5, -44, 7.2, 5.2, 6.5, "tier");
  buildMedHouse(9, 4.5, -47, 7.5, 6.0, 6.5, "dome");
  buildMedHouse(-38, 8.2, -55, 6.5, 5.2, 6.0, "tier");
  buildMedHouse(-14, 8.2, -56, 7.0, 5.5, 6.2, "dome");

  // 3. Bell Clock Tower
  const tower = new THREE.Group();
  tower.position.set(-28, 11.2, -58);

  const towerBody = makeBox(5.2, 12.5, 5.2, 0xf6f2e9, true, true, 0.85, 0.02);
  towerBody.position.y = 6.25;
  tower.add(towerBody);

  const belfry = makeBox(4.4, 3.6, 4.4, 0xfff8ea, true, true, 0.82, 0.05);
  belfry.position.y = 14.3;
  tower.add(belfry);

  const clockFace = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.35, 0.3, 14),
    new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0x6b4e10, roughness: 0.35 })
  );
  clockFace.rotation.x = Math.PI / 2;
  clockFace.position.set(0, 10.0, 2.65);
  tower.add(clockFace);

  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(3.3, 5.0, 4),
    new THREE.MeshStandardMaterial({ color: 0x1c69c4, roughness: 0.38, metalness: 0.15 })
  );
  spire.rotation.y = Math.PI / 4;
  spire.position.y = 18.6;
  spire.castShadow = true;
  tower.add(spire);
  harborGroup.add(tower);

  // 4. Mediterranean Trees & Cypresses
  const buildTree = (x: number, y: number, z: number, type: "round" | "cypress") => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.45, 2.4, 8),
      new THREE.MeshStandardMaterial({ color: 0x6e4726, roughness: 0.9 })
    );
    trunk.position.y = 1.2;
    trunk.castShadow = true;
    g.add(trunk);

    if (type === "cypress") {
      const foliage = new THREE.Mesh(
        new THREE.ConeGeometry(1.15, 5.6, 10),
        new THREE.MeshStandardMaterial({ color: 0x2f7a3e, roughness: 0.88 })
      );
      foliage.position.y = 4.6;
      foliage.castShadow = true;
      g.add(foliage);
    } else {
      const canopy1 = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.85, 1),
        new THREE.MeshStandardMaterial({ color: 0x3c9143, roughness: 0.88 })
      );
      canopy1.position.y = 3.5;
      canopy1.castShadow = true;
      g.add(canopy1);
    }
    harborGroup.add(g);
  };

  buildTree(-48, 4.5, -40, "round");
  buildTree(-25, 4.5, -39, "cypress");
  buildTree(-11, 4.5, -40, "round");
  buildTree(3, 4.5, -41, "cypress");
  buildTree(17, 4.5, -42, "round");
  buildTree(-44, 8.2, -52, "cypress");
  buildTree(-20, 11.2, -55, "cypress");
  buildTree(-35, 11.2, -57, "round");

  // 5. Red-and-White Striped Lighthouse with Rotating Golden Beam
  const lh = new THREE.Group();
  lh.position.set(34, 5.8, -26);

  const segments = 6;
  for (let i = 0; i < segments; i++) {
    const rBottom = 2.6 - i * 0.2;
    const rTop = 2.4 - i * 0.2;
    const color = i % 2 === 0 ? 0xf7f4ed : 0xc92c28;
    const seg = new THREE.Mesh(
      new THREE.CylinderGeometry(rTop, rBottom, 2.6, 14),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.06 })
    );
    seg.position.y = 1.3 + i * 2.6;
    seg.castShadow = true;
    seg.receiveShadow = true;
    lh.add(seg);
  }

  const gallery = new THREE.Mesh(
    new THREE.CylinderGeometry(1.9, 1.9, 0.45, 14),
    new THREE.MeshStandardMaterial({ color: 0x2c3645, roughness: 0.4, metalness: 0.65 })
  );
  gallery.position.y = segments * 2.6 + 0.22;
  lh.add(gallery);

  const lighthouseLampMat = new THREE.MeshStandardMaterial({
    color: 0xffe484,
    emissive: 0xffb830,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const lampRoom = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 1.15, 2.0, 12),
    lighthouseLampMat
  );
  lampRoom.position.y = segments * 2.6 + 1.5;
  lh.add(lampRoom);

  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(1.65, 1.8, 12),
    new THREE.MeshStandardMaterial({ color: 0xc92c28, roughness: 0.45, metalness: 0.25 })
  );
  cap.position.y = segments * 2.6 + 3.4;
  lh.add(cap);

  const lighthouseBeamPivot = new THREE.Group();
  lighthouseBeamPivot.position.y = segments * 2.6 + 1.5;

  const beamGeo = new THREE.ConeGeometry(9.5, 52, 16, 1, true);
  beamGeo.translate(0, -26, 0);
  beamGeo.rotateX(Math.PI / 2);

  const lighthouseBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffde6a,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const beam1 = new THREE.Mesh(beamGeo, lighthouseBeamMat);
  const beam2 = new THREE.Mesh(beamGeo, lighthouseBeamMat);
  beam2.rotation.y = Math.PI;
  lighthouseBeamPivot.add(beam1, beam2);

  const lighthousePointLight = new THREE.PointLight(0xffd35c, 1.6, 125, 1.1);
  lighthouseBeamPivot.add(lighthousePointLight);

  lh.add(lighthouseBeamPivot);
  harborGroup.add(lh);

  // 6. Wooden Pier with Crates, Barrels & Amphorae
  const pierWoodTex = createWoodPlankTexture("#87552d", "rgba(45, 22, 8, 0.25)", "rgba(32, 16, 6, 0.55)", 1, 2);
  const pierMat = new THREE.MeshStandardMaterial({
    map: pierWoodTex,
    roughness: 0.88,
    metalness: 0.02,
  });
  const pier = new THREE.Group();
  for (let z = -30; z <= 8; z += 2) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.45, 1.88), pierMat);
    plank.position.set(-10, 2.0, z);
    plank.castShadow = true;
    plank.receiveShadow = true;
    pier.add(plank);
  }
  for (let z = -28; z <= 8; z += 6) {
    [-13.2, -6.8].forEach((px) => {
      const post = new THREE.Mesh(
        new THREE.CylinderGeometry(0.38, 0.42, 4.6, 8),
        new THREE.MeshStandardMaterial({ color: 0x4f3016, roughness: 0.92 })
      );
      post.position.set(px, 0.4, z);
      post.castShadow = true;
      pier.add(post);
    });
  }

  const addCrate = (x: number, y: number, z: number, s = 1.2) => {
    const c = makeBox(s, s, s, 0xb87e42, true, true, 0.82, 0.04);
    c.position.set(x, y + s / 2, z);
    pier.add(c);
  };
  const addBarrel = (x: number, y: number, z: number) => {
    const b = createLatheBarrel(1.2);
    b.position.set(x, y, z);
    pier.add(b);
  };
  const addAmphora = (x: number, y: number, z: number) => {
    const a = createLatheAmphora(1.1);
    a.position.set(x, y, z);
    pier.add(a);
  };

  addCrate(-12.3, 2.22, -24, 1.3);
  addCrate(-11.0, 2.22, -23.5, 1.1);
  addCrate(-11.8, 3.35, -24, 1.0);
  addBarrel(-7.8, 2.22, -19);
  addBarrel(-7.5, 2.22, -17.7);
  addAmphora(-7.6, 2.22, -14.5);
  addAmphora(-8.2, 2.22, -14.1);
  addCrate(-12.4, 2.22, -10, 1.3);
  addBarrel(-12.2, 2.22, -4);
  addCrate(-7.9, 2.22, 3, 1.2);
  addBarrel(-7.8, 2.22, 4.6);
  harborGroup.add(pier);

  // 7. Realistic Human Dock Porters in Period Merchant-Sailor Attire
  const porterConfigs = [
    { z: -22, speed: 2.9, x: -10.8, variant: 0 },
    { z: -8, speed: 3.2, x: -9.1, variant: 1 },
    { z: 1, speed: 2.7, x: -10.4, variant: 2 },
    { z: -15, speed: 3.0, x: -8.9, variant: 3 },
  ];
  for (const cfg of porterConfigs) {
    const porter = createRealisticHumanPorter(cfg.z, cfg.speed, cfg.x, cfg.variant);
    harborGroup.add(porter.root);
    sailors.push(porter);
  }

  return {
    harborGroup,
    lighthouseBeamPivot,
    lighthousePointLight,
    lighthouseBeamMat,
    lighthouseLampMat,
    sailors,
  };
}

/* ============================================================================
   Realistic Ancient Wooden Cargo Ships (Flagship Carrack, Escort Brigantine, Pirate)
   ============================================================================ */

export interface ShipWakeCollar {
  group: THREE.Group;
  bowLMat: THREE.MeshBasicMaterial;
  bowRMat: THREE.MeshBasicMaterial;
  sternMat: THREE.MeshBasicMaterial;
  bowTex: THREE.CanvasTexture;
  sternTex: THREE.CanvasTexture;
}

export function attachShipWakeCollar(
  ship: THREE.Group,
  length: number,
  halfBeam: number
): ShipWakeCollar {
  const bowTex = createWakeStreakTexture();
  const sternTex = createWakeStreakTexture();

  const makeMat = (tex: THREE.CanvasTexture) =>
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
    });

  const bowLMat = makeMat(bowTex);
  const bowRMat = makeMat(bowTex);
  const sternMat = makeMat(sternTex);

  const group = new THREE.Group();

  // Port & Starboard V-shaped bow cutwater waves
  const bowGeo = new THREE.PlaneGeometry(length * 0.52, halfBeam * 0.95);
  bowGeo.rotateX(-Math.PI * 0.5);

  const bowL = new THREE.Mesh(bowGeo, bowLMat);
  bowL.position.set(-halfBeam * 0.85, 0.16, length * 0.2);
  bowL.rotation.y = Math.PI * 0.36;

  const bowR = new THREE.Mesh(bowGeo, bowRMat);
  bowR.position.set(halfBeam * 0.85, 0.16, length * 0.2);
  bowR.rotation.y = Math.PI - Math.PI * 0.36;

  // Churning stern wake fan trailing behind the rudder
  const sternGeo = new THREE.PlaneGeometry(length * 0.72, halfBeam * 1.45);
  sternGeo.rotateX(-Math.PI * 0.5);
  sternGeo.rotateY(Math.PI * 0.5);

  const sternWash = new THREE.Mesh(sternGeo, sternMat);
  sternWash.position.set(0, 0.14, -length * 0.72);

  group.add(bowL, bowR, sternWash);
  ship.add(group);

  const collar: ShipWakeCollar = {
    group,
    bowLMat,
    bowRMat,
    sternMat,
    bowTex,
    sternTex,
  };
  ship.userData.wakeCollar = collar;
  return collar;
}

export function createFlagshipMesh(): THREE.Group {
  const ship = new THREE.Group();

  const oakTex = createWoodPlankTexture("#6b3f20", "rgba(32, 15, 5, 0.32)", "rgba(25, 11, 4, 0.65)", 3, 2);
  const deckTex = createWoodPlankTexture("#a87544", "rgba(70, 42, 18, 0.25)", "rgba(46, 26, 10, 0.55)", 2, 4);
  const sailTex = createSailClothTexture("#f7f1e3", "rgba(140, 112, 74, 0.42)", "cross");
  const plainSailTex = createSailClothTexture("#f7f1e3", "rgba(140, 112, 74, 0.4)");

  const hullMat = new THREE.MeshStandardMaterial({
    map: oakTex,
    roughness: 0.78,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xd4a63a,
    roughness: 0.28,
    metalness: 0.82,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2110,
    roughness: 0.86,
    metalness: 0.04,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.88,
    metalness: 0.02,
  });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8f744c, roughness: 0.92 });

  // 1. Sculpted Curved Oak Hull (16.8 units long, 6.2 beam)
  const length = 16.8;
  const halfBeam = 3.1;
  const deckY = 2.65;
  const sheerAmp = 0.72;

  const hullGeo = createCurvedHullGeometry(length, halfBeam, deckY + 0.55, 0.95, sheerAmp);
  const hullMesh = new THREE.Mesh(hullGeo, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  ship.add(hullMesh);

  // Curved Planked Main Deck
  ship.add(createCurvedDeckMesh(length, halfBeam, deckY, sheerAmp, deckMat));

  // Gunwale Bulwark Rails & Brass Rubbing Strakes (Wales)
  ([-1, 1] as const).forEach((side) => {
    ship.add(createSideRailTube(length, halfBeam, deckY + 0.55, sheerAmp, side, 0.14, darkWoodMat));
    ship.add(createSideRailTube(length, halfBeam * 0.99, deckY - 0.15, sheerAmp * 0.9, side, 0.11, trimMat));
  });

  // Curved Keel, Stempost & Stern Rudder
  const keel = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.55, length * 0.9), darkWoodMat);
  keel.position.set(0, -0.95, -0.3);
  ship.add(keel);

  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.9, length * 0.42),
    new THREE.Vector3(0, 0.9, length * 0.50),
    new THREE.Vector3(0, 3.6, length * 0.54),
  ]);
  const stemPost = new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 12, 0.22, 6, false), darkWoodMat);
  stemPost.castShadow = true;
  ship.add(stemPost);

  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 1.3), darkWoodMat);
  rudder.position.set(0, 0.35, -length * 0.5 - 0.45);
  ship.add(rudder);

  // 2. Raised Forecastle & Ornate Aft Quarterdeck Cabin (Ancient Carrack-Galleon)
  const forecastle = new THREE.Mesh(new THREE.BoxGeometry(3.5, 1.25, 3.4), hullMat);
  forecastle.position.set(0, deckY + 0.75, 5.4);
  forecastle.castShadow = true;
  ship.add(forecastle);

  const foreDeck = new THREE.Mesh(new THREE.BoxGeometry(3.65, 0.18, 3.55), deckMat);
  foreDeck.position.set(0, deckY + 1.42, 5.4);
  ship.add(foreDeck);

  const aftCabin = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.1, 4.4), hullMat);
  aftCabin.position.set(0, deckY + 1.25, -5.6);
  aftCabin.castShadow = true;
  ship.add(aftCabin);

  const aftDeck = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.2, 4.6), deckMat);
  aftDeck.position.set(0, deckY + 2.35, -5.6);
  ship.add(aftDeck);

  // Aft Quarterdeck Railings & Arched Glowing Stern Windows + Brass Stern Lantern
  const aftRailBack = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.48, 0.16), darkWoodMat);
  aftRailBack.position.set(0, deckY + 2.65, -7.82);
  ship.add(aftRailBack);

  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf85,
    emissive: 0xc2861b,
    emissiveIntensity: 0.9,
    roughness: 0.25,
    metalness: 0.3,
  });
  for (let wx = -1.2; wx <= 1.2; wx += 0.8) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.72, 0.16), windowGlowMat);
    win.position.set(wx, deckY + 1.5, -7.82);
    ship.add(win);
  }

  const lantern = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.2, 0.65, 8),
    windowGlowMat
  );
  lantern.position.set(0, deckY + 3.1, -8.15);
  ship.add(lantern);

  // 3. Authentic Ancient Cargo Deck Load (Hatch, Wine Barrels, Amphorae, Lashed Bales)
  const cargoHatch = makeBox(2.6, 0.42, 3.2, 0x4b2b15, true, true, 0.85, 0.04);
  cargoHatch.position.set(0, deckY + 0.28, 1.4);
  ship.add(cargoHatch);

  const hatchGrate = makeBox(2.1, 0.08, 2.7, 0x261a10, false, true, 0.9, 0.05);
  hatchGrate.position.set(0, deckY + 0.51, 1.4);
  ship.add(hatchGrate);

  // Wine barrels & amphorae lashed along the cargo waist
  [-1.65, 1.65].forEach((bx) => {
    const b1 = createLatheBarrel(0.95);
    b1.position.set(bx, deckY + 0.12, 0.4);
    const b2 = createLatheBarrel(0.95);
    b2.position.set(bx, deckY + 0.12, 1.55);
    ship.add(b1, b2);
  });

  const tarpBale = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.8, 1.85),
    new THREE.MeshStandardMaterial({ color: 0xd1c2a3, roughness: 0.94 })
  );
  tarpBale.position.set(0, deckY + 0.88, 1.4);
  tarpBale.castShadow = true;
  ship.add(tarpBale);

  const amph1 = createLatheAmphora(0.95);
  amph1.position.set(-1.55, deckY + 0.12, -1.7);
  const amph2 = createLatheAmphora(0.95);
  amph2.position.set(1.55, deckY + 0.12, -1.7);
  ship.add(amph1, amph2);

  // 4. Bowsprit & Triangular Jib Sail
  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.26, 6.8, 10), darkWoodMat);
  bowsprit.rotation.x = Math.PI * 0.38;
  bowsprit.position.set(0, deckY + 1.85, length * 0.5 + 1.9);
  bowsprit.castShadow = true;
  ship.add(bowsprit);

  const jib = createLateenSail(3.6, 3.6, plainSailTex);
  jib.rotation.y = Math.PI * 0.5;
  jib.position.set(0, deckY + 2.1, length * 0.5 + 3.4);
  ship.add(jib);

  // 5. Three Tapered Masts, Crow's Nests, Rigging Shrouds, Square & Lateen Sails
  const mastSpecs = [
    { z: 4.5, h: 10.6, sailW: 5.2, sailH: 4.3, hasCross: false, isLateen: false },
    { z: -0.6, h: 13.4, sailW: 6.5, sailH: 5.2, hasCross: true, isLateen: false },
    { z: -5.5, h: 9.4, sailW: 4.6, sailH: 4.2, hasCross: false, isLateen: true },
  ];

  mastSpecs.forEach((m, idx) => {
    const baseY = idx === 2 ? deckY + 2.3 : idx === 0 ? deckY + 1.35 : deckY;
    const mast = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.3, m.h, 10),
      darkWoodMat
    );
    mast.position.set(0, baseY + m.h / 2, m.z);
    mast.castShadow = true;
    ship.add(mast);

    // Standing rigging shrouds to port & starboard rails
    const topPos = new THREE.Vector3(0, baseY + m.h * 0.78, m.z);
    addRiggingRope(ship, new THREE.Vector3(-halfBeam * 0.82, deckY + 0.5, m.z - 0.8), topPos, 0.035, ropeMat);
    addRiggingRope(ship, new THREE.Vector3(halfBeam * 0.82, deckY + 0.5, m.z - 0.8), topPos, 0.035, ropeMat);

    if (m.isLateen) {
      // Diagonal lateen yard & triangular Mediterranean mizzen sail
      const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 6.2, 8), darkWoodMat);
      yard.rotation.x = Math.PI * 0.32;
      yard.position.set(0, baseY + m.h * 0.55, m.z);
      ship.add(yard);

      const lateen = createLateenSail(m.sailW, m.sailH, plainSailTex);
      lateen.rotation.y = Math.PI * 0.5;
      lateen.position.set(0, baseY + 1.4, m.z + 1.8);
      ship.add(lateen);
    } else {
      // Main Yardarm & Billowed Square Sail
      const yard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.14, m.sailW + 0.9, 8),
        darkWoodMat
      );
      yard.rotation.z = Math.PI * 0.5;
      yard.position.set(0, baseY + m.h * 0.63, m.z + 0.25);
      ship.add(yard);

      const sail = createBillowedSail(m.sailW, m.sailH, 0xfbf7ee, m.hasCross ? sailTex : plainSailTex);
      sail.position.set(0, baseY + m.h * 0.4, m.z + 0.36);
      ship.add(sail);

      // Crow's Nest Lookout Basket on Fore & Main Masts
      const nest = new THREE.Mesh(
        new THREE.CylinderGeometry(0.65, 0.48, 0.55, 10),
        darkWoodMat
      );
      nest.position.set(0, baseY + m.h * 0.69, m.z);
      ship.add(nest);

      // Upper Topsail
      const topYard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.07, 0.1, m.sailW * 0.72, 8),
        darkWoodMat
      );
      topYard.rotation.z = Math.PI * 0.5;
      topYard.position.set(0, baseY + m.h * 0.92, m.z + 0.22);
      ship.add(topYard);

      const topSail = createBillowedSail(m.sailW * 0.66, m.sailH * 0.46, 0xfbf7ee, plainSailTex);
      topSail.position.set(0, baseY + m.h * 0.79, m.z + 0.3);
      ship.add(topSail);
    }

    // Silk Maritime Pennant
    const flag = makeBox(0.08, 0.78, 2.2, 0x1b6fe0, false, false, 0.65, 0.04);
    flag.position.set(0, baseY + m.h - 0.3, m.z - 1.15);
    ship.add(flag);
  });

  // 6. Brass Merchant-Escort Cannons along Upper Gunwales
  const brassMat = new THREE.MeshStandardMaterial({ color: 0x383229, roughness: 0.35, metalness: 0.78 });
  for (let i = 0; i < 4; i++) {
    const cz = 2.6 - i * 1.9;
    ([-1, 1] as const).forEach((side) => {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 0.95, 8), brassMat);
      cannon.rotation.z = side * Math.PI * 0.5;
      cannon.position.set(side * (halfBeam * 0.95), deckY + 0.2, cz);
      ship.add(cannon);
    });
  }

  attachShipWakeCollar(ship, length, halfBeam);
  return ship;
}

export function createEscortMesh(): THREE.Group {
  const ship = new THREE.Group();

  const oakTex = createWoodPlankTexture("#754624", "rgba(35, 16, 6, 0.3)", "rgba(25, 11, 4, 0.6)", 2, 2);
  const deckTex = createWoodPlankTexture("#ad7a48", "rgba(70, 42, 18, 0.24)", "rgba(46, 26, 10, 0.5)", 2, 3);
  const sailTex = createSailClothTexture("#f7f1e3", "rgba(140, 112, 74, 0.4)", "cross");
  const plainSailTex = createSailClothTexture("#f7f1e3", "rgba(140, 112, 74, 0.38)");

  const hullMat = new THREE.MeshStandardMaterial({
    map: oakTex,
    roughness: 0.78,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x422612, roughness: 0.86 });
  const navyStripeMat = new THREE.MeshStandardMaterial({ color: 0x246cc2, roughness: 0.45, metalness: 0.25 });
  const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.88 });
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x8f744c, roughness: 0.92 });

  const length = 12.6;
  const halfBeam = 2.25;
  const deckY = 2.05;
  const sheerAmp = 0.52;

  const hullMesh = new THREE.Mesh(
    createCurvedHullGeometry(length, halfBeam, deckY + 0.42, 0.78, sheerAmp),
    hullMat
  );
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  ship.add(hullMesh);

  ship.add(createCurvedDeckMesh(length, halfBeam, deckY, sheerAmp, deckMat));

  ([-1, 1] as const).forEach((side) => {
    ship.add(createSideRailTube(length, halfBeam, deckY + 0.42, sheerAmp, side, 0.11, darkWoodMat));
    ship.add(createSideRailTube(length, halfBeam * 0.99, deckY - 0.1, sheerAmp * 0.9, side, 0.09, navyStripeMat));
  });

  // Curved Stempost & Rudder
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.7, length * 0.42),
    new THREE.Vector3(0, 0.7, length * 0.50),
    new THREE.Vector3(0, 2.7, length * 0.54),
  ]);
  ship.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 10, 0.16, 6, false), darkWoodMat));

  const rudder = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.7, 0.95), darkWoodMat);
  rudder.position.set(0, 0.2, -length * 0.5 - 0.35);
  ship.add(rudder);

  // Aft Cabin + Cargo Barrels on Deck
  const aftCabin = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.4, 3.1), hullMat);
  aftCabin.position.set(0, deckY + 0.75, -4.1);
  aftCabin.castShadow = true;
  ship.add(aftCabin);

  const aftDeck = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.16, 3.2), deckMat);
  aftDeck.position.set(0, deckY + 1.48, -4.1);
  ship.add(aftDeck);

  const cargoCrate = makeBox(1.5, 0.75, 1.8, 0xc2935b, true, true, 0.88, 0.02);
  cargoCrate.position.set(0, deckY + 0.4, 0.8);
  ship.add(cargoCrate);

  const bL = createLatheBarrel(0.75);
  bL.position.set(-1.15, deckY + 0.08, 0.6);
  const bR = createLatheBarrel(0.75);
  bR.position.set(1.15, deckY + 0.08, 0.6);
  ship.add(bL, bR);

  // Bowsprit
  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.18, 4.6, 8), darkWoodMat);
  bowsprit.rotation.x = Math.PI * 0.38;
  bowsprit.position.set(0, deckY + 1.2, length * 0.5 + 1.4);
  ship.add(bowsprit);

  // Two Masts (Fore Square Rig + Aft Lateen/Square Rig)
  const mastSpecs = [
    { z: 2.6, h: 8.4, sailW: 4.2, sailH: 3.5, hasCross: true },
    { z: -2.2, h: 9.8, sailW: 4.7, sailH: 4.0, hasCross: false },
  ];
  mastSpecs.forEach((m) => {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.22, m.h, 8), darkWoodMat);
    mast.position.set(0, deckY + m.h / 2, m.z);
    mast.castShadow = true;
    ship.add(mast);

    const topPos = new THREE.Vector3(0, deckY + m.h * 0.76, m.z);
    addRiggingRope(ship, new THREE.Vector3(-halfBeam * 0.8, deckY + 0.4, m.z - 0.5), topPos, 0.028, ropeMat);
    addRiggingRope(ship, new THREE.Vector3(halfBeam * 0.8, deckY + 0.4, m.z - 0.5), topPos, 0.028, ropeMat);

    const yard = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, m.sailW + 0.7, 8), darkWoodMat);
    yard.rotation.z = Math.PI * 0.5;
    yard.position.set(0, deckY + m.h * 0.68, m.z + 0.2);
    ship.add(yard);

    const sail = createBillowedSail(m.sailW, m.sailH, 0xf8f3e6, m.hasCross ? sailTex : plainSailTex);
    sail.position.set(0, deckY + m.h * 0.46, m.z + 0.3);
    ship.add(sail);

    const flag = makeBox(0.07, 0.62, 1.65, 0x2685f0, false, false, 0.65, 0.04);
    flag.position.set(0, deckY + m.h - 0.28, m.z - 0.85);
    ship.add(flag);
  });

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.35, metalness: 0.8 });
  for (let i = 0; i < 2; i++) {
    ([-1, 1] as const).forEach((side) => {
      const cannon = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.75, 8), ironMat);
      cannon.rotation.z = side * Math.PI * 0.5;
      cannon.position.set(side * (halfBeam * 0.94), deckY + 0.15, 1.3 - i * 2.4);
      ship.add(cannon);
    });
  }

  attachShipWakeCollar(ship, length, halfBeam);
  return ship;
}

export function createPirateShipMesh(): THREE.Group {
  const ship = new THREE.Group();

  const charOakTex = createWoodPlankTexture("#2c2321", "rgba(10, 6, 5, 0.45)", "rgba(8, 5, 4, 0.75)", 2, 2);
  const deckTex = createWoodPlankTexture("#45332a", "rgba(15, 8, 6, 0.35)", "rgba(10, 5, 4, 0.65)", 2, 3);
  const darkSailTex = createSailClothTexture("#382c2c", "rgba(20, 12, 12, 0.55)");
  const skullSailTex = createSailClothTexture("#751c1c", "rgba(35, 10, 10, 0.55)", "skull");

  const hullMat = new THREE.MeshStandardMaterial({
    map: charOakTex,
    roughness: 0.84,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({ color: 0x8f1d1d, roughness: 0.45, metalness: 0.35 });
  const deckMat = new THREE.MeshStandardMaterial({ map: deckTex, roughness: 0.9 });
  const mastMat = new THREE.MeshStandardMaterial({ color: 0x1e1614, roughness: 0.88 });

  const length = 14.2;
  const halfBeam = 2.55;
  const deckY = 2.25;
  const sheerAmp = 0.62;

  const hullMesh = new THREE.Mesh(
    createCurvedHullGeometry(length, halfBeam, deckY + 0.48, 0.85, sheerAmp),
    hullMat
  );
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  ship.add(hullMesh);

  ship.add(createCurvedDeckMesh(length, halfBeam, deckY, sheerAmp, deckMat));

  ([-1, 1] as const).forEach((side) => {
    ship.add(createSideRailTube(length, halfBeam, deckY + 0.48, sheerAmp, side, 0.12, crimsonMat));
  });

  const aftCabin = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.7, 3.6), hullMat);
  aftCabin.position.set(0, deckY + 0.95, -4.6);
  aftCabin.castShadow = true;
  ship.add(aftCabin);

  const bowsprit = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.2, 5.2, 8), mastMat);
  bowsprit.rotation.x = Math.PI * 0.38;
  bowsprit.position.set(0, deckY + 1.35, length * 0.5 + 1.5);
  ship.add(bowsprit);

  [2.7, -2.3].forEach((mz, idx) => {
    const h = idx === 0 ? 8.8 : 10.8;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, h, 8), mastMat);
    mast.position.set(0, deckY + h / 2, mz);
    mast.castShadow = true;
    ship.add(mast);

    const sail = createBillowedSail(
      idx === 0 ? 4.4 : 5.3,
      idx === 0 ? 3.8 : 4.6,
      0xffffff,
      idx === 0 ? darkSailTex : skullSailTex
    );
    sail.position.set(0, deckY + h * 0.48, mz + 0.32);
    ship.add(sail);

    const yard = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.12, (idx === 0 ? 4.4 : 5.3) + 0.7, 8),
      mastMat
    );
    yard.rotation.z = Math.PI * 0.5;
    yard.position.set(0, deckY + h * 0.7, mz + 0.22);
    ship.add(yard);

    const flag = makeBox(0.09, 0.75, 1.8, 0x141414, false, false);
    flag.position.set(0, deckY + h - 0.3, mz - 0.9);
    ship.add(flag);
  });

  attachShipWakeCollar(ship, length, halfBeam);
  return ship;
}

export function createSeagulls(scene: THREE.Scene): SeagullAgent[] {
  const seagulls: SeagullAgent[] = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const body = makeBox(0.35, 0.25, 0.9, 0xffffff, false, false);
    const wingL = makeBox(1.1, 0.08, 0.42, 0xf2f7fa, false, false);
    wingL.position.set(-0.65, 0.05, 0);
    const wingR = makeBox(1.1, 0.08, 0.42, 0xf2f7fa, false, false);
    wingR.position.set(0.65, 0.05, 0);
    g.add(body, wingL, wingR);
    scene.add(g);

    seagulls.push({
      mesh: g,
      wingL,
      wingR,
      centerX: -12 + (Math.random() - 0.5) * 60,
      centerZ: -15 + (Math.random() - 0.5) * 60,
      radius: 16 + Math.random() * 24,
      height: 22 + Math.random() * 14,
      angle: Math.random() * Math.PI * 2,
      speed: 0.35 + Math.random() * 0.28,
      flapPhase: Math.random() * 6,
    });
  }
  return seagulls;
}

export function createClouds(scene: THREE.Scene): THREE.Group[] {
  const clouds: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const c = new THREE.Group();
    const b1 = makeBox(12 + Math.random() * 8, 3.2, 7, 0xffffff, false, false, 0.95, 0);
    const b2 = makeBox(8, 2.8, 5.5, 0xf8fbff, false, false, 0.95, 0);
    b2.position.set(2, 2.2, 0);
    c.add(b1, b2);
    c.position.set(-140 + i * 42, 46 + Math.random() * 14, -90 + Math.random() * 220);
    scene.add(c);
    clouds.push(c);
  }
  return clouds;
}

export interface StarfieldData {
  points: THREE.Points;
  material: THREE.PointsMaterial;
}

export function createStarfield(scene: THREE.Scene): StarfieldData {
  const starCount = 1500;
  const positions = new Float32Array(starCount * 3);
  const colors = new Float32Array(starCount * 3);
  const radius = 520;

  for (let i = 0; i < starCount; i++) {
    const u = Math.random();
    const v = Math.random();
    const theta = 2 * Math.PI * u;
    const phi = Math.acos(2 * v - 1);

    const x = radius * Math.sin(phi) * Math.cos(theta);
    const y = Math.abs(radius * Math.cos(phi)) * 0.92 + 12;
    const z = radius * Math.sin(phi) * Math.sin(theta);

    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;

    const tint = Math.random();
    if (tint < 0.25) {
      colors[i * 3] = 0.72;
      colors[i * 3 + 1] = 0.86;
      colors[i * 3 + 2] = 1.0;
    } else if (tint < 0.45) {
      colors[i * 3] = 1.0;
      colors[i * 3 + 1] = 0.92;
      colors[i * 3 + 2] = 0.74;
    } else {
      const b = 0.85 + Math.random() * 0.15;
      colors[i * 3] = b;
      colors[i * 3 + 1] = b;
      colors[i * 3 + 2] = b;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const material = new THREE.PointsMaterial({
    size: 2.6,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    fog: false,
    depthWrite: false,
  });

  const points = new THREE.Points(geo, material);
  points.frustumCulled = false;
  scene.add(points);

  return { points, material };
}
