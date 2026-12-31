import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, Minimize2, Volume2, VolumeX } from 'lucide-react';
import {
  CalledEntry,
  SidebarTab,
  SoundSettings,
  WheelSettings,
  WinnerRecord,
} from './types/wheel';
import {
  DEFAULT_ENTRIES,
  DEFAULT_SOUND_SETTINGS,
  DEFAULT_WHEEL_SETTINGS,
  WHEEL_THEMES,
} from './utils/wheelPresets';
import { soundEngine } from './utils/soundEngine';
import { WheelCanvas, WheelCanvasHandle } from './components/WheelCanvas';
import { ConfettiOverlay } from './components/ConfettiOverlay';
import { EntriesPanel } from './components/EntriesPanel';
import { SettingsPanel } from './components/SettingsPanel';
import { SoundPanel } from './components/SoundPanel';
import { ResultsPanel } from './components/ResultsPanel';
import { WinnerModal } from './components/WinnerModal';

const STORAGE_KEYS = {
  rawText: 'spinora_v1_entries',
  called: 'spinora_v1_called',
  wheelSettings: 'spinora_v1_wheel_settings',
  soundSettings: 'spinora_v1_sound_settings',
  history: 'spinora_v1_history',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function parseEntries(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const NAV_TABS: { id: SidebarTab; label: string }[] = [
  { id: 'entries', label: 'Entries' },
  { id: 'settings', label: 'Settings' },
  { id: 'sound', label: 'Sound Effects' },
  { id: 'results', label: 'Results' },
];

export default function App() {
  const wheelRef = useRef<WheelCanvasHandle | null>(null);

  const [rawText, setRawText] = useState<string>(() =>
    readStorage<string>(STORAGE_KEYS.rawText, DEFAULT_ENTRIES.join('\n'))
  );
  const [calledEntries, setCalledEntries] = useState<CalledEntry[]>(() =>
    readStorage<CalledEntry[]>(STORAGE_KEYS.called, [])
  );
  const [wheelSettings, setWheelSettings] = useState<WheelSettings>(() => ({
    ...DEFAULT_WHEEL_SETTINGS,
    ...readStorage<Partial<WheelSettings>>(STORAGE_KEYS.wheelSettings, {}),
  }));
  const [soundSettings, setSoundSettings] = useState<SoundSettings>(() => ({
    ...DEFAULT_SOUND_SETTINGS,
    ...readStorage<Partial<SoundSettings>>(STORAGE_KEYS.soundSettings, {}),
  }));
  const [winnerHistory, setWinnerHistory] = useState<WinnerRecord[]>(() =>
    readStorage<WinnerRecord[]>(STORAGE_KEYS.history, [])
  );

  const [activeTab, setActiveTab] = useState<SidebarTab>('entries');
  const [isSpinning, setIsSpinning] = useState(false);
  const [presentMode, setPresentMode] = useState(false);
  const [activeWinner, setActiveWinner] = useState<WinnerRecord | null>(null);
  const [activeWinnerCalledId, setActiveWinnerCalledId] = useState<string | null>(null);
  const [confettiKey, setConfettiKey] = useState(0);

  const entries = useMemo(() => parseEntries(rawText), [rawText]);
  const theme = WHEEL_THEMES[wheelSettings.themeId] ?? WHEEL_THEMES.studio;
  const isSlotMachine = theme.id === 'slot-machine';

  // Hydrate persisted custom audio files from IndexedDB on load
  useEffect(() => {
    let active = true;
    soundEngine.hydrateCustomAudio().then(({ tick, winner }) => {
      if (!active) return;
      setSoundSettings((prev) => ({
        ...prev,
        customTickFile: tick,
        customWinnerFile: winner,
        tickPreset:
          prev.tickPreset === 'custom-file' && !tick ? 'wood-peg' : prev.tickPreset,
        winnerPreset:
          prev.winnerPreset === 'custom-file' && !winner ? 'fanfare' : prev.winnerPreset,
      }));
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist workspace state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.rawText, JSON.stringify(rawText));
    } catch {
      // ignore quota errors
    }
  }, [rawText]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.called, JSON.stringify(calledEntries));
    } catch {
      // ignore
    }
  }, [calledEntries]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.wheelSettings, JSON.stringify(wheelSettings));
    } catch {
      // ignore
    }
  }, [wheelSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.soundSettings, JSON.stringify(soundSettings));
    } catch {
      // ignore
    }
  }, [soundSettings]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(winnerHistory));
    } catch {
      // ignore
    }
  }, [winnerHistory]);

  const enterPresentMode = useCallback(() => {
    setPresentMode(true);
    if (typeof document !== 'undefined' && !document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    }
  }, []);

  const exitPresentMode = useCallback(() => {
    setPresentMode(false);
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  // Sync Present mode if user exits browser fullscreen via system shortcut
  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) {
        setPresentMode(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Global keyboard shortcuts (Space to spin, Escape to exit present mode)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'TEXTAREA' ||
          target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape' && !activeWinner && presentMode) {
        exitPresentMode();
        return;
      }

      if (e.code === 'Space' && !isEditing && !activeWinner && !isSpinning) {
        if (target?.tagName === 'BUTTON') return;
        e.preventDefault();
        wheelRef.current?.spin();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeWinner, exitPresentMode, isSpinning, presentMode]);

  const handleUpdateWheelSettings = useCallback((patch: Partial<WheelSettings>) => {
    setWheelSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleUpdateSoundSettings = useCallback((patch: Partial<SoundSettings>) => {
    setSoundSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const removeEntryAtIndex = useCallback((targetIdx: number, fallbackName: string) => {
    setRawText((prev) => {
      const list = parseEntries(prev);
      if (targetIdx >= 0 && targetIdx < list.length && list[targetIdx] === fallbackName) {
        const next = [...list.slice(0, targetIdx), ...list.slice(targetIdx + 1)];
        return next.join('\n');
      }
      const firstMatch = list.indexOf(fallbackName);
      if (firstMatch !== -1) {
        const next = [...list.slice(0, firstMatch), ...list.slice(firstMatch + 1)];
        return next.join('\n');
      }
      return prev;
    });
  }, []);

  const handleSpinStart = useCallback(() => {
    setActiveWinner(null);
    setActiveWinnerCalledId(null);
    setIsSpinning(true);
  }, []);

  const handleSpinEnd = useCallback(
    (winnerName: string, sliceColor: string, index: number) => {
      setIsSpinning(false);
      const removed = !wheelSettings.allowRepeatWinners;
      const drawNumber = winnerHistory.length + 1;

      const record: WinnerRecord = {
        id: makeId(),
        name: winnerName,
        drawNumber,
        timestamp: Date.now(),
        sliceColor,
        spinDurationSeconds: wheelSettings.spinDurationSeconds,
        removedAfterWin: removed,
      };

      if (removed) {
        const calledId = makeId();
        removeEntryAtIndex(index, winnerName);
        setCalledEntries((prev) => [
          { id: calledId, name: winnerName, calledAt: Date.now() },
          ...prev,
        ]);
        setActiveWinnerCalledId(calledId);
      } else {
        setActiveWinnerCalledId(null);
      }

      setWinnerHistory((prev) => [record, ...prev]);
      setActiveWinner(record);
      if (wheelSettings.showConfetti) {
        setConfettiKey((k) => k + 1);
      }
    },
    [
      removeEntryAtIndex,
      wheelSettings.allowRepeatWinners,
      wheelSettings.showConfetti,
      wheelSettings.spinDurationSeconds,
      winnerHistory.length,
    ]
  );

  const handleRemoveActiveWinner = useCallback(() => {
    if (!activeWinner || activeWinner.removedAfterWin) return;
    const calledId = makeId();
    removeEntryAtIndex(-1, activeWinner.name);
    setCalledEntries((prev) => [
      { id: calledId, name: activeWinner.name, calledAt: Date.now() },
      ...prev,
    ]);
    setActiveWinnerCalledId(calledId);

    const updated: WinnerRecord = { ...activeWinner, removedAfterWin: true };
    setActiveWinner(updated);
    setWinnerHistory((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }, [activeWinner, removeEntryAtIndex]);

  const handleUndoRemoveActiveWinner = useCallback(() => {
    if (!activeWinner || !activeWinner.removedAfterWin) return;
    setRawText((prev) => {
      const trimmed = prev.trim();
      return trimmed ? `${trimmed}\n${activeWinner.name}` : activeWinner.name;
    });
    if (activeWinnerCalledId) {
      setCalledEntries((prev) => prev.filter((item) => item.id !== activeWinnerCalledId));
      setActiveWinnerCalledId(null);
    }

    const updated: WinnerRecord = { ...activeWinner, removedAfterWin: false };
    setActiveWinner(updated);
    setWinnerHistory((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }, [activeWinner, activeWinnerCalledId]);

  const handleSpinAgain = useCallback(() => {
    setActiveWinner(null);
    setActiveWinnerCalledId(null);
    window.requestAnimationFrame(() => {
      wheelRef.current?.spin();
    });
  }, []);

  // Entry list operations
  const handleShuffle = () => {
    const list = [...entries];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    setRawText(list.join('\n'));
  };

  const handleSort = () => {
    const sorted = [...entries].sort((a, b) =>
      a.localeCompare(b, undefined, { sensitivity: 'base' })
    );
    setRawText(sorted.join('\n'));
  };

  const handleDedupe = () => {
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const name of entries) {
      const key = name.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(name);
      }
    }
    setRawText(unique.join('\n'));
  };

  const handleClear = () => {
    setRawText('');
    setCalledEntries([]);
  };

  const handleLoadPreset = (names: string[]) => {
    setRawText(names.join('\n'));
    setCalledEntries([]);
  };

  const handleRestoreOne = (id: string) => {
    const target = calledEntries.find((c) => c.id === id);
    if (!target) return;
    setCalledEntries((prev) => prev.filter((c) => c.id !== id));
    setRawText((prev) => {
      const trimmed = prev.trim();
      return trimmed ? `${trimmed}\n${target.name}` : target.name;
    });
  };

  const handleRestoreAll = () => {
    if (calledEntries.length === 0) return;
    const restoredNames = calledEntries
      .slice()
      .reverse()
      .map((c) => c.name);
    setRawText((prev) => {
      const existing = parseEntries(prev);
      return [...existing, ...restoredNames].join('\n');
    });
    setCalledEntries([]);
  };

  const handleSelectNavTab = (tab: SidebarTab) => {
    setActiveTab(tab);
    if (presentMode) {
      exitPresentMode();
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F6F8] text-[#111827]">
      <ConfettiOverlay
        triggerKey={confettiKey}
        colors={theme.slices}
        enabled={wheelSettings.showConfetti}
      />

      {/* Strict 3-zone Top Bar Contract — hidden completely in Present mode */}
      {!presentMode && (
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-8 border-b border-[#E5E7EB] bg-white px-5 sm:px-8">
          {/* Zone 1: Single-element Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              exitPresentMode();
              setActiveTab('entries');
            }}
            className="font-display text-xl font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0"
          >
            Spinora
          </a>

          {/* Zone 2: 4 clean single-line text nav links */}
          <nav
            aria-label="Workspace panels"
            className="hidden items-center gap-7 md:flex"
          >
            {NAV_TABS.map((tab) => {
              const isCurrent = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectNavTab(tab.id)}
                  className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:text-[#111827] ${
                    isCurrent
                      ? 'text-[#111827] after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-[#111827]'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <button
            type="button"
            onClick={enterPresentMode}
            className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Present
          </button>
        </header>
      )}

      {/* Main Workspace Split (or Full-Screen Presentation Stage) */}
      <main
        className={
          presentMode
            ? 'fixed inset-0 z-30 flex h-screen w-screen flex-col overflow-hidden'
            : 'mx-auto flex w-full max-w-[1440px] flex-1 flex-col lg:flex-row'
        }
      >
        {/* Dominant Wheel Stage */}
        <section
          aria-label="Spinner wheel stage"
          className={`relative flex flex-1 flex-col items-center transition-colors duration-200 ${
            presentMode
              ? 'h-full w-full justify-center overflow-hidden px-4 py-5 sm:px-8 sm:py-6'
              : 'justify-between px-4 py-6 sm:px-8 lg:min-h-[calc(100vh-3.5rem)] lg:py-8'
          } ${
            isSlotMachine
              ? 'bg-[radial-gradient(circle_at_50%_45%,#34141C_0%,#190B10_74%)] text-[#FEF9C3]'
              : presentMode
              ? 'bg-[#F5F6F8] text-[#111827]'
              : ''
          }`}
        >
          {/* Floating Exit Present control in full-screen mode */}
          {presentMode && (
            <button
              type="button"
              onClick={exitPresentMode}
              className={`absolute right-4 top-4 z-30 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] whitespace-nowrap shrink-0 sm:right-6 sm:top-5 ${
                isSlotMachine
                  ? 'border-[#F59E0B]/35 bg-[#2A1218]/85 text-[#FEF9C3] hover:bg-[#3B1821]'
                  : 'border-[#D1D5DB] bg-white/90 text-[#111827] hover:bg-white'
              }`}
            >
              <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              Exit Present
            </button>
          )}

          {presentMode && wheelSettings.eventName.trim().length > 0 && (
            <h1
              className={`mb-2 shrink-0 max-w-4xl px-16 text-center font-display text-3xl font-bold tracking-tight [text-wrap:balance] sm:mb-3 sm:text-4xl lg:text-5xl ${
                isSlotMachine ? 'text-[#FEF9C3]' : 'text-[#111827]'
              }`}
            >
              {wheelSettings.eventName.trim()}
            </h1>
          )}

          <div
            className={`flex w-full min-h-0 flex-1 items-center justify-center ${
              presentMode ? 'h-full' : ''
            }`}
          >
            <WheelCanvas
              ref={wheelRef}
              entries={entries}
              maxVisibleNames={wheelSettings.maxVisibleNames}
              suspenseRollback={wheelSettings.suspenseRollback}
              presentMode={presentMode}
              pauseIdle={activeWinner !== null}
              theme={theme}
              spinDurationSeconds={wheelSettings.spinDurationSeconds}
              idleSpin={wheelSettings.idleSpin}
              soundSettings={soundSettings}
              isSpinning={isSpinning}
              onSpinStart={handleSpinStart}
              onSpinEnd={handleSpinEnd}
              onRestoreAll={handleRestoreAll}
              calledCount={calledEntries.length}
            />
          </div>

          {/* Quiet unboxed metadata & quick audio mute strip below wheel — hidden in Present mode */}
          {!presentMode && (
            <div
              className={`mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs ${
                isSlotMachine ? 'text-[#FDE68A]/85' : 'text-[#4B5563]'
              }`}
            >
            <button
              type="button"
              onClick={() => handleSelectNavTab('entries')}
              className={`font-mono tabular-nums hover:underline whitespace-nowrap shrink-0 ${
                isSlotMachine ? 'hover:text-[#FEF9C3]' : 'hover:text-[#111827]'
              }`}
            >
              {wheelSettings.maxVisibleNames !== null &&
              entries.length > wheelSettings.maxVisibleNames
                ? `${wheelSettings.maxVisibleNames} of ${entries.length} shown`
                : `${entries.length} ${entries.length === 1 ? 'name' : 'names'}`}
            </button>
            <span aria-hidden="true" className={isSlotMachine ? 'text-[#F59E0B]/50' : 'text-[#9CA3AF]'}>
              ·
            </span>
            <button
              type="button"
              onClick={() => handleSelectNavTab('settings')}
              className={`hover:underline whitespace-nowrap shrink-0 ${
                isSlotMachine ? 'hover:text-[#FEF9C3]' : 'hover:text-[#111827]'
              }`}
            >
              {wheelSettings.allowRepeatWinners ? 'Repeats allowed' : 'No repeats'}
            </button>
            <span aria-hidden="true" className={isSlotMachine ? 'text-[#F59E0B]/50' : 'text-[#9CA3AF]'}>
              ·
            </span>
            <button
              type="button"
              onClick={() => handleSelectNavTab('settings')}
              className={`font-mono tabular-nums hover:underline whitespace-nowrap shrink-0 ${
                isSlotMachine ? 'hover:text-[#FEF9C3]' : 'hover:text-[#111827]'
              }`}
            >
              {wheelSettings.spinDurationSeconds}s spin
            </button>
            <span aria-hidden="true" className={isSlotMachine ? 'text-[#F59E0B]/50' : 'text-[#9CA3AF]'}>
              ·
            </span>
            <button
              type="button"
              onClick={() => handleSelectNavTab('settings')}
              className={`hover:underline whitespace-nowrap shrink-0 ${
                isSlotMachine ? 'hover:text-[#FEF9C3]' : 'hover:text-[#111827]'
              }`}
            >
              {theme.name}
            </button>
            <span aria-hidden="true" className={isSlotMachine ? 'text-[#F59E0B]/50' : 'text-[#9CA3AF]'}>
              ·
            </span>
            <button
              type="button"
              onClick={() =>
                handleUpdateSoundSettings({ muted: !soundSettings.muted })
              }
              aria-label={soundSettings.muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                isSlotMachine ? 'hover:text-[#FEF9C3]' : 'hover:text-[#111827]'
              }`}
            >
              {soundSettings.muted ? (
                <>
                  <VolumeX
                    className={`h-3.5 w-3.5 ${isSlotMachine ? 'text-[#FCA5A5]' : 'text-[#DC2626]'}`}
                    aria-hidden="true"
                  />
                  <span>Sound muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sound on</span>
                </>
              )}
            </button>
            </div>
          )}
        </section>

        {/* Control Sidebar (hidden in Present mode) */}
        {!presentMode && (
          <aside
            aria-label="Wheel configuration panel"
            className="flex w-full flex-col border-t border-[#E5E7EB] bg-white lg:w-[400px] lg:shrink-0 lg:border-l lg:border-t-0 xl:w-[430px]"
          >
            {/* Mobile / Tablet panel tab bar (desktop uses Top Bar) */}
            <div className="grid grid-cols-4 gap-1 border-b border-[#E5E7EB] bg-[#F9FAFB] p-2 md:hidden">
              {NAV_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-md px-2 py-2 text-xs font-semibold transition-colors whitespace-nowrap truncate ${
                      active
                        ? 'bg-white text-[#111827] shadow-xs'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6">
              {activeTab === 'entries' && (
                <EntriesPanel
                  rawText={rawText}
                  entriesCount={entries.length}
                  calledEntries={calledEntries}
                  allowRepeatWinners={wheelSettings.allowRepeatWinners}
                  isSpinning={isSpinning}
                  onChangeText={setRawText}
                  onShuffle={handleShuffle}
                  onSort={handleSort}
                  onDedupe={handleDedupe}
                  onClear={handleClear}
                  onLoadPreset={handleLoadPreset}
                  onToggleRepeat={(allow) =>
                    handleUpdateWheelSettings({ allowRepeatWinners: allow })
                  }
                  onRestoreOne={handleRestoreOne}
                  onRestoreAll={handleRestoreAll}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsPanel
                  settings={wheelSettings}
                  entriesCount={entries.length}
                  isSpinning={isSpinning}
                  onUpdate={handleUpdateWheelSettings}
                  isUsingSlotSounds={
                    soundSettings.tickPreset === 'slot-reel' &&
                    soundSettings.winnerPreset === 'jackpot-coins'
                  }
                  onApplySlotSounds={() => {
                    soundEngine.unlock();
                    const next: SoundSettings = {
                      ...soundSettings,
                      muted: false,
                      tickPreset: 'slot-reel',
                      winnerPreset: 'jackpot-coins',
                    };
                    setSoundSettings(next);
                    soundEngine.playTick(next, 0.7);
                  }}
                />
              )}

              {activeTab === 'sound' && (
                <SoundPanel
                  settings={soundSettings}
                  onUpdate={handleUpdateSoundSettings}
                />
              )}

              {activeTab === 'results' && (
                <ResultsPanel
                  history={winnerHistory}
                  onClearHistory={() => setWinnerHistory([])}
                />
              )}
            </div>
          </aside>
        )}
      </main>

      <WinnerModal
        winner={activeWinner}
        remainingEntriesCount={entries.length}
        allowRepeatWinners={wheelSettings.allowRepeatWinners}
        onClose={() => setActiveWinner(null)}
        onSpinAgain={handleSpinAgain}
        onRemoveWinner={handleRemoveActiveWinner}
        onUndoRemoveWinner={handleUndoRemoveActiveWinner}
      />
    </div>
  );
}
