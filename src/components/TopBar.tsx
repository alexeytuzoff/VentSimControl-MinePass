import React from 'react';
import { CAMERA_PRESETS, type CameraPresetDef } from '../mineConfig';
import type { ColorMode, LayerVisibility } from '../sceneManager';
import { IconCamera, IconPanelToggle, IconRotate } from './Icons';

interface TopBarProps {
  layers: LayerVisibility;
  onToggleLayer: (key: keyof LayerVisibility) => void;
  colorMode: ColorMode;
  onColorModeChange: (mode: ColorMode) => void;
  speedMultiplier: 1 | 2 | 4;
  onSpeedChange: (speed: 1 | 2 | 4) => void;
  simClockStr: string;
  activePresetId: string;
  onSelectPreset: (preset: CameraPresetDef) => void;
  autoRotate: boolean;
  onToggleAutoRotate: () => void;
  panelOpen: boolean;
  onTogglePanel: () => void;
}

const LAYER_BUTTONS: { key: keyof LayerVisibility; label: string }[] = [
  { key: 'drifts', label: 'Выработки' },
  { key: 'air', label: 'Воздух' },
  { key: 'gas', label: 'Газ CO₂' },
  { key: 'agents', label: 'Люди и техника' },
  { key: 'comms', label: 'Связь' },
  { key: 'sensors', label: 'Датчики' },
  { key: 'fans', label: 'Вентиляторы' },
  { key: 'lidar', label: 'Лидар Emesent' },
];

export const TopBar: React.FC<TopBarProps> = ({
  layers,
  onToggleLayer,
  colorMode,
  onColorModeChange,
  speedMultiplier,
  onSpeedChange,
  simClockStr,
  activePresetId,
  onSelectPreset,
  autoRotate,
  onToggleAutoRotate,
  panelOpen,
  onTogglePanel,
}) => {
  return (
    <header className="w-full bg-[#0d1320]/95 border-b border-slate-700/60 px-3 py-2 z-20 shrink-0">
      {/* Верхняя строка: бренд, режим окраски, скорость, часы, панель */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="text-sm font-semibold tracking-tight text-slate-100 whitespace-nowrap">
            Alpha-Safety MinePass <span className="text-slate-500 font-normal">+</span> Ventsim Control
          </h1>
          <span className="hidden xl:inline text-xs text-slate-400 whitespace-nowrap">
            Горизонт −150…−180 м (3D уклон)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Режим окраски выработок */}
          <div className="flex items-center bg-slate-900/90 border border-slate-700/70 rounded p-0.5">
            <button
              type="button"
              onClick={() => onColorModeChange('sufficiency')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                colorMode === 'sufficiency'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Достаточность воздуха
            </button>
            <button
              type="button"
              onClick={() => onColorModeChange('flow')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                colorMode === 'flow'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              Расход, м³/с
            </button>
          </div>

          {/* Скорость симуляции */}
          <div className="flex items-center bg-slate-900/90 border border-slate-700/70 rounded p-0.5">
            {([1, 2, 4] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => onSpeedChange(sp)}
                className={`px-2 py-1 text-xs font-mono tabular-nums rounded-sm transition-colors cursor-pointer ${
                  speedMultiplier === sp
                    ? 'bg-slate-700 text-sky-300 font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sp}x
              </button>
            ))}
          </div>

          {/* Часы симуляции */}
          <div className="px-2.5 py-1 bg-slate-900/90 border border-slate-700/70 rounded font-mono text-xs tabular-nums text-sky-300 whitespace-nowrap">
            {simClockStr}
          </div>

          {/* Кнопка скрыть/показать правую панель (удобно на планшете) */}
          <button
            type="button"
            onClick={onTogglePanel}
            title={panelOpen ? 'Скрыть диспетчерскую панель' : 'Показать диспетчерскую панель'}
            className={`px-2 py-1.5 rounded border text-xs flex items-center gap-1.5 transition-colors cursor-pointer ${
              panelOpen
                ? 'bg-slate-800 border-slate-600 text-slate-200'
                : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-white'
            }`}
          >
            <IconPanelToggle className="w-3.5 h-3.5" />
            <span className="hidden sm:inline whitespace-nowrap">Панель</span>
          </button>
        </div>
      </div>

      {/* Вторая компактная строка: слои + пресеты камеры и автовращение */}
      <div className="mt-2 pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
        {/* Переключатели слоёв */}
        <div className="flex flex-wrap items-center gap-1">
          {LAYER_BUTTONS.map((btn) => {
            const active = layers[btn.key];
            return (
              <button
                key={btn.key}
                type="button"
                onClick={() => onToggleLayer(btn.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? btn.key === 'gas'
                      ? 'bg-amber-600/25 border-amber-500/70 text-amber-200'
                      : btn.key === 'lidar'
                      ? 'bg-cyan-600/25 border-cyan-400/75 text-cyan-200'
                      : 'bg-sky-500/20 border-sky-500/60 text-sky-200'
                    : 'bg-slate-900/70 border-slate-700/70 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {/* Пресеты камеры + автовращение */}
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-slate-500 mr-1 hidden md:inline-flex items-center">
            <IconCamera className="w-3.5 h-3.5" />
          </span>
          {CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className={`px-2 py-1 text-xs rounded border transition-colors whitespace-nowrap cursor-pointer ${
                activePresetId === preset.id
                  ? 'bg-slate-700/90 border-sky-400/70 text-white'
                  : 'bg-slate-900/70 border-slate-700/70 text-slate-300 hover:text-white hover:border-slate-600'
              }`}
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onToggleAutoRotate}
            className={`ml-1 px-2 py-1 text-xs rounded border flex items-center gap-1 transition-colors whitespace-nowrap cursor-pointer ${
              autoRotate
                ? 'bg-emerald-600/25 border-emerald-500/70 text-emerald-200'
                : 'bg-slate-900/70 border-slate-700/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            <IconRotate className="w-3.5 h-3.5" />
            <span>Автовращение</span>
          </button>
        </div>
      </div>
    </header>
  );
};
