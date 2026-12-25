import React from 'react';

interface TitleScreenProps {
  hasSavedGame: boolean;
  onStartExpedition: () => void;
  onContinueExpedition: () => void;
  onOpenArchive: () => void;
  onOpenSettings: () => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSavedGame,
  onStartExpedition,
  onContinueExpedition,
  onOpenArchive,
  onOpenSettings,
}) => {
  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none"
      style={{
        background:
          'linear-gradient(90deg, rgba(6, 11, 9, 0.90) 0%, rgba(7, 13, 10, 0.62) 38%, rgba(7, 13, 10, 0.08) 72%, rgba(6, 11, 9, 0.25) 100%)',
      }}
    >
      {/* Top Safe Margin */}
      <div className="px-10 pt-8 flex items-center justify-between text-xs tracking-wider text-[#b6c2b4]/80">
        <span>Pacific Research Survey · Sector 14-South</span>
      </div>

      {/* Left-Third Editorial Title Lockup & Menu Actions */}
      <div className="px-10 md:px-14 max-w-xl pointer-events-auto">
        {/* Custom Inline SVG Emblem & Display Wordmark */}
        <div className="mb-8">
          <svg
            viewBox="0 0 420 128"
            className="w-full max-w-[400px] h-auto overflow-visible"
            role="img"
            aria-label="Lost World: The Untamed Island"
          >
            {/* Expedition compass & fern frond crest */}
            <g stroke="#c9a563" strokeWidth="1.2" fill="none" opacity="0.88">
              <circle cx="24" cy="22" r="14" />
              <path d="M24 4 L24 40 M6 22 L42 22" opacity="0.55" />
              <polygon points="24,10 28,22 24,34 20,22" fill="#c9a563" opacity="0.85" />
              <line x1="50" y1="22" x2="210" y2="22" stroke="#c9a563" strokeOpacity="0.35" />
            </g>
            <text
              x="56"
              y="18"
              fill="#d4ba88"
              fontSize="10.5"
              letterSpacing="4.5"
              fontFamily="'Plus Jakarta Sans', sans-serif"
              fontWeight="600"
            >
              EXPEDITION ARCHIVE 07
            </text>
            <text
              x="0"
              y="84"
              fill="#f2f4ef"
              fontSize="50"
              letterSpacing="5"
              fontFamily="'Cinzel', Georgia, serif"
              fontWeight="700"
            >
              LOST WORLD
            </text>
            <text
              x="3"
              y="112"
              fill="#c9a563"
              fontSize="15.5"
              letterSpacing="7.5"
              fontFamily="'Plus Jakarta Sans', sans-serif"
              fontWeight="600"
            >
              THE UNTAMED ISLAND
            </text>
          </svg>
          <p className="mt-4 text-sm leading-relaxed text-[#cfd8ce] max-w-md">
            Survey a living prehistoric refuge across seven biomes. Track autonomous wildlife, document unseen ecological rhythms, and uncover abandoned research facilities.
          </p>
        </div>

        {/* Clean Primary & Secondary Menu Actions */}
        <div className="flex flex-col items-start gap-2.5 w-72">
          <button
            type="button"
            data-start="true"
            onClick={onStartExpedition}
            className="w-full px-6 py-3.5 text-left text-sm font-semibold tracking-wide text-[#0b120e] bg-[#d6b370] hover:bg-[#e3c382] active:bg-[#c5a15e] transition-colors rounded cursor-pointer flex items-center justify-between whitespace-nowrap"
          >
            <span>Start Expedition</span>
            <span className="font-mono-tabular text-xs opacity-75">Enter</span>
          </button>

          {hasSavedGame && (
            <button
              type="button"
              onClick={onContinueExpedition}
              className="w-full px-6 py-3 text-left text-sm font-medium tracking-wide text-[#e8ece7] bg-[#13201b]/90 hover:bg-[#1c2e27] border border-[#c9a563]/35 transition-colors rounded cursor-pointer whitespace-nowrap"
            >
              Continue Expedition
            </button>
          )}

          <div className="flex items-center gap-2.5 w-full pt-1">
            <button
              type="button"
              onClick={onOpenArchive}
              className="flex-1 px-4 py-2.5 text-sm font-medium text-[#d4ddd3] bg-[#0e1814]/85 hover:bg-[#182821] border border-[#dce6da]/15 transition-colors rounded cursor-pointer whitespace-nowrap"
            >
              Research Archive
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex-1 px-4 py-2.5 text-sm font-medium text-[#d4ddd3] bg-[#0e1814]/85 hover:bg-[#182821] border border-[#dce6da]/15 transition-colors rounded cursor-pointer whitespace-nowrap"
            >
              Settings
            </button>
          </div>
        </div>
      </div>

      {/* Flat Borderless Single-Line Control Hint in Bottom Safe Margin */}
      <div className="px-10 pb-6 text-xs text-[#b6c2b4]/80 hud-text-shadow flex flex-wrap items-center gap-x-3 gap-y-1">
        <span>Arrows Move</span>
        <span aria-hidden="true">·</span>
        <span>Mouse Look</span>
        <span aria-hidden="true">·</span>
        <span>Shift Sprint</span>
        <span aria-hidden="true">·</span>
        <span>C Crouch</span>
        <span aria-hidden="true">·</span>
        <span>E Interact</span>
        <span aria-hidden="true">·</span>
        <span>Q Scanner</span>
        <span aria-hidden="true">·</span>
        <span>P Photo</span>
        <span aria-hidden="true">·</span>
        <span>F Flashlight</span>
        <span aria-hidden="true">·</span>
        <span>Tab Tablet</span>
        <span aria-hidden="true">·</span>
        <span>M Map</span>
      </div>
    </div>
  );
};
