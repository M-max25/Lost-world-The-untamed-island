import React, { useEffect, useRef } from 'react';
import { LANDMARKS } from '../game/terrain';
import type { HudSnapshot } from '../game/types';

interface GameHUDProps {
  hud: HudSnapshot;
  muted: boolean;
  onToggleMute: () => void;
  onOpenPause: () => void;
  onOpenTablet: (tab: 'species' | 'journal' | 'photos' | 'map' | 'inventory' | 'missions') => void;
  onToggleScanner: () => void;
  onToggleCameraMode: () => void;
  onToggleFlashlight: () => void;
  onToggleView: () => void;
  onInteract: () => void;
  onLockPointer: () => void;
}

function getCardinalLabel(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export const GameHUD: React.FC<GameHUDProps> = ({
  hud,
  muted,
  onToggleMute,
  onOpenPause,
  onOpenTablet,
  onToggleScanner,
  onToggleCameraMode,
  onToggleFlashlight,
  onToggleView,
  onInteract,
  onLockPointer,
}) => {
  const trailingHealthRef = useRef<number>(hud.vitals.health);
  useEffect(() => {
    if (hud.vitals.health > trailingHealthRef.current) {
      trailingHealthRef.current = hud.vitals.health;
    } else {
      trailingHealthRef.current += (hud.vitals.health - trailingHealthRef.current) * 0.25;
    }
  }, [hud.vitals.health]);

  const activeMission = hud.missions.find((m) => !m.completed);

  // Compute nearest major landmark bearing for compass
  const compassMarkers = LANDMARKS.map((lm) => {
    const dx = lm.x - hud.playerX;
    const dz = lm.z - hud.playerZ;
    const dist = Math.round(Math.hypot(dx, dz));
    const angleRad = Math.atan2(dx, -dz);
    const bearingDeg = ((Math.round((angleRad * 180) / Math.PI) % 360) + 360) % 360;
    let delta = bearingDeg - hud.headingDeg;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    return { ...lm, dist, delta };
  }).filter((m) => Math.abs(m.delta) < 62 && m.dist > 8 && m.dist < 140);

  const lowHealth = hud.vitals.health < 35;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* Subtle Peripheral Vignette for Damage / Low Health */}
      {(hud.damageFlash > 0.02 || lowHealth) && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            boxShadow: `inset 0 0 110px rgba(175, 32, 24, ${Math.max(
              hud.damageFlash * 0.72,
              lowHealth ? 0.34 : 0,
            )})`,
          }}
        />
      )}

      {/* TOP-CENTER: Expedition Compass + Environmental Metadata (Zero Pills) */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5">
        <div
          className="relative w-72 h-7 flex items-center justify-center rounded border border-[#d6e0d4]/15 overflow-hidden"
          style={{ backgroundColor: 'rgba(9, 15, 13, 0.78)' }}
        >
          {/* Heading ticks */}
          <div className="flex items-center gap-5 text-[11px] font-mono-tabular tracking-widest text-[#b8c4b6]">
            <span>{getCardinalLabel((hud.headingDeg + 315) % 360)}</span>
            <span className="text-[#d6b370] font-semibold">
              {getCardinalLabel(hud.headingDeg)} {String(hud.headingDeg).padStart(3, '0')}°
            </span>
            <span>{getCardinalLabel((hud.headingDeg + 45) % 360)}</span>
          </div>
          {/* Landmark directional pips */}
          {!hud.inCave &&
            compassMarkers.slice(0, 3).map((m) => (
              <div
                key={m.id}
                title={`${m.name} (${m.dist}m)`}
                className="absolute bottom-0.5 w-1.5 h-1.5 rotate-45 bg-[#d6b370]"
                style={{ left: `${50 + (m.delta / 62) * 46}%` }}
              />
            ))}
        </div>

        {/* Clean unboxed inline environmental telemetry with high-contrast expedition backing */}
        <div
          className="px-3.5 py-1 rounded flex items-center gap-2 text-xs text-[#edf2ec] font-medium border border-[#d6e0d4]/12"
          style={{ backgroundColor: 'rgba(9, 15, 13, 0.78)' }}
        >
          <span>{hud.biomeName}</span>
          <span aria-hidden="true" className="opacity-55">·</span>
          <span className="font-mono-tabular">Day {hud.dayNumber} {hud.timeFormatted}</span>
          <span aria-hidden="true" className="opacity-55">·</span>
          <span>{hud.weatherLabel}</span>
          <span aria-hidden="true" className="opacity-55">·</span>
          <span className="font-mono-tabular">{Math.round(hud.vitals.temperatureC)}°C</span>
        </div>
      </div>

      {/* TOP-RIGHT: Compact Utility Controls & Active Objective */}
      <div className="fixed top-4 right-5 flex flex-col items-end gap-2.5">
        <div className="flex items-center gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 rounded flex items-center justify-center border border-[#d6e0d4]/18 text-[#dce4da] hover:text-white hover:border-[#d6b370]/60 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(9, 15, 13, 0.82)' }}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              {muted ? (
                <path d="M22 9l-6 6M16 9l6 6" />
              ) : (
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07M19.07 4.93a10 10 0 0 1 0 14.14" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Lock mouse look"
            title="Click to lock mouse look (or drag anywhere)"
            onClick={(e) => {
              e.currentTarget.blur();
              onLockPointer();
            }}
            className="h-9 px-3 rounded text-xs font-medium border border-[#d6e0d4]/18 text-[#dce4da] hover:text-white hover:border-[#d6b370]/60 transition-colors cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'rgba(9, 15, 13, 0.82)' }}
          >
            Mouse Look
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause expedition"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenPause();
            }}
            className="w-9 h-9 rounded flex items-center justify-center border border-[#d6e0d4]/18 text-[#dce4da] hover:text-white hover:border-[#d6b370]/60 transition-colors cursor-pointer"
            style={{ backgroundColor: 'rgba(9, 15, 13, 0.82)' }}
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          </button>
        </div>

        {/* Discreet Active Objective & Species Progress */}
        {activeMission && (
          <div
            className="text-right max-w-xs px-3 py-1.5 rounded border border-[#d6e0d4]/14"
            style={{ backgroundColor: 'rgba(9, 15, 13, 0.80)' }}
          >
            <div className="text-[11px] uppercase tracking-wider text-[#e2be78] font-semibold">
              Objective · {hud.discoveredSpeciesIds.length}/13 Species
            </div>
            <div className="text-xs text-[#f1f5f0] font-medium mt-0.5">
              {activeMission.title} ({activeMission.progress}/{activeMission.target})
            </div>
          </div>
        )}
      </div>

      {/* CENTER: Precision Reticle & Live Dinosaur Field Scanner Lock */}
      {!hud.cameraModeOpen && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex flex-col items-center pointer-events-none">
          <div className="relative flex items-center justify-center">
            <svg viewBox="0 0 64 64" className={hud.scannerActive ? 'w-14 h-14' : 'w-6 h-6'}>
              {hud.scannerActive ? (
                <>
                  <circle
                    cx="32"
                    cy="32"
                    r="26"
                    fill="none"
                    stroke="rgba(214, 179, 112, 0.35)"
                    strokeWidth="1.5"
                  />
                  {hud.scannerTarget && (
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="#5fd3b3"
                      strokeWidth="2.5"
                      strokeDasharray={`${Math.round(hud.scannerTarget.progress * 163)} 163`}
                      transform="rotate(-90 32 32)"
                    />
                  )}
                  <circle cx="32" cy="32" r="2.2" fill="#e8ece7" />
                </>
              ) : (
                <circle cx="32" cy="32" r="2.5" fill="rgba(244, 246, 242, 0.85)" stroke="rgba(0,0,0,0.65)" strokeWidth="1" />
              )}
            </svg>
          </div>

          {hud.scannerTarget && (
            <div
              className="mt-2 px-3.5 py-2 rounded border border-[#5fd3b3]/45 text-center min-w-[210px]"
              style={{ backgroundColor: 'rgba(9, 17, 15, 0.88)' }}
            >
              <div className="text-xs font-semibold text-[#f1f5f0]">
                {hud.scannerTarget.alreadyScanned || hud.scannerActive
                  ? hud.scannerTarget.speciesName
                  : 'Unidentified Specimen'}
              </div>
              <div className="text-[11px] text-[#9eb5ac] mt-0.5 font-mono-tabular">
                {hud.scannerTarget.diet} · {hud.scannerTarget.behavior} · {hud.scannerTarget.distance}m
              </div>
              {hud.scannerActive && !hud.scannerTarget.alreadyScanned && (
                <div className="mt-1.5 h-1 w-full bg-[#1b2d27] rounded overflow-hidden">
                  <div
                    className="h-full bg-[#5fd3b3] transition-all duration-100"
                    style={{ width: `${Math.round(hud.scannerTarget.progress * 100)}%` }}
                  />
                </div>
              )}
              {!hud.scannerActive && !hud.scannerTarget.alreadyScanned && (
                <div className="text-[10px] text-[#d6b370] mt-1">Press [Q] to Scan Species</div>
              )}
            </div>
          )}
        </div>
      )}

      {/* AMBIENT ECOSYSTEM / GIANT SUSPENSE CUE */}
      {hud.ambientCue && (
        <div className="fixed top-22 left-1/2 -translate-x-1/2 max-w-lg text-center px-4 py-1.5 rounded text-xs text-[#e7dec6] hud-text-shadow" style={{ backgroundColor: 'rgba(9, 15, 13, 0.72)' }}>
          {hud.ambientCue}
        </div>
      )}

      {/* FLEETING DISCOVERY TOAST */}
      {hud.activeToast && (
        <div
          className="fixed top-28 right-5 px-4 py-2.5 rounded border border-[#d6b370]/45 max-w-xs"
          style={{ backgroundColor: 'rgba(11, 19, 16, 0.92)' }}
        >
          <div className="text-xs font-semibold text-[#e6c684]">{hud.activeToast.title}</div>
          <div className="text-xs text-[#d6dfd4] mt-0.5">{hud.activeToast.subtitle}</div>
        </div>
      )}

      {/* BOTTOM-LEFT: Expedition Vitals Cluster */}
      <div
        className="fixed bottom-5 left-5 px-4 py-3 rounded border border-[#d6e0d4]/15 w-56"
        style={{ backgroundColor: 'rgba(9, 15, 13, 0.84)' }}
      >
        <div className="space-y-2">
          {/* Health */}
          <VitalBar
            label="Health"
            value={hud.vitals.health}
            ghostValue={trailingHealthRef.current}
            barColor={lowHealth ? '#d9534f' : '#6cb886'}
          />
          {/* Stamina */}
          <VitalBar label="Stamina" value={hud.vitals.stamina} barColor="#d6b370" />
          {/* Hydration */}
          <VitalBar label="Hydration" value={hud.vitals.hydration} barColor="#5aaec4" />
          {/* Hunger */}
          <VitalBar label="Nutrition" value={hud.vitals.hunger} barColor="#c9844b" />
        </div>
        <div className="mt-2.5 pt-2 border-t border-[#d6e0d4]/10 flex items-center justify-between text-[11px] text-[#9eb0a0] font-mono-tabular">
          <span>
            {hud.vitals.isCrouching ? 'Stealth Crouch' : hud.vitals.isSprinting ? 'Sprinting' : 'Exploring'}
          </span>
          <span>
            {hud.vitals.inShelter ? 'Sheltered' : `${hud.playerX}, ${hud.playerZ}`}
          </span>
        </div>
      </div>

      {/* BOTTOM-CENTER: Contextual [E] Prompt + Compact Expedition Tool Strip */}
      <div className="fixed bottom-5 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2.5">
        {hud.interactPrompt && (
          <button
            type="button"
            onClick={onInteract}
            className="pointer-events-auto px-4 py-2 rounded border border-[#d6b370]/60 flex items-center gap-3 text-left transition-colors hover:bg-[#1a2b23] cursor-pointer"
            style={{ backgroundColor: 'rgba(11, 19, 16, 0.90)' }}
          >
            <span className="px-2 py-0.5 text-xs font-mono-tabular font-semibold text-[#0b120e] bg-[#d6b370] rounded">
              E
            </span>
            <div>
              <div className="text-xs font-semibold text-[#f1f4ee] whitespace-nowrap">
                {hud.interactPrompt.label}
              </div>
              {hud.interactPrompt.sublabel && (
                <div className="text-[11px] text-[#a9b9aa] whitespace-nowrap">
                  {hud.interactPrompt.sublabel}
                </div>
              )}
            </div>
          </button>
        )}

        {/* Quick Expedition Tool Controls */}
        <div
          className="pointer-events-auto flex items-center gap-1 p-1 rounded border border-[#d6e0d4]/15"
          style={{ backgroundColor: 'rgba(9, 15, 13, 0.84)' }}
        >
          <ToolButton label="Scanner" hotkey="Q" active={hud.scannerActive} onClick={onToggleScanner} />
          <ToolButton label="Camera" hotkey="P" active={hud.cameraModeOpen} onClick={onToggleCameraMode} />
          <ToolButton label="Light" hotkey="F" active={hud.flashlightOn} onClick={onToggleFlashlight} />
          <ToolButton label="Tablet" hotkey="Tab" active={false} onClick={() => onOpenTablet('species')} />
          <ToolButton label="Map" hotkey="M" active={false} onClick={() => onOpenTablet('map')} />
          <ToolButton
            label={hud.cameraThirdPerson ? '3rd' : '1st'}
            hotkey="V"
            active={hud.cameraThirdPerson}
            onClick={onToggleView}
          />
        </div>
      </div>
    </div>
  );
};

const VitalBar: React.FC<{
  label: string;
  value: number;
  ghostValue?: number;
  barColor: string;
}> = ({ label, value, ghostValue, barColor }) => {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  const ghostPct = ghostValue !== undefined ? Math.max(pct, Math.min(100, Math.round(ghostValue))) : pct;
  return (
    <div>
      <div className="flex items-center justify-between text-[11px] mb-0.5">
        <span className="text-[#c2cfc1] font-medium">{label}</span>
        <span className="font-mono-tabular text-[#e4eae2]">{pct}</span>
      </div>
      <div className="relative h-1.5 w-full rounded-sm bg-[#1c2823] overflow-hidden">
        {ghostValue !== undefined && ghostPct > pct && (
          <div
            className="absolute inset-y-0 left-0 bg-[#e6c8a8]/55 transition-all duration-300"
            style={{ width: `${ghostPct}%` }}
          />
        )}
        <div
          className="absolute inset-y-0 left-0 transition-all duration-150"
          style={{ width: `${pct}%`, backgroundColor: barColor }}
        />
      </div>
    </div>
  );
};

const ToolButton: React.FC<{
  label: string;
  hotkey: string;
  active: boolean;
  onClick: () => void;
}> = ({ label, hotkey, active, onClick }) => (
  <button
    type="button"
    tabIndex={-1}
    onClick={(e) => {
      e.currentTarget.blur();
      onClick();
    }}
    className={`px-2.5 py-1.5 rounded text-xs font-medium transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
      active
        ? 'bg-[#d6b370] text-[#0c130f]'
        : 'text-[#d4ddd3] hover:bg-[#1a2822] hover:text-white'
    }`}
  >
    <span>{label}</span>
    <span className={`font-mono-tabular text-[10px] ${active ? 'text-[#0c130f]/75' : 'text-[#8ea090]'}`}>
      {hotkey}
    </span>
  </button>
);
