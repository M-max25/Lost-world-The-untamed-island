import React from 'react';
import type { GameSettings, HudSnapshot } from '../game/types';

export const PauseModal: React.FC<{
  hud: HudSnapshot;
  onResume: () => void;
  onSave: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}> = ({ hud, onResume, onSave, onOpenSettings, onReturnTitle }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center p-4"
    style={{ backgroundColor: 'rgba(5, 9, 8, 0.76)' }}
    role="dialog"
    aria-modal="true"
    aria-label="Expedition Paused"
  >
    <div
      className="w-full max-w-md rounded-lg border border-[#d6e0d4]/18 p-7 space-y-6"
      style={{ backgroundColor: '#0c1512' }}
    >
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-wider text-[#f3f5f0]">
          Expedition Paused
        </h2>
        <p className="text-xs text-[#9cb0a0] mt-1">
          {hud.biomeName} · Day {hud.dayNumber} · {hud.timeFormatted}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#d6e0d4]/12 text-center">
        <div>
          <div className="font-mono-tabular text-xl font-semibold text-[#f1f4ee]">
            {hud.discoveredSpeciesIds.length}/13
          </div>
          <div className="text-[11px] text-[#95a898]">Species</div>
        </div>
        <div>
          <div className="font-mono-tabular text-xl font-semibold text-[#f1f4ee]">
            {hud.photos.length}
          </div>
          <div className="text-[11px] text-[#95a898]">Photos</div>
        </div>
        <div>
          <div className="font-mono-tabular text-xl font-semibold text-[#f1f4ee]">
            {hud.journal.length}
          </div>
          <div className="text-[11px] text-[#95a898]">Entries</div>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          onClick={onResume}
          className="w-full py-3 rounded text-sm font-semibold text-[#0b130f] bg-[#d6b370] hover:bg-[#e4c383] transition-colors cursor-pointer"
        >
          Resume Expedition
        </button>
        <button
          type="button"
          onClick={onSave}
          className="w-full py-2.5 rounded text-sm font-medium text-[#e4ece3] bg-[#15241e] hover:bg-[#1e332b] border border-[#d6e0d4]/15 transition-colors cursor-pointer"
        >
          Save Progress
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full py-2.5 rounded text-sm font-medium text-[#d3ddd2] bg-[#111c17] hover:bg-[#1a2b24] border border-[#d6e0d4]/12 transition-colors cursor-pointer"
        >
          Settings
        </button>
        <button
          type="button"
          onClick={onReturnTitle}
          className="w-full py-2.5 rounded text-sm font-medium text-[#b4c2b5] hover:text-white transition-colors cursor-pointer"
        >
          Return to Title
        </button>
      </div>
    </div>
  </div>
);

export const SettingsModal: React.FC<{
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onClose: () => void;
}> = ({ settings, onChange, onClose }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-4"
    style={{ backgroundColor: 'rgba(5, 9, 8, 0.80)' }}
    role="dialog"
    aria-modal="true"
    aria-label="Expedition Settings"
  >
    <div
      className="w-full max-w-md rounded-lg border border-[#d6e0d4]/18 p-7 space-y-5"
      style={{ backgroundColor: '#0c1512' }}
    >
      <div className="flex items-center justify-between">
        <h2 className="font-display text-xl font-semibold tracking-wider text-[#f3f5f0]">
          Settings
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded text-xs font-medium text-[#dce5db] bg-[#16251f] hover:bg-[#22382f] cursor-pointer"
        >
          Done
        </button>
      </div>

      <div className="space-y-4 text-sm">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-[#b5c4b6]">Graphics Quality</span>
          <select
            value={settings.graphicsQuality}
            onChange={(e) => onChange({ graphicsQuality: e.target.value as GameSettings['graphicsQuality'] })}
            className="px-3 py-2 rounded bg-[#13201b] border border-[#d6e0d4]/15 text-[#edf2ec] text-sm"
          >
            <option value="low">Low (High Framerate)</option>
            <option value="medium">Medium (Balanced)</option>
            <option value="high">High (Photorealistic PBR)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-[#b5c4b6] flex justify-between">
            <span>Field of View</span>
            <span className="font-mono-tabular text-[#d6b370]">{settings.fov}°</span>
          </span>
          <input
            type="range"
            min="55"
            max="90"
            step="1"
            value={settings.fov}
            onChange={(e) => onChange({ fov: Number(e.target.value) })}
            className="accent-[#d6b370]"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-[#b5c4b6] flex justify-between">
            <span>Mouse Sensitivity</span>
            <span className="font-mono-tabular text-[#d6b370]">{settings.mouseSensitivity.toFixed(1)}×</span>
          </span>
          <input
            type="range"
            min="0.4"
            max="2.2"
            step="0.1"
            value={settings.mouseSensitivity}
            onChange={(e) => onChange({ mouseSensitivity: Number(e.target.value) })}
            className="accent-[#d6b370]"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-[#b5c4b6] flex justify-between">
            <span>Master Audio Volume</span>
            <span className="font-mono-tabular text-[#d6b370]">{Math.round(settings.masterVolume * 100)}%</span>
          </span>
          <input
            type="range"
            min="0"
            max="1"
            step="0.05"
            value={settings.masterVolume}
            onChange={(e) => onChange({ masterVolume: Number(e.target.value), muted: false })}
            className="accent-[#d6b370]"
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="text-xs text-[#b5c4b6]">Day-Night Cycle Speed</span>
          <select
            value={settings.timeScale}
            onChange={(e) => onChange({ timeScale: Number(e.target.value) })}
            className="px-3 py-2 rounded bg-[#13201b] border border-[#d6e0d4]/15 text-[#edf2ec] text-sm"
          >
            <option value={1}>Natural (1×)</option>
            <option value={3}>Accelerated (3×)</option>
            <option value={6}>Timelapse (6×)</option>
          </select>
        </label>
      </div>
    </div>
  </div>
);

export const GameOverModal: React.FC<{
  hud: HudSnapshot;
  onTryAgain: () => void;
  onReturnTitle: () => void;
}> = ({ hud, onTryAgain, onReturnTitle }) => (
  <div
    className="fixed inset-0 z-40 flex items-center justify-center p-4"
    style={{ backgroundColor: 'rgba(12, 6, 6, 0.84)' }}
    role="dialog"
    aria-modal="true"
    aria-label="Expedition Ended"
  >
    <div
      className="w-full max-w-md rounded-lg border border-[#d96a5d]/35 p-7 space-y-6 text-center"
      style={{ backgroundColor: '#130d0d' }}
    >
      <div>
        <h2 className="font-display text-2xl font-semibold tracking-wider text-[#f5ecea]">
          Expedition Lost
        </h2>
        <p className="text-sm text-[#cfa8a3] mt-2">
          {hud.causeOfDefeat ?? 'You did not survive the island ecosystem.'}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-3 py-3 border-y border-white/10">
        <div>
          <div className="font-mono-tabular text-xl font-semibold text-white">Day {hud.dayNumber}</div>
          <div className="text-[11px] text-[#b89f9b]">Survived</div>
        </div>
        <div>
          <div className="font-mono-tabular text-xl font-semibold text-white">
            {hud.discoveredSpeciesIds.length}/13
          </div>
          <div className="text-[11px] text-[#b89f9b]">Species</div>
        </div>
        <div>
          <div className="font-mono-tabular text-xl font-semibold text-white">{hud.photos.length}</div>
          <div className="text-[11px] text-[#b89f9b]">Photos</div>
        </div>
      </div>

      <div className="flex flex-col gap-2.5">
        <button
          type="button"
          data-start="true"
          onClick={onTryAgain}
          className="w-full py-3 rounded text-sm font-semibold text-[#0b130f] bg-[#d6b370] hover:bg-[#e4c383] transition-colors cursor-pointer"
        >
          Begin New Expedition
        </button>
        <button
          type="button"
          onClick={onReturnTitle}
          className="w-full py-2.5 rounded text-sm font-medium text-[#d8cbc8] hover:text-white cursor-pointer"
        >
          Return to Title
        </button>
      </div>
    </div>
  </div>
);
