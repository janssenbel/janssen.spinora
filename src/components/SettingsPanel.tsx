import { WheelSettings, WheelThemeId } from '../types/wheel';
import { WHEEL_THEME_LIST } from '../utils/wheelPresets';

interface SettingsPanelProps {
  settings: WheelSettings;
  entriesCount: number;
  isSpinning: boolean;
  onUpdate: (patch: Partial<WheelSettings>) => void;
  onApplySlotSounds?: () => void;
  isUsingSlotSounds?: boolean;
}

const DURATION_PRESETS = [3, 5, 8, 12, 20, 30];
const VISIBLE_COUNT_PRESETS = [8, 16, 30, 50, 100, 200, 400];

export function SettingsPanel({
  settings,
  entriesCount,
  isSpinning,
  onUpdate,
  onApplySlotSounds,
  isUsingSlotSounds,
}: SettingsPanelProps) {
  const handleDurationInput = (raw: string) => {
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    onUpdate({ spinDurationSeconds: Math.max(1, Math.min(60, parsed)) });
  };

  const handleMaxVisibleInput = (raw: string) => {
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) return;
    onUpdate({ maxVisibleNames: Math.max(2, Math.min(400, parsed)) });
  };

  const isLimited = settings.maxVisibleNames !== null;
  const activeLimit = settings.maxVisibleNames ?? 12;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-lg font-bold text-[#111827]">Wheel Settings</h2>
        <p className="mt-1 text-xs text-[#6B7280]">
          Configure event title, repeat rules, spin animation, visible slices, and wheel styling.
        </p>
      </div>

      {/* Event Name (shown above wheel in Present mode) */}
      <section className="flex flex-col gap-2 border-t border-[#E5E7EB] pt-5">
        <label htmlFor="event-name-input" className="text-sm font-semibold text-[#111827]">
          Event Name
        </label>
        <input
          id="event-name-input"
          type="text"
          maxLength={80}
          placeholder="e.g. Q4 Team Raffle"
          value={settings.eventName}
          onChange={(e) => onUpdate({ eventName: e.target.value })}
          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#111827] focus:outline-none focus:ring-2 focus:ring-[#111827]/10"
        />
        <p className="text-xs text-[#6B7280]">
          Displayed above the wheel when in Present mode.
        </p>
      </section>

      {/* Repeat Winner Behavior */}
      <section className="flex flex-col gap-2.5 border-t border-[#E5E7EB] pt-5">
        <label className="text-sm font-semibold text-[#111827]">Winner Repeat Rule</label>
        <div
          role="radiogroup"
          aria-label="Winner repeat rule"
          className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#F3F4F6] p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={!settings.allowRepeatWinners}
            disabled={isSpinning}
            onClick={() => onUpdate({ allowRepeatWinners: false })}
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              !settings.allowRepeatWinners
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Remove After Win
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={settings.allowRepeatWinners}
            disabled={isSpinning}
            onClick={() => onUpdate({ allowRepeatWinners: true })}
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              settings.allowRepeatWinners
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Can Call Again
          </button>
        </div>
        <p className="text-xs leading-5 text-[#6B7280]">
          {settings.allowRepeatWinners
            ? 'Every spin draws from the full active list. The same person can win more than once.'
            : 'Once a name wins, it moves to the Called list automatically so every participant is picked at most once.'}
        </p>
      </section>

      {/* Animation Spin Time in Seconds */}
      <section className="flex flex-col gap-3 border-t border-[#E5E7EB] pt-5">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor="spin-duration-range" className="text-sm font-semibold text-[#111827]">
            Spin Animation Time
          </label>
          <div className="flex items-center gap-1.5">
            <input
              type="number"
              min={1}
              max={60}
              step={1}
              aria-label="Spin animation time in seconds"
              disabled={isSpinning}
              value={settings.spinDurationSeconds}
              onChange={(e) => handleDurationInput(e.target.value)}
              className="w-16 rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-right font-mono text-sm font-semibold tabular-nums text-[#111827] focus:border-[#111827] focus:outline-none disabled:opacity-50"
            />
            <span className="font-mono text-xs text-[#6B7280]">sec</span>
          </div>
        </div>

        <input
          id="spin-duration-range"
          type="range"
          min={1}
          max={60}
          step={1}
          disabled={isSpinning}
          value={settings.spinDurationSeconds}
          onChange={(e) => onUpdate({ spinDurationSeconds: Number(e.target.value) })}
          className="studio-slider w-full"
        />

        <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[#9CA3AF]">
          <span>1s quick</span>
          <span>30s dramatic</span>
          <span>60s max</span>
        </div>

        {/* Quick duration presets */}
        <div className="flex flex-wrap gap-1.5 pt-1">
          {DURATION_PRESETS.map((sec) => {
            const active = settings.spinDurationSeconds === sec;
            return (
              <button
                key={sec}
                type="button"
                disabled={isSpinning}
                onClick={() => onUpdate({ spinDurationSeconds: sec })}
                className={`rounded-md px-2.5 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#111827] text-white'
                    : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB]'
                }`}
              >
                {sec}s
              </button>
            );
          })}
        </div>
      </section>

      {/* Max Visible Names on Wheel */}
      <section className="flex flex-col gap-3 border-t border-[#E5E7EB] pt-5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-semibold text-[#111827]">Names Shown on Wheel</span>
          <span className="font-mono text-xs tabular-nums text-[#6B7280]">
            {isLimited
              ? `${Math.min(entriesCount, activeLimit)} / ${entriesCount}`
              : `All (${entriesCount})`}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label="Number of names shown on the wheel"
          className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#F3F4F6] p-1"
        >
          <button
            type="button"
            role="radio"
            aria-checked={!isLimited}
            disabled={isSpinning}
            onClick={() => onUpdate({ maxVisibleNames: null })}
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              !isLimited
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Show All
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={isLimited}
            disabled={isSpinning}
            onClick={() =>
              onUpdate({
                maxVisibleNames:
                  settings.maxVisibleNames ??
                  Math.max(2, Math.min(400, entriesCount > 2 ? entriesCount : 12)),
              })
            }
            className={`rounded-md px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap ${
              isLimited
                ? 'bg-white text-[#111827] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Set Limit
          </button>
        </div>

        {isLimited ? (
          <div className="flex flex-col gap-2.5 pt-0.5">
            <div className="flex items-center justify-between gap-3">
              <label htmlFor="max-visible-range" className="text-xs font-medium text-[#4B5563]">
                Max visible slices (up to 400)
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min={2}
                  max={400}
                  step={1}
                  aria-label="Maximum names shown on the wheel"
                  disabled={isSpinning}
                  value={activeLimit}
                  onChange={(e) => handleMaxVisibleInput(e.target.value)}
                  className="w-16 rounded-md border border-[#D1D5DB] bg-white px-2 py-1 text-right font-mono text-sm font-semibold tabular-nums text-[#111827] focus:border-[#111827] focus:outline-none disabled:opacity-50"
                />
                <span className="font-mono text-xs text-[#6B7280]">names</span>
              </div>
            </div>

            <input
              id="max-visible-range"
              type="range"
              min={2}
              max={400}
              step={1}
              disabled={isSpinning}
              value={activeLimit}
              onChange={(e) => onUpdate({ maxVisibleNames: Number(e.target.value) })}
              className="studio-slider w-full"
            />

            <div className="flex items-center justify-between font-mono text-[11px] tabular-nums text-[#9CA3AF]">
              <span>2 min</span>
              <span>200</span>
              <span>400 max</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {VISIBLE_COUNT_PRESETS.map((count) => {
                const active = activeLimit === count;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={isSpinning}
                    onClick={() => onUpdate({ maxVisibleNames: count })}
                    className={`rounded-md px-2.5 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#111827] text-white'
                        : 'bg-[#F3F4F6] text-[#374151] hover:bg-[#E5E7EB]'
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>

            <p className="text-xs leading-5 text-[#6B7280]">
              {entriesCount > activeLimit
                ? `Displays ${activeLimit} slices at a time and rotates to fresh names from all ${entriesCount} entries every turn with equal odds.`
                : `Your list currently has ${entriesCount} ${
                    entriesCount === 1 ? 'name' : 'names'
                  }, so all of them are displayed.`}
            </p>
          </div>
        ) : (
          <p className="text-xs leading-5 text-[#6B7280]">
            Every active name in your list appears as its own slice on the wheel.
          </p>
        )}
      </section>

      {/* Wheel Color Palette */}
      <section className="flex flex-col gap-3 border-t border-[#E5E7EB] pt-5">
        <span className="text-sm font-semibold text-[#111827]">Wheel Theme</span>
        <div className="grid grid-cols-1 gap-2">
          {WHEEL_THEME_LIST.map((theme) => {
            const active = settings.themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => onUpdate({ themeId: theme.id as WheelThemeId })}
                className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
                  active
                    ? 'border-[#111827] bg-[#F9FAFB]'
                    : 'border-[#E5E7EB] bg-white hover:border-[#D1D5DB]'
                }`}
              >
                <span className="text-sm font-medium text-[#111827]">{theme.name}</span>
                <span className="flex items-center gap-1" aria-hidden="true">
                  {theme.slices.slice(0, 6).map((color, idx) => (
                    <span
                      key={`${theme.id}-${idx}`}
                      className="h-4 w-4 rounded-sm border border-black/10"
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>

        {settings.themeId === 'slot-machine' && onApplySlotSounds && !isUsingSlotSounds && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2">
            <span className="text-xs text-[#92400E]">
              Pair with Slot Machine reel & jackpot sounds?
            </span>
            <button
              type="button"
              onClick={onApplySlotSounds}
              className="rounded-md bg-[#92400E] px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-[#78350F] whitespace-nowrap shrink-0"
            >
              Apply Sounds
            </button>
          </div>
        )}
      </section>

      {/* Visual & animation toggles */}
      <section className="flex flex-col gap-3 border-t border-[#E5E7EB] pt-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[#111827]">Suspense back-and-forth</p>
            <p className="text-xs text-[#6B7280]">
              Overshoot and rock back and forth gently before settling on the winner.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.suspenseRollback}
            disabled={isSpinning}
            onClick={() => onUpdate({ suspenseRollback: !settings.suspenseRollback })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:opacity-50 ${
              settings.suspenseRollback ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                settings.suspenseRollback ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[#111827]">Confetti celebration</p>
            <p className="text-xs text-[#6B7280]">Burst confetti when a winner is chosen.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.showConfetti}
            onClick={() => onUpdate({ showConfetti: !settings.showConfetti })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
              settings.showConfetti ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                settings.showConfetti ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-[#111827]">Idle wheel drift</p>
            <p className="text-xs text-[#6B7280]">Slowly rotate the wheel whenever it is idle.</p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.idleSpin}
            onClick={() => onUpdate({ idleSpin: !settings.idleSpin })}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 ${
              settings.idleSpin ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                settings.idleSpin ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </section>
    </div>
  );
}
