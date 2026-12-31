export type TickSoundPreset =
  | 'wood-peg'
  | 'clapper'
  | 'ratchet'
  | 'kalimba'
  | 'arcade'
  | 'slot-reel'
  | 'custom-synth'
  | 'custom-file'
  | 'silent';

export type WinnerSoundPreset =
  | 'fanfare'
  | 'chimes'
  | 'applause'
  | 'arcade-win'
  | 'piano-chord'
  | 'jackpot-coins'
  | 'custom-synth'
  | 'custom-file'
  | 'silent';

export type SynthWaveform = 'sine' | 'triangle' | 'square' | 'sawtooth';

export interface CustomSynthConfig {
  frequency: number;
  waveform: SynthWaveform;
  decay: number;
}

export interface CustomAudioMeta {
  name: string;
  size: number;
  duration: number;
  mimeType: string;
}

export interface SoundSettings {
  muted: boolean;
  volume: number; // 0 to 1
  tickPreset: TickSoundPreset;
  winnerPreset: WinnerSoundPreset;
  tickSynth: CustomSynthConfig;
  winnerSynth: CustomSynthConfig;
  customTickFile: CustomAudioMeta | null;
  customWinnerFile: CustomAudioMeta | null;
}

export type WheelThemeId =
  | 'studio'
  | 'slot-machine'
  | 'botanical'
  | 'citrus'
  | 'coastal'
  | 'editorial';

export interface WheelTheme {
  id: WheelThemeId;
  name: string;
  slices: string[];
  rimColor: string;
  pegColor: string;
  pointerColor: string;
}

export interface WheelSettings {
  eventName: string;
  allowRepeatWinners: boolean;
  spinDurationSeconds: number; // 1 to 60
  maxVisibleNames: number | null; // null = show all names on wheel
  suspenseRollback: boolean;
  themeId: WheelThemeId;
  showConfetti: boolean;
  idleSpin: boolean;
}

export interface WinnerRecord {
  id: string;
  name: string;
  drawNumber: number;
  timestamp: number;
  sliceColor: string;
  spinDurationSeconds: number;
  removedAfterWin: boolean;
}

export interface CalledEntry {
  id: string;
  name: string;
  calledAt: number;
}

export type SidebarTab = 'entries' | 'settings' | 'sound' | 'results';
