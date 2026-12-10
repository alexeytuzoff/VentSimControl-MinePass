import React from 'react';
import { GAS_THRESHOLDS_DEMO, ROLE_CONFIG } from '../mineConfig';
import type { SelectedEntity } from '../sceneManager';
import type { SimulationSnapshot } from '../simulationEngine';
import { IconClose } from './Icons';

interface EntityCardProps {
  selected: SelectedEntity;
  snapshot: SimulationSnapshot;
  onClose: () => void;
  onToggleCommsFail: (nodeId: string) => void;
}

export const EntityCard: React.FC<EntityCardProps> = ({
  selected,
  snapshot,
  onClose,
  onToggleCommsFail,
}) => {
  if (!selected) return null;

  if (selected.kind === 'worker') {
    const w = snapshot.workers.find((x) => x.id === selected.id);
    if (!w) return null;
    const role = ROLE_CONFIG[w.role];
    const co2Alarm = w.gas.co2 >= GAS_THRESHOLDS_DEMO.co2AlarmPct;
    const co2Warn = w.gas.co2 >= GAS_THRESHOLDS_DEMO.co2WarnPct;

    return (
      <div className="w-[290px] bg-[#0d1320]/96 border border-slate-700/80 rounded-md p-3 text-xs shadow-lg pointer-events-auto">
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: role.color }}
              />
              <span className="font-mono font-semibold text-sm text-white">{w.id}</span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-200 font-medium">{w.name}</span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {role.label} · {w.zone}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
            aria-label="Закрыть карточку"
          >
            <IconClose />
          </button>
        </div>

        <div className="mt-2.5 space-y-2">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">Статус MinePass</span>
            <span
              className={
                w.commsStatus === 'online'
                  ? w.evacuating
                    ? 'text-emerald-400 font-semibold'
                    : 'text-emerald-400'
                  : 'text-slate-400'
              }
            >
              {w.commsStatus === 'online'
                ? w.evacuating
                  ? 'Эвакуация по маршруту'
                  : `На связи (${w.nearestNodeId ?? '—'})`
                : 'Потеря связи · последняя позиция'}
            </span>
          </div>

          <div className="pt-1.5 border-t border-slate-800/80">
            <div className="text-[11px] text-slate-400 mb-1.5">Личный газоанализатор</div>
            <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
              <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1">
                <div className="text-[10px] text-slate-400">CO₂</div>
                <div
                  className={`text-xs font-semibold ${
                    co2Alarm ? 'text-red-400' : co2Warn ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {w.gas.co2.toFixed(2)} %
                </div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1">
                <div className="text-[10px] text-slate-400">CO</div>
                <div className="text-xs font-semibold text-slate-100">{w.gas.co.toFixed(1)} ppm</div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1">
                <div className="text-[10px] text-slate-400">NO₂</div>
                <div className="text-xs font-semibold text-slate-100">{w.gas.no2.toFixed(2)} ppm</div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1">
                <div className="text-[10px] text-slate-400">O₂</div>
                <div className="text-xs font-semibold text-sky-300">{w.gas.o2.toFixed(1)} %</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (selected.kind === 'vehicle') {
    const v = snapshot.vehicles.find((x) => x.id === selected.id);
    if (!v) return null;

    return (
      <div className="w-[290px] bg-[#0d1320]/96 border border-slate-700/80 rounded-md p-3 text-xs shadow-lg pointer-events-auto">
        <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800">
          <div>
            <div className="font-mono font-semibold text-sm text-amber-300">{v.id}</div>
            <div className="text-[11px] text-slate-400">
              {v.name} · {v.zone}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
            aria-label="Закрыть карточку"
          >
            <IconClose />
          </button>
        </div>
        <div className="mt-2.5 space-y-2">
          <div className="flex justify-between text-[11px]">
            <span className="text-slate-400">Дизельный привод</span>
            <span className="text-amber-300">
              {v.stalledForScenario ? 'Холостой ход в забое' : v.isMoving ? 'В движении' : 'Погрузка / разгрузка'}
            </span>
          </div>
          <div className="pt-1.5 border-t border-slate-800/80">
            <div className="text-[11px] text-slate-400 mb-1.5">Мобильный газоанализатор</div>
            <div className="grid grid-cols-2 gap-1.5 font-mono tabular-nums">
              <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1">
                <div className="text-[10px] text-slate-400">CO₂</div>
                <div className="text-xs font-semibold text-amber-300">{v.gas.co2.toFixed(2)} %</div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1">
                <div className="text-[10px] text-slate-400">CO</div>
                <div className="text-xs font-semibold text-slate-100">{v.gas.co.toFixed(1)} ppm</div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1">
                <div className="text-[10px] text-slate-400">NO₂</div>
                <div className="text-xs font-semibold text-slate-100">{v.gas.no2.toFixed(2)} ppm</div>
              </div>
              <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1">
                <div className="text-[10px] text-slate-400">O₂</div>
                <div className="text-xs font-semibold text-sky-300">{v.gas.o2.toFixed(1)} %</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Карточка узла связи MinePass
  const node = snapshot.commsNodes.find((x) => x.def.id === selected.id);
  if (!node) return null;
  const canToggleFail = node.def.kind === 'switch' || node.def.kind === 'ap';
  const statusText =
    node.status === 'online' ? 'В сети' : node.status === 'failed' ? 'Отказ оборудования' : 'Потеря связи';
  const statusColor =
    node.status === 'online'
      ? 'text-emerald-400'
      : node.status === 'failed'
      ? 'text-red-400'
      : 'text-slate-400';

  return (
    <div className="w-[295px] bg-[#0d1320]/96 border border-slate-700/80 rounded-md p-3 text-xs shadow-lg pointer-events-auto">
      <div className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800">
        <div>
          <div className="font-mono font-semibold text-sm text-sky-300">{node.def.id}</div>
          <div className="text-[11px] text-slate-400">
            {node.def.label} · {node.def.zone}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
          aria-label="Закрыть карточку"
        >
          <IconClose />
        </button>
      </div>

      <div className="mt-2.5 grid grid-cols-2 gap-1.5 font-mono tabular-nums">
        <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1.5">
          <div className="text-[10px] font-sans text-slate-400">Статус</div>
          <div className={`text-xs font-sans font-semibold ${statusColor}`}>{statusText}</div>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1.5">
          <div className="text-[10px] font-sans text-slate-400">Задержка</div>
          <div className="text-xs font-semibold text-slate-100">
            {node.status === 'online' ? `${node.latencyMs} мс` : '—'}
          </div>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1.5">
          <div className="text-[10px] font-sans text-slate-400">Меток в зоне</div>
          <div className="text-xs font-semibold text-slate-100">{node.tagsInZone}</div>
        </div>
        <div className="bg-slate-900/90 border border-slate-800 rounded px-2 py-1.5">
          <div className="text-[10px] font-sans text-slate-400">Уровень сигнала</div>
          <div className="text-xs font-semibold text-slate-100">
            {node.status === 'online' ? `${node.signalDbm} dBm` : 'Нет'}
          </div>
        </div>
      </div>

      {canToggleFail && (
        <button
          type="button"
          onClick={() => onToggleCommsFail(node.def.id)}
          className={`mt-2.5 w-full py-1.5 rounded border text-xs font-medium transition-colors cursor-pointer ${
            node.status === 'failed'
              ? 'bg-emerald-600/25 border-emerald-500/70 text-emerald-200 hover:bg-emerald-600/40'
              : 'bg-red-600/25 border-red-500/70 text-red-200 hover:bg-red-600/40'
          }`}
        >
          {node.status === 'failed' ? 'Восстановить узел связи' : 'Имитировать отказ узла'}
        </button>
      )}
    </div>
  );
};
