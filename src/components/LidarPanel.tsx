import React, { useRef } from 'react';
import type { LidarSubLayers } from '../sceneManager';
import { IconClose } from './Icons';

export interface CustomScanInfo {
  fileName: string;
  format: 'DXF' | 'PLY';
  pointCount: number;
  segmentCount: number;
}

interface LidarPanelProps {
  subLayers: LidarSubLayers;
  onToggleSubLayer: (key: keyof LidarSubLayers) => void;
  onUploadFile: (file: File) => void;
  onClearCustomScan: () => void;
  onCloseLidar: () => void;
  customScanInfo: CustomScanInfo | null;
  uploadError: string | null;
  uploading: boolean;
}

export const LidarPanel: React.FC<LidarPanelProps> = ({
  subLayers,
  onToggleSubLayer,
  onUploadFile,
  onClearCustomScan,
  onCloseLidar,
  customScanInfo,
  uploadError,
  uploading,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = '';
  };

  return (
    <div className="w-[274px] bg-[#0d1320]/94 border border-cyan-500/45 rounded-md shadow-xl p-3 text-slate-100 pointer-events-auto">
      {/* Заголовок панели */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
        <div>
          <div className="text-[11px] font-semibold tracking-wide text-cyan-300">
            СКАНИРОВАНИЕ EMESENT LIDAR
          </div>
          <div className="text-[10px] text-slate-400">
            Hovermap SLAM · 3D-геометрия горизонта
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseLidar}
          title="Скрыть слой Лидар Emesent"
          className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-800 cursor-pointer"
        >
          <IconClose className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Подслои Лидара */}
      <div className="py-2.5 space-y-1.5 border-b border-slate-800">
        {(
          [
            { key: 'pointCloud', label: 'Облако точек' },
            { key: 'profiles', label: 'Профили сечений' },
            { key: 'benchmarks', label: 'Сетка реперов' },
          ] as { key: keyof LidarSubLayers; label: string }[]
        ).map((item) => (
          <label
            key={item.key}
            className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer select-none hover:text-white"
          >
            <input
              type="checkbox"
              checked={subLayers[item.key]}
              onChange={() => onToggleSubLayer(item.key)}
              className="w-3.5 h-3.5 accent-cyan-400 rounded cursor-pointer"
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>

      {/* Метрики сканирования */}
      <div className="py-2.5 border-b border-slate-800 space-y-1">
        {customScanInfo ? (
          <div className="text-[11px] font-mono text-cyan-200 space-y-0.5 tabular-nums">
            <div className="truncate font-semibold text-white" title={customScanInfo.fileName}>
              Файл: {customScanInfo.fileName}
            </div>
            <div className="text-slate-300">
              Формат: {customScanInfo.format.toUpperCase()} · Точек: {customScanInfo.pointCount.toLocaleString('ru-RU')}
            </div>
            {customScanInfo.segmentCount > 0 && (
              <div className="text-slate-300">
                Отрезков DXF: {customScanInfo.segmentCount.toLocaleString('ru-RU')}
              </div>
            )}
          </div>
        ) : (
          <div className="text-[10px] font-mono text-slate-300 leading-relaxed tabular-nums">
            Плотность: <span className="text-cyan-300">100%</span> | Точек:{' '}
            <span className="text-cyan-300">4.2 млн</span>
            <br />
            Погрешность SLAM: <span className="text-emerald-400">±2.5 см</span>
          </div>
        )}
      </div>

      {/* Кнопка клиентской загрузки DXF / PLY */}
      <div className="pt-2.5 space-y-1.5">
        <input
          ref={inputRef}
          type="file"
          accept=".dxf,.ply"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="w-full py-1.5 px-2.5 rounded border border-cyan-500/60 bg-cyan-600/20 hover:bg-cyan-600/30 text-cyan-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-60"
        >
          {uploading ? 'Чтение файла...' : 'Загрузить DXF / PLY'}
        </button>

        {customScanInfo && (
          <button
            type="button"
            onClick={onClearCustomScan}
            className="w-full py-1 px-2 rounded border border-slate-700 bg-slate-900 hover:border-slate-500 text-slate-300 text-[11px] transition-colors cursor-pointer"
          >
            Вернуть демо-скан Emesent
          </button>
        )}

        {uploadError && (
          <div className="text-[10px] text-rose-300 bg-rose-950/60 border border-rose-500/40 rounded px-2 py-1 leading-snug">
            {uploadError}
          </div>
        )}
      </div>
    </div>
  );
};
