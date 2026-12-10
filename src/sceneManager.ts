import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CAMERA_PRESETS,
  COMMS_CONFIG,
  GAS_THRESHOLDS_DEMO,
  MINE_DRIFTS,
  MINE_NODES,
  NODE_MAP,
  ROLE_CONFIG,
  getDriftSlopeDeg,
  mineToWorld,
  type CameraPresetDef,
} from './mineConfig';
import type { ParsedScanGeometry } from './dxfPlyParser';
import { SimulationEngine } from './simulationEngine';

export type ColorMode = 'sufficiency' | 'flow';

export interface LayerVisibility {
  drifts: boolean;
  air: boolean;
  gas: boolean;
  agents: boolean;
  comms: boolean;
  sensors: boolean;
  fans: boolean;
  lidar: boolean;
}

export interface LidarSubLayers {
  pointCloud: boolean;
  profiles: boolean;
  benchmarks: boolean;
}

export interface LidarProfileMarker {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
}

export interface CursorCoordInfo {
  x: number;
  y: number;
  z: number;
  slopeDeg: number;
  zone: string;
  driftId: string;
}

export type SelectedEntity =
  | { kind: 'worker'; id: string }
  | { kind: 'vehicle'; id: string }
  | { kind: 'comms'; id: string }
  | null;

interface ArrowSpec {
  driftId: string;
  phase: number;
  isDuctReturn: boolean;
}

interface PacketSpec {
  from: THREE.Vector3;
  to: THREE.Vector3;
  phase: number;
  speed: number;
  isDownlink: boolean;
  sourceNodeId: string;
  targetNodeId: string;
}

interface WorkerMeshRig {
  id: string;
  group: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  floorRing: THREE.Mesh;
  floorRingMat: THREE.MeshBasicMaterial;
  vestMat: THREE.MeshStandardMaterial;
  roleColorHex: string;
}

interface VehicleMeshRig {
  id: string;
  group: THREE.Group;
  beaconGroup: THREE.Group;
  floorRing: THREE.Mesh;
  floorRingMat: THREE.MeshBasicMaterial;
}

interface VmpMeshRig {
  id: string;
  driftId: string;
  rotor: THREE.Group;
  statusMat: THREE.MeshStandardMaterial;
  ductMat: THREE.MeshStandardMaterial;
}

interface RegulatorMeshRig {
  id: 'X1' | 'X2';
  shutter: THREE.Mesh;
  indicatorMat: THREE.MeshStandardMaterial;
}

interface CommsMeshRig {
  id: string;
  iconMat: THREE.MeshStandardMaterial;
  ringMat: THREE.MeshBasicMaterial | null;
  group: THREE.Group;
}

// Переиспользуемые математические объекты (0 аллокаций в цикле рендера)
const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vPos = new THREE.Vector3();
const _vDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3(1, 1, 1);
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _color2 = new THREE.Color();

// Цвета инженерных шкал
const COL_BLUE = new THREE.Color(0x2563eb);
const COL_CYAN = new THREE.Color(0x06b6d4);
const COL_GREEN = new THREE.Color(0x10b981);
const COL_YELLOW = new THREE.Color(0xfacc15);
const COL_ORANGE = new THREE.Color(0xf97316);
const COL_RED = new THREE.Color(0xef4444);
const COL_GRAY = new THREE.Color(0x64748b);

function colorForSufficiency(s: number, target: THREE.Color): THREE.Color {
  // синий: достаточно (>=1.0), голубой/зелёный: норма (0.65..1.0), жёлтый/красный: дефицит (<0.65)
  if (s >= 1.0) {
    const t = Math.min(1, (s - 1.0) / 0.35);
    return target.copy(COL_CYAN).lerp(COL_BLUE, t);
  }
  if (s >= 0.65) {
    const t = (s - 0.65) / 0.35;
    return target.copy(COL_GREEN).lerp(COL_CYAN, t);
  }
  if (s >= 0.35) {
    const t = (s - 0.35) / 0.3;
    return target.copy(COL_YELLOW).lerp(COL_GREEN, t);
  }
  const t = Math.max(0, s / 0.35);
  return target.copy(COL_RED).lerp(COL_YELLOW, t);
}

function colorForFlowVentsim(flowM3s: number, target: THREE.Color): THREE.Color {
  // Палитра Ventsim: синий малый -> зелёный -> жёлтый -> оранжевый -> красный (ствол S2 и ГВУ красные)
  const norm = Math.max(0, Math.min(1, flowM3s / 88));
  if (norm < 0.25) {
    return target.copy(COL_BLUE).lerp(COL_GREEN, norm / 0.25);
  }
  if (norm < 0.55) {
    return target.copy(COL_GREEN).lerp(COL_YELLOW, (norm - 0.25) / 0.3);
  }
  if (norm < 0.8) {
    return target.copy(COL_YELLOW).lerp(COL_ORANGE, (norm - 0.55) / 0.25);
  }
  return target.copy(COL_ORANGE).lerp(COL_RED, (norm - 0.8) / 0.2);
}

function colorForCo2(co2Pct: number, target: THREE.Color): THREE.Color {
  const w = GAS_THRESHOLDS_DEMO.co2WarnPct;
  const a = GAS_THRESHOLDS_DEMO.co2AlarmPct;
  if (co2Pct <= 0.15) return target.copy(COL_GREEN);
  if (co2Pct <= w) return target.copy(COL_GREEN).lerp(COL_YELLOW, (co2Pct - 0.15) / (w - 0.15));
  if (co2Pct <= a) return target.copy(COL_YELLOW).lerp(COL_ORANGE, (co2Pct - w) / (a - w));
  return target.copy(COL_ORANGE).lerp(COL_RED, Math.min(1, (co2Pct - a) / 0.5));
}

export class MineSceneManager {
  public readonly engine: SimulationEngine;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly renderer: THREE.WebGLRenderer;
  public readonly controls: OrbitControls;

  private container: HTMLElement;
  private resizeObserver: ResizeObserver;
  private isSoftwareGl: boolean;
  private frameId = 0;
  private disposed = false;
  private lastTime = performance.now();
  private contextLost = false;

  // Группы слоёв
  private driftsGroup = new THREE.Group();
  private airGroup = new THREE.Group();
  private gasGroup = new THREE.Group();
  private agentsGroup = new THREE.Group();
  private commsGroup = new THREE.Group();
  private fansGroup = new THREE.Group();
  private evacGroup = new THREE.Group();
  private lidarGroup = new THREE.Group();
  private lidarPointCloud: THREE.Points | null = null;
  private lidarProfilesGroup = new THREE.Group();
  private lidarBenchmarksGroup = new THREE.Group();
  private customScanGroup = new THREE.Group();
  private hasCustomScan = false;

  public readonly lidarProfiles: LidarProfileMarker[] = [];

  // Состояние визуализации
  private colorMode: ColorMode = 'sufficiency';
  private layers: LayerVisibility = {
    drifts: true,
    air: true,
    gas: false,
    agents: true,
    comms: true,
    sensors: true,
    fans: true,
    lidar: false,
  };
  private lidarSubLayers: LidarSubLayers = {
    pointCloud: true,
    profiles: true,
    benchmarks: true,
  };
  private commsPacketsVisible = true;
  private autoRotate = false;

  // Переходы камеры
  private camTransitionActive = false;
  private camTargetPos = new THREE.Vector3();
  private camTargetLook = new THREE.Vector3();

  // Динамические меши
  private driftMaterials = new Map<string, THREE.MeshStandardMaterial>();
  private driftPickMeshes: THREE.Mesh[] = [];
  private gvvRotor: THREE.Group | null = null;
  private gvvCasingMat: THREE.MeshStandardMaterial | null = null;
  private vmpRigs: VmpMeshRig[] = [];
  private regulatorRigs: RegulatorMeshRig[] = [];

  private arrowInstanced!: THREE.InstancedMesh;
  private arrowSpecs: ArrowSpec[] = [];

  private gasSegInstanced!: THREE.InstancedMesh;
  private gasSegMeta: { driftId: string; segIndex: number; pos: THREE.Vector3; quat: THREE.Quaternion; len: number; radius: number }[] = [];
  private exhaustInstanced!: THREE.InstancedMesh;

  private workerRigs: WorkerMeshRig[] = [];
  private vehicleRigs: VehicleMeshRig[] = [];
  private commsRigs: CommsMeshRig[] = [];
  private packetInstanced!: THREE.InstancedMesh;
  private packetSpecs: PacketSpec[] = [];

  private evacMesh: THREE.Mesh | null = null;
  private lastEvacHash = '';

  // Выбор мышью / касанием и наведение координат
  private raycaster = new THREE.Raycaster();
  private hoverRaycaster = new THREE.Raycaster();
  private pointerDownPos = new THREE.Vector2();
  private ndc = new THREE.Vector2();
  private clickableProxies: THREE.Object3D[] = [];
  private onSelectEntity: (entity: SelectedEntity) => void;
  private onCursorCoordChange: ((info: CursorCoordInfo) => void) | null = null;
  private lastHoverRaycastMs = 0;
  private onFrameProject: (() => void) | null = null;
  private onSnapshotTick: (() => void) | null = null;
  private snapshotAcc = 0;

  constructor(
    container: HTMLElement,
    engine: SimulationEngine,
    onSelectEntity: (entity: SelectedEntity) => void,
    onSnapshotTick: () => void,
    onCursorCoordChange?: (info: CursorCoordInfo) => void
  ) {
    this.container = container;
    this.engine = engine;
    this.onSelectEntity = onSelectEntity;
    this.onSnapshotTick = onSnapshotTick;
    this.onCursorCoordChange = onCursorCoordChange ?? null;

    // Определение программного WebGL (SwiftShader / llvmpipe)
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    // Сцена и туман
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x090d14);
    this.scene.fog = new THREE.FogExp2(0x090d14, 0.00052);

    // Камера
    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(46, width / height, 1, 2600);
    const initPreset = CAMERA_PRESETS[0];
    const [ix, iy, iz] = mineToWorld(...initPreset.position);
    const [tx, ty, tz] = mineToWorld(...initPreset.target);
    this.camera.position.set(ix, iy, iz);

    // Рендерер
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Процедурная студийная среда отражений (RoomEnvironment)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // Трёхточечное студийное освещение (тёплый key + холодный fill + контровой rim)
    const hemi = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.72);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.35);
    keyLight.position.set(220, 420, 260);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 50;
      keyLight.shadow.camera.far = 1200;
      keyLight.shadow.camera.left = -450;
      keyLight.shadow.camera.right = 450;
      keyLight.shadow.camera.top = 450;
      keyLight.shadow.camera.bottom = -450;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(600, 180, -400);
    this.scene.add(rimLight);

    // OrbitControls (мышь + тач)
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(tx, ty, tz);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.06;
    this.controls.minDistance = 28;
    this.controls.maxDistance = 1250;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.autoRotate = false;
    this.controls.autoRotateSpeed = 0.65;
    this.controls.addEventListener('start', () => {
      this.camTransitionActive = false;
    });

    // Raycaster на выделенный слой 1
    this.raycaster.layers.set(1);

    // Сборка всех 3D-слоёв
    this.lidarGroup.add(this.lidarProfilesGroup, this.lidarBenchmarksGroup, this.customScanGroup);
    this.scene.add(
      this.driftsGroup,
      this.airGroup,
      this.gasGroup,
      this.agentsGroup,
      this.commsGroup,
      this.fansGroup,
      this.evacGroup,
      this.lidarGroup
    );

    this.buildEnvironmentGridAndSurface();
    this.buildDriftsAndNodes();
    this.buildSurfaceHeadframeS1();
    this.buildSurfaceGvvS2();
    this.buildFansAndRegulators();
    this.buildAirflowArrows();
    this.buildGasLayer();
    this.buildWorkersAndVehicles();
    this.buildCommsNetwork();
    this.buildLidarLayer();

    this.applyLayerVisibility();
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // События окна, изменения контейнера и канваса
    window.addEventListener('resize', this.handleResize);
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);

    this.tick();
  }

  public setFrameProjectCallback(cb: (() => void) | null): void {
    this.onFrameProject = cb;
  }

  public setLayers(next: LayerVisibility): void {
    this.layers = { ...next };
    this.applyLayerVisibility();
  }

  public setLidarSubLayers(next: LidarSubLayers): void {
    this.lidarSubLayers = { ...next };
    this.applyLayerVisibility();
  }

  public setCommsPacketsVisible(visible: boolean): void {
    this.commsPacketsVisible = visible;
    if (this.packetInstanced) {
      this.packetInstanced.visible = visible;
    }
  }

  public setCustomScan(parsed: ParsedScanGeometry | null): void {
    // Очистка предыдущих пользовательских буферов
    while (this.customScanGroup.children.length > 0) {
      const child = this.customScanGroup.children[0];
      this.customScanGroup.remove(child);
      if (child instanceof THREE.Points || child instanceof THREE.LineSegments) {
        child.geometry.dispose();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => m.dispose());
      }
    }

    if (!parsed) {
      this.hasCustomScan = false;
      this.applyLayerVisibility();
      return;
    }

    if (parsed.pointPositions && parsed.pointPositions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(parsed.pointPositions, 3));
      if (parsed.pointColors) {
        geo.setAttribute('color', new THREE.BufferAttribute(parsed.pointColors, 3));
      }
      const mat = new THREE.PointsMaterial({
        size: 2.1,
        vertexColors: Boolean(parsed.pointColors),
        color: parsed.pointColors ? 0xffffff : 0x38bdf8,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      });
      const pts = new THREE.Points(geo, mat);
      pts.renderOrder = 5;
      this.customScanGroup.add(pts);
    }

    if (parsed.linePositions && parsed.linePositions.length > 0) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(parsed.linePositions, 3));
      const mat = new THREE.LineBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.9,
      });
      const segs = new THREE.LineSegments(geo, mat);
      segs.renderOrder = 5;
      this.customScanGroup.add(segs);
    }

    this.hasCustomScan = true;
    this.applyLayerVisibility();
    // Подлетаем к загруженному облаку для наглядности
    this.flyToMinePoint(350, -14, 55, 290);
  }

  public setColorMode(mode: ColorMode): void {
    this.colorMode = mode;
  }

  public setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled && !this.isSoftwareGl;
  }

  public flyToPreset(preset: CameraPresetDef): void {
    const [px, py, pz] = mineToWorld(...preset.position);
    const [tx, ty, tz] = mineToWorld(...preset.target);
    this.camTargetPos.set(px, py, pz);
    this.camTargetLook.set(tx, ty, tz);
    this.camTransitionActive = true;
  }

  public flyToMinePoint(x: number, y: number, z: number, dist = 110): void {
    const [wx, wy, wz] = mineToWorld(x, y, z);
    this.camTargetLook.set(wx, wy + 2, wz);
    this.camTargetPos.set(wx - dist * 0.55, wy + dist * 0.62, wz + dist * 0.72);
    this.camTransitionActive = true;
  }

  public projectMinePoint(
    x: number,
    y: number,
    z: number,
    out: { x: number; y: number; visible: boolean }
  ): void {
    const [wx, wy, wz] = mineToWorld(x, y, z);
    _vPos.set(wx, wy, wz);
    _vPos.project(this.camera);
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (_vPos.z < -1 || _vPos.z > 1 || _vPos.x < -1.05 || _vPos.x > 1.05 || _vPos.y < -1.05 || _vPos.y > 1.05) {
      out.visible = false;
      return;
    }
    out.x = (_vPos.x * 0.5 + 0.5) * w;
    out.y = (-_vPos.y * 0.5 + 0.5) * h;
    out.visible = true;
  }

  private applyLayerVisibility(): void {
    this.driftsGroup.visible = this.layers.drifts;
    this.airGroup.visible = this.layers.air;
    this.gasGroup.visible = this.layers.gas;
    this.agentsGroup.visible = this.layers.agents;
    this.commsGroup.visible = this.layers.comms;
    this.fansGroup.visible = this.layers.fans;
    this.lidarGroup.visible = this.layers.lidar;
    if (this.lidarPointCloud) {
      this.lidarPointCloud.visible = this.lidarSubLayers.pointCloud && !this.hasCustomScan;
    }
    this.customScanGroup.visible = this.lidarSubLayers.pointCloud && this.hasCustomScan;
    this.lidarProfilesGroup.visible = this.lidarSubLayers.profiles;
    this.lidarBenchmarksGroup.visible = this.lidarSubLayers.benchmarks;
    if (this.packetInstanced) {
      this.packetInstanced.visible = this.commsPacketsVisible;
    }
  }

  // ============================================================================
  // 1. СЕТКА ГОРИЗОНТА (БАЗОВАЯ ОТМЕТКА y = -36 м) И ПОВЕРХНОСТЬ (y = 150 м)
  // ============================================================================
  private buildEnvironmentGridAndSurface(): void {
    // Базовая сетка ниже самой глубокой выработки (H3 = -30 м), чтобы уклоны читались в 3D без клиппинга
    const grid = new THREE.GridHelper(1100, 44, 0x1e3a5f, 0x132033);
    grid.position.set(350, -36.0, -60);
    const gridMats = Array.isArray(grid.material) ? grid.material : [grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.55;
      m.depthWrite = false;
    });
    this.scene.add(grid);

    // Тёмная подложка горизонта для глубины и контраста
    const floorPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1150, 720),
      new THREE.MeshStandardMaterial({
        color: 0x0b121e,
        roughness: 0.95,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: 1,
        polygonOffsetUnits: 1,
      })
    );
    floorPlane.rotation.x = -Math.PI / 2;
    floorPlane.position.set(350, -36.2, -60);
    floorPlane.receiveShadow = true;
    this.scene.add(floorPlane);

    // Условная полупрозрачная плоскость дневной поверхности (y = 150 м)
    const surfGroup = new THREE.Group();
    const surfPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(920, 420),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.85,
        metalness: 0.1,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    surfPlane.rotation.x = -Math.PI / 2;
    surfPlane.position.set(350, 150, -50);
    surfGroup.add(surfPlane);

    const surfGrid = new THREE.GridHelper(920, 23, 0x334155, 0x1e293b);
    surfGrid.position.set(350, 150.1, -50);
    surfGrid.scale.set(1, 1, 0.46);
    const sMats = Array.isArray(surfGrid.material) ? surfGrid.material : [surfGrid.material];
    sMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.25;
      m.depthWrite = false;
    });
    surfGroup.add(surfGrid);
    this.scene.add(surfGroup);
  }

  // ============================================================================
  // 2. ВЫРАБОТКИ (ПОЛУПРОЗРАЧНЫЕ ТРУБЫ) И УЗЛЫ (СФЕРЫ)
  // ============================================================================
  private buildDriftsAndNodes(): void {
    const railMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.6,
      metalness: 0.7,
    });

    for (const def of MINE_DRIFTS) {
      const a = NODE_MAP[def.from];
      const b = NODE_MAP[def.to];
      const [ax, ay, az] = mineToWorld(a.x, a.y, a.z);
      const [bx, by, bz] = mineToWorld(b.x, b.y, b.z);
      _vA.set(ax, ay, az);
      _vB.set(bx, by, bz);
      _vDir.subVectors(_vB, _vA);
      const len = _vDir.length();
      _vPos.addVectors(_vA, _vB).multiplyScalar(0.5);
      _quat.setFromUnitVectors(_up, _vDir.clone().normalize());

      // Полупрозрачная оболочка выработки
      const tubeGeo = new THREE.CylinderGeometry(def.radius, def.radius, len, 14, 1, true);
      const tubeMat = new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        emissive: 0x0284c7,
        emissiveIntensity: 0.14,
        roughness: 0.4,
        metalness: 0.25,
        transparent: true,
        opacity: def.category === 'shaft' ? 0.36 : 0.3,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      tubeMesh.position.copy(_vPos);
      tubeMesh.quaternion.copy(_quat);
      tubeMesh.renderOrder = 2;
      tubeMesh.userData = { driftId: def.id, zoneName: def.zoneName };
      this.driftsGroup.add(tubeMesh);
      this.driftMaterials.set(def.id, tubeMat);
      this.driftPickMeshes.push(tubeMesh);

      // Продольный настил/полотно вдоль наклонной 3D-оси выработки
      if (def.category !== 'shaft') {
        const floorStrip = new THREE.Mesh(
          new THREE.BoxGeometry(def.radius * 1.15, 0.25, len),
          railMat
        );
        const yOff = -def.radius * 0.72;
        floorStrip.position.set(_vPos.x, _vPos.y + yOff, _vPos.z);
        floorStrip.lookAt(_vB.x, _vB.y + yOff, _vB.z);
        floorStrip.receiveShadow = true;
        this.driftsGroup.add(floorStrip);
      } else {
        // Кольца армировки ствола через каждые 25 м от низа ствола до поверхности
        const ringGeo = new THREE.TorusGeometry(def.radius + 0.18, 0.22, 6, 18);
        const minH = Math.min(ay, by) + 12;
        for (let h = minH; h < 145; h += 25) {
          const ring = new THREE.Mesh(ringGeo, railMat);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(ax, h, az);
          this.driftsGroup.add(ring);
        }
      }
    }

    // Узлы горизонта как сферы + тонкие вертикальные отвесы к базовой сетке для чтения 3D-уклона
    const nodeGeo = new THREE.SphereGeometry(2.75, 16, 12);
    const faceGeo = new THREE.SphereGeometry(2.35, 14, 10);
    const dropPositions: number[] = [];
    for (const n of MINE_NODES) {
      if (n.kind === 'surface') continue;
      const [wx, wy, wz] = mineToWorld(n.x, n.y, n.z);
      const isChamber = n.kind === 'chamber';
      const isRefuge = n.id === 'REFUGE_END';
      const isShaft = n.kind === 'shaft';
      const col = isRefuge ? 0x10b981 : isChamber ? 0x38bdf8 : isShaft ? 0x94a3b8 : 0x334155;
      const mat = new THREE.MeshStandardMaterial({
        color: col,
        emissive: isRefuge ? 0x059669 : 0x0f172a,
        emissiveIntensity: isRefuge ? 0.45 : 0.15,
        roughness: 0.42,
        metalness: 0.55,
      });
      const mesh = new THREE.Mesh(n.kind === 'face' ? faceGeo : nodeGeo, mat);
      mesh.position.set(wx, wy, wz);
      if (isShaft) mesh.scale.setScalar(1.45);
      this.driftsGroup.add(mesh);

      if (n.kind === 'junction' || n.kind === 'face' || n.kind === 'shaft') {
        dropPositions.push(wx, wy - 2.4, wz, wx, -35.8, wz);
      }
    }
    if (dropPositions.length > 0) {
      const dropGeo = new THREE.BufferGeometry();
      dropGeo.setAttribute('position', new THREE.Float32BufferAttribute(dropPositions, 3));
      const dropMat = new THREE.LineBasicMaterial({
        color: 0x334155,
        transparent: true,
        opacity: 0.35,
      });
      this.driftsGroup.add(new THREE.LineSegments(dropGeo, dropMat));
    }
  }

  // ============================================================================
  // 3. ПОВЕРХНОСТЬ: КОПЁР S1 + ЗДАНИЕ ДИСПЕТЧЕРСКОЙ (КОМПОЗИТНАЯ МОДЕЛЬ)
  // ============================================================================
  private buildSurfaceHeadframeS1(): void {
    const [sx, sy, sz] = mineToWorld(0, 150, 0);
    const headframe = new THREE.Group();
    headframe.position.set(sx, sy, sz);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.78 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.65 });
    const accentMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.35 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.88, metalness: 0.08 });
    const glowWinMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.85,
      roughness: 0.2,
      metalness: 0.1,
    });

    // Бетонный фундамент устья ствола S1
    const base = new THREE.Mesh(new THREE.BoxGeometry(16, 3, 16), concreteMat);
    base.position.set(0, 1.5, 0);
    headframe.add(base);

    // 4 опоры башенного копра
    const legGeo = new THREE.CylinderGeometry(0.55, 0.8, 30, 8);
    const legOffsets = [
      [-4.2, -4.2],
      [4.2, -4.2],
      [-4.2, 4.2],
      [4.2, 4.2],
    ];
    for (const [lx, lz] of legOffsets) {
      const leg = new THREE.Mesh(legGeo, steelMat);
      leg.position.set(lx * 0.78, 16, lz * 0.78);
      leg.rotation.z = lx > 0 ? 0.11 : -0.11;
      leg.rotation.x = lz > 0 ? -0.11 : 0.11;
      headframe.add(leg);
    }

    // Укосина копра
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 34, 8), darkSteel);
    strut.position.set(-11, 15, 0);
    strut.rotation.z = -0.58;
    headframe.add(strut);

    // Площадка шкивов и два канатных шкива
    const platform = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.4, 9.5), darkSteel);
    platform.position.set(0, 30.5, 0);
    headframe.add(platform);

    const sheaveGeo = new THREE.TorusGeometry(3.2, 0.45, 8, 20);
    const s1 = new THREE.Mesh(sheaveGeo, accentMat);
    s1.position.set(0, 34.5, -1.6);
    headframe.add(s1);
    const s2 = new THREE.Mesh(sheaveGeo, accentMat);
    s2.position.set(0, 34.5, 1.6);
    headframe.add(s2);

    // Здание диспетчерской и серверной у ствола S1
    const building = new THREE.Mesh(new THREE.BoxGeometry(24, 9, 14), concreteMat);
    building.position.set(-18, 4.5, -16);
    headframe.add(building);

    const roof = new THREE.Mesh(new THREE.BoxGeometry(25, 1.2, 15), darkSteel);
    roof.position.set(-18, 9.4, -16);
    headframe.add(roof);

    const winStrip = new THREE.Mesh(new THREE.BoxGeometry(19, 2.2, 0.4), glowWinMat);
    winStrip.position.set(-18, 6.2, -8.9);
    headframe.add(winStrip);

    // Мачта радиосвязи
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.35, 14, 6), steelMat);
    mast.position.set(-25, 16.5, -18);
    headframe.add(mast);

    this.driftsGroup.add(headframe);
  }

  // ============================================================================
  // 4. ПОВЕРХНОСТЬ: ГВУ НА УСТЬЕ СТВОЛА S2 (С ВРАЩАЮЩИМСЯ ВЕНТИЛЯТОРОМ)
  // ============================================================================
  private buildSurfaceGvvS2(): void {
    const [sx, sy, sz] = mineToWorld(700, 150, 60);
    const gvv = new THREE.Group();
    gvv.position.set(sx, sy, sz);

    const casingMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.25,
      roughness: 0.38,
      metalness: 0.65,
    });
    this.gvvCasingMat = casingMat;

    const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.78 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3, metalness: 0.85 });

    // Бетонное основание и колено отвода воздуха от ствола S2
    const pad = new THREE.Mesh(new THREE.BoxGeometry(26, 2.6, 18), metalMat);
    pad.position.set(6, 1.3, 0);
    gvv.add(pad);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 8, 16), casingMat);
    collar.position.set(0, 5.5, 0);
    gvv.add(collar);

    // Горизонтальный корпус вентилятора ГВУ
    const fanDrum = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 12, 20, 1, true), casingMat);
    fanDrum.rotation.z = Math.PI / 2;
    fanDrum.position.set(10, 7.2, 0);
    fanDrum.material.side = THREE.DoubleSide;
    gvv.add(fanDrum);

    // Диффузор выхлопа
    const diffuser = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 4.6, 10, 18, 1, true), casingMat);
    diffuser.rotation.z = Math.PI / 2;
    diffuser.position.set(20.5, 7.2, 0);
    gvv.add(diffuser);

    // Электроприводной блок
    const motorHouse = new THREE.Mesh(new THREE.BoxGeometry(8, 6.5, 8), metalMat);
    motorHouse.position.set(-9, 5, 0);
    gvv.add(motorHouse);

    // Вращающееся рабочее колесо ГВУ (8 лопастей)
    const rotor = new THREE.Group();
    rotor.position.set(13.5, 7.2, 0);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.2, 12), metalMat);
    hub.rotation.z = Math.PI / 2;
    rotor.add(hub);

    const bladeGeo = new THREE.BoxGeometry(0.45, 3.8, 1.1);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.position.set(0, Math.cos(ang) * 2.2, Math.sin(ang) * 2.2);
      blade.rotation.x = ang;
      blade.rotation.y = 0.42;
      rotor.add(blade);
    }
    gvv.add(rotor);
    this.gvvRotor = rotor;

    this.fansGroup.add(gvv);
  }

  // ============================================================================
  // 5. ВМП-1…ВМП-4, ТРУБОПРОВОДЫ (DUCTING) И РЕГУЛЯТОРЫ (ШИБЕРЫ) X1/X2
  // ============================================================================
  private buildFansAndRegulators(): void {
    const casingMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.72 });
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.8 });

    // ВМП и жёлто-оранжевый трубопровод в тупиках H1–H4
    for (const def of MINE_DRIFTS) {
      if (!def.hasDucting || !def.vmpId) continue;
      const a = NODE_MAP[def.from];
      const b = NODE_MAP[def.to];
      const [ax, ay, az] = mineToWorld(a.x, a.y, a.z);
      const [bx, by, bz] = mineToWorld(b.x, b.y, b.z);
      _vA.set(ax, ay, az);
      _vB.set(bx, by, bz);
      _vDir.subVectors(_vB, _vA);
      const len = _vDir.length();
      const unitDir = _vDir.clone().normalize();

      // Жёлто-оранжевый вентиляционный трубопровод (ducting) под кровлей тупика
      const ductLen = len - 10;
      const ductMid = _vA.clone().addScaledVector(unitDir, 6 + ductLen * 0.5);
      ductMid.y += 1.25;
      const ductGeo = new THREE.CylinderGeometry(0.58, 0.58, ductLen, 10);
      const ductMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xd97706,
        emissiveIntensity: 0.25,
        roughness: 0.45,
        metalness: 0.2,
      });
      const ductMesh = new THREE.Mesh(ductGeo, ductMat);
      ductMesh.position.copy(ductMid);
      ductMesh.quaternion.setFromUnitVectors(_up, unitDir);
      this.fansGroup.add(ductMesh);

      // Корпус ВМП на устье тупика
      const vmpGroup = new THREE.Group();
      const vmpPos = _vA.clone().addScaledVector(unitDir, 7);
      vmpPos.y += 1.25;
      vmpGroup.position.copy(vmpPos);
      vmpGroup.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), unitDir);

      const shell = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 3.6, 14), casingMat);
      shell.rotation.x = Math.PI / 2;
      vmpGroup.add(shell);

      const statusMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 0.75,
        roughness: 0.3,
        metalness: 0.2,
      });
      const statusRing = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.16, 8, 16), statusMat);
      vmpGroup.add(statusRing);

      // Ротор ВМП
      const rotor = new THREE.Group();
      rotor.position.set(0, 0, -1.85);
      const bGeo = new THREE.BoxGeometry(0.18, 1.85, 0.25);
      for (let i = 0; i < 4; i++) {
        const bl = new THREE.Mesh(bGeo, bladeMat);
        bl.rotation.z = (i / 4) * Math.PI;
        rotor.add(bl);
      }
      vmpGroup.add(rotor);

      this.fansGroup.add(vmpGroup);
      this.vmpRigs.push({ id: def.vmpId, driftId: def.id, rotor, statusMat, ductMat });
    }

    // Перемычки с регуляторами (шиберами) X1 и X2
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.7 });
    const shutterMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.35, metalness: 0.55 });

    for (const def of MINE_DRIFTS) {
      if (!def.regulatorId) continue;
      const a = NODE_MAP[def.from];
      const b = NODE_MAP[def.to];
      const [ax, ay, az] = mineToWorld(a.x, a.y, a.z);
      const [bx, by, bz] = mineToWorld(b.x, b.y, b.z);
      const mid = new THREE.Vector3((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);

      const regGroup = new THREE.Group();
      regGroup.position.copy(mid);

      // Рама перемычки
      const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.0, 0.9), frameMat);
      leftPost.position.set(-2.2, 0, 0);
      regGroup.add(leftPost);
      const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.7, 5.0, 0.9), frameMat);
      rightPost.position.set(2.2, 0, 0);
      regGroup.add(rightPost);
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(5.1, 0.8, 0.9), frameMat);
      topBeam.position.set(0, 2.3, 0);
      regGroup.add(topBeam);

      // Подвижная заслонка шибера
      const shutter = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.8, 0.35), shutterMat);
      shutter.position.set(0, 0, 0);
      regGroup.add(shutter);

      const indicatorMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.7,
      });
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.3, 0.5), indicatorMat);
      lamp.position.set(0, 2.85, 0);
      regGroup.add(lamp);

      this.fansGroup.add(regGroup);
      this.regulatorRigs.push({ id: def.regulatorId, shutter, indicatorMat });
    }
  }

  // ============================================================================
  // 6. СТРЕЛКИ ВОЗДУШНЫХ ПОТОКОВ (InstancedMesh КОНУСЫ)
  // ============================================================================
  private buildAirflowArrows(): void {
    this.arrowSpecs = [];
    for (const def of MINE_DRIFTS) {
      const a = NODE_MAP[def.from];
      const b = NODE_MAP[def.to];
      const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      const count = Math.max(3, Math.min(14, Math.round(len / 22)));
      for (let i = 0; i < count; i++) {
        this.arrowSpecs.push({
          driftId: def.id,
          phase: i / count,
          isDuctReturn: false,
        });
      }
      // В тупиковых забоях добавляем встречную струю по трубопроводу к забою
      if (def.category === 'heading') {
        for (let i = 0; i < 4; i++) {
          this.arrowSpecs.push({
            driftId: def.id,
            phase: i / 4,
            isDuctReturn: true,
          });
        }
      }
    }

    const coneGeo = new THREE.ConeGeometry(0.88, 3.4, 8);
    const coneMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.2,
    });
    this.arrowInstanced = new THREE.InstancedMesh(coneGeo, coneMat, this.arrowSpecs.length);
    this.arrowInstanced.frustumCulled = false;
    this.arrowInstanced.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(this.arrowSpecs.length * 3),
      3
    );
    this.airGroup.add(this.arrowInstanced);
  }

  // ============================================================================
  // 7. СЛОЙ ГАЗА CO₂ (10 м СЕГМЕНТЫ + ОБЛАЧКО ВЫХЛОПА ЗА ТЕХНИКОЙ)
  // ============================================================================
  private buildGasLayer(): void {
    this.gasSegMeta = [];
    for (const [driftId, d] of this.engine.drifts.entries()) {
      const a = NODE_MAP[d.def.from];
      const b = NODE_MAP[d.def.to];
      const [ax, ay, az] = mineToWorld(a.x, a.y, a.z);
      const [bx, by, bz] = mineToWorld(b.x, b.y, b.z);
      const vA = new THREE.Vector3(ax, ay, az);
      const vB = new THREE.Vector3(bx, by, bz);
      const dir = new THREE.Vector3().subVectors(vB, vA);
      const n = d.segments.length;
      const segLen = dir.length() / n;
      const quat = new THREE.Quaternion().setFromUnitVectors(_up, dir.clone().normalize());

      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const pos = new THREE.Vector3().lerpVectors(vA, vB, t);
        this.gasSegMeta.push({
          driftId,
          segIndex: i,
          pos,
          quat,
          len: segLen * 0.96,
          radius: d.def.radius * 0.82,
        });
      }
    }

    const segGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
    const segMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.gasSegInstanced = new THREE.InstancedMesh(segGeo, segMat, this.gasSegMeta.length);
    this.gasSegInstanced.frustumCulled = false;
    this.gasSegInstanced.renderOrder = 3;
    this.gasSegInstanced.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(this.gasSegMeta.length * 3),
      3
    );
    this.gasGroup.add(this.gasSegInstanced);

    // Объёмный выхлопной шлейф за дизельной техникой (виден при слое CO₂ или всегда слабо у техники)
    const puffGeo = new THREE.IcosahedronGeometry(1.1, 1);
    const puffMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const count = this.engine.exhaustParticles.length;
    this.exhaustInstanced = new THREE.InstancedMesh(puffGeo, puffMat, count);
    this.exhaustInstanced.frustumCulled = false;
    this.exhaustInstanced.renderOrder = 4;
    this.exhaustInstanced.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(count * 3),
      3
    );
    this.agentsGroup.add(this.exhaustInstanced);
  }

  // ============================================================================
  // 8. ПЕРСОНАЛ (14 ФИГУРОК) И ДИЗЕЛЬНАЯ ТЕХНИКА (ПДМ + САМОСВАЛ)
  // ============================================================================
  private buildWorkersAndVehicles(): void {
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.7, metalness: 0.05 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.1 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfef08a,
      emissiveIntensity: 1.4,
    });
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    // 14 фигурок с касками и анимированными ногами/руками
    for (const w of this.engine.workers) {
      const roleInfo = ROLE_CONFIG[w.role];
      const group = new THREE.Group();

      const vestMat = new THREE.MeshStandardMaterial({
        color: roleInfo.color,
        emissive: roleInfo.color,
        emissiveIntensity: 0.2,
        roughness: 0.55,
        metalness: 0.15,
      });
      const helmetMat = new THREE.MeshStandardMaterial({
        color: roleInfo.helmetColor,
        roughness: 0.25,
        metalness: 0.2,
      });

      // Масштаб фигурки увеличен ~2.1× для читаемости на 700-метровом горизонте
      const bodyScale = 2.05;
      const figure = new THREE.Group();
      figure.scale.setScalar(bodyScale);
      figure.position.y = -2.1; // стопы стоят на полотне выработки

      // Ноги (pivot у бедра)
      const legGeo = new THREE.BoxGeometry(0.22, 0.78, 0.22);
      legGeo.translate(0, -0.39, 0);
      const leftLeg = new THREE.Mesh(legGeo, pantsMat);
      leftLeg.position.set(-0.14, 0.82, 0);
      figure.add(leftLeg);

      const rightLeg = new THREE.Mesh(legGeo, pantsMat);
      rightLeg.position.set(0.14, 0.82, 0);
      figure.add(rightLeg);

      // Торс (спецодежда цвета роли)
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.32), vestMat);
      torso.position.set(0, 1.18, 0);
      figure.add(torso);

      // Руки (pivot у плеча)
      const armGeo = new THREE.BoxGeometry(0.18, 0.66, 0.18);
      armGeo.translate(0, -0.33, 0);
      const leftArm = new THREE.Mesh(armGeo, vestMat);
      leftArm.position.set(-0.37, 1.48, 0);
      figure.add(leftArm);

      const rightArm = new THREE.Mesh(armGeo, vestMat);
      rightArm.position.set(0.37, 1.48, 0);
      figure.add(rightArm);

      // Голова + каска + налобный фонарь
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), skinMat);
      head.position.set(0, 1.76, 0);
      figure.add(head);

      const helmet = new THREE.Mesh(
        new THREE.SphereGeometry(0.26, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
        helmetMat
      );
      helmet.position.set(0, 1.82, 0);
      figure.add(helmet);

      const headlamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.08), lampMat);
      headlamp.position.set(0, 1.92, -0.24);
      figure.add(headlamp);

      group.add(figure);

      // Светящееся кольцо MinePass на полу
      const floorRingMat = new THREE.MeshBasicMaterial({
        color: roleInfo.color,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const floorRing = new THREE.Mesh(new THREE.RingGeometry(1.45, 2.05, 20), floorRingMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = -2.0;
      this.agentsGroup.add(floorRing);

      // Хитбокс для уверенного клика на слой 1
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(4.2, 5.5, 4.2), proxyMat);
      proxy.position.y = 0.2;
      proxy.layers.set(1);
      proxy.userData = { entity: { kind: 'worker', id: w.id } as SelectedEntity };
      group.add(proxy);
      this.clickableProxies.push(proxy);

      this.agentsGroup.add(group);
      this.workerRigs.push({
        id: w.id,
        group,
        leftLeg,
        rightLeg,
        leftArm,
        rightArm,
        floorRing,
        floorRingMat,
        vestMat,
        roleColorHex: roleInfo.color,
      });
    }

    // 2 единицы дизельной техники (ПДМ + Самосвал)
    for (const v of this.engine.vehicles) {
      const group = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({
        color: v.kind === 'pdm' ? 0xf59e0b : 0xeab308,
        roughness: 0.42,
        metalness: 0.45,
      });
      const darkMetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.6 });
      const tireMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.92, metalness: 0.08 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2, metalness: 0.5 });
      const headlightMat = new THREE.MeshStandardMaterial({
        color: 0xfefce8,
        emissive: 0xfef08a,
        emissiveIntensity: 1.5,
      });

      const model = new THREE.Group();
      model.position.y = -1.9;

      if (v.kind === 'pdm') {
        // ПДМ: передняя и задняя полурамы, ковш, кабина ROPS, 4 колеса
        const rearBody = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 4.0), bodyMat);
        rearBody.position.set(0, 1.45, 2.0);
        model.add(rearBody);

        const frontBody = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.15, 2.8), darkMetal);
        frontBody.position.set(0, 1.25, -1.6);
        model.add(frontBody);

        // Ковш ПДМ
        const bucket = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.25, 2.0), darkMetal);
        bucket.position.set(0, 1.05, -4.0);
        bucket.rotation.x = 0.25;
        model.add(bucket);

        // Кабина оператора
        const cab = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.3, 2.1), glassMat);
        cab.position.set(0, 2.65, 1.2);
        model.add(cab);
        const roof = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.25, 2.3), bodyMat);
        roof.position.set(0, 3.35, 1.2);
        model.add(roof);
      } else {
        // Шахтный самосвал: кабина, самосвальный кузов с рудой, 4 колеса
        const cab = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.0, 2.6), bodyMat);
        cab.position.set(0, 1.9, -2.5);
        model.add(cab);
        const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.85, 0.2), glassMat);
        windshield.position.set(0, 2.25, -3.82);
        model.add(windshield);

        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.7, 5.0), darkMetal);
        bed.position.set(0, 2.1, 1.5);
        model.add(bed);
        const ore = new THREE.Mesh(
          new THREE.DodecahedronGeometry(1.3, 0),
          new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95 })
        );
        ore.scale.set(1.0, 0.55, 1.6);
        ore.position.set(0, 2.95, 1.5);
        model.add(ore);
      }

      // 4 массивных колеса
      const wheelGeo = new THREE.CylinderGeometry(0.95, 0.95, 0.65, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      const wheelCoords = [
        [-1.45, 0.95, -2.2],
        [1.45, 0.95, -2.2],
        [-1.45, 0.95, 2.4],
        [1.45, 0.95, 2.4],
      ];
      for (const [wx, wy, wz] of wheelCoords) {
        const wheel = new THREE.Mesh(wheelGeo, tireMat);
        wheel.position.set(wx, wy, wz);
        model.add(wheel);
      }

      // Фары
      const hl1 = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.3, 0.2), headlightMat);
      hl1.position.set(-0.85, 1.5, -3.9);
      model.add(hl1);
      const hl2 = hl1.clone();
      hl2.position.x = 0.85;
      model.add(hl2);

      // Вращающийся жёлтый проблесковый маяк
      const beaconGroup = new THREE.Group();
      beaconGroup.position.set(0, 3.65, v.kind === 'pdm' ? 1.2 : -2.4);
      const beaconCore = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.38, 0.55, 10),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.8,
        })
      );
      beaconGroup.add(beaconCore);
      const beam = new THREE.Mesh(
        new THREE.ConeGeometry(0.7, 3.6, 8),
        new THREE.MeshBasicMaterial({
          color: 0xfde047,
          transparent: true,
          opacity: 0.45,
          depthWrite: false,
        })
      );
      beam.rotation.z = Math.PI / 2;
      beam.position.x = 1.9;
      beaconGroup.add(beam);
      model.add(beaconGroup);

      group.add(model);

      // Светящееся кольцо MinePass под техникой
      const floorRingMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const floorRing = new THREE.Mesh(new THREE.RingGeometry(3.5, 4.3, 24), floorRingMat);
      floorRing.rotation.x = -Math.PI / 2;
      floorRing.position.y = -1.95;
      this.agentsGroup.add(floorRing);

      // Прокси-хитбокс на слое 1
      const proxy = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.2, 9.5), proxyMat);
      proxy.position.y = 0.5;
      proxy.layers.set(1);
      proxy.userData = { entity: { kind: 'vehicle', id: v.id } as SelectedEntity };
      group.add(proxy);
      this.clickableProxies.push(proxy);

      this.agentsGroup.add(group);
      this.vehicleRigs.push({ id: v.id, group, beaconGroup, floorRing, floorRingMat });
    }
  }

  // ============================================================================
  // 9. СЕТЬ СВЯЗИ MINEPASS (ОПТИКА, КОММУТАТОРЫ, ТД, КОЛЬЦА ПОКРЫТИЯ, ПАКЕТЫ)
  // ============================================================================
  private buildCommsNetwork(): void {
    const proxyMat = new THREE.MeshBasicMaterial({ visible: false });

    // Магистральная оптика по стволу S1, главной откаточной A и ветви B
    const fiberMatMain = new THREE.LineBasicMaterial({ color: 0xc084fc });
    const fiberMatDrop = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72 });

    const nodeRoof = (id: string): [number, number, number] => {
      const n = NODE_MAP[id];
      return [n.x, n.y + 5.2, n.z];
    };

    const backbonePaths: [number, number, number][][] = [
      // Диспетчерская -> Сервер -> S1_SURF -> S1 -> J1..J4 -> S2 (по наклонной кровле)
      [
        [-24, 156, 18],
        [20, 156, 18],
        [0, 151, 0],
        nodeRoof('S1'),
        nodeRoof('J1'),
        nodeRoof('J2'),
        nodeRoof('J3'),
        nodeRoof('J4'),
        nodeRoof('S2'),
      ],
      // Ветвь B: J1 -> B0 -> K1 -> K2 -> K3 -> S2 (по наклонной кровле)
      [
        nodeRoof('J1'),
        nodeRoof('B0'),
        nodeRoof('K1'),
        nodeRoof('K2'),
        nodeRoof('K3'),
        nodeRoof('S2'),
      ],
    ];

    for (const path of backbonePaths) {
      const pts = path.map((p) => {
        const [wx, wy, wz] = mineToWorld(p[0], p[1], p[2]);
        return new THREE.Vector3(wx, wy, wz);
      });
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      this.commsGroup.add(new THREE.Line(geo, fiberMatMain));
    }

    // Линии от коммутаторов к точкам доступа + генерация маршрутов пакетов данных
    this.packetSpecs = [];
    const commsMap = new Map(COMMS_CONFIG.map((c) => [c.id, c]));

    for (const c of COMMS_CONFIG) {
      const [wx, wy, wz] = mineToWorld(c.x, c.y, c.z);

      if (c.parentId) {
        const parent = commsMap.get(c.parentId);
        if (parent) {
          const [px, py, pz] = mineToWorld(parent.x, parent.y, parent.z);
          if (c.kind === 'ap') {
            const dropGeo = new THREE.BufferGeometry().setFromPoints([
              new THREE.Vector3(px, py, pz),
              new THREE.Vector3(wx, wy, wz),
            ]);
            this.commsGroup.add(new THREE.Line(dropGeo, fiberMatDrop));
          }

          // Пакет телеметрии меток ВВЕРХ к серверу (голубой)
          this.packetSpecs.push({
            from: new THREE.Vector3(wx, wy, wz),
            to: new THREE.Vector3(px, py, pz),
            phase: Math.random(),
            speed: 0.34 + Math.random() * 0.16,
            isDownlink: false,
            sourceNodeId: c.id,
            targetNodeId: parent.id,
          });
          // Пакет команд Ventsim Control ВНИЗ к вентиляторам и регуляторам (янтарный)
          this.packetSpecs.push({
            from: new THREE.Vector3(px, py, pz),
            to: new THREE.Vector3(wx, wy, wz),
            phase: Math.random(),
            speed: 0.28 + Math.random() * 0.14,
            isDownlink: true,
            sourceNodeId: parent.id,
            targetNodeId: c.id,
          });
        }
      }

      // Светящаяся 3D-иконка узла связи
      const nodeGroup = new THREE.Group();
      nodeGroup.position.set(wx, wy, wz);

      const iconMat = new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 0.85,
        roughness: 0.25,
        metalness: 0.4,
      });

      let iconMesh: THREE.Mesh;
      if (c.kind === 'dispatch' || c.kind === 'server') {
        iconMesh = new THREE.Mesh(new THREE.BoxGeometry(5.5, 5.5, 5.5), iconMat);
      } else if (c.kind === 'switch') {
        iconMesh = new THREE.Mesh(new THREE.OctahedronGeometry(3.2, 0), iconMat);
      } else {
        iconMesh = new THREE.Mesh(new THREE.OctahedronGeometry(2.1, 0), iconMat);
      }
      nodeGroup.add(iconMesh);

      // Полупрозрачное кольцо зоны покрытия (~60 м) вокруг точек доступа
      let ringMat: THREE.MeshBasicMaterial | null = null;
      if (c.kind === 'ap' && c.coverageRadius) {
        ringMat = new THREE.MeshBasicMaterial({
          color: 0x22d3ee,
          transparent: true,
          opacity: 0.18,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(c.coverageRadius - 1.2, c.coverageRadius, 36),
          ringMat
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = -6.4;
        nodeGroup.add(ring);
      }

      // Хитбокс для клика по узлу связи
      const hitRadius = c.kind === 'ap' ? 5.5 : 7.0;
      const proxy = new THREE.Mesh(new THREE.SphereGeometry(hitRadius, 8, 8), proxyMat);
      proxy.layers.set(1);
      proxy.userData = { entity: { kind: 'comms', id: c.id } as SelectedEntity };
      nodeGroup.add(proxy);
      this.clickableProxies.push(proxy);

      this.commsGroup.add(nodeGroup);
      this.commsRigs.push({ id: c.id, iconMat, ringMat, group: nodeGroup });
    }

    // InstancedMesh бегущих пакетов данных
    const pktGeo = new THREE.BoxGeometry(1.75, 1.75, 1.75);
    const pktMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.packetInstanced = new THREE.InstancedMesh(pktGeo, pktMat, this.packetSpecs.length);
    this.packetInstanced.frustumCulled = false;
    this.packetInstanced.instanceColor = new THREE.InstancedBufferAttribute(
      new Float32Array(this.packetSpecs.length * 3),
      3
    );
    this.commsGroup.add(this.packetInstanced);
  }

  // ============================================================================
  // 10. СЛОЙ «ЛИДАР EMESENT» (SLAM ОБЛАКО ТОЧЕК, ПРОФИЛИ СЕЧЕНИЙ, СЕТКА РЕПЕРОВ)
  // ============================================================================
  private buildLidarLayer(): void {
    // Детерминированный генератор псевдослучайных чисел для повторяемого скана породы
    let seed = 20261214;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const positions: number[] = [];
    const colors: number[] = [];
    const profileSegments: number[] = [];
    const tmpCol = new THREE.Color();
    const colHigh = new THREE.Color(0x38bdf8); // голубой (верхний горизонт)
    const colMid = new THREE.Color(0x10b981);  // изумрудно-бирюзовый (средняя отметка)
    const colDeep = new THREE.Color(0xf59e0b); // янтарный (глубокий уклон H3/H4)
    const colShaft = new THREE.Color(0x60a5fa);

    const basisU = new THREE.Vector3();
    const basisV = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const refUp = new THREE.Vector3(0, 1, 0);
    const refX = new THREE.Vector3(1, 0, 0);
    const pt = new THREE.Vector3();

    let profileIndex = 104;
    const labeledDrifts = new Set(['A_2a', 'A_3', 'B_2', 'B_3b', 'H1', 'H3', 'H4', 'X1']);

    for (const def of MINE_DRIFTS) {
      const a = NODE_MAP[def.from];
      const b = NODE_MAP[def.to];
      const [ax, ay, az] = mineToWorld(a.x, a.y, a.z);
      const [bx, by, bz] = mineToWorld(b.x, b.y, b.z);
      _vA.set(ax, ay, az);
      _vB.set(bx, by, bz);
      dir.subVectors(_vB, _vA);
      const len = dir.length();
      if (len < 1) continue;
      dir.normalize();

      // Ортонормированный базис сечения (перпендикулярно наклонной оси выработки)
      const upRef = Math.abs(dir.y) > 0.92 ? refX : refUp;
      basisU.crossVectors(dir, upRef).normalize();
      basisV.crossVectors(basisU, dir).normalize();

      // 1) Плотные точки SLAM по контуру выработки (около 52 000 точек на весь горизонт)
      const ptsPerMeter = def.category === 'shaft' ? 14 : 24;
      const pointCount = Math.max(240, Math.round(len * ptsPerMeter));
      const baseR = def.radius * 1.07;

      for (let i = 0; i < pointCount; i++) {
        const t = rand();
        const theta = rand() * Math.PI * 2;
        const along = t * len;

        // Реалистичный неровный контур породных стенок и более плоской почвы выработки
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);
        const rockRipple =
          Math.sin(along * 0.42 + theta * 3.0) * 0.24 +
          Math.cos(along * 0.95 - theta * 5.0) * 0.14 +
          (rand() - 0.5) * 0.36;

        let localU = cosT * (baseR + rockRipple);
        let localV = sinT * (baseR * 0.94 + rockRipple * 0.85);
        // Более ровная подошва у горизонтальных/наклонных выработок
        if (def.category !== 'shaft' && localV < -def.radius * 0.72) {
          localV = -def.radius * 0.72 + (rand() - 0.5) * 0.12;
        }

        pt.copy(_vA)
          .addScaledVector(dir, along)
          .addScaledVector(basisU, localU)
          .addScaledVector(basisV, localV);

        positions.push(pt.x, pt.y, pt.z);

        // Гипсометрическая окраска по глубине/отметке Y + интенсивность отражения SLAM
        if (pt.y > 4) {
          const st = Math.min(1, (pt.y - 4) / 146);
          tmpCol.copy(colHigh).lerp(colShaft, st);
        } else {
          const depthNorm = Math.max(0, Math.min(1, -pt.y / 31));
          if (depthNorm < 0.5) {
            tmpCol.copy(colHigh).lerp(colMid, depthNorm * 2);
          } else {
            tmpCol.copy(colMid).lerp(colDeep, (depthNorm - 0.5) * 2);
          }
        }
        const shade = 0.78 + rand() * 0.32;
        colors.push(
          Math.min(1, tmpCol.r * shade),
          Math.min(1, tmpCol.g * shade),
          Math.min(1, tmpCol.b * shade)
        );
      }

      // 2) Поперечные профили сечений каждые ~28 м (перпендикулярно наклонной оси)
      if (def.category !== 'shaft' && len >= 24) {
        const step = 28;
        const rings = Math.max(1, Math.floor(len / step));
        const ringSegs = 18;
        const rW = def.radius * 1.1;
        const rH = def.radius * 1.02;

        for (let r = 1; r <= rings; r++) {
          const along = (r / (rings + 1)) * len;
          const cx = ax + dir.x * along;
          const cy = ay + dir.y * along;
          const cz = az + dir.z * along;

          for (let s = 0; s < ringSegs; s++) {
            const a0 = (s / ringSegs) * Math.PI * 2;
            const a1 = ((s + 1) / ringSegs) * Math.PI * 2;

            const u0 = Math.cos(a0) * rW;
            const v0 = Math.max(-def.radius * 0.74, Math.sin(a0) * rH);
            const u1 = Math.cos(a1) * rW;
            const v1 = Math.max(-def.radius * 0.74, Math.sin(a1) * rH);

            profileSegments.push(
              cx + basisU.x * u0 + basisV.x * v0,
              cy + basisU.y * u0 + basisV.y * v0,
              cz + basisU.z * u0 + basisV.z * v0,
              cx + basisU.x * u1 + basisV.x * v1,
              cy + basisU.y * u1 + basisV.y * v1,
              cz + basisU.z * u1 + basisV.z * v1
            );
          }

          if (labeledDrifts.has(def.id) && r === Math.ceil(rings / 2)) {
            const widthM = (def.radius * 2.02).toFixed(1);
            const heightM = (def.radius * 1.86).toFixed(1);
            this.lidarProfiles.push({
              id: `PROF-${profileIndex}`,
              label: `${widthM} × ${heightM} м • Профиль №${profileIndex}`,
              x: cx,
              y: cy + def.radius + 2.4,
              z: -cz, // обратно в шахтные координаты
            });
            profileIndex += 8;
          }
        }
      }
    }

    // Создаём единый Points-объект облака точек Emesent
    const pcGeo = new THREE.BufferGeometry();
    pcGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    pcGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const pcMat = new THREE.PointsMaterial({
      size: 1.55,
      vertexColors: true,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    });
    this.lidarPointCloud = new THREE.Points(pcGeo, pcMat);
    this.lidarPointCloud.renderOrder = 4;
    this.lidarGroup.add(this.lidarPointCloud);

    // Поперечные профили сечений
    if (profileSegments.length > 0) {
      const profGeo = new THREE.BufferGeometry();
      profGeo.setAttribute('position', new THREE.Float32BufferAttribute(profileSegments, 3));
      const profMat = new THREE.LineBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.85,
      });
      const profLines = new THREE.LineSegments(profGeo, profMat);
      profLines.renderOrder = 5;
      this.lidarProfilesGroup.add(profLines);
    }

    // 3) Сетка маркшейдерских реперов (J1–J4, K1–K3 — задача 1.2)
    const benchmarkIds = ['J1', 'J2', 'J3', 'J4', 'K1', 'K2', 'K3'];
    const prismGeo = new THREE.OctahedronGeometry(2.1, 0);
    const prismMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xeab308,
      emissiveIntensity: 1.15,
      roughness: 0.2,
      metalness: 0.5,
    });
    const benchRingGeo = new THREE.RingGeometry(2.6, 3.2, 20);
    const benchRingMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const plumbPositions: number[] = [];

    for (const nid of benchmarkIds) {
      const n = NODE_MAP[nid];
      if (!n) continue;
      const [wx, wy, wz] = mineToWorld(n.x, n.y, n.z);

      const prism = new THREE.Mesh(prismGeo, prismMat);
      prism.position.set(wx, wy + 5.0, wz);
      this.lidarBenchmarksGroup.add(prism);

      const ring = new THREE.Mesh(benchRingGeo, benchRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(wx, wy - 1.9, wz);
      this.lidarBenchmarksGroup.add(ring);

      plumbPositions.push(wx, wy + 5.0, wz, wx, wy - 2.0, wz);
    }

    // Теодолитный ход (линии маркшейдерской привязки между реперами)
    const traversePairs: [string, string][] = [
      ['S1', 'J1'],
      ['J1', 'J2'],
      ['J2', 'J3'],
      ['J3', 'J4'],
      ['J1', 'B0'],
      ['B0', 'K1'],
      ['K1', 'K2'],
      ['K2', 'K3'],
      ['J2', 'K1'],
      ['J3', 'K2'],
    ];
    for (const [idA, idB] of traversePairs) {
      const a = NODE_MAP[idA];
      const b = NODE_MAP[idB];
      if (!a || !b) continue;
      const [ax, ay, az] = mineToWorld(a.x, a.y + 4.8, a.z);
      const [bx, by, bz] = mineToWorld(b.x, b.y + 4.8, b.z);
      plumbPositions.push(ax, ay, az, bx, by, bz);
    }

    const plumbGeo = new THREE.BufferGeometry();
    plumbGeo.setAttribute('position', new THREE.Float32BufferAttribute(plumbPositions, 3));
    const plumbMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.72,
    });
    this.lidarBenchmarksGroup.add(new THREE.LineSegments(plumbGeo, plumbMat));
  }

  // ============================================================================
  // СИНХРОНИЗАЦИЯ КАДРА С СОСТОЯНИЕМ СИМУЛЯЦИИ
  // ============================================================================
  private syncScene(realDt: number): void {
    const simDt = Math.min(realDt, 0.1) * this.engine.speedMultiplier;

    // 1. Окраска выработок («Достаточность воздуха» / «Расход, м³/с»)
    for (const [id, d] of this.engine.drifts.entries()) {
      const mat = this.driftMaterials.get(id);
      if (!mat) continue;
      if (this.colorMode === 'sufficiency') {
        colorForSufficiency(d.sufficiency, _color);
      } else {
        colorForFlowVentsim(d.flowM3s, _color);
      }
      mat.color.copy(_color);
      mat.emissive.copy(_color);
      mat.emissiveIntensity = this.layers.gas ? 0.08 : 0.16;
    }

    // 2. Вращение ГВУ и ВМП + шиберы X1/X2
    if (this.gvvRotor) {
      this.gvvRotor.rotation.x += simDt * (this.engine.gvvFreqHz * 0.26);
    }
    if (this.gvvCasingMat) {
      if (this.colorMode === 'flow') {
        this.gvvCasingMat.color.setHex(0xef4444);
        this.gvvCasingMat.emissive.setHex(0xb91c1c);
      } else {
        this.gvvCasingMat.color.setHex(0xdc2626);
        this.gvvCasingMat.emissive.setHex(0x7f1d1d);
      }
    }

    for (const rig of this.vmpRigs) {
      const vmp = this.engine.vmps.find((v) => v.id === rig.id);
      if (!vmp) continue;
      if (vmp.on) {
        rig.rotor.rotation.z += simDt * (vmp.boost ? 28 : 18);
        rig.statusMat.color.setHex(vmp.boost ? 0xf59e0b : 0x22c55e);
        rig.statusMat.emissive.setHex(vmp.boost ? 0xd97706 : 0x16a34a);
        rig.ductMat.emissiveIntensity = vmp.boost ? 0.55 : 0.28;
      } else {
        rig.statusMat.color.setHex(0x64748b);
        rig.statusMat.emissive.setHex(0x1e293b);
        rig.ductMat.emissiveIntensity = 0.06;
      }
    }

    for (const reg of this.regulatorRigs) {
      const pct = this.engine.regulators[reg.id];
      // Чем больше % открытия, тем выше поднимается шибер
      reg.shutter.position.y = (pct / 100) * 3.1;
      reg.shutter.scale.y = Math.max(0.15, 1 - (pct / 100) * 0.72);
      reg.indicatorMat.color.setHex(pct > 70 ? 0x22c55e : 0x38bdf8);
    }

    // 3. Стрелки воздушных потоков (InstancedMesh)
    if (this.layers.air) {
      for (let i = 0; i < this.arrowSpecs.length; i++) {
        const spec = this.arrowSpecs[i];
        const d = this.engine.drifts.get(spec.driftId);
        if (!d) continue;
        const a = NODE_MAP[d.def.from];
        const b = NODE_MAP[d.def.to];
        const [ax, ay, az] = mineToWorld(a.x, a.y, a.z);
        const [bx, by, bz] = mineToWorld(b.x, b.y, b.z);

        // В тупиках: по трубопроводу поток идёт к забою (from -> to), обратно по выработке (to -> from)
        const reverse = d.def.category === 'heading' && !spec.isDuctReturn;
        if (reverse) {
          _vA.set(bx, by, bz);
          _vB.set(ax, ay, az);
        } else {
          _vA.set(ax, ay, az);
          _vB.set(bx, by, bz);
        }

        _vDir.subVectors(_vB, _vA);
        const len = Math.max(1, _vDir.length());
        const speedNorm = Math.max(0.18, d.velocityMs * 2.4) / len;
        spec.phase = (spec.phase + speedNorm * simDt * 6.5) % 1;

        _vPos.lerpVectors(_vA, _vB, spec.phase);
        if (spec.isDuctReturn) {
          _vPos.y += 1.25;
        }
        _vDir.normalize();
        _quat.setFromUnitVectors(_up, _vDir);

        const s = spec.isDuctReturn ? 0.65 : d.def.category === 'shaft' ? 1.55 : 1.05;
        _scale.set(s, s, s);
        _mat4.compose(_vPos, _quat, _scale);
        this.arrowInstanced.setMatrixAt(i, _mat4);

        if (this.colorMode === 'sufficiency') {
          colorForSufficiency(d.sufficiency, _color);
        } else {
          colorForFlowVentsim(d.flowM3s, _color);
        }
        this.arrowInstanced.setColorAt(i, _color);
      }
      this.arrowInstanced.instanceMatrix.needsUpdate = true;
      if (this.arrowInstanced.instanceColor) this.arrowInstanced.instanceColor.needsUpdate = true;
    }

    // 4. Слой газа CO₂ (10 м сегменты)
    if (this.layers.gas) {
      for (let i = 0; i < this.gasSegMeta.length; i++) {
        const m = this.gasSegMeta[i];
        const d = this.engine.drifts.get(m.driftId);
        if (!d) continue;
        const co2 = d.segments[m.segIndex]?.co2 ?? 0.04;
        const intensity = Math.max(0.18, Math.min(1.0, co2 / GAS_THRESHOLDS_DEMO.co2AlarmPct));
        const r = m.radius * (0.55 + intensity * 0.55);
        _scale.set(r, m.len, r);
        _mat4.compose(m.pos, m.quat, _scale);
        this.gasSegInstanced.setMatrixAt(i, _mat4);
        colorForCo2(co2, _color);
        this.gasSegInstanced.setColorAt(i, _color);
      }
      this.gasSegInstanced.instanceMatrix.needsUpdate = true;
      if (this.gasSegInstanced.instanceColor) this.gasSegInstanced.instanceColor.needsUpdate = true;
    }

    // 5. Облачко выхлопа за дизельной техникой
    if (this.layers.agents) {
      const particles = this.engine.exhaustParticles;
      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!p.active) {
          _scale.set(0, 0, 0);
          _mat4.compose(_vPos.set(0, -100, 0), _quat.identity(), _scale);
          this.exhaustInstanced.setMatrixAt(i, _mat4);
          continue;
        }
        const [wx, wy, wz] = mineToWorld(p.x, p.y, p.z);
        const life = p.age / p.maxAge;
        const size = (0.65 + life * 1.9) * (1 - life * 0.55) * (this.layers.gas ? 1.55 : 0.85);
        _scale.setScalar(Math.max(0.05, size));
        _mat4.compose(_vPos.set(wx, wy, wz), _quat.identity(), _scale);
        this.exhaustInstanced.setMatrixAt(i, _mat4);

        if (this.layers.gas) {
          colorForCo2(0.25 + p.intensity * 1.05, _color);
        } else {
          _color.setHex(0x94a3b8).lerp(COL_ORANGE, p.intensity * 0.65);
        }
        this.exhaustInstanced.setColorAt(i, _color);
      }
      this.exhaustInstanced.instanceMatrix.needsUpdate = true;
      if (this.exhaustInstanced.instanceColor) this.exhaustInstanced.instanceColor.needsUpdate = true;
    }

    // 6. Позиции и анимация 14 фигурок персонала
    for (let i = 0; i < this.workerRigs.length; i++) {
      const rig = this.workerRigs[i];
      const w = this.engine.workers[i];
      const [wx, wy, wz] = mineToWorld(w.x, w.y, w.z);
      rig.group.position.set(wx, wy, wz);
      rig.group.rotation.y = w.headingRad;

      // Качание ног и рук при ходьбе
      const swing = w.isMoving ? Math.sin(w.walkPhase) * 0.62 : Math.sin(w.walkPhase) * 0.08;
      rig.leftLeg.rotation.x = swing;
      rig.rightLeg.rotation.x = -swing;
      rig.leftArm.rotation.x = -swing * 0.85;
      rig.rightArm.rotation.x = swing * 0.85;

      // Кольцо MinePass на полу (при потере связи — серое на «последней позиции», с учётом 3D-уклона)
      rig.floorRing.rotation.order = 'YXZ';
      rig.floorRing.rotation.y = w.headingRad;
      rig.floorRing.rotation.x = -Math.PI / 2 + w.pitchRad;
      if (w.commsStatus === 'lost') {
        const [lx, ly, lz] = mineToWorld(w.lastKnownX, w.lastKnownY, w.lastKnownZ);
        rig.floorRing.position.set(lx, ly - 2.0, lz);
        rig.floorRingMat.color.copy(COL_GRAY);
        rig.vestMat.color.setHex(0x64748b);
      } else {
        rig.floorRing.position.set(wx, wy - 2.0, wz);
        rig.floorRingMat.color.set(w.evacuating ? '#22c55e' : rig.roleColorHex);
        rig.vestMat.color.set(rig.roleColorHex);
      }
    }

    // 7. Позиции, 3D-тангаж по уклону и вращение маяка 2 единиц техники
    for (let i = 0; i < this.vehicleRigs.length; i++) {
      const rig = this.vehicleRigs[i];
      const v = this.engine.vehicles[i];
      const [wx, wy, wz] = mineToWorld(v.x, v.y, v.z);
      rig.group.position.set(wx, wy, wz);
      rig.group.rotation.order = 'YXZ';
      rig.group.rotation.y = v.headingRad;
      rig.group.rotation.x = v.pitchRad;
      rig.beaconGroup.rotation.y = v.beaconAngle;

      rig.floorRing.rotation.order = 'YXZ';
      rig.floorRing.rotation.y = v.headingRad;
      rig.floorRing.rotation.x = -Math.PI / 2 + v.pitchRad;
      if (v.commsStatus === 'lost') {
        const [lx, ly, lz] = mineToWorld(v.lastKnownX, v.lastKnownY, v.lastKnownZ);
        rig.floorRing.position.set(lx, ly - 1.95, lz);
        rig.floorRingMat.color.copy(COL_GRAY);
      } else {
        rig.floorRing.position.set(wx, wy - 1.95, wz);
        rig.floorRingMat.color.setHex(0xfacc15);
      }
    }

    // 8. Узлы связи и пакеты данных MinePass
    if (this.layers.comms) {
      const statusMap = new Map(this.engine.commsNodes.map((n) => [n.def.id, n.status]));
      for (const rig of this.commsRigs) {
        const st = statusMap.get(rig.id) ?? 'online';
        if (st === 'failed') {
          rig.iconMat.color.setHex(0xef4444);
          rig.iconMat.emissive.setHex(0xdc2626);
          if (rig.ringMat) {
            rig.ringMat.color.setHex(0xef4444);
            rig.ringMat.opacity = 0.25;
          }
        } else if (st === 'lost') {
          rig.iconMat.color.setHex(0x64748b);
          rig.iconMat.emissive.setHex(0x334155);
          if (rig.ringMat) {
            rig.ringMat.color.setHex(0x64748b);
            rig.ringMat.opacity = 0.1;
          }
        } else {
          rig.iconMat.color.setHex(0x22c55e);
          rig.iconMat.emissive.setHex(0x16a34a);
          if (rig.ringMat) {
            rig.ringMat.color.setHex(0x22d3ee);
            rig.ringMat.opacity = 0.18;
          }
        }
      }

      if (this.commsPacketsVisible) {
        for (let i = 0; i < this.packetSpecs.length; i++) {
          const pkt = this.packetSpecs[i];
          const srcOk = statusMap.get(pkt.sourceNodeId) === 'online';
          const dstOk = statusMap.get(pkt.targetNodeId) === 'online';
          if (!srcOk || !dstOk) {
            _scale.set(0, 0, 0);
            _mat4.compose(_vPos.set(0, -100, 0), _quat.identity(), _scale);
            this.packetInstanced.setMatrixAt(i, _mat4);
            continue;
          }
          pkt.phase = (pkt.phase + pkt.speed * simDt) % 1;
          _vPos.lerpVectors(pkt.from, pkt.to, pkt.phase);
          _scale.setScalar(1);
          _mat4.compose(_vPos, _quat.identity(), _scale);
          this.packetInstanced.setMatrixAt(i, _mat4);
          // Голубой вверх (метки), янтарный вниз (команды Ventsim Control)
          _color2.setHex(pkt.isDownlink ? 0xfbbf24 : 0x38bdf8);
          this.packetInstanced.setColorAt(i, _color2);
        }
        this.packetInstanced.instanceMatrix.needsUpdate = true;
        if (this.packetInstanced.instanceColor) this.packetInstanced.instanceColor.needsUpdate = true;
      }
    }

    // 9. Зелёный маршрут эвакуации при «Тревоге по CO₂»
    const evacHash = this.engine.evacuationRouteNodes.join('>');
    if (evacHash !== this.lastEvacHash) {
      this.lastEvacHash = evacHash;
      if (this.evacMesh) {
        this.evacGroup.remove(this.evacMesh);
        this.evacMesh.geometry.dispose();
        (this.evacMesh.material as THREE.Material).dispose();
        this.evacMesh = null;
      }
      if (this.engine.evacuationRouteNodes.length >= 2) {
        const pts = this.engine.evacuationRouteNodes.map((nid) => {
          const n = NODE_MAP[nid];
          const [wx, wy, wz] = mineToWorld(n.x, n.y + 0.6, n.z);
          return new THREE.Vector3(wx, wy, wz);
        });
        const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05);
        const tubeGeo = new THREE.TubeGeometry(curve, 64, 1.05, 8, false);
        const tubeMat = new THREE.MeshStandardMaterial({
          color: 0x22c55e,
          emissive: 0x22c55e,
          emissiveIntensity: 1.15,
          transparent: true,
          opacity: 0.9,
        });
        this.evacMesh = new THREE.Mesh(tubeGeo, tubeMat);
        this.evacGroup.add(this.evacMesh);
      }
    }
  }

  // ============================================================================
  // ЦИКЛ РЕНДЕРА (60 FPS + БЕЗОПАСНЫЙ РИТМ ДЛЯ ПРОГРАММНОГО WEBGL)
  // ============================================================================
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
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

    const now = performance.now();
    const realDt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;

    if (!this.contextLost) {
      // Шаг симуляции
      this.engine.step(realDt);
      this.syncScene(realDt);

      // Плавный переход камеры к пресету
      if (this.camTransitionActive) {
        const lambda = 5.5;
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camTargetPos.x, lambda, realDt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camTargetPos.y, lambda, realDt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camTargetPos.z, lambda, realDt);
        this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camTargetLook.x, lambda, realDt);
        this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camTargetLook.y, lambda, realDt);
        this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camTargetLook.z, lambda, realDt);
        if (
          this.camera.position.distanceTo(this.camTargetPos) < 0.8 &&
          this.controls.target.distanceTo(this.camTargetLook) < 0.5
        ) {
          this.camTransitionActive = false;
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);

      // 60 fps обновление позиций HTML-оверлея без ре-рендеров React
      this.onFrameProject?.();

      // Снимки состояния для React-панелей (~4 Гц)
      this.snapshotAcc += realDt;
      if (this.snapshotAcc >= 0.25) {
        this.snapshotAcc = 0;
        this.onSnapshotTick?.();
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  // ============================================================================
  // ОБРАБОТЧИКИ СОБЫТИЙ И ОЧИСТКА
  // ============================================================================
  private handleResize = (): void => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist > 6) return; // Это было вращение камеры, а не клик

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);

    const hits = this.raycaster.intersectObjects(this.clickableProxies, false);
    if (hits.length > 0) {
      const entity = hits[0].object.userData.entity as SelectedEntity;
      if (entity) {
        this.onSelectEntity(entity);
        return;
      }
    }
    this.onSelectEntity(null);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.onCursorCoordChange || !this.layers.drifts) return;
    const now = performance.now();
    if (now - this.lastHoverRaycastMs < 55) return;
    this.lastHoverRaycastMs = now;

    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.hoverRaycaster.setFromCamera(this.ndc, this.camera);

    const hits = this.hoverRaycaster.intersectObjects(this.driftPickMeshes, false);
    if (hits.length > 0) {
      const hit = hits[0];
      const driftId = String(hit.object.userData.driftId ?? '');
      const zone = String(hit.object.userData.zoneName ?? '');
      if (driftId) {
        this.onCursorCoordChange({
          x: Math.round(hit.point.x),
          y: Math.round(hit.point.y * 10) / 10,
          z: Math.round(-hit.point.z),
          slopeDeg: getDriftSlopeDeg(driftId),
          zone,
          driftId,
        });
      }
    }
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.controls.dispose();
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
        obj.geometry?.dispose();
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        mats.forEach((m) => m?.dispose());
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
