import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CAMERA_PRESETS,
  INTEGRATION_ROADMAP,
  type CameraPresetDef,
  type RoadmapTaskStatus,
} from './mineConfig';
import { parseScanFile } from './dxfPlyParser';
import {
  MineSceneManager,
  type ColorMode,
  type CursorCoordInfo,
  type LayerVisibility,
  type LidarSubLayers,
  type SelectedEntity,
} from './sceneManager';
import { SimulationEngine, type ScenarioId, type SimulationSnapshot } from './simulationEngine';
import { ControlPanel } from './components/ControlPanel';
import { EntityCard } from './components/EntityCard';
import { GanttModal } from './components/GanttModal';
import { LidarPanel, type CustomScanInfo } from './components/LidarPanel';
import type { RoadmapStageSelection } from './components/RoadmapTab';
import { TopBar } from './components/TopBar';
import { ViewportOverlay } from './components/ViewportOverlay';

const ROADMAP_STORAGE_KEY = 'minepass_roadmap_statuses_v1';

function loadInitialRoadmapStatuses(): Record<string, RoadmapTaskStatus> {
  const defaults: Record<string, RoadmapTaskStatus> = {};
  for (const t of INTEGRATION_ROADMAP.tasks) {
    defaults[t.id] = t.status;
  }
  try {
    const raw = window.localStorage.getItem(ROADMAP_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    for (const t of INTEGRATION_ROADMAP.tasks) {
      const val = parsed[t.id];
      if (val === 'not_started' || val === 'in_progress' || val === 'done') {
        defaults[t.id] = val;
      }
    }
  } catch {
    // Игнорируем недоступность localStorage
  }
  return defaults;
}

const DEFAULT_CURSOR_COORD: CursorCoordInfo = {
  x: 450,
  y: -22,
  z: 120,
  slopeDeg: -6.0,
  zone: 'Ветвь B (узел K2)',
  driftId: 'B_3b',
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SimulationEngine | null>(null);
  const sceneManagerRef = useRef<MineSceneManager | null>(null);

  if (!engineRef.current) {
    engineRef.current = new SimulationEngine();
  }

  const [snapshot, setSnapshot] = useState<SimulationSnapshot>(() => engineRef.current!.getSnapshot());
  const [layers, setLayers] = useState<LayerVisibility>({
    drifts: true,
    air: true,
    gas: false,
    agents: true,
    comms: true,
    sensors: true,
    fans: true,
    lidar: false,
  });
  const [lidarSubLayers, setLidarSubLayers] = useState<LidarSubLayers>({
    pointCloud: true,
    profiles: true,
    benchmarks: true,
  });
  const [customScanInfo, setCustomScanInfo] = useState<CustomScanInfo | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadingScan, setUploadingScan] = useState<boolean>(false);

  const [roadmapStatuses, setRoadmapStatuses] = useState<Record<string, RoadmapTaskStatus>>(
    loadInitialRoadmapStatuses
  );
  const [roadmapSyncEnabled, setRoadmapSyncEnabled] = useState<boolean>(false);
  const [activeRoadmapStage, setActiveRoadmapStage] = useState<RoadmapStageSelection>(1);
  const [ganttOpen, setGanttOpen] = useState<boolean>(false);

  const [cursorCoord, setCursorCoord] = useState<CursorCoordInfo>(DEFAULT_CURSOR_COORD);
  const [colorMode, setColorMode] = useState<ColorMode>('sufficiency');
  const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2 | 4>(1);
  const [activePresetId, setActivePresetId] = useState<string>(CAMERA_PRESETS[0].id);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [selectedEntity, setSelectedEntity] = useState<SelectedEntity>(null);
  const [panelOpen, setPanelOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 900 : true
  );
  const [sceneReady, setSceneReady] = useState<boolean>(false);

  // Стабильная инициализация WebGL-сцены один раз
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    const engine = engineRef.current;
    if (!mountEl || !engine) return;

    const mgr = new MineSceneManager(
      mountEl,
      engine,
      (entity) => setSelectedEntity(entity),
      () => setSnapshot(engine.getSnapshot()),
      (coord) => setCursorCoord(coord)
    );
    sceneManagerRef.current = mgr;
    setSceneReady(true);

    return () => {
      mgr.dispose();
      sceneManagerRef.current = null;
      setSceneReady(false);
    };
  }, []);

  // Сохранение статусов задач Road Map в localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(ROADMAP_STORAGE_KEY, JSON.stringify(roadmapStatuses));
    } catch {
      // Игнорируем квоту/запрет хранилища
    }
  }, [roadmapStatuses]);

  // Применение синхронизации этапа Road Map с 3D-сценой и логикой VOD
  const applyRoadmapStageToScene = useCallback(
    (stage: RoadmapStageSelection, syncOn: boolean) => {
      const mgr = sceneManagerRef.current;
      const engine = engineRef.current;
      if (!syncOn) {
        mgr?.setCommsPacketsVisible(true);
        engine?.setRoadmapVodEnabled(true);
        return;
      }

      if (stage === 1) {
        // Этап 1 (Аудит): выработки, датчики, узлы + авто «Лидар Emesent» и сетка реперов (1.2); без пакетов, людей/техники и автореакции ВМП/ГВУ
        const nextLayers: LayerVisibility = {
          drifts: true,
          air: true,
          gas: false,
          agents: false,
          comms: false,
          sensors: true,
          fans: true,
          lidar: true,
        };
        const nextLidarSub: LidarSubLayers = {
          pointCloud: true,
          profiles: true,
          benchmarks: true,
        };
        setLayers(nextLayers);
        setLidarSubLayers(nextLidarSub);
        mgr?.setLayers(nextLayers);
        mgr?.setLidarSubLayers(nextLidarSub);
        mgr?.setCommsPacketsVisible(false);
        engine?.setRoadmapVodEnabled(false);
      } else if (stage === 2) {
        // Этап 2 (Маппинг): связь MinePass, люди/техника, отметки Z и уклоны (2.4); без пакетов и автореакции Ventsim Control
        const nextLayers: LayerVisibility = {
          drifts: true,
          air: true,
          gas: false,
          agents: true,
          comms: true,
          sensors: true,
          fans: true,
          lidar: false,
        };
        setLayers(nextLayers);
        mgr?.setLayers(nextLayers);
        mgr?.setCommsPacketsVisible(false);
        engine?.setRoadmapVodEnabled(false);
      } else if (stage === 3) {
        // Этап 3 (Адаптер): пакеты данных, слой CO₂ и автоматическое управление ВМП/ГВУ
        const nextLayers: LayerVisibility = {
          drifts: true,
          air: true,
          gas: true,
          agents: true,
          comms: true,
          sensors: true,
          fans: true,
          lidar: false,
        };
        setLayers(nextLayers);
        mgr?.setLayers(nextLayers);
        mgr?.setCommsPacketsVisible(true);
        engine?.setRoadmapVodEnabled(true);
      } else {
        // Этап 4 / Полная система: штатная работа всех слоёв и сценариев
        const nextLayers: LayerVisibility = {
          drifts: true,
          air: true,
          gas: false,
          agents: true,
          comms: true,
          sensors: true,
          fans: true,
          lidar: false,
        };
        setLayers(nextLayers);
        mgr?.setLayers(nextLayers);
        mgr?.setCommsPacketsVisible(true);
        engine?.setRoadmapVodEnabled(true);
      }
    },
    []
  );

  useEffect(() => {
    if (!sceneReady) return;
    applyRoadmapStageToScene(activeRoadmapStage, roadmapSyncEnabled);
  }, [sceneReady, activeRoadmapStage, roadmapSyncEnabled, applyRoadmapStageToScene]);

  const showSlopeElevations = roadmapSyncEnabled && activeRoadmapStage === 2;

  const handleCycleTaskStatus = useCallback((taskId: string) => {
    setRoadmapStatuses((prev) => {
      const cur = prev[taskId] ?? 'not_started';
      const next: RoadmapTaskStatus =
        cur === 'not_started' ? 'in_progress' : cur === 'in_progress' ? 'done' : 'not_started';
      return { ...prev, [taskId]: next };
    });
  }, []);

  const handleToggleLayer = useCallback((key: keyof LayerVisibility) => {
    setLayers((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      sceneManagerRef.current?.setLayers(next);
      return next;
    });
  }, []);

  const handleToggleLidarSubLayer = useCallback((key: keyof LidarSubLayers) => {
    setLidarSubLayers((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      sceneManagerRef.current?.setLidarSubLayers(next);
      return next;
    });
  }, []);

  const handleUploadScanFile = useCallback(async (file: File) => {
    setUploadingScan(true);
    setUploadError(null);
    try {
      const parsed = await parseScanFile(file);
      sceneManagerRef.current?.setCustomScan(parsed);
      setCustomScanInfo({
        fileName: parsed.fileName,
        format: parsed.format,
        pointCount: parsed.pointCount,
        segmentCount: parsed.segmentCount,
      });
      setLayers((prev) => {
        const next = { ...prev, lidar: true };
        sceneManagerRef.current?.setLayers(next);
        return next;
      });
      setLidarSubLayers((prev) => {
        const next = { ...prev, pointCloud: true };
        sceneManagerRef.current?.setLidarSubLayers(next);
        return next;
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Не удалось разобрать файл DXF / PLY.');
    } finally {
      setUploadingScan(false);
    }
  }, []);

  const handleClearCustomScan = useCallback(() => {
    sceneManagerRef.current?.setCustomScan(null);
    setCustomScanInfo(null);
    setUploadError(null);
  }, []);

  const handleColorModeChange = useCallback((mode: ColorMode) => {
    setColorMode(mode);
    sceneManagerRef.current?.setColorMode(mode);
  }, []);

  const handleSpeedChange = useCallback((speed: 1 | 2 | 4) => {
    setSpeedMultiplier(speed);
    if (engineRef.current) {
      engineRef.current.speedMultiplier = speed;
      setSnapshot(engineRef.current.getSnapshot());
    }
  }, []);

  const handleSelectPreset = useCallback((preset: CameraPresetDef) => {
    setActivePresetId(preset.id);
    sceneManagerRef.current?.flyToPreset(preset);
  }, []);

  const handleToggleAutoRotate = useCallback(() => {
    setAutoRotate((prev) => {
      const next = !prev;
      sceneManagerRef.current?.setAutoRotate(next);
      return next;
    });
  }, []);

  const handleStartScenario = useCallback(
    (scenario: ScenarioId) => {
      const engine = engineRef.current;
      if (!engine) return;
      const selectedComms = selectedEntity?.kind === 'comms' ? selectedEntity.id : null;
      engine.startScenario(scenario, selectedComms);
      setSnapshot(engine.getSnapshot());

      if (scenario === 'co2_alarm') {
        // Автоматически включаем слой CO₂ и перелетаем к тупику H3 для наглядности
        setLayers((prev) => {
          const next = { ...prev, gas: true, sensors: true };
          sceneManagerRef.current?.setLayers(next);
          return next;
        });
        const h3Preset = CAMERA_PRESETS.find((p) => p.id === 'headingH3');
        if (h3Preset) {
          setActivePresetId(h3Preset.id);
          sceneManagerRef.current?.flyToPreset(h3Preset);
        }
      } else if (scenario === 'comms_fail') {
        setLayers((prev) => {
          const next = { ...prev, comms: true };
          sceneManagerRef.current?.setLayers(next);
          return next;
        });
        const j2Preset = CAMERA_PRESETS.find((p) => p.id === 'commsJ2');
        if (j2Preset && !selectedComms) {
          setActivePresetId(j2Preset.id);
          sceneManagerRef.current?.flyToPreset(j2Preset);
        }
      }
    },
    [selectedEntity]
  );

  const handleReset = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.reset();
    engine.speedMultiplier = 1;
    setSpeedMultiplier(1);
    setSelectedEntity(null);
    setRoadmapSyncEnabled(false);
    engine.setRoadmapVodEnabled(true);
    sceneManagerRef.current?.setCommsPacketsVisible(true);
    setSnapshot(engine.getSnapshot());
    const ov = CAMERA_PRESETS[0];
    setActivePresetId(ov.id);
    sceneManagerRef.current?.flyToPreset(ov);
  }, []);

  const handleSetAutoMode = useCallback((auto: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setAutoMode(auto);
    setSnapshot(engine.getSnapshot());
  }, []);

  const handleSetGvvFreq = useCallback((freq: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setManualGvvFreq(freq);
    setSnapshot(engine.getSnapshot());
  }, []);

  const handleToggleVmp = useCallback((vmpId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.toggleManualVmp(vmpId);
    setSnapshot(engine.getSnapshot());
  }, []);

  const handleSetRegulator = useCallback((reg: 'X1' | 'X2', pct: number) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setManualRegulator(reg, pct);
    setSnapshot(engine.getSnapshot());
  }, []);

  const handleSelectCommsNodeFromPanel = useCallback((nodeId: string) => {
    setSelectedEntity({ kind: 'comms', id: nodeId });
    const node = engineRef.current?.commsNodes.find((n) => n.def.id === nodeId);
    if (node) {
      sceneManagerRef.current?.flyToMinePoint(node.def.x, node.def.y, node.def.z, 120);
    }
  }, []);

  const handleToggleCommsFail = useCallback((nodeId: string) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.triggerCommsNodeFailure(nodeId);
    setSnapshot(engine.getSnapshot());
  }, []);

  // Координаты выбранного объекта приоритетнее наведения курсора
  const displayedCoord = useMemo<CursorCoordInfo>(() => {
    if (selectedEntity?.kind === 'worker') {
      const w = snapshot.workers.find((x) => x.id === selectedEntity.id);
      if (w) {
        return {
          x: Math.round(w.x),
          y: Math.round(w.y * 10) / 10,
          z: Math.round(w.z),
          slopeDeg: Math.round(((w.pitchRad * 180) / Math.PI) * 10) / 10,
          zone: `${w.id} · ${w.zone}`,
          driftId: '',
        };
      }
    } else if (selectedEntity?.kind === 'vehicle') {
      const v = snapshot.vehicles.find((x) => x.id === selectedEntity.id);
      if (v) {
        return {
          x: Math.round(v.x),
          y: Math.round(v.y * 10) / 10,
          z: Math.round(v.z),
          slopeDeg: Math.round(((v.pitchRad * 180) / Math.PI) * 10) / 10,
          zone: `${v.id} · ${v.zone}`,
          driftId: '',
        };
      }
    } else if (selectedEntity?.kind === 'comms') {
      const c = snapshot.commsNodes.find((x) => x.def.id === selectedEntity.id);
      if (c) {
        return {
          x: Math.round(c.def.x),
          y: Math.round(c.def.y * 10) / 10,
          z: Math.round(c.def.z),
          slopeDeg: 0,
          zone: `${c.def.id} · ${c.def.zone}`,
          driftId: '',
        };
      }
    }
    return cursorCoord;
  }, [selectedEntity, snapshot, cursorCoord]);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#090d14] text-slate-100 overflow-hidden">
      <TopBar
        layers={layers}
        onToggleLayer={handleToggleLayer}
        colorMode={colorMode}
        onColorModeChange={handleColorModeChange}
        speedMultiplier={speedMultiplier}
        onSpeedChange={handleSpeedChange}
        simClockStr={snapshot.simClockStr}
        activePresetId={activePresetId}
        onSelectPreset={handleSelectPreset}
        autoRotate={autoRotate}
        onToggleAutoRotate={handleToggleAutoRotate}
        panelOpen={panelOpen}
        onTogglePanel={() => setPanelOpen((p) => !p)}
      />

      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Центральный 3D-вьюпорт */}
        <main className="flex-1 relative min-w-0 h-full overflow-hidden">
          <div ref={canvasMountRef} className="w-full h-full" />

          <ViewportOverlay
            sceneManagerRef={sceneManagerRef}
            sceneReady={sceneReady}
            snapshot={snapshot}
            layers={layers}
            lidarSubLayers={lidarSubLayers}
            showSlopeElevations={showSlopeElevations}
            cursorCoord={displayedCoord}
            colorMode={colorMode}
            onSelectEntity={setSelectedEntity}
          />

          {/* Компактная левая панель Emesent LiDAR при активном слое */}
          {layers.lidar && (
            <div className="absolute top-3 left-3 z-20 pointer-events-none">
              <LidarPanel
                subLayers={lidarSubLayers}
                onToggleSubLayer={handleToggleLidarSubLayer}
                onUploadFile={handleUploadScanFile}
                onClearCustomScan={handleClearCustomScan}
                onCloseLidar={() => handleToggleLayer('lidar')}
                customScanInfo={customScanInfo}
                uploadError={uploadError}
                uploading={uploadingScan}
              />
            </div>
          )}

          {/* Карточка выбранного объекта (человек / техника / узел связи) */}
          {selectedEntity && (
            <div className="absolute bottom-14 left-3 z-20 pointer-events-none">
              <EntityCard
                selected={selectedEntity}
                snapshot={snapshot}
                onClose={() => setSelectedEntity(null)}
                onToggleCommsFail={handleToggleCommsFail}
              />
            </div>
          )}
        </main>

        {/* Правая диспетчерская панель (Control / MinePass / События / Road Map) */}
        {panelOpen && (
          <div className="fixed sm:static inset-y-0 right-0 top-[94px] sm:top-0 z-30 flex">
            <ControlPanel
              snapshot={snapshot}
              selectedCommsId={selectedEntity?.kind === 'comms' ? selectedEntity.id : null}
              onStartScenario={handleStartScenario}
              onReset={handleReset}
              onSetAutoMode={handleSetAutoMode}
              onSetGvvFreq={handleSetGvvFreq}
              onToggleVmp={handleToggleVmp}
              onSetRegulator={handleSetRegulator}
              onSelectCommsNode={handleSelectCommsNodeFromPanel}
              roadmapStatuses={roadmapStatuses}
              onCycleTaskStatus={handleCycleTaskStatus}
              roadmapSyncEnabled={roadmapSyncEnabled}
              onToggleRoadmapSync={() => setRoadmapSyncEnabled((v) => !v)}
              activeRoadmapStage={activeRoadmapStage}
              onSelectRoadmapStage={setActiveRoadmapStage}
              onOpenGantt={() => setGanttOpen(true)}
            />
          </div>
        )}
      </div>

      {/* Полноэкранный тёмный полупрозрачный оверлей диаграммы Ганта */}
      <GanttModal
        open={ganttOpen}
        onClose={() => setGanttOpen(false)}
        statuses={roadmapStatuses}
        onCycleTaskStatus={handleCycleTaskStatus}
      />
    </div>
  );
}
