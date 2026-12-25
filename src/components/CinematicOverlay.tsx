import React from 'react';

interface CinematicOverlayProps {
  beat: {
    sceneIndex: number;
    caption: string;
    showTitle: boolean;
  };
  onSkip: () => void;
}

export const CinematicOverlay: React.FC<CinematicOverlayProps> = ({ beat, onSkip }) => {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none">
      {/* Top Cinema Letterbox Bar */}
      <div className="h-16 bg-[#050907]/95 flex items-center justify-between px-8 pointer-events-auto">
        <span className="text-xs tracking-widest text-[#9aa89a] font-mono-tabular">
          SCENE {String(beat.sceneIndex + 1).padStart(2, '0')} / 07
        </span>
        <button
          type="button"
          onClick={onSkip}
          className="px-4 py-1.5 text-xs font-medium tracking-wide text-[#d8e0d6] hover:text-white border border-[#d8e0d6]/25 hover:border-[#d6b370] rounded transition-colors cursor-pointer whitespace-nowrap"
        >
          Skip Intro (Space)
        </button>
      </div>

      {/* Title Beat Center Overlay */}
      {beat.showTitle && (
        <div className="flex flex-col items-center justify-center text-center px-6">
          <h1 className="font-display text-5xl md:text-6xl font-bold tracking-[0.22em] text-[#f4f5f0] hud-text-shadow">
            LOST WORLD
          </h1>
          <p className="mt-3 text-sm md:text-base tracking-[0.42em] text-[#d6b370] font-semibold hud-text-shadow">
            THE UNTAMED ISLAND
          </p>
        </div>
      )}

      {/* Bottom Cinema Letterbox Bar with Narrative Caption */}
      <div className="h-24 bg-[#050907]/95 flex items-center justify-center px-8 text-center">
        <p className="text-sm md:text-base text-[#e6ebe4] max-w-2xl leading-relaxed tracking-wide">
          {beat.caption}
        </p>
      </div>
    </div>
  );
};
