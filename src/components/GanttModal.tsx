import React, { useMemo, useState } from 'react';
import {
  INTEGRATION_ROADMAP,
  type RoadmapContourFilter,
  type RoadmapTaskStatus,
} from '../mineConfig';
import { IconClose } from './Icons';

interface GanttModalProps {
  open: boolean;
  onClose: () => void;
  statuses: Record<string, RoadmapTaskStatus>;
  onCycleTaskStatus: (taskId: string) => void;
}

const CONTOUR_FILTERS: { value: RoadmapContourFilter; label: string }[] = [
  { value: 'all', label: 'Все' },
  { value: 'User Net', label: 'User Net' },
  { value: 'Service Net', label: 'Service Net' },
  { value: '3D', label: '3D' },
  { value: 'Commtac.net', label: 'Commtac.net' },
];

const STATUS_LABEL: Record<RoadmapTaskStatus, string> = {
  not_started: 'Не начато',
  in_progress: 'В работе',
  done: 'Готово',
};

function formatDayOffset(startIso: string, offsetDays: number): string {
  const [y, m, d] = startIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  return `${dt.getUTCDate()} ${months[dt.getUTCMonth()]}`;
}

export const GanttModal: React.FC<GanttModalProps> = ({
  open,
  onClose,
  statuses,
  onCycleTaskStatus,
}) => {
  const [contourFilter, setContourFilter] = useState<RoadmapContourFilter>('all');

  const filteredTasks = useMemo(() => {
    if (contourFilter === 'all') return INTEGRATION_ROADMAP.tasks;
    return INTEGRATION_ROADMAP.tasks.filter((t) => t.contourTags.includes(contourFilter));
  }, [contourFilter]);

  const progressPct = useMemo(() => {
    const total = INTEGRATION_ROADMAP.tasks.length;
    const done = INTEGRATION_ROADMAP.tasks.filter(
      (t) => (statuses[t.id] ?? t.status) === 'done'
    ).length;
    return Math.round((done / total) * 100);
  }, [statuses]);

  if (!open) return null;

  const totalDays = INTEGRATION_ROADMAP.durationDays;
  const stageColorMap = Object.fromEntries(
    INTEGRATION_ROADMAP.stages.map((s) => [s.id, s.color])
  );

  // Метки шкалы через каждые 5 дней (0, 5, 10, 15, 20, 25, 30, 35, 38)
  const ticks = [0, 5, 10, 15, 20, 25, 30, 35, totalDays];

  return (
    <div className="fixed inset-0 z-50 bg-[#070b12]/96 flex flex-col p-3 sm:p-5 overflow-hidden">
      {/* Шапка модального окна */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-700/70 shrink-0">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-100">
            Диаграмма Ганта · {INTEGRATION_ROADMAP.title}
          </h2>
          <div className="text-xs font-mono text-slate-400 tabular-nums mt-0.5">
            {formatDayOffset(INTEGRATION_ROADMAP.startDate, 0)} 2026 —{' '}
            {formatDayOffset(INTEGRATION_ROADMAP.startDate, totalDays)} 2027 · {totalDays} дней ·{' '}
            19 задач · Выполнено: <span className="text-emerald-400 font-semibold">{progressPct}%</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded border border-slate-600 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
        >
          <IconClose className="w-3.5 h-3.5" />
          <span>Закрыть</span>
        </button>
      </div>

      {/* Панель фильтров по контурам + легенда этапов */}
      <div className="py-2.5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-400 mr-1">Контур:</span>
          {CONTOUR_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setContourFilter(f.value)}
              className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors cursor-pointer ${
                contourFilter === f.value
                  ? 'bg-sky-600/30 border-sky-400 text-sky-100'
                  : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          {INTEGRATION_ROADMAP.stages.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-xs inline-block"
                style={{ backgroundColor: s.color }}
              />
              <span>{s.shortTitle}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Таблица-диаграмма Ганта */}
      <div className="flex-1 overflow-auto mine-scroll mt-3 border border-slate-800 rounded bg-[#0b111c]">
        <div className="min-w-[920px]">
          {/* Заголовок шкалы времени (38 дней) */}
          <div className="grid grid-cols-[360px_1fr] border-b border-slate-700/80 bg-slate-900/95 sticky top-0 z-10">
            <div className="px-3 py-2 text-xs font-semibold text-slate-300 border-r border-slate-800 flex items-center justify-between">
              <span>Задача ({filteredTasks.length} из 19)</span>
              <span className="text-[10px] font-normal text-slate-400">Статус</span>
            </div>
            <div className="relative h-9 px-2">
              {ticks.map((d) => {
                const leftPct = (d / totalDays) * 100;
                return (
                  <div
                    key={d}
                    className="absolute top-0 bottom-0 flex flex-col justify-center"
                    style={{
                      left: `${leftPct}%`,
                      transform: d === totalDays ? 'translateX(-100%)' : d === 0 ? 'none' : 'translateX(-50%)',
                    }}
                  >
                    <span className="font-mono text-[10px] text-sky-300 font-semibold whitespace-nowrap">
                      Д{d}
                    </span>
                    <span className="font-mono text-[9px] text-slate-400 whitespace-nowrap">
                      {formatDayOffset(INTEGRATION_ROADMAP.startDate, d)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Строки задач */}
          <div className="divide-y divide-slate-800/80">
            {filteredTasks.map((task) => {
              const st = statuses[task.id] ?? task.status;
              const color = stageColorMap[task.stage] ?? '#38bdf8';
              const leftPct = (task.startOffset / totalDays) * 100;
              const widthPct = (task.duration / totalDays) * 100;

              const badgeCls =
                st === 'done'
                  ? 'bg-emerald-600/25 border-emerald-500/70 text-emerald-200'
                  : st === 'in_progress'
                  ? 'bg-amber-600/25 border-amber-500/70 text-amber-200'
                  : 'bg-slate-800 border-slate-600 text-slate-300';

              return (
                <div
                  key={task.id}
                  className="grid grid-cols-[360px_1fr] hover:bg-slate-900/60 transition-colors"
                >
                  {/* Левая колонка: название, контур, статус */}
                  <div className="px-3 py-2 border-r border-slate-800 flex items-center justify-between gap-2 min-w-0">
                    <div className="min-w-0">
                      <div className="text-xs text-slate-200 truncate" title={task.title}>
                        <span className="font-mono text-sky-300 font-semibold mr-1.5">
                          {task.id}
                        </span>
                        {task.title}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {task.contour} · {task.role}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onCycleTaskStatus(task.id)}
                      className={`px-1.5 py-0.5 text-[10px] rounded border shrink-0 cursor-pointer ${badgeCls}`}
                    >
                      {STATUS_LABEL[st]}
                    </button>
                  </div>

                  {/* Правая колонка: полоса задачи на шкале 38 дней */}
                  <div className="relative h-12 px-2 flex items-center">
                    {/* Вертикальные направляющие сетки */}
                    {ticks.slice(1, -1).map((d) => (
                      <div
                        key={d}
                        className="absolute top-0 bottom-0 w-px bg-slate-800/70 pointer-events-none"
                        style={{ left: `${(d / totalDays) * 100}%` }}
                      />
                    ))}

                    <div
                      title={`${task.id} ${task.title}\nСрок: дни ${task.startOffset}–${task.startOffset + task.duration} (${task.duration} дн.)\nАртефакт: ${task.artifact}\nЗависимости: ${task.dependencies.length ? task.dependencies.join(', ') : 'нет'}`}
                      onClick={() => onCycleTaskStatus(task.id)}
                      className="relative h-6 rounded-sm flex items-center px-2 text-[10px] font-mono text-white font-semibold overflow-hidden cursor-pointer border transition-opacity hover:opacity-100"
                      style={{
                        marginLeft: `${leftPct}%`,
                        width: `${Math.max(widthPct, 4.5)}%`,
                        backgroundColor:
                          st === 'done'
                            ? color
                            : st === 'in_progress'
                            ? `${color}b8`
                            : `${color}40`,
                        borderColor: color,
                      }}
                    >
                      <span className="truncate drop-shadow-xs">
                        {st === 'done' ? '✓ ' : st === 'in_progress' ? '▶ ' : ''}
                        {task.duration}д
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
