import { useRef, useState } from 'react';
import { Mic, Play, Square, Trash2, Upload, Volume2, VolumeX } from 'lucide-react';
import {
  CustomSynthConfig,
  SoundSettings,
  SynthWaveform,
  TickSoundPreset,
  WinnerSoundPreset,
} from '../types/wheel';
import { soundEngine } from '../utils/soundEngine';

interface SoundPanelProps {
  settings: SoundSettings;
  onUpdate: (patch: Partial<SoundSettings>) => void;
}

const TICK_OPTIONS: { value: TickSoundPreset; label: string }[] = [
  { value: 'wood-peg', label: 'Classic Wooden Peg' },
  { value: 'clapper', label: 'Game Show Clapper' },
  { value: 'slot-reel', label: 'Slot Machine Reel' },
  { value: 'ratchet', label: 'Mechanical Ratchet' },
  { value: 'kalimba', label: 'Soft Kalimba Pluck' },
  { value: 'arcade', label: 'Retro Arcade Blip' },
  { value: 'custom-synth', label: 'Custom Synth Tone' },
  { value: 'custom-file', label: 'Custom Audio File / Recording' },
  { value: 'silent', label: 'Silent (Off)' },
];

const WINNER_OPTIONS: { value: WinnerSoundPreset; label: string }[] = [
  { value: 'fanfare', label: 'Studio Brass Fanfare' },
  { value: 'jackpot-coins', label: 'Slot Machine Jackpot' },
  { value: 'chimes', label: 'Celebration Chimes' },
  { value: 'applause', label: 'Crowd Applause & Cheer' },
  { value: 'arcade-win', label: 'Arcade Victory' },
  { value: 'piano-chord', label: 'Warm Piano Chord' },
  { value: 'custom-synth', label: 'Custom Synth Chord' },
  { value: 'custom-file', label: 'Custom Audio File / Recording' },
  { value: 'silent', label: 'Silent (Off)' },
];

const WAVEFORMS: { value: SynthWaveform; label: string }[] = [
  { value: 'sine', label: 'Sine' },
  { value: 'triangle', label: 'Triangle' },
  { value: 'square', label: 'Square' },
  { value: 'sawtooth', label: 'Sawtooth' },
];

export function SoundPanel({ settings, onUpdate }: SoundPanelProps) {
  const tickFileInputRef = useRef<HTMLInputElement | null>(null);
  const winnerFileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const [recordingSlot, setRecordingSlot] = useState<'tick' | 'winner' | null>(null);
  const [audioMessage, setAudioMessage] = useState<string | null>(null);

  const handleFileUpload = async (slot: 'tick' | 'winner', file: File | undefined) => {
    if (!file) return;
    setAudioMessage(null);

    if (file.size > 8 * 1024 * 1024) {
      setAudioMessage('Audio file must be under 8 MB.');
      return;
    }

    try {
      soundEngine.unlock();
      const meta = await soundEngine.loadCustomAudioFile(slot, file, file.name);
      if (slot === 'tick') {
        onUpdate({ customTickFile: meta, tickPreset: 'custom-file' });
        soundEngine.playTick({ ...settings, tickPreset: 'custom-file', muted: false }, 0.6);
      } else {
        onUpdate({ customWinnerFile: meta, winnerPreset: 'custom-file' });
        soundEngine.playWinner({ ...settings, winnerPreset: 'custom-file', muted: false });
      }
    } catch {
      setAudioMessage('Could not decode that audio file. Please try MP3, WAV, OGG, or M4A.');
    }
  };

  const handleRemoveCustomFile = async (slot: 'tick' | 'winner') => {
    await soundEngine.clearCustomAudio(slot);
    if (slot === 'tick') {
      onUpdate({
        customTickFile: null,
        tickPreset: settings.tickPreset === 'custom-file' ? 'wood-peg' : settings.tickPreset,
      });
    } else {
      onUpdate({
        customWinnerFile: null,
        winnerPreset:
          settings.winnerPreset === 'custom-file' ? 'fanfare' : settings.winnerPreset,
      });
    }
  };

  const toggleRecording = async (slot: 'tick' | 'winner') => {
    setAudioMessage(null);

    if (recordingSlot === slot && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingSlot(null);
      return;
    }

    if (recordingSlot && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingSlot(null);
    }

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setAudioMessage('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordedChunksRef.current = [];
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) recordedChunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size === 0) return;

        try {
          soundEngine.unlock();
          const label =
            slot === 'tick' ? 'Recorded Tick Clip' : 'Recorded Winner Clip';
          const meta = await soundEngine.loadCustomAudioFile(slot, blob, label);
          if (slot === 'tick') {
            onUpdate({ customTickFile: meta, tickPreset: 'custom-file' });
            soundEngine.playTick({ ...settings, tickPreset: 'custom-file', muted: false }, 0.5);
          } else {
            onUpdate({ customWinnerFile: meta, winnerPreset: 'custom-file' });
            soundEngine.playWinner({ ...settings, winnerPreset: 'custom-file', muted: false });
          }
        } catch {
          setAudioMessage('Unable to process microphone recording. Try uploading an MP3 or WAV.');
        }
      };

      recorder.start();
      setRecordingSlot(slot);

      // Auto-stop recording after max safe clip length
      const maxMs = slot === 'tick' ? 2000 : 6000;
      window.setTimeout(() => {
        if (recorder.state === 'recording') {
          recorder.stop();
          setRecordingSlot((curr) => (curr === slot ? null : curr));
        }
      }, maxMs);
    } catch {
      setAudioMessage('Microphone permission was denied. You can upload any audio file instead.');
    }
  };

  const renderSynthEditor = (
    slot: 'tick' | 'winner',
    config: CustomSynthConfig,
    onChange: (next: CustomSynthConfig) => void
  ) => {
    const isTick = slot === 'tick';
    return (
      <div className="mt-2.5 flex flex-col gap-3 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
        <div className="grid grid-cols-4 gap-1 rounded-md bg-[#E5E7EB]/70 p-0.5">
          {WAVEFORMS.map((wf) => (
            <button
              key={wf.value}
              type="button"
              onClick={() => onChange({ ...config, waveform: wf.value })}
              className={`rounded py-1 text-[11px] font-semibold transition-colors whitespace-nowrap ${
                config.waveform === wf.value
                  ? 'bg-white text-[#111827] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              {wf.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-xs">
            <span className="text-[#4B5563]">Pitch</span>
            <span className="font-mono tabular-nums text-[#111827]">{config.frequency} Hz</span>
          </div>
          <input
            type="range"
            min={isTick ? 160 : 180}
            max={isTick ? 2000 : 1200}
            step={10}
            value={config.frequency}
            onChange={(e) => onChange({ ...config, frequency: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex justify-between text-xs">
            <span className="text-[#4B5563]">Decay</span>
            <span className="font-mono tabular-nums text-[#111827]">
              {config.decay.toFixed(2)}s
            </span>
          </div>
          <input
            type="range"
            min={isTick ? 0.02 : 0.25}
            max={isTick ? 0.24 : 1.6}
            step={isTick ? 0.01 : 0.05}
            value={config.decay}
            onChange={(e) => onChange({ ...config, decay: Number(e.target.value) })}
            className="studio-slider w-full"
          />
        </div>
      </div>
    );
  };

  const renderCustomAudioControls = (slot: 'tick' | 'winner') => {
    const meta = slot === 'tick' ? settings.customTickFile : settings.customWinnerFile;
    const isRecording = recordingSlot === slot;
    const inputRef = slot === 'tick' ? tickFileInputRef : winnerFileInputRef;

    return (
      <div className="mt-2.5 flex flex-col gap-2.5 rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] p-3">
        <input
          ref={inputRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            handleFileUpload(slot, e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {meta ? (
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#111827]">{meta.name}</p>
              <p className="font-mono text-[11px] tabular-nums text-[#6B7280]">
                {meta.duration.toFixed(2)}s
                {slot === 'tick' && meta.duration > 0.35 ? ' · trimmed to 0.35s per tick' : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleRemoveCustomFile(slot)}
              aria-label={`Remove custom ${slot} audio`}
              className="rounded-md p-1.5 text-[#6B7280] transition-colors hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : (
          <p className="text-xs text-[#6B7280]">
            Upload an MP3/WAV clip or record a short {slot === 'tick' ? 'tick (up to 2s)' : 'fanfare (up to 6s)'}.
          </p>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#D1D5DB] bg-white px-3 py-1.5 text-xs font-semibold text-[#111827] transition-colors hover:bg-[#F3F4F6] whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            Upload Audio
          </button>
          <button
            type="button"
            onClick={() => toggleRecording(slot)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              isRecording
                ? 'border-[#DC2626] bg-[#DC2626] text-white'
                : 'border-[#D1D5DB] bg-white text-[#111827] hover:bg-[#F3F4F6]'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                Stop Rec
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                Record Mic
              </>
            )}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="font-display text-lg font-bold text-[#111827]">Sound Effects</h2>
        <p className="mt-1 text-xs text-[#6B7280]">
          Choose synthesized studio sounds, shape custom tones, or upload your own audio clips.
        </p>
      </div>

      {audioMessage && (
        <div
          role="alert"
          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs font-medium text-[#991B1B]"
        >
          {audioMessage}
        </div>
      )}

      {/* Master Volume & Mute */}
      <section className="flex flex-col gap-3 border-t border-[#E5E7EB] pt-5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onUpdate({ muted: !settings.muted })}
              aria-label={settings.muted ? 'Unmute sounds' : 'Mute sounds'}
              className="flex h-8 w-8 items-center justify-center rounded-md border border-[#E5E7EB] bg-white text-[#111827] transition-colors hover:bg-[#F3F4F6]"
            >
              {settings.muted ? (
                <VolumeX className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <span className="text-sm font-semibold text-[#111827]">Master Volume</span>
          </div>
          <span className="font-mono text-xs font-semibold tabular-nums text-[#4B5563]">
            {settings.muted ? 'Muted' : `${Math.round(settings.volume * 100)}%`}
          </span>
        </div>

        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          aria-label="Master volume"
          value={settings.muted ? 0 : settings.volume}
          onChange={(e) => {
            const v = Number(e.target.value);
            onUpdate({ volume: v, muted: v === 0 });
          }}
          className="studio-slider w-full"
        />
      </section>

      {/* Spin Tick Sound */}
      <section className="flex flex-col gap-2 border-t border-[#E5E7EB] pt-5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="tick-sound-select" className="text-sm font-semibold text-[#111827]">
            Spin Tick Sound
          </label>
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playTick({ ...settings, muted: false }, 0.6);
            }}
            disabled={settings.tickPreset === 'silent'}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            Test
          </button>
        </div>

        <select
          id="tick-sound-select"
          value={settings.tickPreset}
          onChange={(e) => {
            const next = e.target.value as TickSoundPreset;
            onUpdate({ tickPreset: next });
            if (next !== 'silent' && next !== 'custom-file') {
              soundEngine.unlock();
              soundEngine.playTick({ ...settings, tickPreset: next, muted: false }, 0.6);
            }
          }}
          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
        >
          {TICK_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {settings.tickPreset === 'custom-synth' &&
          renderSynthEditor('tick', settings.tickSynth, (next) =>
            onUpdate({ tickSynth: next })
          )}

        {settings.tickPreset === 'custom-file' && renderCustomAudioControls('tick')}
      </section>

      {/* Winner Celebration Sound */}
      <section className="flex flex-col gap-2 border-t border-[#E5E7EB] pt-5">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="winner-sound-select" className="text-sm font-semibold text-[#111827]">
            Winner Celebration Sound
          </label>
          <button
            type="button"
            onClick={() => {
              soundEngine.unlock();
              soundEngine.playWinner({ ...settings, muted: false });
            }}
            disabled={settings.winnerPreset === 'silent'}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] hover:text-[#1D4ED8] disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Play className="h-3 w-3 fill-current" aria-hidden="true" />
            Test
          </button>
        </div>

        <select
          id="winner-sound-select"
          value={settings.winnerPreset}
          onChange={(e) => {
            const next = e.target.value as WinnerSoundPreset;
            onUpdate({ winnerPreset: next });
            if (next !== 'silent' && next !== 'custom-file') {
              soundEngine.unlock();
              soundEngine.playWinner({ ...settings, winnerPreset: next, muted: false });
            }
          }}
          className="w-full rounded-lg border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] focus:border-[#111827] focus:outline-none"
        >
          {WINNER_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {settings.winnerPreset === 'custom-synth' &&
          renderSynthEditor('winner', settings.winnerSynth, (next) =>
            onUpdate({ winnerSynth: next })
          )}

        {settings.winnerPreset === 'custom-file' && renderCustomAudioControls('winner')}
      </section>
    </div>
  );
}
