import { ArrowDownAZ, CopyMinus, RotateCcw, Shuffle, Trash2 } from 'lucide-react';
import { CalledEntry } from '../types/wheel';
import { SAMPLE_LISTS } from '../utils/wheelPresets';

interface EntriesPanelProps {
  rawText: string;
  entriesCount: number;
  calledEntries: CalledEntry[];
  allowRepeatWinners: boolean;
  isSpinning: boolean;
  onChangeText: (next: string) => void;
  onShuffle: () => void;
  onSort: () => void;
  onDedupe: () => void;
  onClear: () => void;
  onLoadPreset: (names: string[]) => void;
  onToggleRepeat: (allow: boolean) => void;
  onRestoreOne: (id: string) => void;
  onRestoreAll: () => void;
}

export function EntriesPanel({
  rawText,
  entriesCount,
  calledEntries,
  allowRepeatWinners,
  isSpinning,
  onChangeText,
  onShuffle,
  onSort,
  onDedupe,
  onClear,
  onLoadPreset,
  onToggleRepeat,
  onRestoreOne,
  onRestoreAll,
}: EntriesPanelProps) {
  return (
    <div className="flex h-full flex-col gap-5">
      {/* Header metadata + Repeat mode quick switch */}
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="font-display text-lg font-bold text-[#111827]">Name List</h2>
          <div className="flex items-center gap-2 font-mono text-xs tabular-nums text-[#6B7280]">
            <span>{entriesCount} active</span>
            {calledEntries.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>{calledEntries.length} called</span>
              </>
            )}
          </div>
        </div>

        {/* Direct repeat-winner mode control right where hosts manage names */}
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3.5 py-2.5">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#111827]">Allow repeat winners</p>
            <p className="text-xs text-[#6B7280]">
              {allowRepeatWinners
                ? 'Winners stay on the wheel and can be called again.'
                : 'Winners are removed after being called.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={allowRepeatWinners}
            aria-label="Allow names to be called again"
            disabled={isSpinning}
            onClick={() => onToggleRepeat(!allowRepeatWinners)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 disabled:opacity-50 ${
              allowRepeatWinners ? 'bg-[#111827]' : 'bg-[#D1D5DB]'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform duration-150 ${
                allowRepeatWinners ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Action toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onShuffle}
          disabled={isSpinning || entriesCount < 2}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
          Shuffle
        </button>
        <button
          type="button"
          onClick={onSort}
          disabled={isSpinning || entriesCount < 2}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <ArrowDownAZ className="h-3.5 w-3.5" aria-hidden="true" />
          Sort A–Z
        </button>
        <button
          type="button"
          onClick={onDedupe}
          disabled={isSpinning || entriesCount < 2}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <CopyMinus className="h-3.5 w-3.5" aria-hidden="true" />
          Dedupe
        </button>
        <button
          type="button"
          onClick={onClear}
          disabled={isSpinning || rawText.trim().length === 0}
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-45 whitespace-nowrap shrink-0"
        >
          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          Clear
        </button>
      </div>

      {/* Bulk name editor */}
      <div className="flex min-h-[220px] flex-1 flex-col">
        <label htmlFor="wheel-entries-textarea" className="sr-only">
          Names on the wheel, one per line
        </label>
        <textarea
          id="wheel-entries-textarea"
          value={rawText}
          onChange={(e) => onChangeText(e.target.value)}
          disabled={isSpinning}
          spellCheck={false}
          placeholder={'Enter one name per line...\nMaya Lin\nDevon Brooks\nPriya Nair'}
          className="h-full min-h-[220px] w-full flex-1 resize-none rounded-lg border border-[#D1D5DB] bg-white p-3.5 text-sm leading-6 text-[#111827] placeholder:text-[#9CA3AF] focus:border-[#111827] focus:outline-none focus:ring-2 focus:ring-[#111827]/10 disabled:bg-[#F9FAFB] disabled:text-[#6B7280]"
        />
        <p className="mt-2 text-xs text-[#6B7280]">
          One entry per line. Empty lines are ignored automatically.
        </p>
      </div>

      {/* Quick sample lists */}
      <div className="border-t border-[#E5E7EB] pt-4">
        <p className="mb-2 text-xs font-semibold text-[#4B5563]">Load a sample list</p>
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_LISTS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              disabled={isSpinning}
              onClick={() => onLoadPreset(preset.names)}
              className="rounded-md bg-[#F3F4F6] px-2.5 py-1.5 text-xs font-medium text-[#374151] transition-colors hover:bg-[#E5E7EB] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {/* Called / removed entries pool (for No-Repeat mode) */}
      {calledEntries.length > 0 && (
        <div className="border-t border-[#E5E7EB] pt-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-[#374151]">
              Already called ({calledEntries.length})
            </h3>
            <button
              type="button"
              disabled={isSpinning}
              onClick={onRestoreAll}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8] focus-visible:outline-none focus-visible:underline disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore all
            </button>
          </div>
          <ul className="max-h-36 divide-y divide-[#F3F4F6] overflow-y-auto rounded-lg border border-[#E5E7EB] bg-[#F9FAFB]">
            {calledEntries.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 px-3 py-2 text-sm"
              >
                <span className="truncate text-[#6B7280] line-through">{item.name}</span>
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => onRestoreOne(item.id)}
                  className="text-xs font-medium text-[#374151] hover:text-[#111827] focus-visible:outline-none focus-visible:underline disabled:opacity-45 whitespace-nowrap shrink-0"
                >
                  Restore
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
