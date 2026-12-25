import { useEffect, useRef, useState } from 'react';
import { CameraViewfinder } from './components/CameraViewfinder';
import { CinematicOverlay } from './components/CinematicOverlay';
import { FieldTablet, TabletTab } from './components/FieldTablet';
import { GameHUD } from './components/GameHUD';
import { GameOverModal, PauseModal, SettingsModal } from './components/Modals';
import { TitleScreen } from './components/TitleScreen';
import { LostWorldEngine } from './game/GameEngine';
import { loadExpeditionFromStorage } from './game/survival';
import type { GameSettings, HudSnapshot } from './game/types';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<LostWorldEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [tabletOpen, setTabletOpen] = useState(false);
  const [tabletTab, setTabletTab] = useState<TabletTab>('species');
  const [archiveMode, setArchiveMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hasSavedGame, setHasSavedGame] = useState(() => loadExpeditionFromStorage() !== null);
  const [settings, setSettings] = useState<GameSettings>({
    graphicsQuality: 'high',
    mouseSensitivity: 1.0,
    fov: 68,
    masterVolume: 0.65,
    muted: false,
    timeScale: 1,
  });

  // Stable refs so engine callbacks never re-initialize the WebGL canvas
  const tabletOpenRef = useRef(tabletOpen);
  tabletOpenRef.current = tabletOpen;
  const phaseRef = useRef<HudSnapshot['phase']>('title');
  if (hud) phaseRef.current = hud.phase;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new LostWorldEngine(mount, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onToggleTablet: (tab) => {
        const nextOpen = !tabletOpenRef.current;
        if (nextOpen && tab) setTabletTab(tab);
        setArchiveMode(false);
        setTabletOpen(nextOpen);
        engine.setTabletOpen(nextOpen);
      },
      onToggleCameraMode: () => {
        // HUD snapshot reflects cameraModeOpen directly
      },
      onTogglePause: () => {
        const current = phaseRef.current;
        if (current === 'playing') {
          engine.setPaused(true);
        } else if (current === 'paused') {
          setSettingsOpen(false);
          engine.setPaused(false);
        }
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 to jump straight into gameplay clearing
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startNewExpedition(true);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleOpenTablet = (tab: TabletTab, readOnly = false) => {
    setTabletTab(tab);
    setArchiveMode(readOnly);
    setTabletOpen(true);
    engineRef.current?.setTabletOpen(true);
  };

  const handleCloseTablet = () => {
    setTabletOpen(false);
    setArchiveMode(false);
    engineRef.current?.setTabletOpen(false);
  };

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      engineRef.current?.updateSettings(next);
      return next;
    });
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#080d0b]">
      {/* Isolated WebGL Canvas Container — mounted once, never re-created on UI updates */}
      <div
        ref={canvasMountRef}
        data-testid="world-canvas"
        className="fixed inset-0 w-full h-full"
      />

      {/* TITLE SCREEN */}
      {hud && hud.phase === 'title' && !tabletOpen && !settingsOpen && (
        <TitleScreen
          hasSavedGame={hasSavedGame}
          onStartExpedition={() => engineRef.current?.startNewExpedition(false)}
          onContinueExpedition={() => {
            const ok = engineRef.current?.continueExpedition();
            if (!ok) setHasSavedGame(false);
          }}
          onOpenArchive={() => handleOpenTablet('species', true)}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      {/* OPENING CINEMATIC */}
      {hud && hud.phase === 'cinematic' && hud.cinematicBeat && (
        <CinematicOverlay
          beat={hud.cinematicBeat}
          onSkip={() => engineRef.current?.skipCinematic()}
        />
      )}

      {/* IN-GAME HUD */}
      {hud && hud.phase === 'playing' && !tabletOpen && !hud.cameraModeOpen && (
        <GameHUD
          hud={hud}
          muted={settings.muted}
          onToggleMute={() => handleUpdateSettings({ muted: !settings.muted })}
          onOpenPause={() => engineRef.current?.setPaused(true)}
          onOpenTablet={(tab) => handleOpenTablet(tab, false)}
          onToggleScanner={() => engineRef.current?.toggleScanner()}
          onToggleCameraMode={() => engineRef.current?.setCameraMode(true)}
          onToggleFlashlight={() => engineRef.current?.toggleFlashlight()}
          onToggleView={() => engineRef.current?.toggleCameraPerspective()}
          onInteract={() => engineRef.current?.triggerInteract()}
          onLockPointer={() => engineRef.current?.requestPointerLock()}
        />
      )}

      {/* WILDLIFE PHOTOGRAPHY CAMERA VIEWFINDER */}
      {hud && hud.phase === 'playing' && hud.cameraModeOpen && !tabletOpen && (
        <CameraViewfinder
          hud={hud}
          onChangeOptics={(zoom, focus) => engineRef.current?.setCameraZoomAndFocus(zoom, focus)}
          onCapture={() => engineRef.current!.captureWildlifePhoto()}
          onClose={() => engineRef.current?.setCameraMode(false)}
        />
      )}

      {/* SCIENTIFIC FIELD TABLET / RESEARCH ARCHIVE */}
      {hud && tabletOpen && (
        <FieldTablet
          hud={hud}
          activeTab={tabletTab}
          readOnlyArchive={archiveMode}
          onChangeTab={setTabletTab}
          onUseItem={(id) => engineRef.current?.useInventoryItem(id)}
          onCraftRecipe={(id) => engineRef.current?.craftRecipeById(id)}
          onSetWeather={(w) => engineRef.current?.setWeatherManual(w)}
          onSetTime={(h) => engineRef.current?.setTimeOfDayManual(h)}
          onClose={handleCloseTablet}
        />
      )}

      {/* PAUSE MODAL */}
      {hud && hud.phase === 'paused' && !settingsOpen && (
        <PauseModal
          hud={hud}
          onResume={() => engineRef.current?.setPaused(false)}
          onSave={() => {
            const ok = engineRef.current?.saveExpedition();
            if (ok) setHasSavedGame(true);
          }}
          onOpenSettings={() => setSettingsOpen(true)}
          onReturnTitle={() => {
            setHasSavedGame(loadExpeditionFromStorage() !== null);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <SettingsModal
          settings={settings}
          onChange={handleUpdateSettings}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {/* GAME OVER MODAL */}
      {hud && hud.phase === 'gameover' && (
        <GameOverModal
          hud={hud}
          onTryAgain={() => engineRef.current?.startNewExpedition(true)}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}
