import React, { useState } from 'react';
import {
  GAS_THRESHOLDS_DEMO,
  ROLE_CONFIG,
  type RoadmapTaskStatus,
  type WorkerRole,
} from '../mineConfig';
import type { ScenarioId, SimulationSnapshot } from '../simulationEngine';
import { RoadmapTab, type RoadmapStageSelection } from './RoadmapTab';

interface ControlPanelProps {
  snapshot: SimulationSnapshot;
  selectedCommsId: string | null;
  onStartScenario: (scenario: ScenarioId) => void;
  onReset: () => void;
  onSetAutoMode: (auto: boolean) => void;
  onSetGvvFreq: (freq: number) => void;
  onToggleVmp: (vmpId: string) => void;
  onSetRegulator: (reg: 'X1' | 'X2', pct: number) => void;
  onSelectCommsNode: (nodeId: string) => void;
  roadmapStatuses: Record<string, RoadmapTaskStatus>;
  onCycleTaskStatus: (taskId: string) => void;
  roadmapSyncEnabled: boolean;
  onToggleRoadmapSync: () => void;
  activeRoadmapStage: RoadmapStageSelection;
  onSelectRoadmapStage: (stage: RoadmapStageSelection) => void;
  onOpenGantt: () => void;
}

type PanelTab = 'control' | 'minepass' | 'events' | 'roadmap';

export const ControlPanel: React.FC<ControlPanelProps> = ({
  snapshot,
  selectedCommsId,
  onStartScenario,
  onReset,
  onSetAutoMode,
  onSetGvvFreq,
  onToggleVmp,
  onSetRegulator,
  onSelectCommsNode,
  roadmapStatuses,
  onCycleTaskStatus,
  roadmapSyncEnabled,
  onToggleRoadmapSync,
  activeRoadmapStage,
  onSelectRoadmapStage,
  onOpenGantt,
}) => {
  const [tab, setTab] = useState<PanelTab>('control');
  const { ventilation, activeScenario, co2AlarmPhase } = snapshot;

  return (
    <aside className="w-full sm:w-[344px] lg:w-[360px] h-full bg-[#0d1320]/96 border-l border-slate-700/60 flex flex-col shrink-0 z-20 overflow-hidden">
      {/* Блок сценариев */}
      <div className="p-3 border-b border-slate-800">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-slate-300">Сценарии демонстрации</span>
          {co2AlarmPhase !== 'idle' && (
            <span className="text-[11px] font-mono text-red-400 font-semibold">
              {co2AlarmPhase === 'buildup'
                ? 'Накопление CO₂'
                : co2AlarmPhase === 'alarm'
                ? 'ТРЕВОГА · Эвакуация'
                : 'Проветривание H3'}
            </span>
          )}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => onStartScenario('autocycle')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              activeScenario === 'autocycle'
                ? 'bg-sky-600/30 border-sky-500 text-sky-100'
                : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-slate-500'
            }`}
          >
            Автоцикл
          </button>
          <button
            type="button"
            onClick={() => onStartScenario('co2_alarm')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              activeScenario === 'co2_alarm'
                ? 'bg-red-600/35 border-red-500 text-red-100'
                : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-red-500/70'
            }`}
          >
            Тревога по CO₂
          </button>
          <button
            type="button"
            onClick={() => onStartScenario('comms_fail')}
            className={`px-2.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              activeScenario === 'comms_fail'
                ? 'bg-amber-600/30 border-amber-500 text-amber-100'
                : 'bg-slate-900 border-slate-700/80 text-slate-300 hover:border-amber-500/70'
            }`}
          >
            Отказ узла связи
          </button>
          <button
            type="button"
            onClick={onReset}
            className="px-2.5 py-1.5 text-xs font-medium rounded border bg-slate-900 border-slate-700/80 text-slate-300 hover:text-white hover:border-slate-500 transition-colors cursor-pointer whitespace-nowrap"
          >
            Сбросить
          </button>
        </div>
      </div>

      {/* Вкладки панели */}
      <div className="grid grid-cols-4 border-b border-slate-800 bg-slate-950/50">
        {(
          [
            { id: 'control', label: 'Control' },
            { id: 'minepass', label: 'MinePass' },
            { id: 'events', label: `События (${snapshot.events.length})` },
            { id: 'roadmap', label: 'Road Map' },
          ] as { id: PanelTab; label: string }[]
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`py-2.5 px-1 text-[11px] font-semibold transition-colors border-b-2 cursor-pointer whitespace-nowrap truncate ${
              tab === t.id
                ? 'border-sky-500 text-sky-300 bg-slate-900/50'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Содержимое активной вкладки */}
      <div className="flex-1 overflow-y-auto mine-scroll p-3 space-y-4">
        {tab === 'control' && (
          <>
            {/* Режим управления Авто VOD / Ручной */}
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
              <div>
                <div className="text-xs font-semibold text-slate-200">Режим Ventsim Control</div>
                <div className="text-[11px] text-slate-400">
                  {ventilation.autoMode ? 'Автоматика по меткам (VOD)' : 'Ручной перехват диспетчера'}
                </div>
              </div>
              <div className="flex bg-slate-900 border border-slate-700 rounded p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onSetAutoMode(true)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-sm cursor-pointer ${
                    ventilation.autoMode ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Авто
                </button>
                <button
                  type="button"
                  onClick={() => onSetAutoMode(false)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-sm cursor-pointer ${
                    !ventilation.autoMode ? 'bg-amber-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  Ручной
                </button>
              </div>
            </div>

            {/* Главная вентиляторная установка (ГВУ) */}
            <section className="space-y-2.5 pb-3 border-b border-slate-800">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">ГВУ (ствол S2)</h2>
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {ventilation.gvvPressurePa} Па · {ventilation.gvvTempC}°C
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="bg-slate-900/80 border border-slate-800 rounded p-2">
                  <div className="text-[11px] text-slate-400">Расход</div>
                  <div className="font-mono text-base font-semibold text-sky-300 tabular-nums">
                    {ventilation.gvvFlowM3s.toFixed(1)} <span className="text-xs font-normal text-slate-400">м³/с</span>
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded p-2">
                  <div className="text-[11px] text-slate-400">Частота ЧРП</div>
                  <div className="font-mono text-base font-semibold text-slate-100 tabular-nums">
                    {ventilation.gvvFreqHz.toFixed(1)} <span className="text-xs font-normal text-slate-400">Гц</span>
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded p-2">
                  <div className="text-[11px] text-slate-400">Мощность</div>
                  <div className="font-mono text-base font-semibold text-slate-100 tabular-nums">
                    {ventilation.gvvPowerKw} <span className="text-xs font-normal text-slate-400">кВт</span>
                  </div>
                </div>
                <div className="bg-slate-900/80 border border-slate-800 rounded p-2">
                  <div className="text-[11px] text-slate-400">Экономия э/э</div>
                  <div className="font-mono text-base font-semibold text-emerald-400 tabular-nums">
                    {ventilation.gvvSavingsPct}%{' '}
                    <span className="text-[11px] font-normal text-slate-400">от {ventilation.gvvNominalPowerKw}</span>
                  </div>
                </div>
              </div>

              {/* Ручной регулятор частоты ГВУ */}
              <div className="pt-1">
                <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                  <span>Уставка ГВУ (ручной перехват)</span>
                  <span className="font-mono tabular-nums text-sky-300">
                    {ventilation.gvvTargetFreqHz.toFixed(0)} Гц
                  </span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={55}
                  step={1}
                  value={Math.round(ventilation.gvvTargetFreqHz)}
                  onChange={(e) => onSetGvvFreq(Number(e.target.value))}
                  className="w-full mine-slider"
                />
              </div>
            </section>

            {/* Вентиляторы местного проветривания (ВМП-1…ВМП-4) */}
            <section className="space-y-2 pb-3 border-b border-slate-800">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-slate-200">Вентиляторы ВМП-1…ВМП-4</h2>
                <span className="text-[11px] text-slate-400">Тупики H1–H4</span>
              </div>
              <div className="space-y-1.5">
                {ventilation.vmps.map((vmp) => (
                  <div
                    key={vmp.id}
                    className="flex items-center justify-between bg-slate-900/75 border border-slate-800 rounded px-2.5 py-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-200">
                        {vmp.id}{' '}
                        <span className="font-normal text-slate-400">· {vmp.driftId}</span>
                        {vmp.boost && <span className="ml-1.5 text-[11px] text-amber-400">МАКС</span>}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                        Расход: <span className="text-slate-200">{vmp.flowM3s.toFixed(1)} м³/с</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onToggleVmp(vmp.id)}
                      className={`px-2.5 py-1 text-[11px] font-mono font-semibold rounded border transition-colors cursor-pointer ${
                        vmp.on
                          ? 'bg-emerald-600/25 border-emerald-500/70 text-emerald-300 hover:bg-emerald-600/40'
                          : 'bg-slate-800 border-slate-600 text-slate-400 hover:text-white'
                      }`}
                    >
                      {vmp.on ? 'ВКЛ' : 'ВЫКЛ'}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Регуляторы (шиберы) X1 и X2 */}
            <section className="space-y-3 pb-3 border-b border-slate-800">
              <h2 className="text-xs font-semibold text-slate-200">Регуляторы (шиберы)</h2>
              {(['X1', 'X2'] as const).map((reg) => (
                <div key={reg} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">
                      Перемычка {reg} ({reg === 'X1' ? 'J2–K1' : 'J3–K2'})
                    </span>
                    <span className="font-mono tabular-nums text-sky-300">
                      {ventilation.regulators[reg]}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={100}
                    step={5}
                    value={ventilation.regulators[reg]}
                    onChange={(e) => onSetRegulator(reg, Number(e.target.value))}
                    className="w-full mine-slider"
                  />
                </div>
              ))}
            </section>

            {/* Справочник демо-уставок */}
            <section className="text-[11px] text-slate-400 space-y-1">
              <div className="font-semibold text-slate-300">Уставки тревог (демо, JSON)</div>
              <div className="font-mono leading-relaxed tabular-nums">
                CO₂: {GAS_THRESHOLDS_DEMO.co2WarnPct}% / {GAS_THRESHOLDS_DEMO.co2AlarmPct}% · CO:{' '}
                {GAS_THRESHOLDS_DEMO.coWarnPpm}/{GAS_THRESHOLDS_DEMO.coAlarmPpm} ppm
                <br />
                NO₂: {GAS_THRESHOLDS_DEMO.no2WarnPpm}/{GAS_THRESHOLDS_DEMO.no2AlarmPpm} ppm · O₂ &lt;{' '}
                {GAS_THRESHOLDS_DEMO.o2WarnMinPct}%
                <br />
                Пыль: {GAS_THRESHOLDS_DEMO.dustWarnMgM3}/{GAS_THRESHOLDS_DEMO.dustAlarmMgM3} мг/м³ · v &lt;{' '}
                {GAS_THRESHOLDS_DEMO.minAirVelocityOccupiedMs} м/с
              </div>
            </section>
          </>
        )}

        {tab === 'minepass' && (
          <>
            {/* Сводка меток MinePass */}
            <section className="grid grid-cols-2 gap-2 pb-3 border-b border-slate-800">
              <div className="bg-slate-900/80 border border-slate-800 rounded p-2.5">
                <div className="text-[11px] text-slate-400">Меток на связи</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-emerald-400">
                  {snapshot.onlineTagsCount}{' '}
                  <span className="text-xs text-slate-400 font-normal">/ {snapshot.totalTagsCount}</span>
                </div>
              </div>
              <div className="bg-slate-900/80 border border-slate-800 rounded p-2.5">
                <div className="text-[11px] text-slate-400">Узлы связи</div>
                <div className="font-mono text-lg font-semibold tabular-nums text-sky-300">
                  {snapshot.commsNodes.filter((n) => n.status === 'online').length}{' '}
                  <span className="text-xs text-slate-400 font-normal">/ {snapshot.commsNodes.length}</span>
                </div>
              </div>
            </section>

            {/* Легенда ролей персонала */}
            <section className="pb-3 border-b border-slate-800">
              <h2 className="text-xs font-semibold text-slate-200 mb-2">Персонал по ролям (14 чел.)</h2>
              <div className="grid grid-cols-2 gap-y-1.5 gap-x-2 text-xs">
                {(Object.keys(ROLE_CONFIG) as WorkerRole[]).map((role) => (
                  <div key={role} className="flex items-center gap-2 text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: ROLE_CONFIG[role].color }}
                    />
                    <span className="truncate">{ROLE_CONFIG[role].label}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Распределение по зонам */}
            <section className="pb-3 border-b border-slate-800">
              <h2 className="text-xs font-semibold text-slate-200 mb-2">Люди и техника по зонам</h2>
              <div className="space-y-1">
                {snapshot.zoneCounts.map((z) => (
                  <div
                    key={z.zone}
                    className="flex items-center justify-between text-xs py-1 px-2 rounded bg-slate-900/60"
                  >
                    <span className="text-slate-300 truncate">{z.zone}</span>
                    <span className="font-mono tabular-nums text-slate-200 shrink-0 ml-2">
                      {z.workers > 0 ? `${z.workers} чел.` : ''}
                      {z.workers > 0 && z.vehicles > 0 ? ' · ' : ''}
                      {z.vehicles > 0 ? `${z.vehicles} техн.` : ''}
                    </span>
                  </div>
                ))}
              </div>
            </section>

            {/* Список узлов связи */}
            <section>
              <h2 className="text-xs font-semibold text-slate-200 mb-2">Узлы связи MinePass</h2>
              <div className="space-y-1">
                {snapshot.commsNodes.map((n) => {
                  const isSel = selectedCommsId === n.def.id;
                  const statusLabel =
                    n.status === 'online' ? 'В сети' : n.status === 'failed' ? 'Отказ' : 'Нет связи';
                  const statusColor =
                    n.status === 'online'
                      ? 'text-emerald-400'
                      : n.status === 'failed'
                      ? 'text-red-400'
                      : 'text-slate-400';
                  return (
                    <button
                      key={n.def.id}
                      type="button"
                      onClick={() => onSelectCommsNode(n.def.id)}
                      className={`w-full text-left flex items-center justify-between px-2 py-1.5 rounded border text-xs transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-sky-900/40 border-sky-500/70'
                          : 'bg-slate-900/55 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-mono text-[11px] font-semibold text-slate-200 truncate">
                          {n.def.id}{' '}
                          <span className="font-sans font-normal text-slate-400">· {n.def.zone}</span>
                        </div>
                        <div className="font-mono text-[10px] text-slate-400 tabular-nums">
                          {n.status === 'online'
                            ? `${n.latencyMs} мс · меток: ${n.tagsInZone}`
                            : 'Канал недоступен'}
                        </div>
                      </div>
                      <span className={`text-[11px] font-medium shrink-0 ml-2 ${statusColor}`}>
                        {statusLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}

        {tab === 'events' && (
          <section className="space-y-2">
            <div className="text-xs text-slate-400">
              Журнал обмена MinePass ↔ Ventsim Control
            </div>
            <div className="space-y-1.5">
              {snapshot.events.map((ev) => {
                const borderCol =
                  ev.severity === 'alarm'
                    ? 'border-red-500/70 bg-red-950/35'
                    : ev.severity === 'warn'
                    ? 'border-amber-500/60 bg-amber-950/25'
                    : 'border-slate-800 bg-slate-900/70';
                const srcCol =
                  ev.severity === 'alarm'
                    ? 'text-red-300'
                    : ev.severity === 'warn'
                    ? 'text-amber-300'
                    : 'text-sky-300';
                return (
                  <div key={ev.id} className={`rounded border px-2.5 py-2 text-xs ${borderCol}`}>
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className={`font-semibold ${srcCol}`}>{ev.source}</span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {ev.simTimeStr}
                      </span>
                    </div>
                    <div className="text-slate-200 leading-snug">{ev.message}</div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {tab === 'roadmap' && (
          <RoadmapTab
            statuses={roadmapStatuses}
            onCycleTaskStatus={onCycleTaskStatus}
            syncEnabled={roadmapSyncEnabled}
            onToggleSync={onToggleRoadmapSync}
            activeStage={activeRoadmapStage}
            onSelectStage={onSelectRoadmapStage}
            onOpenGantt={onOpenGantt}
          />
        )}
      </div>
    </aside>
  );
};
