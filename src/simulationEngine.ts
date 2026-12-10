import {
  COMMS_CONFIG,
  DRIFT_MAP,
  GAS_THRESHOLDS_DEMO,
  MINE_DRIFTS,
  MINE_NODES,
  NODE_MAP,
  ROLE_CONFIG,
  SENSORS_CONFIG,
  VEHICLES_CONFIG,
  WORKERS_CONFIG,
  type CommsNodeDef,
  type MineDriftDef,
  type SensorDef,
  type WorkerRole,
} from './mineConfig';

export type ScenarioId = 'autocycle' | 'co2_alarm' | 'comms_fail';
export type AlarmLevel = 'normal' | 'warn' | 'alarm';
export type CommsStatus = 'online' | 'failed' | 'lost';

export interface GasSample {
  co2: number; // %
  co: number; // ppm
  no2: number; // ppm
  o2: number; // %
  dust: number; // mg/m³
}

export interface DriftSimState {
  def: MineDriftDef;
  length: number;
  flowM3s: number;
  velocityMs: number;
  sufficiency: number; // 0..1.5 (1 = достаточно, <0.5 дефицит)
  segments: GasSample[];
  occupiedCount: number;
  hasVehicle: boolean;
}

export interface VmpState {
  id: string;
  driftId: string;
  on: boolean;
  boost: boolean;
  flowM3s: number;
  occupiedSince: number | null;
  emptySince: number | null;
  manualLock: boolean;
}

export interface WorkerSimState {
  id: string;
  name: string;
  role: WorkerRole;
  x: number;
  y: number;
  z: number;
  headingRad: number;
  pitchRad: number;
  walkPhase: number;
  isMoving: boolean;
  driftId: string;
  zone: string;
  gas: GasSample;
  commsStatus: 'online' | 'lost';
  lastKnownX: number;
  lastKnownY: number;
  lastKnownZ: number;
  nearestNodeId: string | null;
  evacuating: boolean;
  // внутреннее состояние маршрута
  routeStopIndex: number;
  pathNodes: string[];
  pathSegIndex: number;
  segProgress: number;
  waitTimer: number;
  speedMs: number;
}

export interface VehicleSimState {
  id: string;
  name: string;
  kind: 'pdm' | 'truck';
  x: number;
  y: number;
  z: number;
  headingRad: number;
  pitchRad: number;
  beaconAngle: number;
  isMoving: boolean;
  driftId: string;
  zone: string;
  gas: GasSample;
  commsStatus: 'online' | 'lost';
  lastKnownX: number;
  lastKnownY: number;
  lastKnownZ: number;
  nearestNodeId: string | null;
  stalledForScenario: boolean;
  routeStopIndex: number;
  pathNodes: string[];
  pathSegIndex: number;
  segProgress: number;
  waitTimer: number;
  speedMs: number;
  co2Rate: number;
  coRate: number;
  no2Rate: number;
}

export interface ExhaustParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
  intensity: number; // 0..1
}

export interface SensorReading {
  def: SensorDef;
  x: number;
  y: number;
  z: number;
  status: AlarmLevel;
  primaryText: string;
  secondaryText: string;
}

export interface CommsNodeState {
  def: CommsNodeDef;
  status: CommsStatus;
  latencyMs: number;
  tagsInZone: number;
  signalDbm: number;
}

export interface DispatchEvent {
  id: number;
  simTimeStr: string;
  source: 'MinePass → Control' | 'Control' | 'Тревога' | 'MinePass' | 'Диспетчер';
  message: string;
  severity: 'info' | 'warn' | 'alarm';
}

export interface VentilationSummary {
  autoMode: boolean;
  gvvFreqHz: number;
  gvvTargetFreqHz: number;
  gvvFlowM3s: number;
  gvvPowerKw: number;
  gvvNominalPowerKw: number;
  gvvSavingsPct: number;
  gvvPressurePa: number;
  gvvTempC: number;
  regulators: {
    X1: number; // 0..100 %
    X2: number; // 0..100 %
  };
  vmps: VmpState[];
}

export interface SimulationSnapshot {
  simTimeSec: number;
  simClockStr: string;
  speedMultiplier: 1 | 2 | 4;
  activeScenario: ScenarioId;
  co2AlarmPhase: 'idle' | 'buildup' | 'alarm' | 'mitigating';
  evacuationRouteWorld: [number, number, number][];
  ventilation: VentilationSummary;
  workers: WorkerSimState[];
  vehicles: VehicleSimState[];
  sensors: SensorReading[];
  commsNodes: CommsNodeState[];
  events: DispatchEvent[];
  onlineTagsCount: number;
  totalTagsCount: number;
  zoneCounts: { zone: string; workers: number; vehicles: number }[];
}

const FRESH_AIR: GasSample = {
  co2: 0.04,
  co: 0.5,
  no2: 0.05,
  o2: 20.9,
  dust: 0.35,
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function dist3(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

export function formatSimClock(simSec: number): string {
  // Начинаем смену с 08:00:00
  const totalSec = Math.floor(8 * 3600 + simSec);
  const h = Math.floor(totalSec / 3600) % 24;
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export class SimulationEngine {
  public simTimeSec = 0;
  public speedMultiplier: 1 | 2 | 4 = 1;
  public activeScenario: ScenarioId = 'autocycle';
  public co2AlarmPhase: 'idle' | 'buildup' | 'alarm' | 'mitigating' = 'idle';

  public autoMode = true;
  public roadmapVodEnabled = true;
  public gvvFreqHz = 42;
  public gvvTargetFreqHz = 42;
  public regulators: { X1: number; X2: number } = { X1: 45, X2: 35 };
  public targetRegulators: { X1: number; X2: number } = { X1: 45, X2: 35 };

  public drifts: Map<string, DriftSimState> = new Map();
  public vmps: VmpState[] = [];
  public workers: WorkerSimState[] = [];
  public vehicles: VehicleSimState[] = [];
  public exhaustParticles: ExhaustParticle[] = [];
  public sensors: SensorReading[] = [];
  public commsNodes: CommsNodeState[] = [];
  public events: DispatchEvent[] = [];
  public evacuationRouteNodes: string[] = [];

  private adjacency: Map<string, { to: string; driftId: string; length: number }[]> = new Map();
  private gasAccumulator = 0;
  private exhaustSpawnAcc = 0;
  private alarmMitigationDelay = 0;
  private nextEventId = 1;
  private failedNodeIds: Set<string> = new Set();

  constructor() {
    this.buildGraph();
    this.reset();
  }

  private buildGraph(): void {
    this.adjacency.clear();
    for (const n of MINE_NODES) {
      this.adjacency.set(n.id, []);
    }
    for (const d of MINE_DRIFTS) {
      if (d.category === 'shaft') continue;
      const a = NODE_MAP[d.from];
      const b = NODE_MAP[d.to];
      const len = dist3(a.x, a.y, a.z, b.x, b.y, b.z);
      this.adjacency.get(d.from)?.push({ to: d.to, driftId: d.id, length: len });
      this.adjacency.get(d.to)?.push({ to: d.from, driftId: d.id, length: len });
    }
  }

  public findNodePath(fromId: string, toId: string): string[] {
    if (fromId === toId) return [fromId];
    const visited = new Set<string>([fromId]);
    const prev = new Map<string, string>();
    const queue: string[] = [fromId];
    while (queue.length > 0) {
      const cur = queue.shift()!;
      if (cur === toId) break;
      const edges = this.adjacency.get(cur) ?? [];
      for (const e of edges) {
        if (!visited.has(e.to)) {
          visited.add(e.to);
          prev.set(e.to, cur);
          queue.push(e.to);
        }
      }
    }
    if (!prev.has(toId)) return [fromId];
    const path: string[] = [];
    let curr: string | undefined = toId;
    while (curr) {
      path.unshift(curr);
      curr = prev.get(curr);
    }
    return path;
  }

  private findDriftBetween(a: string, b: string): string {
    const edges = this.adjacency.get(a) ?? [];
    for (const e of edges) {
      if (e.to === b) return e.driftId;
    }
    return 'A_1';
  }

  public reset(): void {
    this.simTimeSec = 0;
    this.activeScenario = 'autocycle';
    this.co2AlarmPhase = 'idle';
    this.autoMode = true;
    this.gvvFreqHz = 43;
    this.gvvTargetFreqHz = 43;
    this.regulators = { X1: 45, X2: 35 };
    this.targetRegulators = { X1: 45, X2: 35 };
    this.failedNodeIds.clear();
    this.evacuationRouteNodes = [];
    this.gasAccumulator = 0;
    this.exhaustSpawnAcc = 0;
    this.alarmMitigationDelay = 0;
    this.events = [];
    this.nextEventId = 1;

    // Выработки и газовые сегменты по 10 м
    this.drifts.clear();
    for (const def of MINE_DRIFTS) {
      const a = NODE_MAP[def.from];
      const b = NODE_MAP[def.to];
      const length = dist3(a.x, a.y, a.z, b.x, b.y, b.z);
      const segCount = Math.max(2, Math.round(length / 10));
      const segments: GasSample[] = [];
      for (let i = 0; i < segCount; i++) {
        segments.push({ ...FRESH_AIR });
      }
      this.drifts.set(def.id, {
        def,
        length,
        flowM3s: def.nominalFlow,
        velocityMs: def.nominalFlow / def.areaM2,
        sufficiency: 1.0,
        segments,
        occupiedCount: 0,
        hasVehicle: false,
      });
    }

    // ВМП-1…ВМП-4
    this.vmps = [
      { id: 'ВМП-1', driftId: 'H1', on: true, boost: false, flowM3s: 9.2, occupiedSince: 0, emptySince: null, manualLock: false },
      { id: 'ВМП-2', driftId: 'H2', on: false, boost: false, flowM3s: 1.0, occupiedSince: null, emptySince: 0, manualLock: false },
      { id: 'ВМП-3', driftId: 'H3', on: true, boost: false, flowM3s: 10.4, occupiedSince: 0, emptySince: null, manualLock: false },
      { id: 'ВМП-4', driftId: 'H4', on: false, boost: false, flowM3s: 1.0, occupiedSince: null, emptySince: 0, manualLock: false },
    ];

    // Персонал (14 фигурок)
    this.workers = WORKERS_CONFIG.map((w) => {
      const startNode = w.route[0].nodeId;
      const nextNode = w.route[1]?.nodeId ?? startNode;
      const pathNodes = this.findNodePath(startNode, nextNode);
      const p0 = NODE_MAP[pathNodes[0]];
      const p1 = NODE_MAP[pathNodes[1] ?? pathNodes[0]];
      const t = clamp(w.startDriftOffset, 0, 0.95);
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const dz = p1.z - p0.z;
      const x = p0.x + dx * t;
      const y = p0.y + dy * t;
      const z = p0.z + dz * t;
      const driftId = pathNodes.length > 1 ? this.findDriftBetween(pathNodes[0], pathNodes[1]) : 'A_1';
      return {
        id: w.id,
        name: w.name,
        role: w.role,
        x,
        y,
        z,
        headingRad: Math.atan2(-dx, dz),
        pitchRad: Math.atan2(dy, Math.max(0.01, Math.hypot(dx, dz))),
        walkPhase: Math.random() * Math.PI * 2,
        isMoving: true,
        driftId,
        zone: DRIFT_MAP[driftId]?.zoneName ?? 'Горизонт',
        gas: { ...FRESH_AIR },
        commsStatus: 'online',
        lastKnownX: x,
        lastKnownY: y,
        lastKnownZ: z,
        nearestNodeId: null,
        evacuating: false,
        routeStopIndex: 1 % w.route.length,
        pathNodes,
        pathSegIndex: 0,
        segProgress: t,
        waitTimer: 0,
        speedMs: w.speedMs,
      };
    });

    // Техника (ПДМ + Самосвал)
    this.vehicles = VEHICLES_CONFIG.map((v, idx) => {
      const startNode = v.route[0].nodeId;
      const nextNode = v.route[1]?.nodeId ?? startNode;
      const pathNodes = this.findNodePath(startNode, nextNode);
      const p0 = NODE_MAP[pathNodes[0]];
      const p1 = NODE_MAP[pathNodes[1] ?? pathNodes[0]];
      const t = idx === 0 ? 0.35 : 0.2;
      const dx = p1.x - p0.x;
      const dy = p1.y - p0.y;
      const dz = p1.z - p0.z;
      const x = p0.x + dx * t;
      const y = p0.y + dy * t;
      const z = p0.z + dz * t;
      const driftId = pathNodes.length > 1 ? this.findDriftBetween(pathNodes[0], pathNodes[1]) : 'A_1';
      return {
        id: v.id,
        name: v.name,
        kind: v.kind,
        x,
        y,
        z,
        headingRad: Math.atan2(-dx, dz),
        pitchRad: Math.atan2(dy, Math.max(0.01, Math.hypot(dx, dz))),
        beaconAngle: 0,
        isMoving: true,
        driftId,
        zone: DRIFT_MAP[driftId]?.zoneName ?? 'Горизонт',
        gas: { ...FRESH_AIR },
        commsStatus: 'online',
        lastKnownX: x,
        lastKnownY: y,
        lastKnownZ: z,
        nearestNodeId: null,
        stalledForScenario: false,
        routeStopIndex: 1 % v.route.length,
        pathNodes,
        pathSegIndex: 0,
        segProgress: t,
        waitTimer: 0,
        speedMs: v.speedMs,
        co2Rate: v.co2Rate,
        coRate: v.coRate,
        no2Rate: v.no2Rate,
      };
    });

    // Пул частиц дизельного шлейфа
    this.exhaustParticles = Array.from({ length: 110 }, () => ({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      maxAge: 1,
      intensity: 0,
    }));

    // Узлы связи
    this.commsNodes = COMMS_CONFIG.map((def) => ({
      def,
      status: 'online',
      latencyMs: def.baseLatencyMs,
      tagsInZone: 0,
      signalDbm: -56,
    }));

    // Первичный расчёт
    this.updateOccupancy();
    this.solveVentilation(0);
    this.updateComms();
    this.updateSensors();

    this.pushEvent('Control', 'Система Ventsim Control + MinePass запущена в режиме «Автоцикл»', 'info');
    this.pushEvent('MinePass → Control', 'тупик H3: бригада 2 чел., ПДМ-01 в зоне', 'info');
    this.pushEvent('Control', 'ВМП-3: ВКЛ (10.4 м³/с), ГВУ → 77 м³/с', 'info');
  }

  public pushEvent(
    source: DispatchEvent['source'],
    message: string,
    severity: DispatchEvent['severity'] = 'info'
  ): void {
    this.events.unshift({
      id: this.nextEventId++,
      simTimeStr: formatSimClock(this.simTimeSec),
      source,
      message,
      severity,
    });
    if (this.events.length > 60) {
      this.events.length = 60;
    }
  }

  // ============================================================================
  // РУЧНОЕ УПРАВЛЕНИЕ И АВТОМАТИКА VENTSIM CONTROL
  // ============================================================================
  public setAutoMode(enabled: boolean): void {
    this.autoMode = enabled;
    if (enabled) {
      for (const v of this.vmps) {
        v.manualLock = false;
      }
      this.pushEvent('Диспетчер', 'Восстановлен автоматический режим Ventsim Control (VOD)', 'info');
    } else {
      this.pushEvent('Диспетчер', 'Включён ручной перехват управления вентиляцией', 'warn');
    }
  }

  public setRoadmapVodEnabled(enabled: boolean): void {
    this.roadmapVodEnabled = enabled;
    if (!enabled) {
      // В режимах этапов 1 и 2 автоматика VOD не реагирует на метки
      for (const v of this.vmps) {
        v.boost = false;
      }
    }
  }

  public setManualGvvFreq(freqHz: number): void {
    this.autoMode = false;
    this.gvvTargetFreqHz = clamp(freqHz, 25, 55);
  }

  public toggleManualVmp(vmpId: string): void {
    const vmp = this.vmps.find((v) => v.id === vmpId);
    if (!vmp) return;
    this.autoMode = false;
    vmp.manualLock = true;
    vmp.on = !vmp.on;
    vmp.boost = false;
    this.pushEvent(
      'Диспетчер',
      `Ручное управление ${vmp.id}: ${vmp.on ? 'ВКЛ' : 'ВЫКЛ'}`,
      vmp.on ? 'info' : 'warn'
    );
  }

  public setManualRegulator(regId: 'X1' | 'X2', pct: number): void {
    this.autoMode = false;
    const clamped = clamp(Math.round(pct), 5, 100);
    this.targetRegulators[regId] = clamped;
    this.regulators[regId] = clamped;
  }

  // ============================================================================
  // СЦЕНАРИИ
  // ============================================================================
  public startScenario(id: ScenarioId, selectedCommsNodeId?: string | null): void {
    if (id === 'autocycle') {
      this.activeScenario = 'autocycle';
      this.co2AlarmPhase = 'idle';
      this.evacuationRouteNodes = [];
      this.failedNodeIds.clear();
      this.autoMode = true;
      for (const v of this.vmps) {
        v.manualLock = false;
        v.boost = false;
      }
      for (const veh of this.vehicles) {
        veh.stalledForScenario = false;
      }
      for (const w of this.workers) {
        w.evacuating = false;
      }
      this.pushEvent('Control', 'Активирован сценарий «Автоцикл» (VOD)', 'info');
      return;
    }

    if (id === 'co2_alarm') {
      this.activeScenario = 'co2_alarm';
      this.co2AlarmPhase = 'buildup';
      this.alarmMitigationDelay = 0;
      this.evacuationRouteNodes = [];
      this.failedNodeIds.clear();
      this.autoMode = true;

      // Размещаем ПДМ-01 в глубине забоя H3 с учётом 3D-уклона K1(-14) -> H3_FACE(-30)
      const k1 = NODE_MAP['K1'];
      const face = NODE_MAP['H3_FACE'];
      const h3PitchDown = Math.atan2(face.y - k1.y, Math.hypot(face.x - k1.x, face.z - k1.z));
      const pdm = this.vehicles.find((v) => v.kind === 'pdm');
      if (pdm) {
        const pdmT = 0.84;
        pdm.x = k1.x + (face.x - k1.x) * pdmT;
        pdm.y = k1.y + (face.y - k1.y) * pdmT;
        pdm.z = k1.z + (face.z - k1.z) * pdmT;
        pdm.headingRad = Math.atan2(-(face.x - k1.x), face.z - k1.z);
        pdm.pitchRad = h3PitchDown;
        pdm.driftId = 'H3';
        pdm.zone = 'Тупик H3';
        pdm.isMoving = false;
        pdm.stalledForScenario = true;
        pdm.pathNodes = ['H3_FACE', 'K1'];
        pdm.pathSegIndex = 0;
        pdm.segProgress = 1 - pdmT;
      }

      // 3 работника в зоне тупика H3 (Ч-05, Ч-06, Ч-10) строго на наклонной почве
      const h3CrewIds = ['Ч-05', 'Ч-06', 'Ч-10'];
      h3CrewIds.forEach((cid, idx) => {
        const w = this.workers.find((x) => x.id === cid);
        if (!w) return;
        const frac = clamp(0.64 + idx * 0.1, 0.2, 0.92);
        w.evacuating = false;
        w.driftId = 'H3';
        w.zone = 'Тупик H3';
        w.x = k1.x + (face.x - k1.x) * frac + (idx - 1) * 1.1;
        w.y = k1.y + (face.y - k1.y) * frac;
        w.z = k1.z + (face.z - k1.z) * frac;
        w.headingRad = Math.atan2(-(face.x - k1.x), face.z - k1.z);
        w.pitchRad = h3PitchDown;
        w.pathNodes = ['K1', 'H3_FACE'];
        w.pathSegIndex = 0;
        w.segProgress = frac;
        w.waitTimer = 15;
        w.isMoving = false;
      });

      // Имитация остановки ВМП-3 для быстрого накопления CO₂
      const vmp3 = this.vmps.find((v) => v.driftId === 'H3');
      if (vmp3) {
        vmp3.on = false;
        vmp3.boost = false;
        vmp3.manualLock = true;
      }

      // Начальный прогрев загазованности в H3, чтобы рост до 1.0% был наглядным (5–7 с)
      const h3 = this.drifts.get('H3');
      if (h3) {
        h3.segments.forEach((s, idx) => {
          const factor = (idx + 1) / h3.segments.length;
          s.co2 = 0.22 + factor * 0.32;
          s.co = 6 + factor * 12;
          s.no2 = 0.8 + factor * 1.6;
          s.o2 = 20.6 - factor * 0.6;
          s.dust = 1.8 + factor * 2.2;
        });
      }

      this.pushEvent(
        'Тревога',
        'Сценарий «Тревога по CO₂»: ПДМ-01 в забое H3 при остановленном ВМП-3 — рост концентрации CO₂',
        'warn'
      );
      return;
    }

    if (id === 'comms_fail') {
      this.activeScenario = 'comms_fail';
      const candidate =
        selectedCommsNodeId &&
        COMMS_CONFIG.some((n) => n.id === selectedCommsNodeId && (n.kind === 'switch' || n.kind === 'ap'))
          ? selectedCommsNodeId
          : 'SW-J2';

      this.triggerCommsNodeFailure(candidate);
    }
  }

  public triggerCommsNodeFailure(nodeId: string): void {
    const node = this.commsNodes.find((n) => n.def.id === nodeId);
    if (!node) return;
    if (this.failedNodeIds.has(nodeId)) {
      // Повторный вызов восстанавливает узел
      this.failedNodeIds.delete(nodeId);
      this.pushEvent('MinePass', `Связь восстановлена: узел ${nodeId} (${node.def.zone}) в сети`, 'info');
      if (this.failedNodeIds.size === 0 && this.activeScenario === 'comms_fail') {
        this.activeScenario = 'autocycle';
      }
    } else {
      this.failedNodeIds.add(nodeId);
      this.activeScenario = 'comms_fail';
      this.pushEvent(
        'MinePass',
        `Потеря связи: отказ узла ${nodeId} (${node.def.zone}) — метки переведены в статус «последняя позиция»`,
        'alarm'
      );
    }
    this.updateComms();
  }

  // ============================================================================
  // ГЛАВНЫЙ ШАГ СИМУЛЯЦИИ (ВЫЗЫВАЕТСЯ КАЖДЫЙ КАДР)
  // ============================================================================
  public step(realDt: number): void {
    const dt = Math.min(realDt, 0.1) * this.speedMultiplier;
    this.simTimeSec += dt;

    // 1. Обновление движения людей и техники
    this.updateWorkers(dt);
    this.updateVehicles(dt);
    this.updateOccupancy();

    // 2. Автоматика Ventsim Control (VOD) и логика сценария CO₂
    this.updateScenarioCo2(dt);
    if (this.autoMode && this.roadmapVodEnabled) {
      this.updateVodAutomation();
    }

    // 3. Расчёт вентиляционной сети (расходы, скорости, мощность)
    this.solveVentilation(dt);

    // 4. Газодинамика (обновление строго 4 раза в секунду симуляционного времени, но с плавным накоплением)
    this.gasAccumulator += dt;
    const GAS_STEP = 0.25;
    let guard = 0;
    while (this.gasAccumulator >= GAS_STEP && guard < 4) {
      this.stepGasPhysics(GAS_STEP);
      this.gasAccumulator -= GAS_STEP;
      guard++;
    }

    // 5. Частицы выхлопного шлейфа
    this.updateExhaustParticles(dt);

    // 6. Связь MinePass и датчики
    this.updateComms();
    this.updateSensors();
  }

  private updateWorkers(dt: number): void {
    for (let i = 0; i < this.workers.length; i++) {
      const w = this.workers[i];
      const def = WORKERS_CONFIG[i];

      if (w.waitTimer > 0 && !w.evacuating) {
        w.waitTimer -= dt;
        w.isMoving = false;
        w.walkPhase += dt * 1.4; // лёгкое рабочее покачивание
        this.sampleGasForAgent(w);
        continue;
      }

      w.isMoving = true;
      const moveSpeed = w.evacuating ? w.speedMs * 1.85 : w.speedMs;

      if (w.pathNodes.length < 2) {
        if (w.evacuating) {
          w.isMoving = false;
          this.sampleGasForAgent(w);
          continue;
        }
        // Начинаем следующий отрезок маршрута
        const nextIdx = (w.routeStopIndex + 1) % def.route.length;
        const currNode = def.route[w.routeStopIndex].nodeId;
        const nextNode = def.route[nextIdx].nodeId;
        w.pathNodes = this.findNodePath(currNode, nextNode);
        w.pathSegIndex = 0;
        w.segProgress = 0;
        w.routeStopIndex = nextIdx;
      }

      const fromId = w.pathNodes[w.pathSegIndex];
      const toId = w.pathNodes[w.pathSegIndex + 1];
      if (!fromId || !toId) {
        w.isMoving = false;
        this.sampleGasForAgent(w);
        continue;
      }

      const a = NODE_MAP[fromId];
      const b = NODE_MAP[toId];
      const segLen = Math.max(1, dist3(a.x, a.y, a.z, b.x, b.y, b.z));
      w.segProgress += (moveSpeed * dt) / segLen;
      w.walkPhase += dt * (w.evacuating ? 13 : 8.5);
      w.driftId = this.findDriftBetween(fromId, toId);
      w.zone = DRIFT_MAP[w.driftId]?.zoneName ?? w.zone;

      if (w.segProgress >= 1) {
        w.pathSegIndex++;
        w.segProgress = 0;
        if (w.pathSegIndex >= w.pathNodes.length - 1) {
          w.x = b.x;
          w.y = b.y;
          w.z = b.z;
          if (w.evacuating) {
            w.pathNodes = [toId];
            w.isMoving = false;
          } else {
            const stop = def.route[w.routeStopIndex];
            w.waitTimer = stop.waitSec ?? 10;
            const nextIdx = (w.routeStopIndex + 1) % def.route.length;
            const nextNode = def.route[nextIdx].nodeId;
            w.pathNodes = this.findNodePath(stop.nodeId, nextNode);
            w.pathSegIndex = 0;
            w.segProgress = 0;
            w.routeStopIndex = nextIdx;
          }
        } else {
          w.x = b.x;
          w.y = b.y;
          w.z = b.z;
        }
      } else {
        // Небольшое боковое смещение, чтобы люди в одном туннеле не сливались в одну точку
        const lateral = ((i % 3) - 1) * 0.75;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        const nx = -dz / len;
        const nz = dx / len;
        w.x = a.x + dx * w.segProgress + nx * lateral;
        w.y = a.y + dy * w.segProgress;
        w.z = a.z + dz * w.segProgress + nz * lateral;
        w.headingRad = Math.atan2(-dx, dz);
        w.pitchRad = Math.atan2(dy, len);
      }

      this.sampleGasForAgent(w);
    }
  }

  private updateVehicles(dt: number): void {
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      const def = VEHICLES_CONFIG[i];
      v.beaconAngle += dt * 7.5;

      if (v.stalledForScenario) {
        v.isMoving = false;
        this.sampleGasForAgent(v);
        continue;
      }

      if (v.waitTimer > 0) {
        v.waitTimer -= dt;
        v.isMoving = false;
        this.sampleGasForAgent(v);
        continue;
      }

      v.isMoving = true;
      if (v.pathNodes.length < 2) {
        const nextIdx = (v.routeStopIndex + 1) % def.route.length;
        const currNode = def.route[v.routeStopIndex].nodeId;
        const nextNode = def.route[nextIdx].nodeId;
        v.pathNodes = this.findNodePath(currNode, nextNode);
        v.pathSegIndex = 0;
        v.segProgress = 0;
        v.routeStopIndex = nextIdx;
      }

      const fromId = v.pathNodes[v.pathSegIndex];
      const toId = v.pathNodes[v.pathSegIndex + 1];
      if (!fromId || !toId) {
        v.isMoving = false;
        this.sampleGasForAgent(v);
        continue;
      }

      const a = NODE_MAP[fromId];
      const b = NODE_MAP[toId];
      const segLen = Math.max(1, dist3(a.x, a.y, a.z, b.x, b.y, b.z));
      v.segProgress += (v.speedMs * dt) / segLen;
      v.driftId = this.findDriftBetween(fromId, toId);
      v.zone = DRIFT_MAP[v.driftId]?.zoneName ?? v.zone;

      if (v.segProgress >= 1) {
        v.pathSegIndex++;
        v.segProgress = 0;
        if (v.pathSegIndex >= v.pathNodes.length - 1) {
          v.x = b.x;
          v.y = b.y;
          v.z = b.z;
          const stop = def.route[v.routeStopIndex];
          v.waitTimer = stop.waitSec ?? 5;
          const nextIdx = (v.routeStopIndex + 1) % def.route.length;
          const nextNode = def.route[nextIdx].nodeId;
          v.pathNodes = this.findNodePath(stop.nodeId, nextNode);
          v.pathSegIndex = 0;
          v.segProgress = 0;
          v.routeStopIndex = nextIdx;
        } else {
          v.x = b.x;
          v.y = b.y;
          v.z = b.z;
        }
      } else {
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = b.z - a.z;
        const horiz = Math.max(0.01, Math.hypot(dx, dz));
        v.x = a.x + dx * v.segProgress;
        v.y = a.y + dy * v.segProgress;
        v.z = a.z + dz * v.segProgress;
        v.headingRad = Math.atan2(-dx, dz);
        v.pitchRad = Math.atan2(dy, horiz);
      }

      this.sampleGasForAgent(v);
    }
  }

  private sampleGasForAgent(agent: {
    driftId: string;
    x: number;
    y: number;
    z: number;
    gas: GasSample;
  }): void {
    const d = this.drifts.get(agent.driftId);
    if (!d) return;
    const a = NODE_MAP[d.def.from];
    const b = NODE_MAP[d.def.to];
    const abx = b.x - a.x;
    const abz = b.z - a.z;
    const lenSq = Math.max(1, abx * abx + abz * abz);
    const t = clamp(((agent.x - a.x) * abx + (agent.z - a.z) * abz) / lenSq, 0, 0.999);
    const idx = Math.min(d.segments.length - 1, Math.floor(t * d.segments.length));
    const seg = d.segments[idx];
    agent.gas.co2 = seg.co2;
    agent.gas.co = seg.co;
    agent.gas.no2 = seg.no2;
    agent.gas.o2 = seg.o2;
    agent.gas.dust = seg.dust;
  }

  private updateOccupancy(): void {
    for (const d of this.drifts.values()) {
      d.occupiedCount = 0;
      d.hasVehicle = false;
    }
    for (const w of this.workers) {
      const d = this.drifts.get(w.driftId);
      if (d) d.occupiedCount++;
    }
    for (const v of this.vehicles) {
      const d = this.drifts.get(v.driftId);
      if (d) d.hasVehicle = true;
    }
  }

  private updateScenarioCo2(dt: number): void {
    if (this.activeScenario !== 'co2_alarm') return;

    const h3 = this.drifts.get('H3');
    if (!h3) return;
    let maxH3Co2 = 0;
    for (const seg of h3.segments) {
      if (seg.co2 > maxH3Co2) maxH3Co2 = seg.co2;
    }

    if (this.co2AlarmPhase === 'buildup') {
      if (maxH3Co2 >= GAS_THRESHOLDS_DEMO.co2AlarmPct) {
        this.co2AlarmPhase = 'alarm';
        this.alarmMitigationDelay = 2.6;
        // Зелёный маршрут эвакуации из H3 к ближайшей refuge-камере
        this.evacuationRouteNodes = ['H3_FACE', 'K1', 'J2', 'J3', 'C_REF_J', 'REFUGE_END'];
        this.pushEvent(
          'Тревога',
          `ТРЕВОГА CO₂ в тупике H3 (${maxH3Co2.toFixed(2)}% > ${GAS_THRESHOLDS_DEMO.co2AlarmPct}%): оповещение MinePass`,
          'alarm'
        );
        this.pushEvent(
          'MinePass',
          'Эвакуация персонала зоны H3 по маршруту к Refuge-камере (Ч-05, Ч-06, Ч-10)',
          'alarm'
        );

        // Направляем людей в зоне H3/K1 в Refuge-камеру
        for (const w of this.workers) {
          if (w.driftId === 'H3' || w.zone === 'Тупик H3' || ['Ч-05', 'Ч-06', 'Ч-10'].includes(w.id)) {
            w.evacuating = true;
            w.waitTimer = 0;
            const startNode = w.driftId === 'H3' ? 'H3_FACE' : 'K1';
            w.pathNodes = this.findNodePath(startNode, 'REFUGE_END');
            w.pathSegIndex = 0;
            w.segProgress = w.driftId === 'H3' ? clamp((210 - w.z) / 90, 0.05, 0.9) : 0;
          }
        }
      }
    } else if (this.co2AlarmPhase === 'alarm') {
      this.alarmMitigationDelay -= dt;
      if (this.alarmMitigationDelay <= 0) {
        this.co2AlarmPhase = 'mitigating';
        const vmp3 = this.vmps.find((v) => v.driftId === 'H3');
        if (vmp3) {
          vmp3.manualLock = false;
          vmp3.on = true;
          vmp3.boost = true;
        }
        this.gvvTargetFreqHz = 55;
        this.targetRegulators.X1 = 95;
        // Глушим ПДМ-01 на время проветривания
        const pdm = this.vehicles.find((v) => v.kind === 'pdm');
        if (pdm) {
          pdm.stalledForScenario = false;
          pdm.waitTimer = 4;
        }
        this.pushEvent(
          'Control',
          'ВМП-3 → МАКС (14.2 м³/с), регулятор X1 → 95%, ГВУ → 99 м³/с (аварийное проветривание)',
          'warn'
        );
      }
    } else if (this.co2AlarmPhase === 'mitigating') {
      this.gvvTargetFreqHz = 55;
      this.targetRegulators.X1 = 95;
      if (maxH3Co2 < 0.34) {
        this.co2AlarmPhase = 'idle';
        this.activeScenario = 'autocycle';
        this.evacuationRouteNodes = [];
        const vmp3 = this.vmps.find((v) => v.driftId === 'H3');
        if (vmp3) {
          vmp3.boost = false;
        }
        for (const w of this.workers) {
          if (w.evacuating) {
            w.evacuating = false;
            const idx = WORKERS_CONFIG.findIndex((x) => x.id === w.id);
            const target = WORKERS_CONFIG[idx]?.route[0].nodeId ?? 'K1';
            w.pathNodes = this.findNodePath('REFUGE_END', target);
            w.pathSegIndex = 0;
            w.segProgress = 0;
          }
        }
        this.pushEvent(
          'Control',
          `Газ в тупике H3 рассеян (CO₂ ${maxH3Co2.toFixed(2)}%) — тревога снята, возврат в «Автоцикл»`,
          'info'
        );
      }
    }
  }

  private updateVodAutomation(): void {
    if (this.co2AlarmPhase === 'mitigating') return;

    let activeHeadings = 0;
    let h3OrH4Active = false;

    for (const vmp of this.vmps) {
      if (vmp.manualLock) {
        if (vmp.on) activeHeadings++;
        continue;
      }
      const d = this.drifts.get(vmp.driftId);
      if (!d) continue;
      const occupied = d.occupiedCount > 0 || d.hasVehicle;

      if (occupied) {
        vmp.emptySince = null;
        if (vmp.occupiedSince === null) {
          vmp.occupiedSince = this.simTimeSec;
        }
        // Задержка 2–3 с перед включением ВМП при входе бригады/техники
        if (!vmp.on && this.simTimeSec - vmp.occupiedSince >= 2.5) {
          vmp.on = true;
          const parts: string[] = [];
          if (d.occupiedCount > 0) parts.push(`${d.occupiedCount} чел.`);
          if (d.hasVehicle) parts.push('ПДМ');
          this.pushEvent(
            'MinePass → Control',
            `тупик ${vmp.driftId}, вход: ${parts.join(', ')}`,
            'info'
          );
          const nextFlow = Math.round(90 * (clamp(34 + (activeHeadings + 1) * 4.5, 34, 50) / 50));
          this.pushEvent('Control', `${vmp.id}: ВКЛ, ГВУ → ${nextFlow} м³/с`, 'info');
        }
      } else {
        vmp.occupiedSince = null;
        if (vmp.emptySince === null) {
          vmp.emptySince = this.simTimeSec;
        }
        // Задержка 5 с после выхода — отключение ВМП и возврат в экономный режим
        if (vmp.on && this.simTimeSec - vmp.emptySince >= 5.0) {
          vmp.on = false;
          this.pushEvent('MinePass → Control', `тупик ${vmp.driftId} свободен`, 'info');
          const nextFlow = Math.round(90 * (clamp(34 + Math.max(0, activeHeadings - 1) * 4.5, 34, 50) / 50));
          this.pushEvent('Control', `${vmp.id}: ВЫКЛ, ГВУ → ${nextFlow} м³/с`, 'info');
        }
      }

      if (vmp.on) {
        activeHeadings++;
        if (vmp.driftId === 'H3' || vmp.driftId === 'H4') h3OrH4Active = true;
      }
    }

    // Плавная уставка ГВУ и шиберов X1/X2 по загрузке горизонта
    const pdmActive = this.vehicles.some((v) => v.kind === 'pdm' && (v.driftId === 'H3' || v.driftId === 'H4'));
    this.gvvTargetFreqHz = clamp(34 + activeHeadings * 4.2 + (pdmActive ? 2.5 : 0), 34, 50);
    this.targetRegulators.X1 = h3OrH4Active ? 68 : 35;
    this.targetRegulators.X2 = activeHeadings >= 3 ? 55 : 30;
  }

  private solveVentilation(dt: number): void {
    // Плавный разгон/снижение ГВУ и шиберов
    const rate = dt > 0 ? 1 - Math.exp(-dt * 1.4) : 1;
    this.gvvFreqHz += (this.gvvTargetFreqHz - this.gvvFreqHz) * rate;
    if (this.autoMode) {
      this.regulators.X1 += (this.targetRegulators.X1 - this.regulators.X1) * rate;
      this.regulators.X2 += (this.targetRegulators.X2 - this.regulators.X2) * rate;
    }

    const totalFlow = 90 * (this.gvvFreqHz / 50); // ~90 м³/с при 50 Гц

    // Распределение потоков по ветвям A и B (~50/40 при номинале 90 м³/с)
    const x1Ratio = this.regulators.X1 / 100;
    const x2Ratio = this.regulators.X2 / 100;
    const x1Flow = (1.5 + 9.5 * x1Ratio) * (totalFlow / 90);
    const x2Flow = (1.2 + 8.0 * x2Ratio) * (totalFlow / 90);

    const branchBBaseShare = 0.43 + 0.04 * (x1Ratio - 0.45);
    const flowB1 = totalFlow * branchBBaseShare;
    const flowA2 = totalFlow - flowB1;

    const flowA3 = Math.max(12, flowA2 - x1Flow * 0.55);
    const flowA4 = Math.max(12, flowA3 - x2Flow * 0.45);
    const flowB3 = flowB1 + x1Flow * 0.55;
    const flowB4 = flowB3 + x2Flow * 0.45;

    // Расчёт расхода ВМП-1…ВМП-4
    const scaleGvv = clamp(this.gvvFreqHz / 46, 0.75, 1.18);
    for (const vmp of this.vmps) {
      const def = DRIFT_MAP[vmp.driftId];
      if (!vmp.on) {
        vmp.flowM3s = 1.05;
      } else if (vmp.boost) {
        vmp.flowM3s = 14.2;
      } else {
        vmp.flowM3s = Number((def.nominalFlow * scaleGvv).toFixed(1));
      }
    }

    const flowMap: Record<string, number> = {
      D_S1: totalFlow,
      D_S2: totalFlow,
      A_0: totalFlow,
      A_1: totalFlow,
      A_2a: flowA2,
      A_2b: flowA2,
      A_3: flowA3,
      A_4a: flowA4,
      A_4b: flowA4,
      A_5: flowA4 + 1.5,
      B_1: flowB1,
      B_2: flowB1,
      B_3a: flowB3,
      B_3b: flowB3,
      B_4: flowB4,
      B_5: Math.max(12, totalFlow - (flowA4 + 1.5)),
      X1: x1Flow,
      X2: x2Flow,
      H1: this.vmps[0].flowM3s,
      H2: this.vmps[1].flowM3s,
      H3: this.vmps[2].flowM3s,
      H4: this.vmps[3].flowM3s,
      CH_PUMP: 3.8 * (totalFlow / 90),
      CH_SUB: 4.4 * (totalFlow / 90),
      CH_ORE: 5.8 * (totalFlow / 90),
      CH_REFUGE: 3.4 * (totalFlow / 90),
    };

    for (const [id, d] of this.drifts.entries()) {
      const flow = flowMap[id] ?? d.def.nominalFlow;
      d.flowM3s = flow;
      d.velocityMs = flow / d.def.areaM2;

      // Достаточность воздуха (1.0 = достаточно, 0.5–0.85 = норма, <0.45 = дефицит)
      if (d.def.category === 'heading') {
        const occupied = d.occupiedCount > 0 || d.hasVehicle;
        if (!occupied) {
          d.sufficiency = d.flowM3s >= 6 ? 1.15 : 0.78;
        } else {
          const req = d.hasVehicle ? d.def.minRequiredFlow * 1.15 : d.def.minRequiredFlow;
          d.sufficiency = clamp(d.flowM3s / req, 0.08, 1.35);
        }
      } else {
        d.sufficiency = clamp(d.flowM3s / d.def.minRequiredFlow, 0.25, 1.35);
      }
    }
  }

  // ============================================================================
  // ГАЗОДИНАМИКА (10 м СЕГМЕНТЫ, АДВЕКЦИЯ, РАЗБАВЛЕНИЕ, ЗАТУХАНИЕ — 4 Гц)
  // ============================================================================
  private stepGasPhysics(dt: number): void {
    // 1. Вычисляем среднюю концентрацию на узлах от входящих потоков
    const nodeGas = new Map<string, GasSample>();
    nodeGas.set('S1_SURF', { ...FRESH_AIR });
    nodeGas.set('S1', { ...FRESH_AIR });

    for (const node of MINE_NODES) {
      if (node.id === 'S1_SURF' || node.id === 'S1') continue;
      let totalW = 0;
      let co2 = 0;
      let co = 0;
      let no2 = 0;
      let o2 = 0;
      let dust = 0;

      for (const d of this.drifts.values()) {
        if (d.def.to === node.id && d.def.category !== 'heading' && d.def.category !== 'chamber') {
          const outSeg = d.segments[d.segments.length - 1];
          const w = Math.max(0.5, d.flowM3s);
          totalW += w;
          co2 += outSeg.co2 * w;
          co += outSeg.co * w;
          no2 += outSeg.no2 * w;
          o2 += outSeg.o2 * w;
          dust += outSeg.dust * w;
        } else if (d.def.from === node.id && d.def.category === 'heading') {
          // Обратный поток из тупика в магистральный узел
          const outSeg = d.segments[0];
          const w = Math.max(0.4, d.flowM3s * 0.65);
          totalW += w;
          co2 += outSeg.co2 * w;
          co += outSeg.co * w;
          no2 += outSeg.no2 * w;
          o2 += outSeg.o2 * w;
          dust += outSeg.dust * w;
        }
      }

      if (totalW > 0) {
        nodeGas.set(node.id, {
          co2: co2 / totalW,
          co: co / totalW,
          no2: no2 / totalW,
          o2: o2 / totalW,
          dust: dust / totalW,
        });
      } else {
        nodeGas.set(node.id, { ...FRESH_AIR });
      }
    }

    // 2. Адвекция и разбавление по сегментам каждой выработки
    for (const d of this.drifts.values()) {
      const segs = d.segments;
      const n = segs.length;
      const segLen = d.length / n;
      const prev = segs.map((s) => ({ ...s }));

      if (d.def.category === 'heading') {
        const vmp = this.vmps.find((v) => v.driftId === d.def.id);
        const vmpOn = vmp?.on ?? false;
        const collarGas = nodeGas.get(d.def.from) ?? FRESH_AIR;
        // При включённом ВМП свежий воздух подаётся по трубопроводу к забою (сегмент n-1) и вымывает газ обратно к устью (0)
        const advAlpha = clamp((d.velocityMs * dt) / Math.max(4, segLen) * (vmpOn ? 2.4 : 0.4), 0.01, 0.72);
        const dilution = vmpOn ? (vmp?.boost ? 0.34 : 0.2) * dt * 4 : 0.012 * dt * 4;

        for (let i = 0; i < n; i++) {
          const upstream = i === n - 1 ? collarGas : prev[i + 1];
          const cur = prev[i];
          let co2 = cur.co2 + (upstream.co2 - cur.co2) * advAlpha;
          let co = cur.co + (upstream.co - cur.co) * advAlpha;
          let no2 = cur.no2 + (upstream.no2 - cur.no2) * advAlpha;
          let o2 = cur.o2 + (upstream.o2 - cur.o2) * advAlpha;
          let dust = cur.dust + (upstream.dust - cur.dust) * advAlpha;

          // Разбавление свежим воздухом из трубопровода ВМП
          co2 += (FRESH_AIR.co2 - co2) * dilution;
          co += (FRESH_AIR.co - co) * dilution;
          no2 += (FRESH_AIR.no2 - no2) * dilution;
          o2 += (FRESH_AIR.o2 - o2) * dilution;
          dust += (FRESH_AIR.dust - dust) * dilution;

          // Лёгкий фоновый источник пыли/CO₂ при работе бригады в забое
          if (i >= n - 2 && d.occupiedCount > 0) {
            co2 += 0.012 * dt;
            dust += 0.38 * dt;
          }

          segs[i].co2 = clamp(co2, 0.03, 2.5);
          segs[i].co = clamp(co, 0.2, 85);
          segs[i].no2 = clamp(no2, 0.02, 16);
          segs[i].o2 = clamp(o2, 18.2, 20.95);
          segs[i].dust = clamp(dust, 0.2, 12);
        }
      } else {
        // Сквозная выработка или камера: перенос from → to
        const inGas = nodeGas.get(d.def.from) ?? FRESH_AIR;
        const advAlpha = clamp((d.velocityMs * dt) / Math.max(4, segLen) * 1.45, 0.05, 0.78);
        const decay = 0.045 * dt;

        for (let i = 0; i < n; i++) {
          const upstream = i === 0 ? inGas : prev[i - 1];
          const cur = prev[i];
          let co2 = cur.co2 + (upstream.co2 - cur.co2) * advAlpha;
          let co = cur.co + (upstream.co - cur.co) * advAlpha;
          let no2 = cur.no2 + (upstream.no2 - cur.no2) * advAlpha;
          let o2 = cur.o2 + (upstream.o2 - cur.o2) * advAlpha;
          let dust = cur.dust + (upstream.dust - cur.dust) * advAlpha;

          // Естественное затухание и подмешивание
          co2 += (FRESH_AIR.co2 - co2) * decay;
          co += (FRESH_AIR.co - co) * decay;
          no2 += (FRESH_AIR.no2 - no2) * decay;
          o2 += (FRESH_AIR.o2 - o2) * decay;
          dust += (FRESH_AIR.dust - dust) * decay;

          segs[i].co2 = clamp(co2, 0.03, 2.2);
          segs[i].co = clamp(co, 0.2, 75);
          segs[i].no2 = clamp(no2, 0.02, 14);
          segs[i].o2 = clamp(o2, 18.5, 20.95);
          segs[i].dust = clamp(dust, 0.2, 10);
        }
      }
    }

    // 3. Дизельные выбросы от ПДМ-01 и САМ-01
    for (const v of this.vehicles) {
      const d = this.drifts.get(v.driftId);
      if (!d) continue;
      const a = NODE_MAP[d.def.from];
      const b = NODE_MAP[d.def.to];
      const abx = b.x - a.x;
      const abz = b.z - a.z;
      const lenSq = Math.max(1, abx * abx + abz * abz);
      const t = clamp(((v.x - a.x) * abx + (v.z - a.z) * abz) / lenSq, 0, 0.999);
      const idx = Math.min(d.segments.length - 1, Math.floor(t * d.segments.length));

      // Чем ниже расход в выработке, тем выше локальная прибавка концентрации
      const invFlow = 10 / Math.max(1.0, d.flowM3s);
      const scenarioBoost =
        v.kind === 'pdm' && this.activeScenario === 'co2_alarm' && this.co2AlarmPhase !== 'mitigating'
          ? 2.2
          : 1.0;

      const addCo2 = v.co2Rate * 0.055 * invFlow * scenarioBoost * dt;
      const addCo = v.coRate * 0.075 * invFlow * scenarioBoost * dt;
      const addNo2 = v.no2Rate * 0.075 * invFlow * scenarioBoost * dt;
      const addDust = 0.65 * invFlow * dt;

      for (let k = Math.max(0, idx - 1); k <= Math.min(d.segments.length - 1, idx + 1); k++) {
        const w = k === idx ? 1.0 : 0.45;
        const s = d.segments[k];
        s.co2 = clamp(s.co2 + addCo2 * w, 0.04, 2.2);
        s.co = clamp(s.co + addCo * w, 0.5, 80);
        s.no2 = clamp(s.no2 + addNo2 * w, 0.05, 14);
        s.o2 = clamp(s.o2 - addCo2 * 1.15 * w, 18.4, 20.9);
        s.dust = clamp(s.dust + addDust * w, 0.3, 11);
      }
    }
  }

  private updateExhaustParticles(dt: number): void {
    this.exhaustSpawnAcc += dt;
    if (this.exhaustSpawnAcc >= 0.09) {
      this.exhaustSpawnAcc = 0;
      for (const v of this.vehicles) {
        const slot = this.exhaustParticles.find((p) => !p.active);
        if (!slot) break;
        const d = this.drifts.get(v.driftId);
        // Направление сноса потока воздуха в выработке по 3D-вектору
        let flowDx = 0;
        let flowDy = 0;
        let flowDz = 0;
        if (d) {
          const a = NODE_MAP[d.def.from];
          const b = NODE_MAP[d.def.to];
          const dirSign = d.def.category === 'heading' ? -1 : 1;
          const len3 = Math.max(1, dist3(a.x, a.y, a.z, b.x, b.y, b.z));
          const spd = Math.max(1.2, d.velocityMs * 1.6);
          flowDx = ((b.x - a.x) / len3) * dirSign * spd;
          flowDy = ((b.y - a.y) / len3) * dirSign * spd;
          flowDz = ((b.z - a.z) / len3) * dirSign * spd;
        }
        // Выпуск из задней части машины (учитываем 3D высоту v.y и наклон)
        const backX = Math.sin(v.headingRad) * 3.2;
        const backZ = -Math.cos(v.headingRad) * 3.2;
        slot.active = true;
        slot.x = v.x + backX + (Math.random() - 0.5) * 1.1;
        slot.y = v.y + 1.5 + Math.random() * 0.7;
        slot.z = v.z + backZ + (Math.random() - 0.5) * 1.1;
        slot.vx = flowDx + (Math.random() - 0.5) * 0.7;
        slot.vy = flowDy + 0.18 + Math.random() * 0.2;
        slot.vz = flowDz + (Math.random() - 0.5) * 0.7;
        slot.age = 0;
        slot.maxAge = 2.8 + Math.random() * 1.6;
        slot.intensity = clamp(v.gas.co2 / GAS_THRESHOLDS_DEMO.co2AlarmPct, 0.25, 1.0);
      }
    }

    for (const p of this.exhaustParticles) {
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
    }
  }

  // ============================================================================
  // СВЯЗЬ MINEPASS
  // ============================================================================
  private updateComms(): void {
    // Сначала вычисляем статусы узлов с учётом каскадной потери связи
    const lostByCascade = new Set<string>();
    for (const failedId of this.failedNodeIds) {
      const def = COMMS_CONFIG.find((c) => c.id === failedId);
      if (def?.failImpactNodes) {
        for (const childId of def.failImpactNodes) {
          lostByCascade.add(childId);
        }
      }
      for (const c of COMMS_CONFIG) {
        if (c.parentId === failedId) {
          lostByCascade.add(c.id);
        }
      }
    }

    for (const node of this.commsNodes) {
      node.tagsInZone = 0;
      if (this.failedNodeIds.has(node.def.id)) {
        node.status = 'failed';
        node.latencyMs = 0;
        node.signalDbm = -120;
      } else if (lostByCascade.has(node.def.id)) {
        node.status = 'lost';
        node.latencyMs = 0;
        node.signalDbm = -120;
      } else {
        node.status = 'online';
        const jitter = Math.sin(this.simTimeSec * 2 + node.def.x * 0.05) * 1.4;
        node.latencyMs = Math.max(1, Math.round(node.def.baseLatencyMs + jitter));
        node.signalDbm = Math.round(-54 - (node.def.baseLatencyMs % 14) + jitter);
      }
    }

    // Привязка меток (14 человек + 2 машины) к ближайшему доступному узлу связи
    const assignTag = (agent: {
      x: number;
      y: number;
      z: number;
      commsStatus: 'online' | 'lost';
      lastKnownX: number;
      lastKnownY: number;
      lastKnownZ: number;
      nearestNodeId: string | null;
    }) => {
      let bestNode: CommsNodeState | null = null;
      let bestDist = Infinity;

      for (const node of this.commsNodes) {
        if (node.def.kind === 'dispatch' || node.def.kind === 'server') continue;
        const radius = (node.def.coverageRadius ?? 60) + 18;
        const d = dist3(agent.x, 0, agent.z, node.def.x, 0, node.def.z);
        if (d <= radius && d < bestDist) {
          bestDist = d;
          bestNode = node;
        }
      }

      if (bestNode && bestNode.status === 'online') {
        agent.commsStatus = 'online';
        agent.nearestNodeId = bestNode.def.id;
        agent.lastKnownX = agent.x;
        agent.lastKnownY = agent.y;
        agent.lastKnownZ = agent.z;
        bestNode.tagsInZone++;
      } else if (bestNode && bestNode.status !== 'online') {
        // В зоне отказавшего узла — ищем резервный online в радиусе 58 м, иначе потеря связи
        let fallback: CommsNodeState | null = null;
        let fbDist = 58;
        for (const node of this.commsNodes) {
          if (node.status !== 'online' || node.def.kind === 'dispatch' || node.def.kind === 'server') continue;
          const d = dist3(agent.x, 0, agent.z, node.def.x, 0, node.def.z);
          if (d < fbDist) {
            fbDist = d;
            fallback = node;
          }
        }
        if (fallback) {
          agent.commsStatus = 'online';
          agent.nearestNodeId = fallback.def.id;
          agent.lastKnownX = agent.x;
          agent.lastKnownY = agent.y;
          agent.lastKnownZ = agent.z;
          fallback.tagsInZone++;
        } else {
          agent.commsStatus = 'lost';
          agent.nearestNodeId = bestNode.def.id;
        }
      } else {
        // Редкий участок между зонами — привязываем к ближайшему online-коммутатору
        let nearestOnline: CommsNodeState | null = null;
        let minD = Infinity;
        for (const node of this.commsNodes) {
          if (node.status !== 'online' || node.def.kind === 'dispatch' || node.def.kind === 'server') continue;
          const d = dist3(agent.x, 0, agent.z, node.def.x, 0, node.def.z);
          if (d < minD) {
            minD = d;
            nearestOnline = node;
          }
        }
        if (nearestOnline && minD < 110) {
          agent.commsStatus = 'online';
          agent.nearestNodeId = nearestOnline.def.id;
          agent.lastKnownX = agent.x;
          agent.lastKnownY = agent.y;
          agent.lastKnownZ = agent.z;
          nearestOnline.tagsInZone++;
        } else {
          agent.commsStatus = 'lost';
        }
      }
    };

    for (const w of this.workers) assignTag(w);
    for (const v of this.vehicles) assignTag(v);
  }

  // ============================================================================
  // СТАЦИОНАРНЫЕ ДАТЧИКИ
  // ============================================================================
  private updateSensors(): void {
    const T = GAS_THRESHOLDS_DEMO;
    const gvvFlow = 90 * (this.gvvFreqHz / 50);
    const gvvPressure = Math.round(1850 * Math.pow(this.gvvFreqHz / 50, 2));
    const gvvTemp = (16.2 + (this.gvvFreqHz - 30) * 0.045).toFixed(1);

    this.sensors = SENSORS_CONFIG.map((def) => {
      const d = this.drifts.get(def.driftId);
      const a = NODE_MAP[d?.def.from ?? 'S1'];
      const b = NODE_MAP[d?.def.to ?? 'J1'];
      const x = a.x + (b.x - a.x) * def.t;
      const y = a.y + (b.y - a.y) * def.t + (def.offsetY ?? 5);
      const z = a.z + (b.z - a.z) * def.t;

      let status: AlarmLevel = 'normal';
      let primaryText = '';
      let secondaryText = '';

      if (d) {
        const segIdx = Math.min(d.segments.length - 1, Math.floor(def.t * d.segments.length));
        const g = d.segments[segIdx];
        // Для тупиковых газовых станций показываем максимум по тупику для наглядной сигнализации
        const peakGas =
          d.def.category === 'heading'
            ? d.segments.reduce(
                (acc, s) => ({
                  co2: Math.max(acc.co2, s.co2),
                  co: Math.max(acc.co, s.co),
                  no2: Math.max(acc.no2, s.no2),
                  o2: Math.min(acc.o2, s.o2),
                  dust: Math.max(acc.dust, s.dust),
                }),
                { ...g }
              )
            : g;

        if (def.kind === 'gas') {
          if (
            peakGas.co2 >= T.co2AlarmPct ||
            peakGas.co >= T.coAlarmPpm ||
            peakGas.no2 >= T.no2AlarmPpm
          ) {
            status = 'alarm';
          } else if (
            peakGas.co2 >= T.co2WarnPct ||
            peakGas.co >= T.coWarnPpm ||
            peakGas.no2 >= T.no2WarnPpm ||
            peakGas.o2 < T.o2WarnMinPct
          ) {
            status = 'warn';
          }
          primaryText = `CO₂ ${peakGas.co2.toFixed(2)}% · O₂ ${peakGas.o2.toFixed(1)}%`;
          secondaryText = `CO ${peakGas.co.toFixed(0)} · NO₂ ${peakGas.no2.toFixed(1)} ppm`;
        } else if (def.kind === 'dust') {
          if (peakGas.dust >= T.dustAlarmMgM3) status = 'alarm';
          else if (peakGas.dust >= T.dustWarnMgM3) status = 'warn';
          primaryText = `Пыль ${peakGas.dust.toFixed(1)} мг/м³`;
          secondaryText = status === 'normal' ? 'Норма' : 'Превышение';
        } else if (def.kind === 'anemometer') {
          const occupiedHeading = d.def.category === 'heading' && (d.occupiedCount > 0 || d.hasVehicle);
          if (occupiedHeading && d.velocityMs < T.minAirVelocityOccupiedMs) {
            status = 'alarm';
          } else if (d.def.category === 'heading' && d.occupiedCount > 0 && d.velocityMs < 0.4) {
            status = 'warn';
          }
          primaryText = `${d.velocityMs.toFixed(2)} м/с`;
          secondaryText = `${d.flowM3s.toFixed(1)} м³/с`;
        } else if (def.kind === 'gvv') {
          status = this.co2AlarmPhase === 'mitigating' ? 'warn' : 'normal';
          primaryText = `${gvvPressure} Па · ${gvvTemp}°C`;
          secondaryText = `ГВУ ${gvvFlow.toFixed(1)} м³/с`;
        }
      }

      return { def, x, y, z, status, primaryText, secondaryText };
    });
  }

  public getSnapshot(): SimulationSnapshot {
    const gvvFlowM3s = 90 * (this.gvvFreqHz / 50);
    const gvvNominalPowerKw = 320;
    const gvvPowerKw = gvvNominalPowerKw * Math.pow(this.gvvFreqHz / 50, 3);
    const gvvSavingsPct = Math.max(0, Math.round((1 - gvvPowerKw / gvvNominalPowerKw) * 100));
    const gvvPressurePa = Math.round(1850 * Math.pow(this.gvvFreqHz / 50, 2));
    const gvvTempC = Number((16.2 + (this.gvvFreqHz - 30) * 0.045).toFixed(1));

    const onlineWorkers = this.workers.filter((w) => w.commsStatus === 'online').length;
    const onlineVehicles = this.vehicles.filter((v) => v.commsStatus === 'online').length;

    // Группировка людей и техники по зонам для панели MinePass
    const zoneMap = new Map<string, { workers: number; vehicles: number }>();
    for (const w of this.workers) {
      const z = zoneMap.get(w.zone) ?? { workers: 0, vehicles: 0 };
      z.workers++;
      zoneMap.set(w.zone, z);
    }
    for (const v of this.vehicles) {
      const z = zoneMap.get(v.zone) ?? { workers: 0, vehicles: 0 };
      z.vehicles++;
      zoneMap.set(v.zone, z);
    }
    const zoneCounts = Array.from(zoneMap.entries())
      .map(([zone, counts]) => ({ zone, ...counts }))
      .sort((a, b) => b.workers + b.vehicles - (a.workers + a.vehicles));

    const evacuationRouteWorld: [number, number, number][] = this.evacuationRouteNodes.map((nid) => {
      const n = NODE_MAP[nid];
      return [n.x, n.y + 0.5, -n.z];
    });

    return {
      simTimeSec: this.simTimeSec,
      simClockStr: formatSimClock(this.simTimeSec),
      speedMultiplier: this.speedMultiplier,
      activeScenario: this.activeScenario,
      co2AlarmPhase: this.co2AlarmPhase,
      evacuationRouteWorld,
      ventilation: {
        autoMode: this.autoMode,
        gvvFreqHz: Number(this.gvvFreqHz.toFixed(1)),
        gvvTargetFreqHz: Number(this.gvvTargetFreqHz.toFixed(1)),
        gvvFlowM3s: Number(gvvFlowM3s.toFixed(1)),
        gvvPowerKw: Math.round(gvvPowerKw),
        gvvNominalPowerKw,
        gvvSavingsPct,
        gvvPressurePa,
        gvvTempC,
        regulators: {
          X1: Math.round(this.regulators.X1),
          X2: Math.round(this.regulators.X2),
        },
        vmps: this.vmps.map((v) => ({ ...v })),
      },
      workers: this.workers.map((w) => ({ ...w, gas: { ...w.gas } })),
      vehicles: this.vehicles.map((v) => ({ ...v, gas: { ...v.gas } })),
      sensors: this.sensors.map((s) => ({ ...s })),
      commsNodes: this.commsNodes.map((c) => ({ ...c })),
      events: this.events.slice(0, 40),
      onlineTagsCount: onlineWorkers + onlineVehicles,
      totalTagsCount: this.workers.length + this.vehicles.length,
      zoneCounts,
    };
  }
}

export { ROLE_CONFIG };
