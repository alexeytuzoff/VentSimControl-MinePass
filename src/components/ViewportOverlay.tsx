import React, { useEffect, useRef } from 'react';
import { getDriftSlopeDeg, MINE_DRIFTS, MINE_NODES, NODE_MAP } from '../mineConfig';
import type {
  ColorMode,
  CursorCoordInfo,
  LayerVisibility,
  LidarSubLayers,
  MineSceneManager,
  SelectedEntity,
} from '../sceneManager';
import type { SimulationSnapshot } from '../simulationEngine';

interface ViewportOverlayProps {
  sceneManagerRef: React.RefObject<MineSceneManager | null>;
  sceneReady: boolean;
  snapshot: SimulationSnapshot;
  layers: LayerVisibility;
  lidarSubLayers: LidarSubLayers;
  showSlopeElevations: boolean;
  cursorCoord: CursorCoordInfo;
  colorMode: ColorMode;
  onSelectEntity: (entity: SelectedEntity) => void;
}

const LABELED_NODES = MINE_NODES.filter((n) => n.showLabel);
const FLOW_LABELED_DRIFTS = MINE_DRIFTS.filter((d) => d.showFlowLabel);
const BENCHMARK_NODES = ['J1', 'J2', 'J3', 'J4', 'K1', 'K2', 'K3']
  .map((id) => NODE_MAP[id])
  .filter(Boolean);

const SLOPE_HIGHLIGHT_DRIFTS = ['A_2a', 'A_3', 'B_2', 'B_3b', 'H1', 'H3', 'H4', 'X1', 'X2']
  .map((id) => {
    const d = MINE_DRIFTS.find((m) => m.id === id);
    if (!d) return null;
    const a = NODE_MAP[d.from];
    const b = NODE_MAP[d.to];
    const slope = getDriftSlopeDeg(d.id);
    return {
      id: d.id,
      x: (a.x + b.x) * 0.5,
      y: (a.y + b.y) * 0.5 + 6.5,
      z: (a.z + b.z) * 0.5,
      label: `${d.id}: уклон ${slope.toFixed(1)}° · Z ${b.y} м`,
    };
  })
  .filter((x): x is NonNullable<typeof x> => Boolean(x));

export const ViewportOverlay: React.FC<ViewportOverlayProps> = ({
  sceneManagerRef,
  sceneReady,
  snapshot,
  layers,
  lidarSubLayers,
  showSlopeElevations,
  cursorCoord,
  colorMode,
  onSelectEntity,
}) => {
  const nodeRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const flowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const workerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const vehicleRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const sensorRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const profileRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const benchmarkRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const slopeRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Подписываемся на 60 fps проекцию из MineSceneManager напрямую через DOM transform (нулевая нагрузка на React)
  useEffect(() => {
    const mgr = sceneManagerRef.current;
    if (!mgr) return;

    const proj = { x: 0, y: 0, visible: false };

    const updateAll = () => {
      const engine = mgr.engine;

      // 1. Узлы и камеры
      for (const n of LABELED_NODES) {
        const el = nodeRefs.current[n.id];
        if (!el) continue;
        mgr.projectMinePoint(n.x, n.y + (n.kind === 'surface' ? 32 : 7), n.z, proj);
        if (!proj.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = 'block';
          el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        }
      }

      // 2. Расходы м³/с на ключевых ветвях
      for (const d of FLOW_LABELED_DRIFTS) {
        const el = flowRefs.current[d.id];
        if (!el) continue;
        const a = NODE_MAP[d.from];
        const b = NODE_MAP[d.to];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5 + (d.category === 'shaft' ? 0 : 4.5);
        const mz = (a.z + b.z) * 0.5;
        mgr.projectMinePoint(mx, my, mz, proj);
        if (!proj.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = 'block';
          el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -50%)`;
        }
      }

      // 3. Метки MinePass над 14 фигурками людей
      for (const w of engine.workers) {
        const el = workerRefs.current[w.id];
        if (!el) continue;
        const px = w.commsStatus === 'lost' ? w.lastKnownX : w.x;
        const py = w.commsStatus === 'lost' ? w.lastKnownY : w.y;
        const pz = w.commsStatus === 'lost' ? w.lastKnownZ : w.z;
        mgr.projectMinePoint(px, py + 5.8, pz, proj);
        if (!proj.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = 'flex';
          el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        }
      }

      // 4. Метки MinePass над техникой
      for (const v of engine.vehicles) {
        const el = vehicleRefs.current[v.id];
        if (!el) continue;
        const px = v.commsStatus === 'lost' ? v.lastKnownX : v.x;
        const py = v.commsStatus === 'lost' ? v.lastKnownY : v.y;
        const pz = v.commsStatus === 'lost' ? v.lastKnownZ : v.z;
        mgr.projectMinePoint(px, py + 7.2, pz, proj);
        if (!proj.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = 'flex';
          el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        }
      }

      // 5. Плашки стационарных датчиков
      for (const s of engine.sensors) {
        const el = sensorRefs.current[s.def.id];
        if (!el) continue;
        mgr.projectMinePoint(s.x, s.y + 4, s.z, proj);
        if (!proj.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = 'block';
          el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        }
      }

      // 6. Метки профилей сечений LiDAR
      for (const p of mgr.lidarProfiles) {
        const el = profileRefs.current[p.id];
        if (!el) continue;
        mgr.projectMinePoint(p.x, p.y, p.z, proj);
        if (!proj.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = 'block';
          el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        }
      }

      // 7. Маркшейдерские реперы (J1–J4, K1–K3)
      for (const n of BENCHMARK_NODES) {
        const el = benchmarkRefs.current[n.id];
        if (!el) continue;
        mgr.projectMinePoint(n.x, n.y + 9.2, n.z, proj);
        if (!proj.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = 'block';
          el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        }
      }

      // 8. Подсветка Z-отметок и уклонов (Этап 2: задача 2.4)
      for (const sl of SLOPE_HIGHLIGHT_DRIFTS) {
        const el = slopeRefs.current[sl.id];
        if (!el) continue;
        mgr.projectMinePoint(sl.x, sl.y, sl.z, proj);
        if (!proj.visible) {
          el.style.display = 'none';
        } else {
          el.style.display = 'block';
          el.style.transform = `translate3d(${proj.x}px, ${proj.y}px, 0) translate(-50%, -100%)`;
        }
      }
    };

    mgr.setFrameProjectCallback(updateAll);
    return () => {
      mgr.setFrameProjectCallback(null);
    };
  }, [sceneManagerRef, sceneReady, layers, lidarSubLayers, showSlopeElevations]);

  const driftFlowLookup = React.useMemo(() => {
    const mgr = sceneManagerRef.current;
    const map: Record<string, number> = {};
    if (!mgr) return map;
    for (const [id, d] of mgr.engine.drifts.entries()) {
      map[id] = d.flowM3s;
    }
    return map;
  }, [sceneManagerRef, snapshot]);

  const lidarProfiles = sceneManagerRef.current?.lidarProfiles ?? [];

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-10">
      {/* Подписи узлов и камер */}
      {layers.drifts &&
        LABELED_NODES.map((n) => (
          <div
            key={n.id}
            ref={(el) => {
              nodeRefs.current[n.id] = el;
            }}
            style={{ display: 'none' }}
            className="absolute top-0 left-0 text-[10px] font-medium text-slate-300/90 bg-[#090d14]/80 px-1.5 py-0.5 rounded border border-slate-700/50 whitespace-nowrap"
          >
            {n.label}
            {showSlopeElevations && n.kind !== 'surface' ? (
              <span className="ml-1 font-mono text-violet-300">Z {n.y}м</span>
            ) : null}
          </div>
        ))}

      {/* Подписи расхода в м³/с (и шиберы X1/X2) */}
      {layers.air &&
        FLOW_LABELED_DRIFTS.map((d) => {
          const flow = driftFlowLookup[d.id] ?? d.nominalFlow;
          const regPct =
            d.regulatorId === 'X1'
              ? snapshot.ventilation.regulators.X1
              : d.regulatorId === 'X2'
              ? snapshot.ventilation.regulators.X2
              : null;
          return (
            <div
              key={d.id}
              ref={(el) => {
                flowRefs.current[d.id] = el;
              }}
              style={{ display: 'none' }}
              className="absolute top-0 left-0 font-mono text-[10px] tabular-nums text-sky-200 bg-[#090d14]/85 px-1.5 py-0.5 rounded border border-sky-500/35 whitespace-nowrap"
            >
              {flow.toFixed(1)} м³/с{regPct !== null ? ` · ${d.regulatorId} ${regPct}%` : ''}
            </div>
          );
        })}

      {/* Профили сечений Лидар Emesent */}
      {layers.lidar &&
        lidarSubLayers.profiles &&
        lidarProfiles.map((p) => (
          <div
            key={p.id}
            ref={(el) => {
              profileRefs.current[p.id] = el;
            }}
            style={{ display: 'none' }}
            className="absolute top-0 left-0 font-mono text-[9px] tabular-nums text-cyan-200 bg-[#071520]/90 px-1.5 py-0.5 rounded border border-cyan-400/60 whitespace-nowrap"
          >
            {p.label}
          </div>
        ))}

      {/* Сетка реперов (J1–J4, K1–K3 — задача 1.2) */}
      {layers.lidar &&
        lidarSubLayers.benchmarks &&
        BENCHMARK_NODES.map((n) => (
          <div
            key={`bm-${n.id}`}
            ref={(el) => {
              benchmarkRefs.current[n.id] = el;
            }}
            style={{ display: 'none' }}
            className="absolute top-0 left-0 font-mono text-[9px] tabular-nums text-amber-200 bg-[#1a1506]/92 px-1.5 py-0.5 rounded border border-amber-400/75 whitespace-nowrap"
          >
            РП-{n.id} · Z {n.y} м
          </div>
        ))}

      {/* Подсветка уклонов и Z-координат (Этап 2: задача 2.4) */}
      {showSlopeElevations &&
        SLOPE_HIGHLIGHT_DRIFTS.map((sl) => (
          <div
            key={`sl-${sl.id}`}
            ref={(el) => {
              slopeRefs.current[sl.id] = el;
            }}
            style={{ display: 'none' }}
            className="absolute top-0 left-0 font-mono text-[9px] tabular-nums text-violet-200 bg-[#160f29]/92 px-1.5 py-0.5 rounded border border-violet-400/75 whitespace-nowrap"
          >
            {sl.label}
          </div>
        ))}

      {/* Метки MinePass над людьми */}
      {layers.agents &&
        snapshot.workers.map((w) => {
          const isLost = w.commsStatus === 'lost';
          return (
            <button
              key={w.id}
              type="button"
              ref={(el) => {
                workerRefs.current[w.id] = el;
              }}
              onClick={() => onSelectEntity({ kind: 'worker', id: w.id })}
              style={{ display: 'none' }}
              className={`absolute top-0 left-0 pointer-events-auto items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] leading-none whitespace-nowrap cursor-pointer transition-colors ${
                isLost
                  ? 'bg-slate-900/90 border-slate-500 text-slate-300'
                  : w.evacuating
                  ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                  : 'bg-[#0b1220]/90 border-sky-500/50 text-slate-100 hover:border-sky-300'
              }`}
            >
              <span>{w.id}</span>
              {isLost && <span className="font-sans text-[9px] text-slate-400">последняя поз.</span>}
            </button>
          );
        })}

      {/* Метки MinePass над техникой */}
      {layers.agents &&
        snapshot.vehicles.map((v) => {
          const isLost = v.commsStatus === 'lost';
          return (
            <button
              key={v.id}
              type="button"
              ref={(el) => {
                vehicleRefs.current[v.id] = el;
              }}
              onClick={() => onSelectEntity({ kind: 'vehicle', id: v.id })}
              style={{ display: 'none' }}
              className={`absolute top-0 left-0 pointer-events-auto items-center gap-1 px-1.5 py-0.5 rounded border font-mono text-[10px] font-semibold leading-none whitespace-nowrap cursor-pointer ${
                isLost
                  ? 'bg-slate-900/90 border-slate-500 text-slate-300'
                  : 'bg-amber-950/90 border-amber-400/80 text-amber-200 hover:border-amber-200'
              }`}
            >
              <span>{v.id}</span>
              {isLost && <span className="font-sans text-[9px] text-slate-400">последняя поз.</span>}
            </button>
          );
        })}

      {/* Стационарные датчики */}
      {layers.sensors &&
        snapshot.sensors.map((s) => {
          const borderClass =
            s.status === 'alarm'
              ? 'border-red-500 bg-red-950/92 text-red-100 sensor-alarm-flash'
              : s.status === 'warn'
              ? 'border-amber-400/90 bg-amber-950/88 text-amber-100'
              : 'border-emerald-500/65 bg-[#0b1320]/90 text-slate-100';
          return (
            <div
              key={s.def.id}
              ref={(el) => {
                sensorRefs.current[s.def.id] = el;
              }}
              style={{ display: 'none' }}
              className={`absolute top-0 left-0 px-1.5 py-1 rounded border text-[9px] font-mono tabular-nums leading-tight whitespace-nowrap ${borderClass}`}
            >
              <div className="font-sans font-semibold text-[9px] opacity-85">{s.def.label}</div>
              <div>{s.primaryText}</div>
              <div className="opacity-75">{s.secondaryText}</div>
            </div>
          );
        })}

      {/* Нижняя строка состояния: легенда шкалы + 3D координаты/глубина/уклон + демо-подпись */}
      <div className="absolute bottom-2.5 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3 bg-[#0d1320]/92 border border-slate-700/60 rounded px-2.5 py-1.5 text-[11px] text-slate-300">
          {layers.gas ? (
            <div className="flex items-center gap-2">
              <span className="font-medium text-amber-300">Слой CO₂:</span>
              <span className="inline-block w-20 h-2 rounded-xs bg-gradient-to-r from-emerald-500 via-yellow-400 via-65% to-red-500" />
              <span className="font-mono text-[10px] text-slate-400">0.04% → 1.0%+</span>
            </div>
          ) : colorMode === 'sufficiency' ? (
            <div className="flex items-center gap-2">
              <span className="font-medium text-sky-300">Достаточность:</span>
              <span className="inline-block w-20 h-2 rounded-xs bg-gradient-to-r from-red-500 via-yellow-400 via-50% via-emerald-500 to-blue-600" />
              <span className="font-mono text-[10px] text-slate-400">Дефицит → Норма</span>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="font-medium text-sky-300">Расход (Ventsim):</span>
              <span className="inline-block w-20 h-2 rounded-xs bg-gradient-to-r from-blue-600 via-emerald-500 via-50% via-yellow-400 to-red-500" />
              <span className="font-mono text-[10px] text-slate-400">1 → 90 м³/с</span>
            </div>
          )}

          {/* Текущие 3D-координаты, отметка глубины и уклон выбранной/наведённой точки */}
          <div className="flex items-center gap-1.5 border-l border-slate-700 pl-3 font-mono text-[10px] tabular-nums text-cyan-200 whitespace-nowrap">
            <span>X: {cursorCoord.x} м</span>
            <span className="text-slate-600">|</span>
            <span>
              Y: {cursorCoord.y} м (уклон {cursorCoord.slopeDeg >= 0 ? `+${cursorCoord.slopeDeg.toFixed(1)}` : cursorCoord.slopeDeg.toFixed(1)}°)
            </span>
            <span className="text-slate-600">|</span>
            <span>Z: {cursorCoord.z} м</span>
            {cursorCoord.zone && (
              <span className="hidden lg:inline text-slate-400 font-sans ml-1">
                · {cursorCoord.zone}
              </span>
            )}
          </div>
        </div>

        {/* Мелкая подпись о демонстрационных данных */}
        <div className="text-[10px] text-slate-400/85 bg-[#090d14]/85 px-2 py-1 rounded border border-slate-800/80 whitespace-nowrap">
          Демонстрационные данные · условные уставки
        </div>
      </div>
    </div>
  );
};
