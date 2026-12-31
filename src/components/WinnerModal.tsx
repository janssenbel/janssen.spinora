import { useEffect } from 'react';
import { RotateCw, Trash2, Undo2, X } from 'lucide-react';
import { WinnerRecord } from '../types/wheel';

interface WinnerModalProps {
  winner: WinnerRecord | null;
  remainingEntriesCount: number;
  allowRepeatWinners: boolean;
  onClose: () => void;
  onSpinAgain: () => void;
  onRemoveWinner: () => void;
  onUndoRemoveWinner: () => void;
}

export function WinnerModal({
  winner,
  remainingEntriesCount,
  allowRepeatWinners,
  onClose,
  onSpinAgain,
  onRemoveWinner,
  onUndoRemoveWinner,
}: WinnerModalProps) {
  useEffect(() => {
    if (!winner) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [winner, onClose]);

  if (!winner) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="winner-modal-heading"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#111827]/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-xl border border-[#E5E7EB] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top color strip matching winning slice */}
        <div className="h-2 w-full" style={{ backgroundColor: winner.sliceColor }} />

        <div className="p-6">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-2 text-xs font-medium text-[#6B7280]">
              <span
                className="h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: winner.sliceColor }}
                aria-hidden="true"
              />
              <span>Selected Winner</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">Draw #{winner.drawNumber}</span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close winner announcement"
              className="-mr-1 -mt-1 rounded-md p-1.5 text-[#6B7280] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <h2
            id="winner-modal-heading"
            className="mt-4 break-words font-display text-3xl font-bold tracking-tight text-[#111827] [text-wrap:balance] sm:text-4xl"
          >
            {winner.name}
          </h2>

          <p className="mt-3 text-sm text-[#4B5563]">
            {winner.removedAfterWin
              ? `Removed from the active wheel so they won't be called again. ${remainingEntriesCount} ${
                  remainingEntriesCount === 1 ? 'name' : 'names'
                } remaining.`
              : `Remains on the wheel for future spins. ${remainingEntriesCount} active ${
                  remainingEntriesCount === 1 ? 'name' : 'names'
                } on the wheel.`}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#E5E7EB] pt-5">
            {remainingEntriesCount > 0 && (
              <button
                type="button"
                onClick={onSpinAgain}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1F2937] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2 whitespace-nowrap shrink-0"
              >
                <RotateCw className="h-4 w-4" aria-hidden="true" />
                Spin Again
              </button>
            )}

            {winner.removedAfterWin ? (
              <button
                type="button"
                onClick={onUndoRemoveWinner}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-4 py-2.5 text-sm font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap shrink-0"
              >
                <Undo2 className="h-4 w-4" aria-hidden="true" />
                Keep on Wheel
              </button>
            ) : allowRepeatWinners && remainingEntriesCount > 0 ? (
              <button
                type="button"
                onClick={onRemoveWinner}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#D1D5DB] bg-white px-4 py-2.5 text-sm font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] whitespace-nowrap shrink-0"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remove Winner
              </button>
            ) : null}

            <button
              type="button"
              onClick={onClose}
              className="ml-auto rounded-lg px-3.5 py-2.5 text-sm font-semibold text-[#4B5563] transition-colors hover:bg-[#F3F4F6] hover:text-[#111827] whitespace-nowrap shrink-0"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
