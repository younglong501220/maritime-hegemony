import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import {
  GameMode,
  TimePhase,
  WEATHER_SPEED_MODIFIER,
  WeatherType,
} from "../types/game";
import {
  buildHarborEnvironment,
  createClouds,
  createEscortMesh,
  createFlagshipMesh,
  createPirateShipMesh,
  createSeagulls,
  createSeafoamTexture,
  createStarfield,
  createWakeStreakTexture,
  createWaterNormalTexture,
  SailorAgent,
  SeagullAgent,
  ShipWakeCollar,
} from "./proceduralModels";

interface ParticleItem {
  type: "wake" | "box";
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  startScaleX: number;
  endScaleX: number;
  startScaleZ: number;
  endScaleZ: number;
  startOpacity: number;
}

interface CannonballItem {
  mesh: THREE.Mesh;
  start: THREE.Vector3;
  end: THREE.Vector3;
  delay: number;
  elapsed: number;
  duration: number;
  fired: boolean;
  onHitCallback?: () => void;
}

interface EscortShip {
  index: number;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  heading: number;
  wakeTimer: number;
}

interface PirateShip {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  sinking: boolean;
  sinkProgress: number;
}

export interface NavalSceneCallbacks {
  onSeaEventDue: () => void;
  onReturnToHarborComplete: () => void;
  onCooldownUpdate: (secondsRemaining: number) => void;
  onTimePhaseChange: (phase: TimePhase) => void;
  onPlayCannonSound: (delayOffset: number) => void;
  onContextLost?: (lost: boolean) => void;
}

const DOCK_POS = new THREE.Vector3(0.5, 0, -1.5);
const DOCK_ESCORT_SLOTS = [
  new THREE.Vector3(-14.5, 0, -10.0),
  new THREE.Vector3(14.5, 0, -7.5),
  new THREE.Vector3(23.5, 0, -16.5),
];

const V_FORMATION_OFFSETS = [
  { lateral: -13.5, back: 13.5 },
  { lateral: 13.5, back: 13.5 },
  { lateral: -24.5, back: 25.5 },
];

// Full day-night cycle duration in seconds
const DAY_CYCLE_DURATION = 96;

// Rain particle volume
const RAIN_COUNT = 1400;
const RAIN_SPAN_XZ = 150;
const RAIN_HEIGHT = 68;

// Pre-allocated math & color helpers (zero GC inside animation loop)
const _tmpStart = new THREE.Vector3();
const _tmpAim = new THREE.Vector3();
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _cTargetSky = new THREE.Color();
const _cTargetAmbient = new THREE.Color();
const _cTargetHemiSky = new THREE.Color();
const _cTargetHemiGround = new THREE.Color();
const _cTargetSun = new THREE.Color();
const _cWeatherTint = new THREE.Color();

// Palette stops for diurnal cycle
const SKY_NIGHT = new THREE.Color(0x071326);
const SKY_DAWN = new THREE.Color(0xe68b55);
const SKY_DAY = new THREE.Color(0x88c9ee);
const SKY_DUSK = new THREE.Color(0xd96e4c);

const AMB_NIGHT = new THREE.Color(0x254880);
const AMB_DAWN = new THREE.Color(0xff964f);
const AMB_DAY = new THREE.Color(0xa6cde8);
const AMB_DUSK = new THREE.Color(0xff8447);

const HEMI_SKY_NIGHT = new THREE.Color(0x284e87);
const HEMI_SKY_DAWN = new THREE.Color(0xffa968);
const HEMI_SKY_DAY = new THREE.Color(0xdff4ff);
const HEMI_SKY_DUSK = new THREE.Color(0xff945c);

const HEMI_GND_NIGHT = new THREE.Color(0x0b182b);
const HEMI_GND_DAWN = new THREE.Color(0x5c392a);
const HEMI_GND_DAY = new THREE.Color(0x1d4f7a);
const HEMI_GND_DUSK = new THREE.Color(0x472a3b);

const SUN_DAWN = new THREE.Color(0xff9248);
const SUN_DAY = new THREE.Color(0xfff1cf);
const SUN_DUSK = new THREE.Color(0xff7b3b);
const MOON_NIGHT = new THREE.Color(0x88b2f2);

const RAIN_OVERCAST_TINT = new THREE.Color(0x526478);
const FOG_HAZE_TINT = new THREE.Color(0x9fb3c4);
const FOG_NIGHT_HAZE_TINT = new THREE.Color(0x1d2c42);

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function lerpAngle(a: number, b: number, t: number): number {
  let diff = b - a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function getTimePhase(timeOfDay: number): TimePhase {
  if (timeOfDay >= 0.19 && timeOfDay < 0.34) return "Dawn";
  if (timeOfDay >= 0.34 && timeOfDay < 0.68) return "Day";
  if (timeOfDay >= 0.68 && timeOfDay < 0.83) return "Dusk";
  return "Night";
}

export class NavalSceneController {
  private container: HTMLElement;
  private callbacks: NavalSceneCallbacks;
  private isSoftwareGl: boolean;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private renderer: THREE.WebGLRenderer;
  private controls: OrbitControls;
  private clock: THREE.Clock;

  private oceanGeo: THREE.PlaneGeometry;
  private oceanMat: THREE.MeshStandardMaterial;
  private oceanUniforms = {
    uTime: { value: 0 },
    uChop: { value: 1 },
    uNightFactor: { value: 0 },
  };
  private waterNormalTex: THREE.DataTexture;
  private seafoamTex: THREE.CanvasTexture;
  private wakeStreakTex: THREE.CanvasTexture;
  private wakePlaneGeo: THREE.PlaneGeometry;
  private smokeGeo = new THREE.BoxGeometry(1, 1, 1);
  private cannonballGeo = new THREE.SphereGeometry(0.45, 8, 8);
  private cannonballMat = new THREE.MeshStandardMaterial({
    color: 0x1e1e22,
    roughness: 0.35,
    metalness: 0.78,
  });

  // Sky, Lighting & Weather references
  private fogExp: THREE.FogExp2;
  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private sunDisc: THREE.Mesh;
  private sunDiscMat: THREE.MeshBasicMaterial;
  private moonDisc: THREE.Mesh;
  private moonDiscMat: THREE.MeshBasicMaterial;
  private starfieldPoints: THREE.Points;
  private starfieldMat: THREE.PointsMaterial;

  // Rain particle system
  private rainPoints: THREE.Points;
  private rainGeo: THREE.BufferGeometry;
  private rainMat: THREE.PointsMaterial;
  private rainOffsets: Float32Array;
  private rainSpeeds: Float32Array;

  private lighthouseBeamPivot: THREE.Group;
  private lighthousePointLight: THREE.PointLight;
  private lighthouseBeamMat: THREE.MeshBasicMaterial;
  private lighthouseLampMat: THREE.MeshStandardMaterial;

  private sailors: SailorAgent[];
  private seagulls: SeagullAgent[];
  private clouds: THREE.Group[];

  private flagship: {
    mesh: THREE.Group;
    pos: THREE.Vector3;
    heading: number;
    wakeTimer: number;
  };
  private escorts: EscortShip[] = [];
  private activePirate: PirateShip | null = null;
  private particles: ParticleItem[] = [];
  private cannonballs: CannonballItem[] = [];

  private mode: GameMode = "DOCKED";
  private weather: WeatherType = "Clear";
  private rainBlend = 0;
  private fogBlend = 0;
  private dayTime = 0.38; // Starts in bright late morning
  private currentPhase: TimePhase = "Day";
  private phaseAccum = 0;

  private voyageClock = 0;
  private eventCooldown = 8.0;
  private shoreFoamTimer = 0;
  private uiSecAccum = 0;

  private frameId = 0;
  private broadsideTimeoutId: number | null = null;
  private disposed = false;
  private resettingCamera = false;

  constructor(container: HTMLElement, callbacks: NavalSceneCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.clock = new THREE.Clock();

    // Scene & Atmosphere
    this.scene = new THREE.Scene();
    this.scene.background = SKY_DAY.clone();
    this.fogExp = new THREE.FogExp2(SKY_DAY.getHex(), 0.0021);
    this.scene.fog = this.fogExp;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(48, width / height, 0.5, 1200);
    this.camera.position.set(42, 34, 52);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: "high-performance",
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;

    container.appendChild(this.renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.maxPolarAngle = Math.PI * 0.47;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 175;
    this.controls.target.set(-4, 4, -8);

    this.controls.addEventListener("start", () => {
      this.resettingCamera = false;
    });

    // Diurnal Ambient, Hemisphere & Sun/Moon Directional Lighting
    this.ambientLight = new THREE.AmbientLight(AMB_DAY.getHex(), 0.32);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(HEMI_SKY_DAY.getHex(), HEMI_GND_DAY.getHex(), 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(SUN_DAY.getHex(), 1.35);
    this.sunLight.position.set(85, 110, 55);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 380;
    const d = 110;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    // Sun & Moon Sky Discs
    this.sunDiscMat = new THREE.MeshBasicMaterial({ color: 0xffe89c, fog: false });
    this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(14, 16, 16), this.sunDiscMat);
    this.scene.add(this.sunDisc);

    this.moonDiscMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe, fog: false });
    this.moonDisc = new THREE.Mesh(new THREE.SphereGeometry(9, 14, 14), this.moonDiscMat);
    this.scene.add(this.moonDisc);

    // Starfield Skybox
    const starfield = createStarfield(this.scene);
    this.starfieldPoints = starfield.points;
    this.starfieldMat = starfield.material;

    // Rain Particle System
    this.rainOffsets = new Float32Array(RAIN_COUNT * 3);
    this.rainSpeeds = new Float32Array(RAIN_COUNT);
    for (let i = 0; i < RAIN_COUNT; i++) {
      this.rainOffsets[i * 3] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
      this.rainOffsets[i * 3 + 1] = Math.random() * RAIN_HEIGHT;
      this.rainOffsets[i * 3 + 2] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
      this.rainSpeeds[i] = 44 + Math.random() * 20;
    }
    this.rainGeo = new THREE.BufferGeometry();
    this.rainGeo.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(RAIN_COUNT * 3), 3)
    );
    this.rainMat = new THREE.PointsMaterial({
      color: 0xbac7d6,
      size: 0.65,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    this.rainPoints = new THREE.Points(this.rainGeo, this.rainMat);
    this.rainPoints.frustumCulled = false;
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    // Procedural water & seafoam textures
    this.waterNormalTex = createWaterNormalTexture();
    this.seafoamTex = createSeafoamTexture();
    this.wakeStreakTex = createWakeStreakTexture();
    this.wakePlaneGeo = new THREE.PlaneGeometry(1, 1);
    this.wakePlaneGeo.rotateX(-Math.PI / 2);

    // Dynamic PBR Gerstner Wave Ocean (warped grid concentrates detail near harbor & fleet)
    this.oceanGeo = new THREE.PlaneGeometry(2, 2, 144, 144);
    this.oceanGeo.rotateX(-Math.PI / 2);
    const oceanPosAttr = this.oceanGeo.attributes.position as THREE.BufferAttribute;
    const oceanPosArr = oceanPosAttr.array as Float32Array;
    const oceanUvAttr = this.oceanGeo.attributes.uv as THREE.BufferAttribute;
    const oceanUvArr = oceanUvAttr.array as Float32Array;
    for (let i = 0, u = 0; i < oceanPosArr.length; i += 3, u += 2) {
      const nx = oceanPosArr[i];
      const nz = oceanPosArr[i + 2];
      const wx = 560 * Math.sign(nx) * (0.28 * Math.abs(nx) + 0.72 * nx * nx);
      const wz = 560 * Math.sign(nz) * (0.28 * Math.abs(nz) + 0.72 * nz * nz) + 55;
      oceanPosArr[i] = wx;
      oceanPosArr[i + 2] = wz;
      oceanUvArr[u] = wx * 0.045;
      oceanUvArr[u + 1] = wz * 0.045;
    }
    oceanPosAttr.needsUpdate = true;
    oceanUvAttr.needsUpdate = true;
    this.oceanGeo.computeBoundingBox();
    this.oceanGeo.computeBoundingSphere();

    this.oceanMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.14,
      metalness: 0.1,
      envMapIntensity: 1.35,
      normalMap: this.waterNormalTex,
      normalScale: new THREE.Vector2(0.46, 0.46),
      flatShading: false,
    });
    this.oceanMat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = this.oceanUniforms.uTime;
      shader.uniforms.uChop = this.oceanUniforms.uChop;
      shader.uniforms.uNightFactor = this.oceanUniforms.uNightFactor;

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
uniform float uTime;
uniform float uChop;
varying vec3 vOceanWorldPos;
varying float vWaveCrest;

void evalGerstnerWave(
  vec2 xz,
  vec2 dir,
  float freq,
  float amp,
  float speed,
  float steepness,
  float scale,
  inout vec3 offset,
  inout vec3 tangentX,
  inout vec3 tangentZ
) {
  float a = amp * scale * uChop;
  float phase = dot(dir, xz) * freq + uTime * speed;
  float c = cos(phase);
  float s = sin(phase);
  float q = steepness / max(0.001, freq * a * 4.0);
  q = clamp(q, 0.0, 0.75);

  offset.x += q * a * dir.x * c;
  offset.z += q * a * dir.y * c;
  offset.y += a * s;

  float wa = freq * a;
  tangentX += vec3(-q * dir.x * dir.x * wa * s, dir.x * wa * c, -q * dir.x * dir.y * wa * s);
  tangentZ += vec3(-q * dir.x * dir.y * wa * s, dir.y * wa * c, -q * dir.y * dir.y * wa * s);
}`
        )
        .replace(
          "#include <beginnormal_vertex>",
          `#include <beginnormal_vertex>
float harborScale = clamp((position.z + 34.0) / 56.0, 0.26, 1.0);
vec3 wOffset = vec3(0.0);
vec3 wTanX = vec3(1.0, 0.0, 0.0);
vec3 wTanZ = vec3(0.0, 0.0, 1.0);

evalGerstnerWave(position.xz, normalize(vec2(0.82, 0.57)), 0.115, 0.36, 1.55, 0.42, harborScale, wOffset, wTanX, wTanZ);
evalGerstnerWave(position.xz, normalize(vec2(-0.55, 0.83)), 0.165, 0.24, 1.95, 0.38, harborScale, wOffset, wTanX, wTanZ);
evalGerstnerWave(position.xz, normalize(vec2(0.32, -0.95)), 0.255, 0.13, 2.35, 0.32, harborScale, wOffset, wTanX, wTanZ);
evalGerstnerWave(position.xz, normalize(vec2(-0.88, -0.47)), 0.390, 0.065, 2.90, 0.26, harborScale, wOffset, wTanX, wTanZ);

objectNormal = normalize(cross(wTanZ, wTanX));`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
transformed = position + wOffset;
vOceanWorldPos = transformed;
float crestHeight = clamp(wOffset.y / max(0.35, 0.72 * harborScale * uChop), 0.0, 1.0);
float slopeCrest = clamp((1.0 - objectNormal.y) * 4.2, 0.0, 1.0);
vWaveCrest = clamp(crestHeight * 0.72 + slopeCrest * 0.45, 0.0, 1.0);`
        );

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
uniform float uTime;
uniform float uChop;
uniform float uNightFactor;
varying vec3 vOceanWorldPos;
varying float vWaveCrest;`
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
float shallowMix = 1.0 - smoothstep(-26.0, 26.0, vOceanWorldPos.z);
vec3 deepSea = mix(vec3(0.016, 0.125, 0.285), vec3(0.007, 0.048, 0.125), uNightFactor);
vec3 coastalSea = mix(vec3(0.048, 0.355, 0.465), vec3(0.018, 0.135, 0.215), uNightFactor);
vec3 subsurfaceTeal = mix(vec3(0.085, 0.465, 0.575), vec3(0.028, 0.175, 0.275), uNightFactor);

vec3 waterBase = mix(deepSea, coastalSea, shallowMix);
waterBase = mix(waterBase, subsurfaceTeal, smoothstep(0.18, 0.85, vWaveCrest) * 0.55);

// Organic foam pattern sampled from capillary texture for crest whitecaps & shore surf
vec2 foamUv1 = vOceanWorldPos.xz * 0.085 + vec2(uTime * 0.018, -uTime * 0.014);
vec2 foamUv2 = vOceanWorldPos.xz * 0.175 + vec2(-uTime * 0.022, uTime * 0.019);
float foamCell = texture2D(normalMap, foamUv1).r * 0.55 + texture2D(normalMap, foamUv2).g * 0.45;

// Steep crest whitecaps
float whitecap = smoothstep(0.68 - (uChop - 1.0) * 0.25, 0.96, vWaveCrest + (foamCell - 0.5) * 0.28);

// Animated shoreline surf along the coast (z ~ -25..-16)
float shoreBand = 1.0 - smoothstep(-21.0, -14.5, vOceanWorldPos.z);
float surfWave = sin(vOceanWorldPos.z * 0.82 - uTime * 2.35 + sin(vOceanWorldPos.x * 0.14) * 1.35);
float surfLine = smoothstep(0.25, 0.92, surfWave + (foamCell - 0.5) * 0.55) * shoreBand;
float edgeFoam = (1.0 - smoothstep(-25.0, -21.2, vOceanWorldPos.z)) * smoothstep(0.32, 0.68, foamCell);

float totalFoam = clamp(max(whitecap * 0.65, max(surfLine * 0.78, edgeFoam * 0.85)), 0.0, 1.0);
vec3 foamColor = mix(vec3(0.90, 0.96, 1.0), vec3(0.38, 0.50, 0.65), uNightFactor);
diffuseColor.rgb = mix(waterBase, foamColor, totalFoam);`
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#ifdef USE_NORMALMAP_TANGENTSPACE
  vec2 ripUvA = vOceanWorldPos.xz * 0.078 + vec2(uTime * 0.024, uTime * 0.017);
  vec2 ripUvB = vOceanWorldPos.xz * 0.146 + vec2(-uTime * 0.031, uTime * 0.026);
  vec3 ripA = texture2D(normalMap, ripUvA).xyz * 2.0 - 1.0;
  vec3 ripB = texture2D(normalMap, ripUvB).xyz * 2.0 - 1.0;
  vec3 mapN = normalize(vec3(ripA.xy + ripB.xy, max(0.05, ripA.z * ripB.z)));
  mapN.xy *= normalScale * (1.0 + (uChop - 1.0) * 0.65);
  normal = normalize(tbn * mapN);
#endif`
        );
    };

    const oceanMesh = new THREE.Mesh(this.oceanGeo, this.oceanMat);
    oceanMesh.receiveShadow = true;
    this.scene.add(oceanMesh);

    // Mediterranean Harbor, Lighthouse, Sailors, Seagulls & Clouds
    const harborData = buildHarborEnvironment();
    this.scene.add(harborData.harborGroup);
    this.lighthouseBeamPivot = harborData.lighthouseBeamPivot;
    this.lighthousePointLight = harborData.lighthousePointLight;
    this.lighthouseBeamMat = harborData.lighthouseBeamMat;
    this.lighthouseLampMat = harborData.lighthouseLampMat;
    this.sailors = harborData.sailors;

    this.seagulls = createSeagulls(this.scene);
    this.clouds = createClouds(this.scene);

    // Player Flagship
    const flagshipMesh = createFlagshipMesh();
    flagshipMesh.position.copy(DOCK_POS);
    this.scene.add(flagshipMesh);

    this.flagship = {
      mesh: flagshipMesh,
      pos: DOCK_POS.clone(),
      heading: 0,
      wakeTimer: 0,
    };

    this.updateDayNightAndWeather(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.renderer.domElement.addEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.addEventListener("webglcontextrestored", this.handleContextRestored);
    window.addEventListener("resize", this.handleResize);

    this.tick();
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost?.(false);
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  public setMode(mode: GameMode, resetVoyageClock = false): void {
    this.mode = mode;
    if (resetVoyageClock) {
      this.voyageClock = 0.05;
      this.eventCooldown = 8.0;
    }
  }

  public setWeather(weather: WeatherType): void {
    this.weather = weather;
  }

  public cycleTimePhase(): void {
    const phaseTargets: Record<TimePhase, number> = {
      Dawn: 0.45, // Dawn -> Day
      Day: 0.74, // Day -> Dusk
      Dusk: 0.94, // Dusk -> Night
      Night: 0.25, // Night -> Dawn
    };
    const next = phaseTargets[this.currentPhase];
    this.dayTime = next;
    const newPhase = getTimePhase(this.dayTime);
    this.currentPhase = newPhase;
    this.callbacks.onTimePhaseChange(newPhase);
  }

  public resetEventCooldown(seconds = 8.0): void {
    this.eventCooldown = seconds;
    this.callbacks.onCooldownUpdate(Math.ceil(seconds));
  }

  public syncEscortCount(targetCount: number): void {
    while (this.escorts.length < targetCount && this.escorts.length < DOCK_ESCORT_SLOTS.length) {
      const idx = this.escorts.length;
      const mesh = createEscortMesh();
      const slot = DOCK_ESCORT_SLOTS[idx];
      mesh.position.copy(slot);
      this.scene.add(mesh);
      this.escorts.push({
        index: idx,
        mesh,
        pos: slot.clone(),
        heading: 0,
        wakeTimer: Math.random() * 0.2,
      });
    }
  }

  public resetCameraView(): void {
    this.resettingCamera = true;
  }

  public spawnPirateNearFleet(): void {
    this.clearActivePirate();
    const mesh = createPirateShipMesh();
    const sinH = Math.sin(this.flagship.heading);
    const cosH = Math.cos(this.flagship.heading);
    const rightX = cosH;
    const rightZ = -sinH;
    const px = this.flagship.pos.x + sinH * 24 + rightX * 18;
    const pz = this.flagship.pos.z + cosH * 24 + rightZ * 18;
    mesh.position.set(px, 0, pz);
    mesh.rotation.y = this.flagship.heading + Math.PI * 0.85;
    this.scene.add(mesh);

    this.activePirate = {
      mesh,
      pos: new THREE.Vector3(px, 0, pz),
      sinking: false,
      sinkProgress: 0,
    };
  }

  public clearActivePirate(): void {
    if (this.activePirate) {
      const collar = this.activePirate.mesh.userData.wakeCollar as ShipWakeCollar | undefined;
      collar?.bowTex.dispose();
      collar?.sternTex.dispose();
      this.scene.remove(this.activePirate.mesh);
      this.disposeObjectTree(this.activePirate.mesh);
      this.activePirate = null;
    }
  }

  public executeFleetBroadside(onFinish: () => void): void {
    if (!this.activePirate) {
      onFinish();
      return;
    }
    this.mode = "COMBAT_ANIM";

    const targetPos = this.activePirate.pos.clone();
    targetPos.y += 2.2;

    const firingShips = [this.flagship.pos, ...this.escorts.map((e) => e.pos)];
    let hitTriggered = false;

    firingShips.forEach((shipPos, idx) => {
      const volleyDelay = idx * 0.16;
      this.callbacks.onPlayCannonSound(volleyDelay);

      for (let b = 0; b < 2; b++) {
        _tmpStart.copy(shipPos);
        _tmpStart.y += 2.6;
        _tmpStart.x += (Math.random() - 0.5) * 2.2;
        _tmpStart.z += (Math.random() - 0.5) * 2.2;

        _tmpAim.copy(targetPos);
        _tmpAim.x += (Math.random() - 0.5) * 2.5;
        _tmpAim.z += (Math.random() - 0.5) * 2.5;

        this.spawnCannonball(_tmpStart.clone(), _tmpAim.clone(), volleyDelay + b * 0.08, () => {
          if (!hitTriggered && this.activePirate) {
            hitTriggered = true;
            this.activePirate.sinking = true;
          }
        });
      }
    });

    if (this.broadsideTimeoutId !== null) {
      window.clearTimeout(this.broadsideTimeoutId);
    }
    this.broadsideTimeoutId = window.setTimeout(() => {
      this.broadsideTimeoutId = null;
      if (this.disposed) return;
      if (this.activePirate) this.activePirate.sinking = true;
      onFinish();
    }, 2100);
  }

  private updateDayNightAndWeather(dt: number): void {
    // Advance day-night cycle
    this.dayTime = (this.dayTime + dt / DAY_CYCLE_DURATION) % 1;
    const phase = getTimePhase(this.dayTime);
    this.phaseAccum += dt;
    if (phase !== this.currentPhase && this.phaseAccum > 0.25) {
      this.currentPhase = phase;
      this.phaseAccum = 0;
      this.callbacks.onTimePhaseChange(phase);
    }

    // Smoothly blend weather targets
    const targetRain = this.weather === "Rain" ? 1 : 0;
    const targetFog = this.weather === "Fog" ? 1 : 0;
    this.rainBlend = THREE.MathUtils.damp(this.rainBlend, targetRain, 2.2, dt || 0.016);
    this.fogBlend = THREE.MathUtils.damp(this.fogBlend, targetFog, 1.8, dt || 0.016);

    // Sun circular orbit path around the scene
    // 0.25 = Dawn (+X horizon), 0.50 = Noon (+Y zenith), 0.75 = Dusk (-X horizon), 0.0 = Midnight (-Y)
    const sunAngle = (this.dayTime - 0.25) * Math.PI * 2;
    const orbitRadius = 260;
    const sunX = Math.cos(sunAngle) * orbitRadius;
    const sunY = Math.sin(sunAngle) * 220;
    const sunZ = 58 + Math.cos(sunAngle * 0.5) * 25;

    const anchorX = this.controls.target.x;
    const anchorZ = this.controls.target.z;

    this.sunDisc.position.set(anchorX + sunX, sunY, anchorZ + sunZ);
    this.sunDisc.visible = sunY > -24;

    const moonAngle = sunAngle + Math.PI;
    const moonX = Math.cos(moonAngle) * orbitRadius;
    const moonY = Math.sin(moonAngle) * 200;
    const moonZ = -42;
    this.moonDisc.position.set(anchorX + moonX, moonY, anchorZ + moonZ);
    this.moonDisc.visible = moonY > -20;

    // Elevation factor: +1 at noon, 0 at horizon, -1 at midnight
    const sunElev = Math.sin(sunAngle);
    const dayFactor = THREE.MathUtils.clamp((sunElev + 0.1) / 0.55, 0, 1);
    const nightFactor = THREE.MathUtils.clamp((-sunElev + 0.12) / 0.45, 0, 1);
    // Warm orange twilight peaks around dawn/dusk when sunElev is near 0
    const horizonGlow = Math.exp(-Math.pow(sunElev / 0.26, 2));
    const isDawnSide = Math.cos(sunAngle) >= 0;

    // Interpolate Sky, Ambient, Hemisphere, and Directional Colors
    const twilightSky = isDawnSide ? SKY_DAWN : SKY_DUSK;
    const twilightAmb = isDawnSide ? AMB_DAWN : AMB_DUSK;
    const twilightHemiSky = isDawnSide ? HEMI_SKY_DAWN : HEMI_SKY_DUSK;
    const twilightHemiGnd = isDawnSide ? HEMI_GND_DAWN : HEMI_GND_DUSK;
    const twilightSun = isDawnSide ? SUN_DAWN : SUN_DUSK;

    _cTargetSky.copy(SKY_NIGHT).lerp(SKY_DAY, dayFactor).lerp(twilightSky, horizonGlow * 0.78);
    _cTargetAmbient
      .copy(AMB_NIGHT)
      .lerp(AMB_DAY, dayFactor)
      .lerp(twilightAmb, horizonGlow * 0.85);
    _cTargetHemiSky
      .copy(HEMI_SKY_NIGHT)
      .lerp(HEMI_SKY_DAY, dayFactor)
      .lerp(twilightHemiSky, horizonGlow * 0.8);
    _cTargetHemiGround
      .copy(HEMI_GND_NIGHT)
      .lerp(HEMI_GND_DAY, dayFactor)
      .lerp(twilightHemiGnd, horizonGlow * 0.75);

    // Apply Rain / Fog overcast tint to sky & fog color
    if (this.rainBlend > 0.01) {
      _cWeatherTint.copy(RAIN_OVERCAST_TINT).lerp(SKY_NIGHT, nightFactor * 0.75);
      _cTargetSky.lerp(_cWeatherTint, this.rainBlend * 0.62);
    }
    if (this.fogBlend > 0.01) {
      _cWeatherTint.copy(FOG_HAZE_TINT).lerp(FOG_NIGHT_HAZE_TINT, nightFactor * 0.85);
      _cTargetSky.lerp(_cWeatherTint, this.fogBlend * 0.72);
    }

    (this.scene.background as THREE.Color).copy(_cTargetSky);
    this.fogExp.color.copy(_cTargetSky);

    // Dynamic Fog density based on weather
    const baseFogDensity = THREE.MathUtils.lerp(0.0021, 0.0031, nightFactor);
    const rainFogDensity = baseFogDensity + this.rainBlend * 0.0024;
    this.fogExp.density = rainFogDensity + this.fogBlend * 0.0092;

    // Ambient & Hemisphere colors & intensities
    this.ambientLight.color.copy(_cTargetAmbient);
    this.ambientLight.intensity = THREE.MathUtils.lerp(0.55, 0.34, dayFactor);
    this.hemiLight.color.copy(_cTargetHemiSky);
    this.hemiLight.groundColor.copy(_cTargetHemiGround);
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.45, 0.82, dayFactor);

    // Directional Sun/Moon positioning & brightness (slightly reduced in Rain / Fog)
    const weatherLightMul = 1.0 - this.rainBlend * 0.38 - this.fogBlend * 0.22;
    if (sunElev >= -0.08) {
      this.sunLight.position.set(
        anchorX + sunX * 0.45,
        Math.max(16, sunY * 0.55),
        anchorZ + sunZ
      );
      _cTargetSun.copy(SUN_DAY).lerp(twilightSun, horizonGlow * 0.9);
      this.sunLight.color.copy(_cTargetSun);
      this.sunLight.intensity =
        THREE.MathUtils.lerp(0.45, 1.38, dayFactor) * weatherLightMul;
      this.sunLight.target.position.set(anchorX, 0, anchorZ);
      this.sunLight.target.updateMatrixWorld();
    } else {
      // Moonlight from opposite orbit
      this.sunLight.position.set(
        anchorX + moonX * 0.45,
        Math.max(24, moonY * 0.55),
        anchorZ + moonZ
      );
      this.sunLight.color.copy(MOON_NIGHT);
      this.sunLight.intensity = 0.46 * weatherLightMul;
      this.sunLight.target.position.set(anchorX, 0, anchorZ);
      this.sunLight.target.updateMatrixWorld();
    }

    this.sunDiscMat.color.copy(SUN_DAY).lerp(twilightSun, horizonGlow * 0.85);

    // Starfield skybox visibility (bright at night, dimmed by heavy rain/fog)
    this.starfieldPoints.position.copy(this.camera.position);
    const weatherStarDim = 1.0 - this.rainBlend * 0.75 - this.fogBlend * 0.85;
    const starAlpha = THREE.MathUtils.clamp((nightFactor - 0.12) / 0.72, 0, 1) * weatherStarDim;
    this.starfieldMat.opacity = starAlpha * 0.92;
    this.starfieldPoints.visible = starAlpha > 0.02;

    // Lighthouse visibility boost at dusk and night
    this.lighthousePointLight.intensity = THREE.MathUtils.lerp(1.2, 16.0, nightFactor);
    this.lighthousePointLight.distance = THREE.MathUtils.lerp(50, 145, nightFactor);
    this.lighthouseBeamMat.opacity =
      THREE.MathUtils.lerp(0.1, 0.46, nightFactor) * (1 + this.fogBlend * 0.22);
    this.lighthouseLampMat.emissiveIntensity = THREE.MathUtils.lerp(0.9, 2.9, nightFactor);

    this.oceanUniforms.uNightFactor.value = nightFactor;
    this.oceanUniforms.uChop.value = 1.0 + this.rainBlend * 0.3;

    // Update Rain Particles around camera target
    if (this.rainBlend > 0.015) {
      this.rainPoints.visible = true;
      this.rainMat.opacity = this.rainBlend * 0.56;
      const posAttr = this.rainGeo.attributes.position as THREE.BufferAttribute;
      const posArr = posAttr.array as Float32Array;
      const cx = this.controls.target.x;
      const cz = this.controls.target.z;

      for (let i = 0; i < RAIN_COUNT; i++) {
        const i3 = i * 3;
        this.rainOffsets[i3] -= 8.5 * dt;
        this.rainOffsets[i3 + 1] -= this.rainSpeeds[i] * dt;

        if (this.rainOffsets[i3 + 1] < 0) {
          this.rainOffsets[i3 + 1] = RAIN_HEIGHT;
          this.rainOffsets[i3] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
          this.rainOffsets[i3 + 2] = (Math.random() - 0.5) * RAIN_SPAN_XZ;
        }
        if (this.rainOffsets[i3] < -RAIN_SPAN_XZ * 0.5) {
          this.rainOffsets[i3] += RAIN_SPAN_XZ;
        }

        posArr[i3] = cx + this.rainOffsets[i3];
        posArr[i3 + 1] = this.rainOffsets[i3 + 1];
        posArr[i3 + 2] = cz + this.rainOffsets[i3 + 2];
      }
      posAttr.needsUpdate = true;
    } else {
      this.rainPoints.visible = false;
    }
  }

  private getWaveScale(z: number): number {
    return THREE.MathUtils.clamp((z + 34) / 56, 0.26, 1.0);
  }

  // Matches the 4 GPU Gerstner swells so ships and wakes sit flush on wave crests
  private getWaveHeight(x: number, z: number, t: number): number {
    const s = this.getWaveScale(z);
    const chop = 1 + this.rainBlend * 0.3;
    const h1 = Math.sin((x * 0.821 + z * 0.571) * 0.115 + t * 1.55) * 0.36;
    const h2 = Math.sin((x * -0.552 + z * 0.834) * 0.165 + t * 1.95) * 0.24;
    const h3 = Math.sin((x * 0.319 + z * -0.948) * 0.255 + t * 2.35) * 0.13;
    const h4 = Math.sin((x * -0.882 + z * -0.471) * 0.39 + t * 2.9) * 0.065;
    return (h1 + h2 + h3 + h4) * s * chop;
  }

  private updateOcean(t: number): void {
    this.oceanUniforms.uTime.value = t;
  }

  private spawnWakePatch(
    tex: THREE.Texture,
    x: number,
    y: number,
    z: number,
    vx: number,
    vz: number,
    rotationY: number,
    startScaleX: number,
    endScaleX: number,
    startScaleZ: number,
    endScaleZ: number,
    startOpacity: number,
    life: number
  ): void {
    if (this.particles.length > 320) return;
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0xf4fbff,
      transparent: true,
      opacity: startOpacity,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const mesh = new THREE.Mesh(this.wakePlaneGeo, mat);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    mesh.scale.set(startScaleX, 1, startScaleZ);
    this.scene.add(mesh);
    this.particles.push({
      type: "wake",
      mesh,
      vx,
      vy: 0,
      vz,
      age: 0,
      life,
      startScaleX,
      endScaleX,
      startScaleZ,
      endScaleZ,
      startOpacity,
    });
  }

  private spawnSmokeOrFire(
    x: number,
    y: number,
    z: number,
    color: number,
    vx: number,
    vy: number,
    vz: number,
    size: number,
    life: number
  ): void {
    if (this.particles.length > 320) return;
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
    });
    const mesh = new THREE.Mesh(this.smokeGeo, mat);
    mesh.position.set(x, y, z);
    mesh.scale.setScalar(size);
    this.scene.add(mesh);
    this.particles.push({
      type: "box",
      mesh,
      vx,
      vy,
      vz,
      age: 0,
      life,
      startScaleX: size,
      endScaleX: size * 2.4,
      startScaleZ: size,
      endScaleZ: size * 2.4,
      startOpacity: 0.92,
    });
  }

  private updateShoreFoam(dt: number, elapsed: number): void {
    this.shoreFoamTimer += dt;
    if (this.shoreFoamTimer > 0.16) {
      this.shoreFoamTimer = 0;
      const fx = -52 + Math.random() * 94;
      const fz = -21.5 + Math.random() * 4.2;
      const fy = this.getWaveHeight(fx, fz, elapsed) + 0.08;
      this.spawnWakePatch(
        this.seafoamTex,
        fx,
        fy,
        fz,
        (Math.random() - 0.5) * 0.45,
        0.55 + Math.random() * 0.35,
        (Math.random() - 0.5) * 0.35,
        2.6 + Math.random() * 1.4,
        4.4 + Math.random() * 1.8,
        1.5 + Math.random() * 0.6,
        2.6 + Math.random() * 0.8,
        0.46,
        1.35
      );
    }
  }

  private updateShipWakeCollar(
    mesh: THREE.Group,
    speedNorm: number,
    elapsed: number,
    dt: number
  ): void {
    const collar = mesh.userData.wakeCollar as ShipWakeCollar | undefined;
    if (!collar) return;

    const scrollBase = 0.2 + speedNorm * 1.35;
    collar.bowTex.offset.x = (collar.bowTex.offset.x - dt * scrollBase) % 1;
    collar.sternTex.offset.x = (collar.sternTex.offset.x - dt * (scrollBase * 0.82)) % 1;

    const bowTarget = 0.08 + speedNorm * 0.64;
    const sternTarget = 0.06 + speedNorm * 0.68;
    collar.bowLMat.opacity = THREE.MathUtils.damp(collar.bowLMat.opacity, bowTarget, 4.5, dt);
    collar.bowRMat.opacity = THREE.MathUtils.damp(collar.bowRMat.opacity, bowTarget, 4.5, dt);
    collar.sternMat.opacity = THREE.MathUtils.damp(collar.sternMat.opacity, sternTarget, 4.5, dt);

    collar.group.position.y = 0.08 + Math.sin(elapsed * 4.1) * 0.03;
  }

  private emitShipSternWake(
    shipObj: { pos: THREE.Vector3; heading: number; wakeTimer: number },
    shipHalfWidth: number,
    shipHalfLen: number,
    dt: number,
    elapsed: number
  ): void {
    shipObj.wakeTimer += dt;
    if (shipObj.wakeTimer < 0.075) return;
    shipObj.wakeTimer = 0;

    const sinH = Math.sin(shipObj.heading);
    const cosH = Math.cos(shipObj.heading);
    const sternX = shipObj.pos.x - sinH * (shipHalfLen * 0.98);
    const sternZ = shipObj.pos.z - cosH * (shipHalfLen * 0.98);
    const rightX = cosH;
    const rightZ = -sinH;

    // 1. Central churning frothy stern wash
    const washY = this.getWaveHeight(sternX, sternZ, elapsed) + 0.09;
    this.spawnWakePatch(
      this.seafoamTex,
      sternX + (Math.random() - 0.5) * 0.5,
      washY,
      sternZ + (Math.random() - 0.5) * 0.5,
      -sinH * 1.4,
      -cosH * 1.4,
      shipObj.heading + (Math.random() - 0.5) * 0.4,
      shipHalfWidth * 1.15,
      shipHalfWidth * 2.7,
      shipHalfWidth * 1.35,
      shipHalfWidth * 3.1,
      0.58,
      1.75
    );

    // 2. Diverging Kelvin V-wake arms angled outward from stern quarters
    const kelvinAngle = 0.34;
    for (const side of [-1, 1]) {
      const px = sternX + rightX * side * (shipHalfWidth * 0.72);
      const pz = sternZ + rightZ * side * (shipHalfWidth * 0.72);
      const py = this.getWaveHeight(px, pz, elapsed) + 0.095;
      const outVx = rightX * side * 2.1 - sinH * 1.1;
      const outVz = rightZ * side * 2.1 - cosH * 1.1;
      const armRot = shipObj.heading - side * kelvinAngle + Math.PI * 0.5;
      this.spawnWakePatch(
        this.wakeStreakTex,
        px,
        py,
        pz,
        outVx,
        outVz,
        armRot,
        3.4,
        6.6,
        1.05,
        2.75,
        0.54,
        1.95
      );
    }
  }

  private updateParticles(dt: number, elapsed: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      const ratio = p.age / p.life;
      if (ratio >= 1) {
        this.scene.remove(p.mesh);
        (p.mesh.material as THREE.Material).dispose();
        this.particles.splice(i, 1);
        continue;
      }

      p.mesh.position.x += p.vx * dt;
      p.mesh.position.z += p.vz * dt;

      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      if (p.type === "wake") {
        // Keep wake/surf patches riding the live wave surface
        p.mesh.position.y =
          this.getWaveHeight(p.mesh.position.x, p.mesh.position.z, elapsed) + 0.09;
        const sx = THREE.MathUtils.lerp(p.startScaleX, p.endScaleX, ratio);
        const sz = THREE.MathUtils.lerp(p.startScaleZ, p.endScaleZ, ratio);
        p.mesh.scale.set(sx, 1, sz);
        const fade = Math.pow(1 - ratio, 1.35);
        mat.opacity = p.startOpacity * fade;
      } else {
        p.mesh.position.y += p.vy * dt;
        const s = THREE.MathUtils.lerp(p.startScaleX, p.endScaleX, ratio);
        p.mesh.scale.setScalar(s);
        p.mesh.rotation.x += dt * 2.5;
        p.mesh.rotation.y += dt * 2.1;
        mat.opacity = p.startOpacity * (1 - ratio);
      }
    }
  }

  private spawnCannonball(
    fromPos: THREE.Vector3,
    targetPos: THREE.Vector3,
    delaySec: number,
    onHitCallback?: () => void
  ): void {
    const ball = new THREE.Mesh(this.cannonballGeo, this.cannonballMat);
    ball.position.copy(fromPos);
    ball.visible = false;
    this.scene.add(ball);

    this.cannonballs.push({
      mesh: ball,
      start: fromPos,
      end: targetPos,
      delay: delaySec,
      elapsed: 0,
      duration: 0.62,
      fired: false,
      onHitCallback,
    });
  }

  private updateCannonballs(dt: number): void {
    for (let i = this.cannonballs.length - 1; i >= 0; i--) {
      const cb = this.cannonballs[i];
      cb.elapsed += dt;
      if (cb.elapsed < cb.delay) continue;

      if (!cb.fired) {
        cb.fired = true;
        cb.mesh.visible = true;
        for (let k = 0; k < 4; k++) {
          this.spawnSmokeOrFire(
            cb.start.x,
            cb.start.y,
            cb.start.z,
            k < 2 ? 0xff7b29 : 0xeeeeee,
            (Math.random() - 0.5) * 4,
            1.5 + Math.random() * 2,
            (Math.random() - 0.5) * 4,
            0.85,
            0.55
          );
        }
      }

      const t = (cb.elapsed - cb.delay) / cb.duration;
      if (t >= 1) {
        for (let k = 0; k < 8; k++) {
          this.spawnSmokeOrFire(
            cb.end.x,
            cb.end.y + 1,
            cb.end.z,
            k < 4 ? 0xff511a : 0x2b2b2b,
            (Math.random() - 0.5) * 8,
            3 + Math.random() * 6,
            (Math.random() - 0.5) * 8,
            1.1,
            0.95
          );
        }
        cb.onHitCallback?.();
        this.scene.remove(cb.mesh);
        this.cannonballs.splice(i, 1);
        continue;
      }

      cb.mesh.position.lerpVectors(cb.start, cb.end, t);
      cb.mesh.position.y += Math.sin(t * Math.PI) * 5.8;
    }
  }

  private updateSailors(dt: number): void {
    const boost = this.mode === "DOCKED" ? 1.0 : 0.45;
    for (const s of this.sailors) {
      s.root.position.z += s.dir * s.speed * boost * dt;
      if (s.root.position.z >= s.maxZ) {
        s.root.position.z = s.maxZ;
        s.dir = -1;
      } else if (s.root.position.z <= s.minZ) {
        s.root.position.z = s.minZ;
        s.dir = 1;
      }

      s.root.rotation.y = s.dir === 1 ? 0 : Math.PI;
      const carrying = s.dir === 1;
      s.crate.visible = carrying;

      s.phase += dt * 9.5 * boost;
      const stride = Math.sin(s.phase);
      const bounce = Math.abs(Math.cos(s.phase)) * 0.032;

      // Natural human leg swing & stride bounce
      s.legL.rotation.x = stride * 0.52;
      s.legR.rotation.x = -stride * 0.52;
      s.torsoGroup.position.y = 0.86 + bounce;
      s.torsoGroup.rotation.y = -stride * 0.06;
      s.torsoGroup.rotation.x = carrying ? 0.08 : 0.02;
      s.headGroup.rotation.y = stride * 0.05;

      // Style-specific arm carrying poses vs relaxed walking swing
      if (carrying) {
        if (s.carryStyle === "shoulder") {
          s.armL.rotation.x = -stride * 0.42;
          s.armR.rotation.x = -2.35;
          s.armR.rotation.z = 0.25;
        } else if (s.carryStyle === "hip") {
          s.armL.rotation.x = -stride * 0.42;
          s.armR.rotation.x = -0.95;
          s.armR.rotation.z = -0.18;
        } else {
          s.armL.rotation.x = -1.15;
          s.armR.rotation.x = -1.15;
          s.armR.rotation.z = 0;
        }
      } else {
        s.armL.rotation.x = -stride * 0.45;
        s.armR.rotation.x = stride * 0.45;
        s.armR.rotation.z = 0;
      }
    }
  }

  private updateSeagulls(dt: number): void {
    const anchorX = this.mode === "DOCKED" ? -8 : this.flagship.pos.x * 0.6;
    const anchorZ = this.mode === "DOCKED" ? -15 : this.flagship.pos.z * 0.6;

    for (const sg of this.seagulls) {
      sg.angle += sg.speed * dt;
      sg.flapPhase += dt * 8.5;

      const x = anchorX + sg.centerX * 0.35 + Math.cos(sg.angle) * sg.radius;
      const z = anchorZ + sg.centerZ * 0.35 + Math.sin(sg.angle) * sg.radius;
      sg.mesh.position.set(x, sg.height + Math.sin(sg.flapPhase * 0.25) * 1.4, z);
      sg.mesh.rotation.y = -sg.angle;

      const flap = Math.sin(sg.flapPhase) * 0.48;
      sg.wingL.rotation.z = flap;
      sg.wingR.rotation.z = -flap;
    }
  }

  private updateFleetMovement(dt: number, elapsed: number): void {
    const prevX = this.flagship.pos.x;
    const prevZ = this.flagship.pos.z;
    const speedModifier = WEATHER_SPEED_MODIFIER[this.weather];

    if (this.mode === "DOCKED") {
      this.flagship.pos.lerp(DOCK_POS, Math.min(1, dt * 2.5));
      this.flagship.heading = lerpAngle(this.flagship.heading, 0, Math.min(1, dt * 2.5));
    } else if (this.mode === "AT_SEA") {
      this.voyageClock += dt * speedModifier;
      const loopSpeed = 0.14;
      const targetX = Math.sin(this.voyageClock * loopSpeed) * 95;
      const targetZ = 145 - Math.cos(this.voyageClock * loopSpeed) * 95;

      const dx = targetX - this.flagship.pos.x;
      const dz = targetZ - this.flagship.pos.z;
      const dist = Math.hypot(dx, dz);
      const cruiseSpeed = 16.5 * speedModifier;

      if (dist > 0.5) {
        const desiredHeading = Math.atan2(dx, dz);
        this.flagship.heading = lerpAngle(this.flagship.heading, desiredHeading, Math.min(1, dt * 2.4));
        this.flagship.pos.x += Math.sin(this.flagship.heading) * cruiseSpeed * dt;
        this.flagship.pos.z += Math.cos(this.flagship.heading) * cruiseSpeed * dt;
      }

      this.emitShipSternWake(this.flagship, 2.8, 8.3, dt, elapsed);
    } else if (this.mode === "RETURNING") {
      const dx = DOCK_POS.x - this.flagship.pos.x;
      const dz = DOCK_POS.z - this.flagship.pos.z;
      const dist = Math.hypot(dx, dz);

      if (dist < 2.2) {
        this.mode = "DOCKED";
        this.callbacks.onReturnToHarborComplete();
      } else {
        const desiredHeading = Math.atan2(dx, dz);
        this.flagship.heading = lerpAngle(this.flagship.heading, desiredHeading, Math.min(1, dt * 3.0));
        const retSpeed = Math.min(24.0, Math.max(8.0, dist * 0.85)) * speedModifier;
        this.flagship.pos.x += Math.sin(this.flagship.heading) * retSpeed * dt;
        this.flagship.pos.z += Math.cos(this.flagship.heading) * retSpeed * dt;
        this.emitShipSternWake(this.flagship, 2.8, 8.3, dt, elapsed);
      }
    }

    const moveDx = this.flagship.pos.x - prevX;
    const moveDz = this.flagship.pos.z - prevZ;
    if (Math.abs(moveDx) > 0.0001 || Math.abs(moveDz) > 0.0001) {
      this.controls.target.x += moveDx;
      this.controls.target.z += moveDz;
      this.camera.position.x += moveDx;
      this.camera.position.z += moveDz;
    }

    if (this.resettingCamera) {
      if (this.mode === "DOCKED") {
        _camGoalTarget.set(-4, 4, -8);
        _camGoalPos.set(42, 34, 52);
      } else {
        _camGoalTarget.set(this.flagship.pos.x, 4, this.flagship.pos.z);
        _camGoalPos.set(this.flagship.pos.x + 38, 30, this.flagship.pos.z + 46);
      }
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, _camGoalTarget.x, 5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, _camGoalTarget.y, 5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, _camGoalTarget.z, 5, dt);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoalPos.x, 5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoalPos.y, 5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoalPos.z, 5, dt);
      if (this.camera.position.distanceTo(_camGoalPos) < 0.25) {
        this.resettingCamera = false;
      }
    }

    const fWaveY = this.getWaveHeight(this.flagship.pos.x, this.flagship.pos.z, elapsed);
    const fBowY = this.getWaveHeight(
      this.flagship.pos.x + Math.sin(this.flagship.heading) * 5.5,
      this.flagship.pos.z + Math.cos(this.flagship.heading) * 5.5,
      elapsed
    );
    const fSternY = this.getWaveHeight(
      this.flagship.pos.x - Math.sin(this.flagship.heading) * 5.5,
      this.flagship.pos.z - Math.cos(this.flagship.heading) * 5.5,
      elapsed
    );
    const fRightX = Math.cos(this.flagship.heading);
    const fRightZ = -Math.sin(this.flagship.heading);
    const fPortY = this.getWaveHeight(
      this.flagship.pos.x - fRightX * 2.4,
      this.flagship.pos.z - fRightZ * 2.4,
      elapsed
    );
    const fStbdY = this.getWaveHeight(
      this.flagship.pos.x + fRightX * 2.4,
      this.flagship.pos.z + fRightZ * 2.4,
      elapsed
    );

    this.flagship.mesh.position.set(this.flagship.pos.x, fWaveY, this.flagship.pos.z);
    this.flagship.mesh.rotation.y = this.flagship.heading;
    this.flagship.mesh.rotation.x = THREE.MathUtils.clamp((fSternY - fBowY) * 0.085, -0.1, 0.1);
    this.flagship.mesh.rotation.z = THREE.MathUtils.clamp((fPortY - fStbdY) * 0.12, -0.11, 0.11);

    const flagshipMoving = this.mode === "AT_SEA" || this.mode === "RETURNING" ? 1 : 0;
    this.updateShipWakeCollar(this.flagship.mesh, flagshipMoving * speedModifier, elapsed, dt);

    const sinH = Math.sin(this.flagship.heading);
    const cosH = Math.cos(this.flagship.heading);
    const rightX = cosH;
    const rightZ = -sinH;

    for (let i = 0; i < this.escorts.length; i++) {
      const esc = this.escorts[i];
      let targetX: number;
      let targetZ: number;
      let targetHeading: number;

      if (this.mode === "DOCKED") {
        const slot = DOCK_ESCORT_SLOTS[i];
        targetX = slot.x;
        targetZ = slot.z;
        targetHeading = 0;
      } else {
        const offset = V_FORMATION_OFFSETS[i];
        targetX = this.flagship.pos.x - sinH * offset.back + rightX * offset.lateral;
        targetZ = this.flagship.pos.z - cosH * offset.back + rightZ * offset.lateral;
        targetHeading = this.flagship.heading;
      }

      const followSmooth = this.mode === "DOCKED" ? 2.2 : 2.6 * speedModifier;
      esc.pos.x = THREE.MathUtils.lerp(esc.pos.x, targetX, Math.min(1, dt * followSmooth));
      esc.pos.z = THREE.MathUtils.lerp(esc.pos.z, targetZ, Math.min(1, dt * followSmooth));
      esc.heading = lerpAngle(esc.heading, targetHeading, Math.min(1, dt * 3.0));

      const eSin = Math.sin(esc.heading);
      const eCos = Math.cos(esc.heading);
      const eWaveY = this.getWaveHeight(esc.pos.x, esc.pos.z, elapsed);
      const eBowY = this.getWaveHeight(esc.pos.x + eSin * 4.2, esc.pos.z + eCos * 4.2, elapsed);
      const eSternY = this.getWaveHeight(esc.pos.x - eSin * 4.2, esc.pos.z - eCos * 4.2, elapsed);
      const ePortY = this.getWaveHeight(esc.pos.x - eCos * 1.8, esc.pos.z + eSin * 1.8, elapsed);
      const eStbdY = this.getWaveHeight(esc.pos.x + eCos * 1.8, esc.pos.z - eSin * 1.8, elapsed);

      esc.mesh.position.set(esc.pos.x, eWaveY, esc.pos.z);
      esc.mesh.rotation.y = esc.heading;
      esc.mesh.rotation.x = THREE.MathUtils.clamp((eSternY - eBowY) * 0.095, -0.11, 0.11);
      esc.mesh.rotation.z = THREE.MathUtils.clamp((ePortY - eStbdY) * 0.13, -0.12, 0.12);

      this.updateShipWakeCollar(esc.mesh, flagshipMoving * speedModifier, elapsed, dt);

      if (this.mode === "AT_SEA" || this.mode === "RETURNING") {
        this.emitShipSternWake(esc, 2.0, 6.2, dt, elapsed);
      }
    }

    if (this.activePirate) {
      if (this.activePirate.sinking) {
        this.activePirate.sinkProgress += dt * 0.65;
        this.activePirate.mesh.position.y -= dt * 3.8;
        this.activePirate.mesh.rotation.z += dt * 0.42;
        this.activePirate.mesh.rotation.x += dt * 0.28;
        this.updateShipWakeCollar(this.activePirate.mesh, 0, elapsed, dt);
        if (this.activePirate.sinkProgress >= 1.5) {
          this.clearActivePirate();
        }
      } else {
        const pWave = this.getWaveHeight(this.activePirate.pos.x, this.activePirate.pos.z, elapsed);
        this.activePirate.mesh.position.set(this.activePirate.pos.x, pWave, this.activePirate.pos.z);
        this.activePirate.mesh.rotation.z = Math.cos(elapsed * 1.7) * 0.06;
        this.updateShipWakeCollar(this.activePirate.mesh, 0.35, elapsed, dt);
      }
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== "function") {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.elapsedTime;

    this.updateDayNightAndWeather(dt);
    this.updateOcean(elapsed);
    this.updateShoreFoam(dt, elapsed);

    this.lighthouseBeamPivot.rotation.y += dt * 0.85;

    for (const c of this.clouds) {
      c.position.x += dt * 1.4;
      if (c.position.x > 190) c.position.x = -190;
    }

    this.updateSailors(dt);
    this.updateSeagulls(dt);
    this.updateFleetMovement(dt, elapsed);
    this.updateParticles(dt, elapsed);
    this.updateCannonballs(dt);

    if (this.mode === "AT_SEA") {
      this.eventCooldown -= dt;
      this.uiSecAccum += dt;
      if (this.uiSecAccum >= 0.45) {
        this.uiSecAccum = 0;
        this.callbacks.onCooldownUpdate(Math.max(0, Math.ceil(this.eventCooldown)));
      }
      if (this.eventCooldown <= 0) {
        this.mode = "EVENT_PAUSED";
        this.callbacks.onSeaEventDue();
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private disposeObjectTree(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    if (this.broadsideTimeoutId !== null) {
      window.clearTimeout(this.broadsideTimeoutId);
    }

    window.removeEventListener("resize", this.handleResize);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.handleContextLost);
    this.renderer.domElement.removeEventListener("webglcontextrestored", this.handleContextRestored);

    this.controls.dispose();
    this.waterNormalTex.dispose();
    this.seafoamTex.dispose();
    this.wakeStreakTex.dispose();
    this.wakePlaneGeo.dispose();
    this.smokeGeo.dispose();
    this.cannonballGeo.dispose();
    this.cannonballMat.dispose();
    this.rainGeo.dispose();
    this.rainMat.dispose();
    this.disposeObjectTree(this.scene);

    for (const shipMesh of [this.flagship.mesh, ...this.escorts.map((e) => e.mesh)]) {
      const collar = shipMesh.userData.wakeCollar as ShipWakeCollar | undefined;
      collar?.bowTex.dispose();
      collar?.sternTex.dispose();
    }

    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
