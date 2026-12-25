import React, { useState } from 'react';
import type { HudSnapshot, ResearchPhoto } from '../game/types';

interface CameraViewfinderProps {
  hud: HudSnapshot;
  onChangeOptics: (zoom: number, focus: number) => void;
  onCapture: () => ResearchPhoto;
  onClose: () => void;
}

export const CameraViewfinder: React.FC<CameraViewfinderProps> = ({
  hud,
  onChangeOptics,
  onCapture,
  onClose,
}) => {
  const [zoom, setZoom] = useState(1.4);
  const [focus, setFocus] = useState(0.5);
  const [shutterFlash, setShutterFlash] = useState(false);
  const [lastResult, setLastResult] = useState<ResearchPhoto | null>(null);

  const handleZoom = (next: number) => {
    const clamped = Math.max(1.0, Math.min(6.0, next));
    setZoom(clamped);
    onChangeOptics(clamped, focus);
  };

  const handleFocus = (next: number) => {
    const clamped = Math.max(0, Math.min(1, next));
    setFocus(clamped);
    onChangeOptics(zoom, clamped);
  };

  const triggerShutter = () => {
    setShutterFlash(true);
    setTimeout(() => setShutterFlash(false), 160);
    const photo = onCapture();
    setLastResult(photo);
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6">
      {/* Subtle shutter flash */}
      {shutterFlash && <div className="fixed inset-0 bg-white/35 pointer-events-none" />}

      {/* Viewfinder Frame Corner Brackets & Rule of Thirds Grid */}
      <div className="fixed inset-8 border border-[#e5ede4]/25 pointer-events-none">
        <div className="absolute left-1/3 top-0 bottom-0 w-px bg-[#e5ede4]/12" />
        <div className="absolute left-2/3 top-0 bottom-0 w-px bg-[#e5ede4]/12" />
        <div className="absolute top-1/3 left-0 right-0 h-px bg-[#e5ede4]/12" />
        <div className="absolute top-2/3 left-0 right-0 h-px bg-[#e5ede4]/12" />
        {/* Center autofocus bracket */}
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-16 border border-[#d6b370]/70" />
      </div>

      {/* Top Optics Bar */}
      <div className="relative z-10 flex items-center justify-between px-4 py-2 text-xs font-mono-tabular text-[#edf2ec]">
        <div
          className="flex items-center gap-4 px-3.5 py-1.5 rounded border border-[#e5ede4]/18"
          style={{ backgroundColor: 'rgba(10, 16, 14, 0.84)' }}
        >
          <span>FIELD CAMERA · RAW</span>
          <span>ZOOM {zoom.toFixed(1)}x</span>
          <span>FOCUS {Math.round(focus * 75)}m</span>
          <span>{hud.biomeName}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="pointer-events-auto px-3 py-1.5 rounded text-xs font-sans font-medium text-[#e8ece7] border border-[#e8ece7]/30 hover:border-[#d6b370] cursor-pointer"
          style={{ backgroundColor: 'rgba(10, 16, 14, 0.85)' }}
        >
          Exit Camera (P)
        </button>
      </div>

      {/* Bottom Controls: Zoom, Focus Slider & Shutter */}
      <div className="relative z-10 flex items-end justify-between gap-4 px-4 pb-2">
        <div
          className="pointer-events-auto flex items-center gap-5 px-4 py-3 rounded border border-[#dce6da]/20"
          style={{ backgroundColor: 'rgba(10, 16, 14, 0.88)' }}
        >
          <label className="flex flex-col gap-1 text-xs text-[#c5d1c4]">
            <span className="font-mono-tabular">Optical Zoom ({zoom.toFixed(1)}x)</span>
            <input
              type="range"
              min="1"
              max="6"
              step="0.2"
              value={zoom}
              onChange={(e) => handleZoom(parseFloat(e.target.value))}
              className="w-32 accent-[#d6b370]"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-[#c5d1c4]">
            <span className="font-mono-tabular">Focal Distance ({Math.round(focus * 75)}m)</span>
            <input
              type="range"
              min="0.05"
              max="1"
              step="0.02"
              value={focus}
              onChange={(e) => handleFocus(parseFloat(e.target.value))}
              className="w-32 accent-[#5fd3b3]"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={triggerShutter}
          className="pointer-events-auto px-6 py-3 rounded bg-[#d6b370] hover:bg-[#e3c283] text-[#0c130f] font-semibold text-sm tracking-wide cursor-pointer whitespace-nowrap"
        >
          Capture Photo (Space)
        </button>

        {lastResult ? (
          <div
            className="px-4 py-2.5 rounded border border-[#5fd3b3]/40 text-xs max-w-xs"
            style={{ backgroundColor: 'rgba(10, 16, 14, 0.90)' }}
          >
            <div className="font-semibold text-[#f1f5f0]">
              Grade {lastResult.qualityGrade} ({lastResult.qualityScore}/100) · {lastResult.speciesName}
            </div>
            <div className="text-[#a9b9aa] mt-0.5">{lastResult.caption}</div>
          </div>
        ) : (
          <div className="text-xs text-[#b8c6b8] hud-text-shadow max-w-xs text-right">
            Scroll mouse wheel to zoom. Photograph wildlife during natural grazing, drinking, or nesting for Grade S scores.
          </div>
        )}
      </div>
    </div>
  );
};
