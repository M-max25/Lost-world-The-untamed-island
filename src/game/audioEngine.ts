import { SPECIES_MAP } from './speciesData';
import type { BiomeId, SpeciesId, WeatherType } from './types';

/**
 * 100% Procedural Web Audio API spatial soundscape and SFX synthesizer.
 * Synthesizes jungle insects, rain, wind, thunder, cave drips, spatial dinosaur calls,
 * earth-shaking Giant footsteps, surface-aware footsteps, scanner tones, and shutter clicks.
 */
export class ExpeditionAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private insectGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private caveGain: GainNode | null = null;

  private initialized = false;
  private muted = false;
  private masterVolume = 0.65;
  private lastFootstepTime = 0;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : this.masterVolume;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Reusable 3-second noise buffer for rain, wind, river, and thunder
      const bufLen = ctx.sampleRate * 3;
      const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufLen; i++) {
        const white = Math.random() * 2 - 1;
        // Pink-ish noise shaping for natural organic sound
        b0 = 0.997 * b0 + white * 0.029;
        b1 = 0.985 * b1 + white * 0.032;
        b2 = 0.950 * b2 + white * 0.048;
        data[i] = (b0 + b1 + b2 + white * 0.18) * 0.6;
      }

      const makeNoiseLoop = (filterType: BiquadFilterType, freq: number, q: number): GainNode => {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = freq;
        filter.Q.value = q;
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(master);
        src.start();
        return gain;
      };

      this.rainGain = makeNoiseLoop('bandpass', 1800, 0.7);
      this.windGain = makeNoiseLoop('lowpass', 420, 1.2);
      this.waterGain = makeNoiseLoop('bandpass', 620, 0.9);
      this.caveGain = makeNoiseLoop('lowpass', 170, 2.5);

      // Night/jungle cicada shimmer oscillator
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = 4150;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 9.5;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      const insFilter = ctx.createBiquadFilter();
      insFilter.type = 'bandpass';
      insFilter.frequency.value = 4200;
      insFilter.Q.value = 4;

      const insGain = ctx.createGain();
      insGain.gain.value = 0.0001;
      osc.connect(insFilter);
      insFilter.connect(insGain);
      insGain.connect(master);
      osc.start();
      lfo.start();
      this.insectGain = insGain;

      this.initialized = true;
    } catch {
      // Headless or blocked audio context safely ignored
    }
  }

  public setVolume(vol: number, muted: boolean) {
    this.masterVolume = vol;
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : vol, this.ctx.currentTime, 0.08);
    }
  }

  public updateAmbience(params: {
    biome: BiomeId;
    weather: WeatherType;
    timeOfDayHours: number;
    inCave: boolean;
    paused: boolean;
    nearWater: boolean;
  }) {
    if (!this.initialized || !this.ctx) return;
    const t = this.ctx.currentTime;
    if (params.paused) {
      this.rainGain?.gain.setTargetAtTime(0, t, 0.15);
      this.windGain?.gain.setTargetAtTime(0, t, 0.15);
      this.insectGain?.gain.setTargetAtTime(0, t, 0.15);
      this.waterGain?.gain.setTargetAtTime(0, t, 0.15);
      this.caveGain?.gain.setTargetAtTime(0, t, 0.15);
      return;
    }

    const isNight = params.timeOfDayHours < 5.8 || params.timeOfDayHours > 19.8;
    const rainTarget = params.inCave
      ? 0.0
      : params.weather === 'storm'
        ? 0.24
        : params.weather === 'rain'
          ? 0.15
          : 0.0;
    const windTarget = params.inCave
      ? 0.01
      : params.weather === 'storm'
        ? 0.22
        : params.biome === 'mountains' || params.biome === 'volcanic'
          ? 0.13
          : 0.05;
    const insectTarget = params.inCave
      ? 0.0
      : (params.biome === 'jungle' || params.biome === 'swamp' || params.biome === 'river_valley') &&
          params.weather !== 'storm'
        ? isNight
          ? 0.022
          : 0.007
        : 0.0;
    const waterTarget = params.nearWater || params.biome === 'coastline' || params.biome === 'river_valley'
      ? 0.085
      : params.inCave
        ? 0.03
        : 0.01;
    const caveTarget = params.inCave ? 0.14 : 0.0;

    this.rainGain?.gain.setTargetAtTime(rainTarget, t, 0.4);
    this.windGain?.gain.setTargetAtTime(windTarget, t, 0.4);
    this.insectGain?.gain.setTargetAtTime(insectTarget, t, 0.5);
    this.waterGain?.gain.setTargetAtTime(waterTarget, t, 0.4);
    this.caveGain?.gain.setTargetAtTime(caveTarget, t, 0.3);
  }

  public playFootstep(surface: 'earth' | 'water' | 'stone' | 'sand', isSprinting: boolean) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const minGap = isSprinting ? 0.31 : 0.48;
    if (now - this.lastFootstepTime < minGap) return;
    this.lastFootstepTime = now;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const pitchVar = 0.92 + Math.random() * 0.16;

    if (surface === 'water') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(110, now + 0.12);
    } else if (surface === 'stone') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(190 * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.07);
    } else {
      osc.type = 'sine';
      osc.frequency.setValueAtTime((surface === 'sand' ? 120 : 95) * pitchVar, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.09);
    }

    gain.gain.setValueAtTime(isSprinting ? 0.085 : 0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playSpeciesCall(speciesId: SpeciesId, distanceMeters: number, panX: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const info = SPECIES_MAP[speciesId];
    const atten = Math.max(0.02, 1 - distanceMeters / 120);
    if (atten <= 0.025) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    const panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;

    const baseHz = info.soundPitchHz * (0.94 + Math.random() * 0.12);
    const dur = info.category === 'Herbivore' ? 1.5 : info.id === 'tyrannosaurus' ? 1.8 : 0.65;

    osc.type = info.diet === 'Carnivore' ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(baseHz, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * (info.id === 'brachiosaurus' ? 0.68 : 1.28), now + dur * 0.45);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.72, now + dur);

    osc2.frequency.setValueAtTime(baseHz * 1.5, now);
    osc2.frequency.exponentialRampToValueAtTime(baseHz * 0.9, now + dur);

    // Distance low-pass muffling: distant calls sound authentically distant
    filter.type = 'lowpass';
    filter.frequency.value = Math.max(240, 1800 * atten);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.16 * atten, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    if (panner) {
      panner.pan.value = Math.max(-0.9, Math.min(0.9, panX));
      gain.connect(panner);
      panner.connect(this.masterGain);
    } else {
      gain.connect(this.masterGain);
    }

    osc.start(now);
    osc2.start(now);
    osc.stop(now + dur + 0.05);
    osc2.stop(now + dur + 0.05);
  }

  public playGiantFootstep() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(52, now);
    osc.frequency.exponentialRampToValueAtTime(24, now + 0.55);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.65);
  }

  public playThunder() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(75, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 1.8);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 160;
    gain.gain.setValueAtTime(0.26, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 2.2);
  }

  public playCaveDrip() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(980 + Math.random() * 320, now);
    osc.frequency.exponentialRampToValueAtTime(1650, now + 0.08);
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playShutter() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1400, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.045);
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.06);
  }

  public playDiscoveryChord() {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    // Subtle cinematic documentary discovery triad (D minor add9 -> F major feel)
    const freqs = [293.66, 349.23, 440.0, 523.25];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      const start = now + idx * 0.07;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.06, start + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0008, start + 1.9);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 2.0);
    });
  }

  public playScanTick(progress: number) {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 520 + progress * 440;
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.initialized = false;
  }
}
