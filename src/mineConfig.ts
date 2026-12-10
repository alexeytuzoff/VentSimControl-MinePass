/**
 * Редактируемые JSON-константы 3D-демонстрации горизонта шахты:
 * «Alpha-Safety MinePass + Ventsim Control».
 *
 * Система координат (в метрах):
 *  x — на восток (+X)
 *  z — на север (в Three.js проецируется в -Z, чтобы север был «вверх/вглубь» плана)
 *  y — вверх (+Y); рабочий горизонт y = 0, дневная поверхность y = 150.
 */

export type DriftCategory = 'shaft' | 'mainA' | 'branchB' | 'regulator' | 'heading' | 'chamber';
export type WorkerRole =
  | 'miner'
  | 'electrician'
  | 'mechanic'
  | 'blaster'
  | 'supervisor'
  | 'surveyor';
export type SensorKind = 'gas' | 'dust' | 'anemometer' | 'gvv';
export type CommsNodeKind = 'dispatch' | 'server' | 'switch' | 'ap';

export interface MineNodeDef {
  id: string;
  label: string;
  x: number;
  y: number;
  z: number;
  kind: 'shaft' | 'junction' | 'face' | 'chamber' | 'surface';
  showLabel?: boolean;
}

export interface MineDriftDef {
  id: string;
  name: string;
  from: string;
  to: string;
  category: DriftCategory;
  radius: number; // м (сечение выработки 4–5 м => радиус ~2.2–2.5 м, стволы ~3.5 м)
  areaM2: number; // площадь поперечного сечения, м²
  nominalFlow: number; // номинальный расход, м³/с
  minRequiredFlow: number; // минимальный требуемый расход при наличии людей/техники
  hasDucting?: boolean; // трубопровод ВМП внутри тупикового забоя
  vmpId?: string;
  regulatorId?: 'X1' | 'X2';
  showFlowLabel?: boolean;
  zoneName: string;
}

export interface GasThresholdsDef {
  isDemo: boolean;
  co2WarnPct: number;
  co2AlarmPct: number;
  coWarnPpm: number;
  coAlarmPpm: number;
  no2WarnPpm: number;
  no2AlarmPpm: number;
  o2WarnMinPct: number;
  dustWarnMgM3: number;
  dustAlarmMgM3: number;
  minAirVelocityOccupiedMs: number;
}

export interface RouteStop {
  nodeId: string;
  waitSec?: number;
}

export interface WorkerDef {
  id: string;
  name: string;
  role: WorkerRole;
  startDriftOffset: number;
  speedMs: number;
  route: RouteStop[];
}

export interface VehicleDef {
  id: string;
  name: string;
  kind: 'pdm' | 'truck';
  speedMs: number;
  co2Rate: number; // условная интенсивность выброса CO₂ (%·м³/с экв.)
  coRate: number;
  no2Rate: number;
  route: RouteStop[];
}

export interface SensorDef {
  id: string;
  label: string;
  kind: SensorKind;
  driftId: string;
  t: number; // 0..1 вдоль выработки
  offsetY?: number;
  zone: string;
}

export interface CommsNodeDef {
  id: string;
  label: string;
  kind: CommsNodeKind;
  x: number;
  y: number;
  z: number;
  parentId: string | null;
  coverageRadius?: number;
  baseLatencyMs: number;
  zone: string;
  failImpactNodes?: string[];
}

export interface CameraPresetDef {
  id: string;
  label: string;
  position: [number, number, number]; // в шахтных координатах [x, y, z]
  target: [number, number, number];
}

export type RoadmapTaskStatus = 'not_started' | 'in_progress' | 'done';
export type RoadmapPriority = 'Высокий' | 'Средний' | 'Низкий';
export type RoadmapContourFilter = 'all' | 'User Net' | 'Service Net' | '3D' | 'Commtac.net';

export interface RoadmapStageDef {
  id: 1 | 2 | 3 | 4;
  title: string;
  shortTitle: string;
  color: string;
  syncSummary: string;
}

export interface RoadmapTaskDef {
  id: string;
  stage: 1 | 2 | 3 | 4;
  title: string;
  contour: string;
  contourTags: Exclude<RoadmapContourFilter, 'all'>[];
  role: string;
  priority: RoadmapPriority;
  status: RoadmapTaskStatus;
  startOffset: number; // день старта (0..38)
  duration: number; // длительность в днях
  artifact: string;
  dependencies: string[];
}

export interface IntegrationRoadmapDef {
  title: string;
  startDate: string;
  durationDays: number;
  pollIntervalSec: number;
  stages: RoadmapStageDef[];
  tasks: RoadmapTaskDef[];
}

// ============================================================================
// 1. УСТАВКИ ГАЗОВ И ВЕНТИЛЯЦИИ (ДЕМО)
// ============================================================================
export const GAS_THRESHOLDS_DEMO: GasThresholdsDef = {
  isDemo: true,
  co2WarnPct: 0.5,
  co2AlarmPct: 1.0,
  coWarnPpm: 20,
  coAlarmPpm: 30,
  no2WarnPpm: 3,
  no2AlarmPpm: 5,
  o2WarnMinPct: 19.5,
  dustWarnMgM3: 3,
  dustAlarmMgM3: 6,
  minAirVelocityOccupiedMs: 0.25,
};

// ============================================================================
// 2. РОЛИ ПЕРСОНАЛА (ЦВЕТА И НАЗВАНИЯ)
// ============================================================================
export const ROLE_CONFIG: Record<
  WorkerRole,
  { label: string; color: string; helmetColor: string }
> = {
  miner: { label: 'Горнорабочий', color: '#38bdf8', helmetColor: '#facc15' },
  electrician: { label: 'Электрослесарь', color: '#facc15', helmetColor: '#fde047' },
  mechanic: { label: 'Механик', color: '#fb923c', helmetColor: '#fb923c' },
  blaster: { label: 'Взрывник', color: '#f87171', helmetColor: '#ef4444' },
  supervisor: { label: 'Начальник смены', color: '#f1f5f9', helmetColor: '#ffffff' },
  surveyor: { label: 'Маркшейдер', color: '#c084fc', helmetColor: '#a855f7' },
};

// ============================================================================
// 3. УЗЛЫ ГОРИЗОНТА И ПОВЕРХНОСТИ (МЕТРЫ: X ВОСТОК, Y ВВЕРХ С 3D-УКЛОНАМИ, Z СЕВЕР)
// ============================================================================
export const MINE_NODES: MineNodeDef[] = [
  // Поверхность (y = 150)
  { id: 'S1_SURF', label: 'Ствол S1 (устье / копёр)', x: 0, y: 150, z: 0, kind: 'surface', showLabel: true },
  { id: 'S2_SURF', label: 'ГВУ / Ствол S2', x: 700, y: 150, z: 60, kind: 'surface', showLabel: true },

  // Главная откаточная A (плавный уклон от S1(0) к J4(-18), затем к S2(-14))
  { id: 'S1', label: 'S1 (приток)', x: 0, y: 0, z: 0, kind: 'shaft', showLabel: true },
  { id: 'C_PUMP_J', label: 'Узел насосной', x: 75, y: -2, z: 0, kind: 'junction', showLabel: false },
  { id: 'J1', label: 'J1', x: 150, y: -4, z: 0, kind: 'junction', showLabel: true },
  { id: 'C_SUB_J', label: 'Узел подстанции', x: 225, y: -7, z: 0, kind: 'junction', showLabel: false },
  { id: 'J2', label: 'J2', x: 300, y: -10, z: 0, kind: 'junction', showLabel: true },
  { id: 'J3', label: 'J3', x: 450, y: -15, z: 0, kind: 'junction', showLabel: true },
  { id: 'C_REF_J', label: 'Узел убежища', x: 520, y: -16.4, z: 0, kind: 'junction', showLabel: false },
  { id: 'J4', label: 'J4', x: 600, y: -18, z: 0, kind: 'junction', showLabel: true },
  { id: 'S2', label: 'S2 (исходящая)', x: 700, y: -14, z: 60, kind: 'shaft', showLabel: true },

  // Параллельная ветвь B (другой уровень: K1=-14, K2=-22, K3=-18)
  { id: 'B0', label: 'B0', x: 150, y: -9, z: 120, kind: 'junction', showLabel: true },
  { id: 'K1', label: 'K1', x: 300, y: -14, z: 120, kind: 'junction', showLabel: true },
  { id: 'C_ORE_J', label: 'Погрузка', x: 375, y: -18, z: 120, kind: 'junction', showLabel: false },
  { id: 'K2', label: 'K2', x: 450, y: -22, z: 120, kind: 'junction', showLabel: true },
  { id: 'K3', label: 'K3', x: 600, y: -18, z: 120, kind: 'junction', showLabel: true },

  // Тупиковые забои H1–H4 с 3D-уклонами
  { id: 'H1_FACE', label: 'Тупик H1', x: 300, y: -18, z: -90, kind: 'face', showLabel: true },
  { id: 'H2_FACE', label: 'Тупик H2', x: 450, y: -11, z: -70, kind: 'face', showLabel: true },
  { id: 'H3_FACE', label: 'Тупик H3', x: 300, y: -30, z: 210, kind: 'face', showLabel: true },
  { id: 'H4_FACE', label: 'Тупик H4', x: 450, y: -28, z: 190, kind: 'face', showLabel: true },

  // Камеры (привязаны к высотным отметкам сопряжений)
  { id: 'PUMP_END', label: 'Насосная', x: 75, y: -2.5, z: -30, kind: 'chamber', showLabel: true },
  { id: 'SUB_END', label: 'Подстанция', x: 225, y: -7, z: 30, kind: 'chamber', showLabel: true },
  { id: 'ORE_END', label: 'Рудоспуск', x: 375, y: -19.5, z: 160, kind: 'chamber', showLabel: true },
  { id: 'REFUGE_END', label: 'Refuge-камера', x: 520, y: -16.4, z: -25, kind: 'chamber', showLabel: true },
];

// ============================================================================
// 4. ВЫРАБОТКИ, СТВОЛЫ, ПЕРЕМЫЧКИ, ТУПИКИ И КАМЕРЫ
// ============================================================================
export const MINE_DRIFTS: MineDriftDef[] = [
  // Стволы
  {
    id: 'D_S1',
    name: 'Ствол нагнетания S1',
    from: 'S1_SURF',
    to: 'S1',
    category: 'shaft',
    radius: 3.6,
    areaM2: 38,
    nominalFlow: 90,
    minRequiredFlow: 55,
    showFlowLabel: true,
    zoneName: 'Ствол S1',
  },
  {
    id: 'D_S2',
    name: 'Вентиляционный ствол S2',
    from: 'S2',
    to: 'S2_SURF',
    category: 'shaft',
    radius: 3.8,
    areaM2: 40,
    nominalFlow: 90,
    minRequiredFlow: 55,
    showFlowLabel: true,
    zoneName: 'Ствол S2 / ГВУ',
  },

  // Главная откаточная A
  {
    id: 'A_0',
    name: 'Главная A (S1–Насосная)',
    from: 'S1',
    to: 'C_PUMP_J',
    category: 'mainA',
    radius: 2.5,
    areaM2: 20,
    nominalFlow: 90,
    minRequiredFlow: 55,
    showFlowLabel: false,
    zoneName: 'Главная A (S1–J1)',
  },
  {
    id: 'A_1',
    name: 'Главная A (Насосная–J1)',
    from: 'C_PUMP_J',
    to: 'J1',
    category: 'mainA',
    radius: 2.5,
    areaM2: 20,
    nominalFlow: 90,
    minRequiredFlow: 55,
    showFlowLabel: true,
    zoneName: 'Главная A (S1–J1)',
  },
  {
    id: 'A_2a',
    name: 'Главная A (J1–Подст.)',
    from: 'J1',
    to: 'C_SUB_J',
    category: 'mainA',
    radius: 2.4,
    areaM2: 18,
    nominalFlow: 50,
    minRequiredFlow: 30,
    showFlowLabel: false,
    zoneName: 'Главная A (J1–J2)',
  },
  {
    id: 'A_2b',
    name: 'Главная A (Подст.–J2)',
    from: 'C_SUB_J',
    to: 'J2',
    category: 'mainA',
    radius: 2.4,
    areaM2: 18,
    nominalFlow: 50,
    minRequiredFlow: 30,
    showFlowLabel: true,
    zoneName: 'Главная A (J1–J2)',
  },
  {
    id: 'A_3',
    name: 'Главная A (J2–J3)',
    from: 'J2',
    to: 'J3',
    category: 'mainA',
    radius: 2.4,
    areaM2: 18,
    nominalFlow: 46,
    minRequiredFlow: 28,
    showFlowLabel: true,
    zoneName: 'Главная A (J2–J3)',
  },
  {
    id: 'A_4a',
    name: 'Главная A (J3–Убеж.)',
    from: 'J3',
    to: 'C_REF_J',
    category: 'mainA',
    radius: 2.4,
    areaM2: 18,
    nominalFlow: 43,
    minRequiredFlow: 26,
    showFlowLabel: false,
    zoneName: 'Главная A (J3–J4)',
  },
  {
    id: 'A_4b',
    name: 'Главная A (Убеж.–J4)',
    from: 'C_REF_J',
    to: 'J4',
    category: 'mainA',
    radius: 2.4,
    areaM2: 18,
    nominalFlow: 43,
    minRequiredFlow: 26,
    showFlowLabel: false,
    zoneName: 'Главная A (J3–J4)',
  },
  {
    id: 'A_5',
    name: 'Сбойка J4–S2',
    from: 'J4',
    to: 'S2',
    category: 'mainA',
    radius: 2.5,
    areaM2: 20,
    nominalFlow: 45,
    minRequiredFlow: 28,
    showFlowLabel: true,
    zoneName: 'Исходящая A (J4–S2)',
  },

  // Параллельная ветвь B
  {
    id: 'B_1',
    name: 'Ветвь B (J1–B0)',
    from: 'J1',
    to: 'B0',
    category: 'branchB',
    radius: 2.3,
    areaM2: 16,
    nominalFlow: 40,
    minRequiredFlow: 22,
    showFlowLabel: true,
    zoneName: 'Ветвь B (J1–K1)',
  },
  {
    id: 'B_2',
    name: 'Ветвь B (B0–K1)',
    from: 'B0',
    to: 'K1',
    category: 'branchB',
    radius: 2.3,
    areaM2: 16,
    nominalFlow: 40,
    minRequiredFlow: 22,
    showFlowLabel: false,
    zoneName: 'Ветвь B (J1–K1)',
  },
  {
    id: 'B_3a',
    name: 'Ветвь B (K1–Рудоспуск)',
    from: 'K1',
    to: 'C_ORE_J',
    category: 'branchB',
    radius: 2.3,
    areaM2: 16,
    nominalFlow: 44,
    minRequiredFlow: 24,
    showFlowLabel: false,
    zoneName: 'Ветвь B (K1–K2)',
  },
  {
    id: 'B_3b',
    name: 'Ветвь B (Рудоспуск–K2)',
    from: 'C_ORE_J',
    to: 'K2',
    category: 'branchB',
    radius: 2.3,
    areaM2: 16,
    nominalFlow: 44,
    minRequiredFlow: 24,
    showFlowLabel: true,
    zoneName: 'Ветвь B (K1–K2)',
  },
  {
    id: 'B_4',
    name: 'Ветвь B (K2–K3)',
    from: 'K2',
    to: 'K3',
    category: 'branchB',
    radius: 2.3,
    areaM2: 16,
    nominalFlow: 45,
    minRequiredFlow: 25,
    showFlowLabel: false,
    zoneName: 'Ветвь B (K2–K3)',
  },
  {
    id: 'B_5',
    name: 'Сбойка K3–S2',
    from: 'K3',
    to: 'S2',
    category: 'branchB',
    radius: 2.4,
    areaM2: 18,
    nominalFlow: 45,
    minRequiredFlow: 25,
    showFlowLabel: true,
    zoneName: 'Исходящая B (K3–S2)',
  },

  // Перемычки с регуляторами (шиберами)
  {
    id: 'X1',
    name: 'Перемычка X1 (J2–K1)',
    from: 'J2',
    to: 'K1',
    category: 'regulator',
    radius: 2.1,
    areaM2: 14,
    nominalFlow: 6,
    minRequiredFlow: 2,
    regulatorId: 'X1',
    showFlowLabel: true,
    zoneName: 'Перемычка X1',
  },
  {
    id: 'X2',
    name: 'Перемычка X2 (J3–K2)',
    from: 'J3',
    to: 'K2',
    category: 'regulator',
    radius: 2.1,
    areaM2: 14,
    nominalFlow: 5,
    minRequiredFlow: 2,
    regulatorId: 'X2',
    showFlowLabel: true,
    zoneName: 'Перемычка X2',
  },

  // Тупиковые забои H1–H4 (с ВМП и вентиляционным трубопроводом)
  {
    id: 'H1',
    name: 'Тупиковый забой H1',
    from: 'J2',
    to: 'H1_FACE',
    category: 'heading',
    radius: 2.15,
    areaM2: 15,
    nominalFlow: 9.5,
    minRequiredFlow: 6.5,
    hasDucting: true,
    vmpId: 'ВМП-1',
    showFlowLabel: true,
    zoneName: 'Тупик H1',
  },
  {
    id: 'H2',
    name: 'Тупиковый забой H2',
    from: 'J3',
    to: 'H2_FACE',
    category: 'heading',
    radius: 2.15,
    areaM2: 15,
    nominalFlow: 8.8,
    minRequiredFlow: 6.0,
    hasDucting: true,
    vmpId: 'ВМП-2',
    showFlowLabel: true,
    zoneName: 'Тупик H2',
  },
  {
    id: 'H3',
    name: 'Тупиковый забой H3',
    from: 'K1',
    to: 'H3_FACE',
    category: 'heading',
    radius: 2.25,
    areaM2: 16,
    nominalFlow: 10.6,
    minRequiredFlow: 7.5,
    hasDucting: true,
    vmpId: 'ВМП-3',
    showFlowLabel: true,
    zoneName: 'Тупик H3',
  },
  {
    id: 'H4',
    name: 'Тупиковый забой H4',
    from: 'K2',
    to: 'H4_FACE',
    category: 'heading',
    radius: 2.2,
    areaM2: 16,
    nominalFlow: 9.8,
    minRequiredFlow: 7.0,
    hasDucting: true,
    vmpId: 'ВМП-4',
    showFlowLabel: true,
    zoneName: 'Тупик H4',
  },

  // Камеры
  {
    id: 'CH_PUMP',
    name: 'Насосная камера',
    from: 'C_PUMP_J',
    to: 'PUMP_END',
    category: 'chamber',
    radius: 2.6,
    areaM2: 20,
    nominalFlow: 4.0,
    minRequiredFlow: 2.0,
    showFlowLabel: false,
    zoneName: 'Насосная',
  },
  {
    id: 'CH_SUB',
    name: 'Электроподстанция',
    from: 'C_SUB_J',
    to: 'SUB_END',
    category: 'chamber',
    radius: 2.6,
    areaM2: 20,
    nominalFlow: 4.5,
    minRequiredFlow: 2.5,
    showFlowLabel: false,
    zoneName: 'Подстанция',
  },
  {
    id: 'CH_ORE',
    name: 'Рудоспуск и погрузка',
    from: 'C_ORE_J',
    to: 'ORE_END',
    category: 'chamber',
    radius: 2.7,
    areaM2: 22,
    nominalFlow: 6.0,
    minRequiredFlow: 3.5,
    showFlowLabel: false,
    zoneName: 'Рудоспуск',
  },
  {
    id: 'CH_REFUGE',
    name: 'Refuge-камера (убежище)',
    from: 'C_REF_J',
    to: 'REFUGE_END',
    category: 'chamber',
    radius: 2.5,
    areaM2: 18,
    nominalFlow: 3.5,
    minRequiredFlow: 2.0,
    showFlowLabel: false,
    zoneName: 'Refuge-камера',
  },
];

// ============================================================================
// 5. ПЕРСОНАЛ (14 ФИГУРОК: Ч-01…Ч-14) И МАРШРУТЫ С ОСТАНОВКАМИ 10–15 С
// ============================================================================
export const WORKERS_CONFIG: WorkerDef[] = [
  // Тупик H1 (2 чел.)
  {
    id: 'Ч-01',
    name: 'Иванов А.С.',
    role: 'miner',
    startDriftOffset: 0.15,
    speedMs: 5.2,
    route: [
      { nodeId: 'J2', waitSec: 4 },
      { nodeId: 'H1_FACE', waitSec: 13 },
      { nodeId: 'J2', waitSec: 8 },
      { nodeId: 'C_SUB_J', waitSec: 5 },
    ],
  },
  {
    id: 'Ч-02',
    name: 'Петров В.И.',
    role: 'blaster',
    startDriftOffset: 0.35,
    speedMs: 4.9,
    route: [
      { nodeId: 'J2', waitSec: 6 },
      { nodeId: 'H1_FACE', waitSec: 12 },
      { nodeId: 'J2', waitSec: 9 },
      { nodeId: 'J3', waitSec: 4 },
    ],
  },

  // Тупик H2 (2 чел.)
  {
    id: 'Ч-03',
    name: 'Сидоров Д.К.',
    role: 'miner',
    startDriftOffset: 0.5,
    speedMs: 5.0,
    route: [
      { nodeId: 'J3', waitSec: 10 },
      { nodeId: 'H2_FACE', waitSec: 14 },
      { nodeId: 'J3', waitSec: 11 },
      { nodeId: 'C_REF_J', waitSec: 5 },
    ],
  },
  {
    id: 'Ч-04',
    name: 'Кузнецов О.П.',
    role: 'mechanic',
    startDriftOffset: 0.2,
    speedMs: 5.1,
    route: [
      { nodeId: 'J3', waitSec: 12 },
      { nodeId: 'H2_FACE', waitSec: 11 },
      { nodeId: 'J3', waitSec: 10 },
      { nodeId: 'J2', waitSec: 4 },
    ],
  },

  // Тупик H3 (2 чел. + периодически заходит маркшейдер Ч-11)
  {
    id: 'Ч-05',
    name: 'Соколов М.В.',
    role: 'miner',
    startDriftOffset: 0.72,
    speedMs: 5.3,
    route: [
      { nodeId: 'K1', waitSec: 3 },
      { nodeId: 'H3_FACE', waitSec: 14 },
      { nodeId: 'K1', waitSec: 7 },
      { nodeId: 'C_ORE_J', waitSec: 5 },
    ],
  },
  {
    id: 'Ч-06',
    name: 'Морозов Е.Н.',
    role: 'blaster',
    startDriftOffset: 0.62,
    speedMs: 5.0,
    route: [
      { nodeId: 'K1', waitSec: 4 },
      { nodeId: 'H3_FACE', waitSec: 15 },
      { nodeId: 'K1', waitSec: 8 },
      { nodeId: 'B0', waitSec: 4 },
    ],
  },

  // Тупик H4 (2 чел.)
  {
    id: 'Ч-07',
    name: 'Волков Р.А.',
    role: 'miner',
    startDriftOffset: 0.1,
    speedMs: 5.1,
    route: [
      { nodeId: 'K2', waitSec: 14 },
      { nodeId: 'H4_FACE', waitSec: 13 },
      { nodeId: 'K2', waitSec: 12 },
      { nodeId: 'C_ORE_J', waitSec: 5 },
    ],
  },
  {
    id: 'Ч-08',
    name: 'Орлов И.Т.',
    role: 'miner',
    startDriftOffset: 0.28,
    speedMs: 4.8,
    route: [
      { nodeId: 'K2', waitSec: 16 },
      { nodeId: 'H4_FACE', waitSec: 12 },
      { nodeId: 'K2', waitSec: 11 },
      { nodeId: 'K3', waitSec: 4 },
    ],
  },

  // Перемычки X1 и X2 (2 чел.)
  {
    id: 'Ч-09',
    name: 'Лебедев С.Г.',
    role: 'mechanic',
    startDriftOffset: 0.45,
    speedMs: 4.6,
    route: [
      { nodeId: 'J2', waitSec: 4 },
      { nodeId: 'K1', waitSec: 12 },
      { nodeId: 'J2', waitSec: 11 },
    ],
  },
  {
    id: 'Ч-10',
    name: 'Новиков П.Л.',
    role: 'surveyor',
    startDriftOffset: 0.55,
    speedMs: 4.7,
    route: [
      { nodeId: 'J3', waitSec: 5 },
      { nodeId: 'K2', waitSec: 12 },
      { nodeId: 'C_ORE_J', waitSec: 6 },
      { nodeId: 'K1', waitSec: 4 },
      { nodeId: 'H3_FACE', waitSec: 10 },
      { nodeId: 'K1', waitSec: 3 },
      { nodeId: 'K2', waitSec: 4 },
    ],
  },

  // Электрослесарь в подстанции (1 чел.)
  {
    id: 'Ч-11',
    name: 'Козлов А.Д.',
    role: 'electrician',
    startDriftOffset: 0.5,
    speedMs: 4.5,
    route: [
      { nodeId: 'SUB_END', waitSec: 15 },
      { nodeId: 'C_SUB_J', waitSec: 4 },
      { nodeId: 'J1', waitSec: 5 },
      { nodeId: 'C_SUB_J', waitSec: 2 },
    ],
  },

  // Начальник смены: обход A и B по кругу (1 чел.)
  {
    id: 'Ч-12',
    name: 'Фёдоров К.М.',
    role: 'supervisor',
    startDriftOffset: 0.12,
    speedMs: 5.8,
    route: [
      { nodeId: 'J1', waitSec: 4 },
      { nodeId: 'J2', waitSec: 5 },
      { nodeId: 'J3', waitSec: 5 },
      { nodeId: 'J4', waitSec: 4 },
      { nodeId: 'S2', waitSec: 4 },
      { nodeId: 'K3', waitSec: 3 },
      { nodeId: 'K2', waitSec: 5 },
      { nodeId: 'K1', waitSec: 5 },
      { nodeId: 'B0', waitSec: 3 },
    ],
  },

  // Пара идёт к стволу S1 и обратно (2 чел.)
  {
    id: 'Ч-13',
    name: 'Громов Н.В.',
    role: 'miner',
    startDriftOffset: 0.25,
    speedMs: 4.9,
    route: [
      { nodeId: 'S1', waitSec: 11 },
      { nodeId: 'C_PUMP_J', waitSec: 4 },
      { nodeId: 'PUMP_END', waitSec: 10 },
      { nodeId: 'C_PUMP_J', waitSec: 2 },
      { nodeId: 'J1', waitSec: 6 },
    ],
  },
  {
    id: 'Ч-14',
    name: 'Белов Т.Р.',
    role: 'surveyor',
    startDriftOffset: 0.4,
    speedMs: 4.8,
    route: [
      { nodeId: 'S1', waitSec: 10 },
      { nodeId: 'J1', waitSec: 5 },
      { nodeId: 'C_SUB_J', waitSec: 4 },
      { nodeId: 'J2', waitSec: 6 },
      { nodeId: 'J1', waitSec: 3 },
    ],
  },
];

// ============================================================================
// 6. ДИЗЕЛЬНАЯ ТЕХНИКА (2 ЕДИНИЦЫ: ПДМ И ШАХТНЫЙ САМОСВАЛ)
// ============================================================================
export const VEHICLES_CONFIG: VehicleDef[] = [
  {
    id: 'ПДМ-01',
    name: 'ПДМ (погрузочно-доставочная)',
    kind: 'pdm',
    speedMs: 9.5,
    co2Rate: 0.85,
    coRate: 26,
    no2Rate: 4.2,
    route: [
      { nodeId: 'H3_FACE', waitSec: 7 },
      { nodeId: 'K1', waitSec: 1 },
      { nodeId: 'C_ORE_J', waitSec: 1 },
      { nodeId: 'ORE_END', waitSec: 5 },
      { nodeId: 'C_ORE_J', waitSec: 1 },
      { nodeId: 'K2', waitSec: 1 },
      { nodeId: 'H4_FACE', waitSec: 7 },
      { nodeId: 'K2', waitSec: 1 },
      { nodeId: 'C_ORE_J', waitSec: 1 },
      { nodeId: 'ORE_END', waitSec: 5 },
      { nodeId: 'C_ORE_J', waitSec: 1 },
      { nodeId: 'K1', waitSec: 1 },
    ],
  },
  {
    id: 'САМ-01',
    name: 'Шахтный самосвал',
    kind: 'truck',
    speedMs: 11.5,
    co2Rate: 0.72,
    coRate: 22,
    no2Rate: 3.6,
    route: [
      { nodeId: 'J1', waitSec: 5 },
      { nodeId: 'J2', waitSec: 1 },
      { nodeId: 'J3', waitSec: 7 },
      { nodeId: 'J4', waitSec: 5 },
      { nodeId: 'J3', waitSec: 6 },
      { nodeId: 'J2', waitSec: 1 },
    ],
  },
];

// ============================================================================
// 7. СТАЦИОНАРНЫЕ ДАТЧИКИ (ГАЗ, ПЫЛЬ, АНЕМОМЕТРЫ, ГВУ)
// ============================================================================
export const SENSORS_CONFIG: SensorDef[] = [
  // Газовые станции (CO₂, CO, NO₂, O₂)
  { id: 'G-S1', label: 'Газ S1', kind: 'gas', driftId: 'A_0', t: 0.2, offsetY: 6, zone: 'Ствол S1' },
  { id: 'G-J2', label: 'Газ J2', kind: 'gas', driftId: 'A_3', t: 0.08, offsetY: 6, zone: 'Узел J2' },
  { id: 'G-J3', label: 'Газ J3', kind: 'gas', driftId: 'A_3', t: 0.92, offsetY: 6, zone: 'Узел J3' },
  { id: 'G-K2', label: 'Газ K2', kind: 'gas', driftId: 'B_4', t: 0.08, offsetY: 6, zone: 'Узел K2' },
  { id: 'G-S2', label: 'Газ S2', kind: 'gas', driftId: 'A_5', t: 0.88, offsetY: 6, zone: 'Ствол S2' },
  { id: 'G-H1', label: 'Газ H1', kind: 'gas', driftId: 'H1', t: 0.25, offsetY: 6, zone: 'Тупик H1' },
  { id: 'G-H2', label: 'Газ H2', kind: 'gas', driftId: 'H2', t: 0.25, offsetY: 6, zone: 'Тупик H2' },
  { id: 'G-H3', label: 'Газ H3', kind: 'gas', driftId: 'H3', t: 0.25, offsetY: 6, zone: 'Тупик H3' },
  { id: 'G-H4', label: 'Газ H4', kind: 'gas', driftId: 'H4', t: 0.25, offsetY: 6, zone: 'Тупик H4' },

  // Пылемеры в H1–H4
  { id: 'P-H1', label: 'Пыль H1', kind: 'dust', driftId: 'H1', t: 0.72, offsetY: 6, zone: 'Тупик H1' },
  { id: 'P-H2', label: 'Пыль H2', kind: 'dust', driftId: 'H2', t: 0.72, offsetY: 6, zone: 'Тупик H2' },
  { id: 'P-H3', label: 'Пыль H3', kind: 'dust', driftId: 'H3', t: 0.72, offsetY: 6, zone: 'Тупик H3' },
  { id: 'P-H4', label: 'Пыль H4', kind: 'dust', driftId: 'H4', t: 0.72, offsetY: 6, zone: 'Тупик H4' },

  // Анемометры (S1, S2, J1, K1, H1–H4)
  { id: 'V-S1', label: 'Анем. S1', kind: 'anemometer', driftId: 'D_S1', t: 0.65, offsetY: 0, zone: 'Ствол S1' },
  { id: 'V-S2', label: 'Анем. S2', kind: 'anemometer', driftId: 'D_S2', t: 0.35, offsetY: 0, zone: 'Ствол S2' },
  { id: 'V-J1', label: 'Анем. J1', kind: 'anemometer', driftId: 'A_1', t: 0.85, offsetY: 6, zone: 'Узел J1' },
  { id: 'V-K1', label: 'Анем. K1', kind: 'anemometer', driftId: 'B_2', t: 0.85, offsetY: 6, zone: 'Узел K1' },
  { id: 'V-H1', label: 'Анем. H1', kind: 'anemometer', driftId: 'H1', t: 0.5, offsetY: 6, zone: 'Тупик H1' },
  { id: 'V-H2', label: 'Анем. H2', kind: 'anemometer', driftId: 'H2', t: 0.5, offsetY: 6, zone: 'Тупик H2' },
  { id: 'V-H3', label: 'Анем. H3', kind: 'anemometer', driftId: 'H3', t: 0.5, offsetY: 6, zone: 'Тупик H3' },
  { id: 'V-H4', label: 'Анем. H4', kind: 'anemometer', driftId: 'H4', t: 0.5, offsetY: 6, zone: 'Тупик H4' },

  // Датчики давления и температуры на ГВУ
  { id: 'GVV-PT', label: 'ГВУ P / T', kind: 'gvv', driftId: 'D_S2', t: 0.96, offsetY: 16, zone: 'ГВУ (поверхность)' },
];

// ============================================================================
// 8. УЗЛЫ СВЯЗИ И ДИСПЕТЧЕРИЗАЦИИ (MINEPASS + СЕРВЕР VENTSIM CONTROL)
// ============================================================================
export const COMMS_CONFIG: CommsNodeDef[] = [
  // Поверхность у копра S1
  { id: 'DISP', label: 'Диспетчерская', kind: 'dispatch', x: -24, y: 156, z: 18, parentId: null, baseLatencyMs: 2, zone: 'Поверхность S1' },
  { id: 'SRV-VC', label: 'Сервер Ventsim Control', kind: 'server', x: 20, y: 156, z: 18, parentId: 'DISP', baseLatencyMs: 4, zone: 'Поверхность S1' },

  // Коммутаторы магистрали (привязаны к 3D-высотам узлов + 5.5 м)
  { id: 'SW-J1', label: 'Коммутатор J1', kind: 'switch', x: 150, y: 1.5, z: 0, parentId: 'SRV-VC', coverageRadius: 60, baseLatencyMs: 9, zone: 'Узел J1' },
  { id: 'SW-J2', label: 'Коммутатор J2', kind: 'switch', x: 300, y: -4.5, z: 0, parentId: 'SW-J1', coverageRadius: 65, baseLatencyMs: 12, zone: 'Узел J2', failImpactNodes: ['AP-H1', 'AP-X1', 'AP-A2', 'AP-A3'] },
  { id: 'SW-J3', label: 'Коммутатор J3', kind: 'switch', x: 450, y: -9.5, z: 0, parentId: 'SW-J2', coverageRadius: 65, baseLatencyMs: 14, zone: 'Узел J3', failImpactNodes: ['AP-H2', 'AP-X2', 'AP-A4'] },
  { id: 'SW-J4', label: 'Коммутатор J4', kind: 'switch', x: 600, y: -12.5, z: 0, parentId: 'SW-J3', coverageRadius: 60, baseLatencyMs: 16, zone: 'Узел J4' },
  { id: 'SW-S2', label: 'Коммутатор S2', kind: 'switch', x: 700, y: -8.5, z: 60, parentId: 'SW-J4', coverageRadius: 60, baseLatencyMs: 18, zone: 'Ствол S2' },

  { id: 'SW-K1', label: 'Коммутатор K1', kind: 'switch', x: 300, y: -8.5, z: 120, parentId: 'SW-J1', coverageRadius: 65, baseLatencyMs: 13, zone: 'Узел K1', failImpactNodes: ['AP-H3', 'AP-B1'] },
  { id: 'SW-K2', label: 'Коммутатор K2', kind: 'switch', x: 450, y: -16.5, z: 120, parentId: 'SW-K1', coverageRadius: 65, baseLatencyMs: 15, zone: 'Узел K2', failImpactNodes: ['AP-H4', 'AP-ORE'] },
  { id: 'SW-K3', label: 'Коммутатор K3', kind: 'switch', x: 600, y: -12.5, z: 120, parentId: 'SW-K2', coverageRadius: 60, baseLatencyMs: 17, zone: 'Узел K3' },

  // Точки доступа и считыватели меток каждые 80–100 м (привязаны к 3D-высоте кровли +4.5 м)
  { id: 'AP-S1', label: 'ТД S1 / Насосная', kind: 'ap', x: 65, y: 2.8, z: 0, parentId: 'SW-J1', coverageRadius: 60, baseLatencyMs: 11, zone: 'Ствол S1 / Насосная' },
  { id: 'AP-A2', label: 'ТД Подстанция', kind: 'ap', x: 225, y: -2.5, z: 0, parentId: 'SW-J2', coverageRadius: 60, baseLatencyMs: 13, zone: 'Подстанция / A' },
  { id: 'AP-A3', label: 'ТД A (J2–J3)', kind: 'ap', x: 375, y: -8.0, z: 0, parentId: 'SW-J2', coverageRadius: 60, baseLatencyMs: 14, zone: 'Главная A' },
  { id: 'AP-A4', label: 'ТД Убежище', kind: 'ap', x: 520, y: -11.9, z: 0, parentId: 'SW-J3', coverageRadius: 60, baseLatencyMs: 16, zone: 'Refuge-камера' },
  { id: 'AP-B1', label: 'ТД Ветвь B0', kind: 'ap', x: 180, y: -5.5, z: 120, parentId: 'SW-K1', coverageRadius: 60, baseLatencyMs: 14, zone: 'Ветвь B' },
  { id: 'AP-ORE', label: 'ТД Рудоспуск', kind: 'ap', x: 375, y: -13.9, z: 130, parentId: 'SW-K2', coverageRadius: 60, baseLatencyMs: 16, zone: 'Рудоспуск' },
  { id: 'AP-X1', label: 'ТД Перемычка X1', kind: 'ap', x: 300, y: -7.5, z: 60, parentId: 'SW-J2', coverageRadius: 60, baseLatencyMs: 14, zone: 'Перемычка X1' },
  { id: 'AP-X2', label: 'ТД Перемычка X2', kind: 'ap', x: 450, y: -14.0, z: 60, parentId: 'SW-J3', coverageRadius: 60, baseLatencyMs: 16, zone: 'Перемычка X2' },
  { id: 'AP-H1', label: 'ТД Тупик H1', kind: 'ap', x: 300, y: -10.4, z: -55, parentId: 'SW-J2', coverageRadius: 60, baseLatencyMs: 15, zone: 'Тупик H1' },
  { id: 'AP-H2', label: 'ТД Тупик H2', kind: 'ap', x: 450, y: -7.9, z: -45, parentId: 'SW-J3', coverageRadius: 60, baseLatencyMs: 17, zone: 'Тупик H2' },
  { id: 'AP-H3', label: 'ТД Тупик H3', kind: 'ap', x: 300, y: -19.3, z: 175, parentId: 'SW-K1', coverageRadius: 60, baseLatencyMs: 16, zone: 'Тупик H3' },
  { id: 'AP-H4', label: 'ТД Тупик H4', kind: 'ap', x: 450, y: -20.9, z: 160, parentId: 'SW-K2', coverageRadius: 60, baseLatencyMs: 18, zone: 'Тупик H4' },
];

// ============================================================================
// 9. ПРЕСЕТЫ КАМЕРЫ (В ШАХТНЫХ КООРДИНАТАХ [x, y, z])
// ============================================================================
export const CAMERA_PRESETS: CameraPresetDef[] = [
  {
    id: 'overview',
    label: 'Общий вид',
    position: [340, 310, -340],
    target: [350, 12, 50],
  },
  {
    id: 'headingH3',
    label: 'Тупик H3',
    position: [190, 56, 85],
    target: [310, -22, 165],
  },
  {
    id: 'commsJ2',
    label: 'Узел связи J2',
    position: [220, 78, -110],
    target: [305, -8, 15],
  },
  {
    id: 'shafts',
    label: 'Стволы',
    position: [360, 240, -470],
    target: [350, 62, 30],
  },
];

// ============================================================================
// 10. ДОРОЖНАЯ КАРТА ИНТЕГРАЦИИ VENTSIM CONTROL ← MINEPASS (38 ДНЕЙ, 19 ЗАДАЧ)
// ============================================================================
export const INTEGRATION_ROADMAP: IntegrationRoadmapDef = {
  title: 'Дорожная карта интеграции VentSim Control ← MinePass',
  startDate: '2026-12-14',
  durationDays: 38,
  pollIntervalSec: 10,
  stages: [
    {
      id: 1,
      title: 'Этап 1. Аудит и проектирование',
      shortTitle: '1. Аудит',
      color: '#38bdf8',
      syncSummary: 'Режим аудита: выработки, датчики, Лидар Emesent и сетка реперов (задача 1.2); без пакетов и автоуправления.',
    },
    {
      id: 2,
      title: 'Этап 2. Инфраструктура и маппинг',
      shortTitle: '2. Маппинг',
      color: '#a78bfa',
      syncSummary: 'Связь MinePass, люди/техника и подсветка Z-отметок и уклонов (задача 2.4); без автореакции Ventsim Control.',
    },
    {
      id: 3,
      title: 'Этап 3. Разработка адаптера',
      shortTitle: '3. Адаптер',
      color: '#f59e0b',
      syncSummary: 'Включены пакеты данных, слой CO₂ и автоматическое управление ВМП/ГВУ по зонам.',
    },
    {
      id: 4,
      title: 'Этап 4. Тестирование и пилот',
      shortTitle: '4. Пилот',
      color: '#10b981',
      syncSummary: 'Штатная работа всех слоёв, сценариев и телеметрии с интервалом опроса 10 с.',
    },
  ],
  tasks: [
    // Этап 1. Аудит и проектирование
    {
      id: '1.1',
      stage: 1,
      title: 'Анализ спецификации Backend REST API (MAP-API, WS) и БД Service Net',
      contour: 'User Net / Service Net',
      contourTags: ['User Net', 'Service Net'],
      role: 'Архитектор интеграции',
      priority: 'Высокий',
      status: 'done',
      startOffset: 0,
      duration: 5,
      artifact: 'Спецификация интерфейсов REST/WS и схема таблиц БД MinePass',
      dependencies: [],
    },
    {
      id: '1.2',
      stage: 1,
      title: 'Сверка маркшейдерских реперных точек 2D-карт minePASS и 3D-модели (DXF)',
      contour: '3D-модель / Маркшейдерия',
      contourTags: ['3D'],
      role: 'Маркшейдер / ГГИС',
      priority: 'Высокий',
      status: 'done',
      startOffset: 0,
      duration: 5,
      artifact: 'Ведомость реперных точек J1–J4, K1–K3 и матрица привязки DXF',
      dependencies: [],
    },
    {
      id: '1.3',
      stage: 1,
      title: 'Согласование сетевой архитектуры и изоляции контуров (User Net / Service Net)',
      contour: 'User Net / Service Net',
      contourTags: ['User Net', 'Service Net'],
      role: 'Сетевой инженер / ИБ',
      priority: 'Высокий',
      status: 'done',
      startOffset: 3,
      duration: 4,
      artifact: 'Схема межсетевого взаимодействия и матрица портов DMZ',
      dependencies: ['1.1'],
    },
    {
      id: '1.4',
      stage: 1,
      title: 'Фиксация бизнес-логики зон: вход/выход, таймауты, неподвижные метки',
      contour: 'Backend / Логика зон',
      contourTags: ['User Net', '3D'],
      role: 'Аналитик',
      priority: 'Высокий',
      status: 'in_progress',
      startOffset: 4,
      duration: 4,
      artifact: 'Регламент расчёта занятости тупиков (таймауты 2–3 с / 5 с)',
      dependencies: ['1.1', '1.2'],
    },
    {
      id: '1.5',
      stage: 1,
      title: 'Аудит полевых датчиков вентиляции и газа (Trolex, Sentro 8, RS-485/Modbus)',
      contour: 'Commtac.net',
      contourTags: ['Commtac.net'],
      role: 'Инженер КИПиА',
      priority: 'Средний',
      status: 'in_progress',
      startOffset: 2,
      duration: 5,
      artifact: 'Карта адресов Modbus RTU и перечень газовых/анемометрических постов',
      dependencies: [],
    },

    // Этап 2. Инфраструктура и маппинг
    {
      id: '2.1',
      stage: 2,
      title: 'Настройка сервисной учётки, ролей и токенов доступа в Keycloak',
      contour: 'User Net (Keycloak)',
      contourTags: ['User Net'],
      role: 'Админ ИБ / DevOps',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 7,
      duration: 3,
      artifact: 'Client ID/Secret и политика обновления OAuth2/JWT токенов',
      dependencies: ['1.3'],
    },
    {
      id: '2.2',
      stage: 2,
      title: 'Настройка сетевых правил и read-only доступа к витрине БД',
      contour: 'Service Net (БД)',
      contourTags: ['Service Net'],
      role: 'Админ БД / Сеть',
      priority: 'Средний',
      status: 'not_started',
      startOffset: 7,
      duration: 4,
      artifact: 'Учётная запись read-only и представление витрины позиций меток',
      dependencies: ['1.3'],
    },
    {
      id: '2.3',
      stage: 2,
      title: 'Справочник маппинга меток: ID метки ↔ персонал / техника',
      contour: 'PostgreSQL / Справочники',
      contourTags: ['Service Net'],
      role: 'Инженер автоматизации',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 8,
      duration: 5,
      artifact: 'Реестр соответствия RFID/UWB меток ролям персонала и ПДМ/самосвалам',
      dependencies: ['1.4', '2.2'],
    },
    {
      id: '2.4',
      stage: 2,
      title: 'Пространственный маппинг: узлы, выработки, пикеты и коэффициенты наклона для Z',
      contour: '3D-модель / Маркшейдерия',
      contourTags: ['3D'],
      role: 'Вентиляция / Маркшейдер',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 8,
      duration: 6,
      artifact: 'Таблица 3D-уклонов выработок, пикетов и высотных отметок Z',
      dependencies: ['1.2', '1.4'],
    },
    {
      id: '2.5',
      stage: 2,
      title: 'Подключение полевых датчиков/хабов по RS-485/Modbus (до 256 устр.)',
      contour: 'Commtac.net',
      contourTags: ['Commtac.net'],
      role: 'Инженер КИПиА',
      priority: 'Средний',
      status: 'not_started',
      startOffset: 10,
      duration: 6,
      artifact: 'Подключённые шлюзы RS-485/Modbus и проверенный опрос газоанализаторов',
      dependencies: ['1.5'],
    },

    // Этап 3. Разработка адаптера
    {
      id: '3.1',
      stage: 3,
      title: 'Коннектор основного канала: Keycloak, REST API / WebSocket',
      contour: 'User Net (API)',
      contourTags: ['User Net'],
      role: 'Разработчик',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 14,
      duration: 7,
      artifact: 'Сервис приёма телеметрии MinePass с автопереподключением WS',
      dependencies: ['2.1', '2.3'],
    },
    {
      id: '3.2',
      stage: 3,
      title: 'Коннектор резервного канала: SQL-выборка из БД (Parser)',
      contour: 'Service Net (БД)',
      contourTags: ['Service Net'],
      role: 'Разработчик',
      priority: 'Средний',
      status: 'not_started',
      startOffset: 14,
      duration: 6,
      artifact: 'Резервный SQL-парсер переключения при деградации REST/WS',
      dependencies: ['2.2', '2.3'],
    },
    {
      id: '3.3',
      stage: 3,
      title: 'Модуль 2D → 3D преобразования (коридор точности 1–20 м, поправка уклона)',
      contour: '3D-модель / Логика',
      contourTags: ['3D'],
      role: 'Разработчик',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 16,
      duration: 6,
      artifact: 'Алгоритм привязки меток к оси наклонной выработки и вычисления Z',
      dependencies: ['2.4', '3.1'],
    },
    {
      id: '3.4',
      stage: 3,
      title: 'Модуль агрегации «зона, время, люди/техника, SOS» для VentSim Control',
      contour: 'Backend / Аналитика',
      contourTags: ['User Net', 'Service Net'],
      role: 'Разработчик',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 20,
      duration: 6,
      artifact: 'Поток зональных событий VOD и эвакуационных триггеров в VentSim Control',
      dependencies: ['3.1', '3.2', '3.3'],
    },
    {
      id: '3.5',
      stage: 3,
      title: 'Обратный контур управления и оповещений (опционально)',
      contour: 'User Net / Service Net',
      contourTags: ['User Net', 'Service Net'],
      role: 'Разработчик / АСУТП',
      priority: 'Низкий',
      status: 'not_started',
      startOffset: 22,
      duration: 5,
      artifact: 'Канал передачи тревог CO₂ и маршрутов эвакуации обратно в MinePass',
      dependencies: ['3.4'],
    },

    // Этап 4. Тестирование и пилот
    {
      id: '4.1',
      stage: 4,
      title: 'Функциональное тестирование (разделение персонал/техника, зоны)',
      contour: 'Все контуры',
      contourTags: ['User Net', 'Service Net', '3D', 'Commtac.net'],
      role: 'QA / Аналитик',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 26,
      duration: 4,
      artifact: 'Протокол приёмочных испытаний сценариев входа/выхода и тревог CO₂',
      dependencies: ['3.4', '2.5'],
    },
    {
      id: '4.2',
      stage: 4,
      title: 'Нагрузочное тестирование и отказоустойчивость (опрос 10 с)',
      contour: 'User Net / Service Net',
      contourTags: ['User Net', 'Service Net'],
      role: 'QA / DevOps',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 28,
      duration: 4,
      artifact: 'Отчёт failover-тестов (отказ узла связи, переключение на SQL-резерв)',
      dependencies: ['3.5', '4.1'],
    },
    {
      id: '4.3',
      stage: 4,
      title: 'Опытная эксплуатация (пилот) и параллельная сверка данных',
      contour: 'Все контуры',
      contourTags: ['User Net', 'Service Net', '3D', 'Commtac.net'],
      role: 'Пилотная группа / Заказчик',
      priority: 'Высокий',
      status: 'not_started',
      startOffset: 30,
      duration: 7,
      artifact: 'Акт опытной эксплуатации и сверки энергоэкономии ГВУ',
      dependencies: ['4.1', '4.2'],
    },
    {
      id: '4.4',
      stage: 4,
      title: 'Мониторинг (OpenTelemetry), документация и ввод в эксплуатацию',
      contour: 'Все контуры',
      contourTags: ['User Net', 'Service Net', '3D', 'Commtac.net'],
      role: 'DevOps / РП',
      priority: 'Средний',
      status: 'not_started',
      startOffset: 35,
      duration: 3,
      artifact: 'Дашборды OpenTelemetry, эксплуатационная документация, акт ввода',
      dependencies: ['4.3'],
    },
  ],
};

// ============================================================================
// ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ КООРДИНАТ И УКЛОНОВ
// ============================================================================
/** Перевод шахтных координат (x=восток, y=вверх, z=север) в Three.js (x, y, -z) */
export function mineToWorld(x: number, y: number, z: number): [number, number, number] {
  return [x, y, -z];
}

export const NODE_MAP: Record<string, MineNodeDef> = Object.fromEntries(
  MINE_NODES.map((n) => [n.id, n])
);

export const DRIFT_MAP: Record<string, MineDriftDef> = Object.fromEntries(
  MINE_DRIFTS.map((d) => [d.id, d])
);

/** Расчёт угла уклона выработки в градусах (отрицательный = уклон вниз) */
export function getDriftSlopeDeg(driftId: string): number {
  const d = DRIFT_MAP[driftId];
  if (!d) return 0;
  const a = NODE_MAP[d.from];
  const b = NODE_MAP[d.to];
  if (!a || !b) return 0;
  const horiz = Math.hypot(b.x - a.x, b.z - a.z);
  if (horiz < 0.1) return 90;
  return (Math.atan2(b.y - a.y, horiz) * 180) / Math.PI;
}
