import {
  CustomAudioMeta,
  CustomSynthConfig,
  SoundSettings,
  TickSoundPreset,
  WinnerSoundPreset,
} from '../types/wheel';

type AudioSlot = 'tick' | 'winner';

const DB_NAME = 'spinora-custom-audio';
const DB_VERSION = 1;
const STORE_NAME = 'audioFiles';

interface StoredAudioRecord {
  slot: AudioSlot;
  buffer: ArrayBuffer;
  meta: CustomAudioMeta;
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private customBuffers: Record<AudioSlot, AudioBuffer | null> = {
    tick: null,
    winner: null,
  };
  private lastTickTime = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  private openDB(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slot' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  public async hydrateCustomAudio(): Promise<{
    tick: CustomAudioMeta | null;
    winner: CustomAudioMeta | null;
  }> {
    const result: { tick: CustomAudioMeta | null; winner: CustomAudioMeta | null } = {
      tick: null,
      winner: null,
    };

    try {
      const db = await this.openDB();
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);

      const loadSlot = (slot: AudioSlot) =>
        new Promise<StoredAudioRecord | undefined>((resolve) => {
          const r = store.get(slot);
          r.onsuccess = () => resolve(r.result as StoredAudioRecord | undefined);
          r.onerror = () => resolve(undefined);
        });

      const [tickRec, winnerRec] = await Promise.all([loadSlot('tick'), loadSlot('winner')]);

      const ctx = this.ensureContext();
      if (tickRec) {
        result.tick = tickRec.meta;
        if (ctx) {
          try {
            this.customBuffers.tick = await ctx.decodeAudioData(tickRec.buffer.slice(0));
          } catch {
            this.customBuffers.tick = null;
          }
        }
      }
      if (winnerRec) {
        result.winner = winnerRec.meta;
        if (ctx) {
          try {
            this.customBuffers.winner = await ctx.decodeAudioData(winnerRec.buffer.slice(0));
          } catch {
            this.customBuffers.winner = null;
          }
        }
      }
      db.close();
    } catch {
      // Ignore IndexedDB errors in restricted environments
    }

    return result;
  }

  public async loadCustomAudioFile(slot: AudioSlot, file: File | Blob, displayName: string): Promise<CustomAudioMeta> {
    const ctx = this.ensureContext();
    if (!ctx) {
      throw new Error('Web Audio is not supported in this browser.');
    }

    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    this.customBuffers[slot] = decoded;

    const meta: CustomAudioMeta = {
      name: displayName,
      size: file.size,
      duration: decoded.duration,
      mimeType: file.type || 'audio/mpeg',
    };

    try {
      const db = await this.openDB();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const record: StoredAudioRecord = {
        slot,
        buffer: arrayBuffer,
        meta,
      };
      store.put(record);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      db.close();
    } catch {
      // Still usable in memory even if IndexedDB persistence fails
    }

    return meta;
  }

  public async clearCustomAudio(slot: AudioSlot): Promise<void> {
    this.customBuffers[slot] = null;
    try {
      const db = await this.openDB();
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slot);
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      // ignore
    }
  }

  public hasCustomBuffer(slot: AudioSlot): boolean {
    return this.customBuffers[slot] !== null;
  }

  /**
   * Plays a peg tick sound. `speedFactor` is 0..1 indicating wheel angular velocity.
   */
  public playTick(settings: SoundSettings, speedFactor = 0.5): void {
    if (settings.muted || settings.volume <= 0 || settings.tickPreset === 'silent') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const nowMs = performance.now();
    // Prevent audio muddiness during ultra-fast early spin ticks
    if (nowMs - this.lastTickTime < 24) return;
    this.lastTickTime = nowMs;

    const vol = Math.min(1, Math.max(0.05, settings.volume));
    const preset: TickSoundPreset = settings.tickPreset;

    if (preset === 'custom-file') {
      const buf = this.customBuffers.tick;
      if (buf) {
        this.playAudioBuffer(ctx, buf, vol, Math.min(buf.duration, 0.35), 0.94 + speedFactor * 0.14);
        return;
      }
      // Fallback to classic peg if buffer wasn't loaded
      this.synthWoodPeg(ctx, vol, speedFactor);
      return;
    }

    if (preset === 'custom-synth') {
      this.synthCustomTick(ctx, settings.tickSynth, vol, speedFactor);
      return;
    }

    switch (preset) {
      case 'wood-peg':
        this.synthWoodPeg(ctx, vol, speedFactor);
        break;
      case 'clapper':
        this.synthClapper(ctx, vol, speedFactor);
        break;
      case 'ratchet':
        this.synthRatchet(ctx, vol, speedFactor);
        break;
      case 'kalimba':
        this.synthKalimba(ctx, vol, speedFactor);
        break;
      case 'arcade':
        this.synthArcadeTick(ctx, vol, speedFactor);
        break;
      case 'slot-reel':
        this.synthSlotReel(ctx, vol, speedFactor);
        break;
      default:
        break;
    }
  }

  public playWinner(settings: SoundSettings): void {
    if (settings.muted || settings.volume <= 0 || settings.winnerPreset === 'silent') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const vol = Math.min(1, Math.max(0.05, settings.volume));
    const preset: WinnerSoundPreset = settings.winnerPreset;

    if (preset === 'custom-file') {
      const buf = this.customBuffers.winner;
      if (buf) {
        this.playAudioBuffer(ctx, buf, vol, Math.min(buf.duration, 10), 1);
        return;
      }
      this.synthFanfare(ctx, vol);
      return;
    }

    if (preset === 'custom-synth') {
      this.synthCustomWinner(ctx, settings.winnerSynth, vol);
      return;
    }

    switch (preset) {
      case 'fanfare':
        this.synthFanfare(ctx, vol);
        break;
      case 'chimes':
        this.synthChimes(ctx, vol);
        break;
      case 'applause':
        this.synthApplause(ctx, vol);
        break;
      case 'arcade-win':
        this.synthArcadeWin(ctx, vol);
        break;
      case 'piano-chord':
        this.synthPianoChord(ctx, vol);
        break;
      case 'jackpot-coins':
        this.synthJackpotCoins(ctx, vol);
        break;
      default:
        break;
    }
  }

  private playAudioBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    volume: number,
    maxDuration: number,
    playbackRate: number
  ): void {
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = playbackRate;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    if (maxDuration < buffer.duration) {
      gain.gain.setValueAtTime(volume, ctx.currentTime + Math.max(0.02, maxDuration - 0.04));
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + maxDuration);
    }

    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
    src.stop(ctx.currentTime + maxDuration + 0.02);
  }

  // --- Tick Synthesizers ---

  private synthWoodPeg(ctx: AudioContext, vol: number, speed: number): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const baseFreq = 680 + speed * 260;

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(baseFreq, t);
    osc.frequency.exponentialRampToValueAtTime(220, t + 0.042);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol * 0.45, t + 0.003);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.048);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  private synthClapper(ctx: AudioContext, vol: number, speed: number): void {
    const t = ctx.currentTime;
    // Crisp filtered noise burst + resonant snap
    const bufferSize = Math.floor(ctx.sampleRate * 0.035);
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.25));
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400 + speed * 700, t);
    filter.Q.value = 3.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol * 0.55, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.035);

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(t);
  }

  private synthRatchet(ctx: AudioContext, vol: number, speed: number): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1150 + speed * 400, t);
    osc.frequency.exponentialRampToValueAtTime(480, t + 0.025);

    filter.type = 'highpass';
    filter.frequency.value = 900;

    gain.gain.setValueAtTime(vol * 0.3, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.028);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.032);
  }

  private synthKalimba(ctx: AudioContext, vol: number, speed: number): void {
    const t = ctx.currentTime;
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const note = pentatonic[Math.floor((speed * 10 + t * 7) % pentatonic.length)];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(note, t);

    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol * 0.36, t + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.12);
  }

  private synthArcadeTick(ctx: AudioContext, vol: number, speed: number): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(420 + speed * 380, t);
    osc.frequency.setValueAtTime(640 + speed * 380, t + 0.015);

    gain.gain.setValueAtTime(vol * 0.2, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.038);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.042);
  }

  private synthSlotReel(ctx: AudioContext, vol: number, speed: number): void {
    const t = ctx.currentTime;
    // Crisp mechanical reel stop click + metallic spring ping
    const osc = ctx.createOscillator();
    const bodyGain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340 + speed * 140, t);
    osc.frequency.exponentialRampToValueAtTime(125, t + 0.032);

    bodyGain.gain.setValueAtTime(0.001, t);
    bodyGain.gain.linearRampToValueAtTime(vol * 0.45, t + 0.002);
    bodyGain.gain.exponentialRampToValueAtTime(0.001, t + 0.036);

    osc.connect(bodyGain);
    bodyGain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.04);

    // Subtle brass latch overtone
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = 'sine';
    ping.frequency.setValueAtTime(2150 + speed * 450, t);
    pingGain.gain.setValueAtTime(vol * 0.14, t);
    pingGain.gain.exponentialRampToValueAtTime(0.001, t + 0.022);

    ping.connect(pingGain);
    pingGain.connect(ctx.destination);
    ping.start(t);
    ping.stop(t + 0.026);
  }

  private synthCustomTick(
    ctx: AudioContext,
    cfg: CustomSynthConfig,
    vol: number,
    speed: number
  ): void {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    const startFreq = Math.max(80, Math.min(3000, cfg.frequency * (0.9 + speed * 0.22)));
    const decay = Math.max(0.02, Math.min(0.4, cfg.decay));

    osc.type = cfg.waveform;
    osc.frequency.setValueAtTime(startFreq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(60, startFreq * 0.55), t + decay);

    const scale = cfg.waveform === 'square' || cfg.waveform === 'sawtooth' ? 0.22 : 0.42;
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(vol * scale, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + decay);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + decay + 0.015);
  }

  // --- Winner Synthesizers ---

  private synthFanfare(ctx: AudioContext, vol: number): void {
    const t = ctx.currentTime;
    const notes = [
      { f: 523.25, start: 0, dur: 0.14 }, // C5
      { f: 659.25, start: 0.11, dur: 0.14 }, // E5
      { f: 783.99, start: 0.22, dur: 0.16 }, // G5
      { f: 1046.5, start: 0.35, dur: 0.72 }, // C6
    ];

    notes.forEach(({ f, start, dur }) => {
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();

      osc.type = 'sawtooth';
      osc2.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + start);
      osc2.frequency.setValueAtTime(f * 0.5, t + start);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2800, t + start);
      filter.frequency.exponentialRampToValueAtTime(1100, t + start + dur);

      gain.gain.setValueAtTime(0.001, t + start);
      gain.gain.linearRampToValueAtTime(vol * 0.28, t + start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + start + dur);

      osc.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t + start);
      osc2.start(t + start);
      osc.stop(t + start + dur + 0.04);
      osc2.stop(t + start + dur + 0.04);
    });
  }

  private synthChimes(ctx: AudioContext, vol: number): void {
    const t = ctx.currentTime;
    const notes = [587.33, 739.99, 880.0, 1174.66, 1479.98];
    notes.forEach((f, idx) => {
      const start = idx * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t + start);

      gain.gain.setValueAtTime(0.001, t + start);
      gain.gain.linearRampToValueAtTime(vol * 0.34, t + start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + start + 0.75);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + start);
      osc.stop(t + start + 0.8);
    });
  }

  private synthApplause(ctx: AudioContext, vol: number): void {
    const t = ctx.currentTime;
    // Layered filtered bursts simulating a bright studio crowd clap + warm chord
    const duration = 1.6;
    const bufLen = Math.floor(ctx.sampleRate * duration);
    const noiseBuf = ctx.createBuffer(2, bufLen, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = noiseBuf.getChannelData(ch);
      for (let i = 0; i < bufLen; i++) {
        const progress = i / bufLen;
        const env =
          progress < 0.15
            ? progress / 0.15
            : Math.pow(1 - (progress - 0.15) / 0.85, 1.4);
        const flutter = 0.65 + 0.35 * Math.sin(i * 0.015 + ch * 1.7);
        data[i] = (Math.random() * 2 - 1) * env * flutter;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 0.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(vol * 0.42, t);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);

    // Bright celebration triad on top
    [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + idx * 0.05);
      g.gain.setValueAtTime(0.001, t + idx * 0.05);
      g.gain.linearRampToValueAtTime(vol * 0.18, t + idx * 0.05 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(t + idx * 0.05);
      osc.stop(t + 0.95);
    });
  }

  private synthArcadeWin(ctx: AudioContext, vol: number): void {
    const t = ctx.currentTime;
    const seq = [
      { f: 440, d: 0.09 },
      { f: 554.37, d: 0.09 },
      { f: 659.25, d: 0.09 },
      { f: 880, d: 0.16 },
      { f: 659.25, d: 0.09 },
      { f: 880, d: 0.42 },
    ];
    let offset = 0;
    seq.forEach(({ f, d }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(f, t + offset);
      gain.gain.setValueAtTime(vol * 0.18, t + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + offset);
      osc.stop(t + offset + d + 0.02);
      offset += d * 0.92;
    });
  }

  private synthPianoChord(ctx: AudioContext, vol: number): void {
    const t = ctx.currentTime;
    // Warm Fmaj9 resolve
    const chord = [349.23, 440.0, 523.25, 659.25, 783.99];
    chord.forEach((f, i) => {
      const start = i * 0.035;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t + start);

      gain.gain.setValueAtTime(0.001, t + start);
      gain.gain.linearRampToValueAtTime(vol * 0.24, t + start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + start + 1.15);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + start);
      osc.stop(t + start + 1.2);
    });
  }

  private synthJackpotCoins(ctx: AudioContext, vol: number): void {
    const t = ctx.currentTime;

    // 1. Classic rapid brass jackpot alarm bell chimes
    const bellHits = [0, 0.11, 0.22, 0.33, 0.44, 0.56];
    bellHits.forEach((offset, idx) => {
      const freq = idx % 2 === 0 ? 1567.98 : 2093.0; // G6 / C7 alternating bell
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + offset);
      harmonic.frequency.setValueAtTime(freq * 2.01, t + offset);

      gain.gain.setValueAtTime(0.001, t + offset);
      gain.gain.linearRampToValueAtTime(vol * 0.24, t + offset + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, t + offset + 0.28);

      osc.connect(gain);
      harmonic.connect(gain);
      gain.connect(ctx.destination);

      osc.start(t + offset);
      harmonic.start(t + offset);
      osc.stop(t + offset + 0.3);
      harmonic.stop(t + offset + 0.3);
    });

    // 2. Cascading metallic coin tray clinks
    for (let i = 0; i < 12; i++) {
      const start = 0.22 + i * 0.095 + Math.random() * 0.03;
      const coinFreq = 3200 + (i % 5) * 420 + Math.random() * 260;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(coinFreq, t + start);
      osc.frequency.exponentialRampToValueAtTime(coinFreq * 1.04, t + start + 0.07);

      gain.gain.setValueAtTime(0.001, t + start);
      gain.gain.linearRampToValueAtTime(vol * 0.14, t + start + 0.004);
      gain.gain.exponentialRampToValueAtTime(0.001, t + start + 0.12);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + start);
      osc.stop(t + start + 0.14);
    }
  }

  private synthCustomWinner(ctx: AudioContext, cfg: CustomSynthConfig, vol: number): void {
    const t = ctx.currentTime;
    const root = Math.max(110, Math.min(2000, cfg.frequency));
    const decay = Math.max(0.2, Math.min(2.0, cfg.decay));
    const intervals = [1, 1.25, 1.5, 2]; // Major triad + octave
    const scale = cfg.waveform === 'square' || cfg.waveform === 'sawtooth' ? 0.16 : 0.28;

    intervals.forEach((mult, idx) => {
      const start = idx * 0.09;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = cfg.waveform;
      osc.frequency.setValueAtTime(root * mult, t + start);

      gain.gain.setValueAtTime(0.001, t + start);
      gain.gain.linearRampToValueAtTime(vol * scale, t + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + start + decay);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t + start);
      osc.stop(t + start + decay + 0.03);
    });
  }
}

export const soundEngine = new SoundEngine();
