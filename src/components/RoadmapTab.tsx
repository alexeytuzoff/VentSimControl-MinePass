import React, { useMemo, useState } from 'react';
import {
  INTEGRATION_ROADMAP,
  type RoadmapTaskDef,
  type RoadmapTaskStatus,
} from '../mineConfig';

export type RoadmapStageSelection = 1 | 2 | 3 | 4 | 'full';

interface RoadmapTabProps {
  statuses: Record<string, RoadmapTaskStatus>;
  onCycleTaskStatus: (taskId: string) => void;
  syncEnabled: boolean;
  onToggleSync: () => void;
  activeStage: RoadmapStageSelection;
  onSelectStage: (stage: RoadmapStageSelection) => void;
  onOpenGantt: () => void;
}

const STATUS_META: Record<
  RoadmapTaskStatus,
  { label: string; className: string }
> = {
  not_started: {
    label: 'Не начато',
    className: 'bg-slate-800/90 border-slate-600/80 text-slate-300 hover:border-slate-400',
  },
  in_progress: {
    label: 'В работе',
    className: 'bg-amber-600/25 border-amber-500/70 text-amber-200 hover:bg-amber-600/35',
  },
  done: {
    label: 'Готово',
    className: 'bg-emerald-600/25 border-emerald-500/70 text-emerald-200 hover:bg-emerald-600/35',
  },
};

const PRIORITY_STYLE: Record<RoadmapTaskDef['priority'], string> = {
  Высокий: 'text-rose-300 bg-rose-950/50 border-rose-500/40',
  Средний: 'text-sky-300 bg-sky-950/50 border-sky-500/40',
  Низкий: 'text-slate-400 bg-slate-900 border-slate-700',
};

export const RoadmapTab: React.FC<RoadmapTabProps> = ({
  statuses,
  onCycleTaskStatus,
  syncEnabled,
  onToggleSync,
  activeStage,
  onSelectStage,
  onOpenGantt,
}) => {
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const total = INTEGRATION_ROADMAP.tasks.length;
    let done = 0;
    let inProgress = 0;
    for (const t of INTEGRATION_ROADMAP.tasks) {
      const st = statuses[t.id] ?? t.status;
      if (st === 'done') done++;
      else if (st === 'in_progress') inProgress++;
    }
    const notStarted = total - done - inProgress;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;
    return { total, done, inProgress, notStarted, pct };
  }, [statuses]);

  const visibleTasks = useMemo(() => {
    if (activeStage === 'full') return INTEGRATION_ROADMAP.tasks;
    return INTEGRATION_ROADMAP.tasks.filter((t) => t.stage === activeStage);
  }, [activeStage]);

  const activeStageMeta = useMemo(() => {
    if (activeStage === 'full') {
      return {
        title: 'Полная система (Этапы 1–4)',
        color: '#22c55e',
        syncSummary:
          'Штатная работа всех слоёв: вентиляция, газ, люди/техника, пакеты связи MinePass и автоматика VOD.',
      };
    }
    const found = INTEGRATION_ROADMAP.stages.find((s) => s.id === activeStage)!;
    return {
      title: found.title,
      color: found.color,
      syncSummary: found.syncSummary,
    };
  }, [activeStage]);

  return (
    <div className="space-y-3">
      {/* Заголовок плана и общий прогресс */}
      <section className="bg-slate-900/80 border border-slate-800 rounded p-2.5 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-xs font-semibold text-slate-100">
              План внедрения: {INTEGRATION_ROADMAP.durationDays} дней
            </h2>
            <div className="text-[10px] font-mono text-slate-400 tabular-nums mt-0.5">
              Старт 14.12.2026 · {stats.total} задач · опрос {INTEGRATION_ROADMAP.pollIntervalSec} с
            </div>
          </div>
          <span className="font-mono text-sm font-semibold text-emerald-400 tabular-nums">
            {stats.pct}%
          </span>
        </div>

        {/* Полоса прогресса */}
        <div className="w-full h-2 bg-slate-800 rounded-xs overflow-hidden flex">
          <div
            className="h-full bg-emerald-500 transition-all duration-300"
            style={{ width: `${(stats.done / stats.total) * 100}%` }}
          />
          <div
            className="h-full bg-amber-500/80 transition-all duration-300"
            style={{ width: `${(stats.inProgress / stats.total) * 100}%` }}
          />
        </div>

        {/* Счётчики задач */}
        <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono tabular-nums">
          <div className="bg-slate-950/70 border border-slate-800/80 rounded px-1.5 py-1 flex justify-between">
            <span className="text-emerald-400">Готово</span>
            <span className="text-slate-100 font-semibold">{stats.done}</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800/80 rounded px-1.5 py-1 flex justify-between">
            <span className="text-amber-300">В работе</span>
            <span className="text-slate-100 font-semibold">{stats.inProgress}</span>
          </div>
          <div className="bg-slate-950/70 border border-slate-800/80 rounded px-1.5 py-1 flex justify-between">
            <span className="text-slate-400">План</span>
            <span className="text-slate-200 font-semibold">{stats.notStarted}</span>
          </div>
        </div>

        {/* Тумблер синхронизации с 3D-сценой */}
        <div className="pt-1.5 border-t border-slate-800/90 flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-slate-200 leading-tight">
            Синхронизировать этап с 3D-сценой
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={syncEnabled}
            onClick={onToggleSync}
            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
              syncEnabled
                ? 'bg-sky-600 border-sky-400'
                : 'bg-slate-800 border-slate-600'
            }`}
          >
            <span
              className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
                syncEnabled ? 'translate-x-4' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>
      </section>

      {/* Переключатель этапов 1–4 + Полная система */}
      <section className="space-y-2">
        <div className="grid grid-cols-5 gap-1">
          {([1, 2, 3, 4, 'full'] as RoadmapStageSelection[]).map((st) => {
            const isActive = activeStage === st;
            const stageObj =
              st === 'full'
                ? null
                : INTEGRATION_ROADMAP.stages.find((s) => s.id === st);
            const label = st === 'full' ? 'Полная' : `Этап ${st}`;
            return (
              <button
                key={String(st)}
                type="button"
                onClick={() => onSelectStage(st)}
                className={`px-1.5 py-1.5 rounded border text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-sky-600/30 border-sky-400 text-white'
                    : 'bg-slate-900/80 border-slate-700/80 text-slate-400 hover:text-slate-200 hover:border-slate-500'
                }`}
              >
                <span className="inline-flex items-center gap-1 justify-center">
                  <span
                    className="w-1.5 h-1.5 rounded-xs shrink-0"
                    style={{
                      backgroundColor: stageObj ? stageObj.color : '#22c55e',
                    }}
                  />
                  <span>{label}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Описание выбранного этапа и его 3D-эффекта */}
        <div className="bg-slate-900/65 border border-slate-800 rounded px-2.5 py-2 space-y-1">
          <div className="flex items-center gap-1.5">
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{ backgroundColor: activeStageMeta.color }}
            />
            <span className="text-xs font-semibold text-slate-100">
              {activeStageMeta.title}
            </span>
          </div>
          <p className="text-[11px] text-slate-400 leading-snug">
            {activeStageMeta.syncSummary}
          </p>
        </div>

        {/* Кнопка полноэкранной диаграммы Ганта */}
        <button
          type="button"
          onClick={onOpenGantt}
          className="w-full py-2 px-3 rounded border border-sky-500/60 bg-sky-600/20 hover:bg-sky-600/30 text-sky-200 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            className="w-3.5 h-3.5"
          >
            <path strokeLinecap="round" d="M3 4v12h14" />
            <rect x="5" y="6" width="5" height="2" fill="currentColor" stroke="none" />
            <rect x="8" y="9.5" width="6" height="2" fill="currentColor" stroke="none" />
            <rect x="11" y="13" width="5" height="2" fill="currentColor" stroke="none" />
          </svg>
          <span>Открыть диаграмму Ганта</span>
        </button>
      </section>

      {/* Список задач выбранного этапа */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span>
            Задачи ({visibleTasks.length}) · клик по статусу меняет прогресс
          </span>
        </div>

        <div className="space-y-1.5">
          {visibleTasks.map((task) => {
            const st = statuses[task.id] ?? task.status;
            const stMeta = STATUS_META[st];
            const isExpanded = expandedTaskId === task.id;
            const stageColor =
              INTEGRATION_ROADMAP.stages.find((s) => s.id === task.stage)?.color ?? '#38bdf8';

            return (
              <div
                key={task.id}
                className="bg-slate-900/75 border border-slate-800 rounded overflow-hidden"
              >
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setExpandedTaskId(isExpanded ? null : task.id);
                    }
                  }}
                  className="p-2 hover:bg-slate-800/45 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-1.5 h-3 rounded-xs shrink-0"
                        style={{ backgroundColor: stageColor }}
                      />
                      <span className="font-mono text-[11px] font-semibold text-sky-300 shrink-0">
                        {task.id}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums shrink-0">
                        Д{task.startOffset}–{task.startOffset + task.duration} ({task.duration}д)
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCycleTaskStatus(task.id);
                      }}
                      title="Нажмите для переключения статуса"
                      className={`px-1.5 py-0.5 text-[10px] font-medium rounded border transition-colors shrink-0 cursor-pointer ${stMeta.className}`}
                    >
                      {stMeta.label}
                    </button>
                  </div>

                  <div className="text-xs text-slate-200 leading-snug">
                    {task.title}
                  </div>

                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-[10px]">
                    <span className="text-slate-400 truncate max-w-[190px]">
                      {task.contour}
                    </span>
                    <span
                      className={`px-1.5 py-0.2 rounded border text-[9px] font-medium ${PRIORITY_STYLE[task.priority]}`}
                    >
                      {task.priority}
                    </span>
                  </div>
                </div>

                {isExpanded && (
                  <div className="px-2.5 py-2 bg-slate-950/75 border-t border-slate-800/90 text-[11px] space-y-1">
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400 shrink-0">Контур:</span>
                      <span className="text-slate-200 text-right">{task.contour}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-slate-400 shrink-0">Роль:</span>
                      <span className="text-slate-200 text-right">{task.role}</span>
                    </div>
                    <div className="pt-0.5">
                      <span className="text-slate-400">Артефакт: </span>
                      <span className="text-sky-200/95">{task.artifact}</span>
                    </div>
                    <div>
                      <span className="text-slate-400">Зависимости: </span>
                      <span className="font-mono text-slate-300">
                        {task.dependencies.length > 0 ? task.dependencies.join(', ') : 'Нет'}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
