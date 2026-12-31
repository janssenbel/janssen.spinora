import { useState } from 'react';
import { Check, Copy, Download, Trash2 } from 'lucide-react';
import { WinnerRecord } from '../types/wheel';

interface ResultsPanelProps {
  history: WinnerRecord[];
  onClearHistory: () => void;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function ResultsPanel({ history, onClearHistory }: ResultsPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (history.length === 0) return;
    const text = history
      .slice()
      .reverse()
      .map((item) => `${item.drawNumber}. ${item.name} (${formatTime(item.timestamp)})`)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted context
    }
  };

  const handleExportCsv = () => {
    if (history.length === 0) return;
    const rows = [
      ['Draw', 'Winner', 'Time', 'Spin Seconds', 'Removed After Win'],
      ...history
        .slice()
        .reverse()
        .map((item) => [
          String(item.drawNumber),
          `"${item.name.replace(/"/g, '""')}"`,
          new Date(item.timestamp).toISOString(),
          String(item.spinDurationSeconds),
          item.removedAfterWin ? 'Yes' : 'No',
        ]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `spinora-winners-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full flex-col gap-5">
      <div className="flex items-baseline justify-between gap-4">
        <h2 className="font-display text-lg font-bold text-[#111827]">Winner Log</h2>
        <span className="font-mono text-xs tabular-nums text-[#6B7280]">
          {history.length} {history.length === 1 ? 'draw' : 'draws'}
        </span>
      </div>

      {history.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#374151] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onClearHistory}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3 py-1.5 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEF2F2] whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Clear
          </button>
        </div>
      )}

      {history.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#D1D5DB] px-6 py-12 text-center">
          <p className="text-sm font-semibold text-[#374151]">No winners drawn yet</p>
          <p className="mt-1 text-xs text-[#6B7280]">
            Spin the wheel to record winners in chronological order.
          </p>
        </div>
      ) : (
        <ol className="flex-1 divide-y divide-[#E5E7EB] overflow-y-auto border-t border-[#E5E7EB]">
          {history.map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-3 py-3">
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className="h-3 w-3 shrink-0 rounded-xs border border-black/10"
                  style={{ backgroundColor: item.sliceColor }}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#111827]">{item.name}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 font-mono text-[11px] tabular-nums text-[#6B7280]">
                    <span>Draw #{item.drawNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatTime(item.timestamp)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.spinDurationSeconds}s</span>
                  </p>
                </div>
              </div>
              <span className="text-xs text-[#6B7280] whitespace-nowrap shrink-0">
                {item.removedAfterWin ? 'Removed' : 'Kept'}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
