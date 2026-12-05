export class NavalSoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private unlocked = false;
  private masterGain: GainNode | null = null;
  private oceanStarted = false;
  private oceanNodes: { src: AudioBufferSourceNode; lfo: OscillatorNode } | null = null;
  private rainNodes: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private isRaining = false;
  private seagullTimer: number | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  private initContext(): void {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.enabled ? 0.72 : 0.0;
    this.masterGain.connect(this.ctx.destination);

    // Pre-generate 3s smoothed white noise buffer for ocean waves and cannon fire
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 3;
    this.noiseBuffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
    }
  }

  public unlock(): void {
    this.initContext();
    if (!this.ctx) return;
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    if (!this.unlocked) {
      this.unlocked = true;
      if (this.enabled) {
        this.startOceanWaves();
        this.scheduleNextSeagull();
      }
    }
  }

  public toggle(): boolean {
    this.enabled = !this.enabled;
    this.unlock();
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(this.enabled ? 0.72 : 0.0, now, 0.08);
    }
    if (this.enabled && !this.oceanStarted && this.unlocked) {
      this.startOceanWaves();
      this.scheduleNextSeagull();
    }
    return this.enabled;
  }

  private startOceanWaves(): void {
    if (!this.ctx || !this.noiseBuffer || !this.masterGain || this.oceanStarted) return;
    this.oceanStarted = true;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 340;
    filter.Q.value = 0.85;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.22;

    const lfo = this.ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.13;

    const lfoFilterGain = this.ctx.createGain();
    lfoFilterGain.gain.value = 230;
    lfo.connect(lfoFilterGain);
    lfoFilterGain.connect(filter.frequency);

    const lfoAmpGain = this.ctx.createGain();
    lfoAmpGain.gain.value = 0.08;
    lfo.connect(lfoAmpGain);
    lfoAmpGain.connect(gain.gain);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);

    src.start();
    lfo.start();
    this.oceanNodes = { src, lfo };

    // Subtle rain hiss channel (muted unless weather === "Rain")
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;

    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = "bandpass";
    rainFilter.frequency.value = 1850;
    rainFilter.Q.value = 0.6;

    const rainGain = this.ctx.createGain();
    rainGain.gain.value = this.isRaining ? 0.08 : 0.0;

    rainSrc.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(this.masterGain);
    rainSrc.start();
    this.rainNodes = { src: rainSrc, gain: rainGain };
  }

  public setRainActive(active: boolean): void {
    this.isRaining = active;
    if (this.ctx && this.rainNodes) {
      const now = this.ctx.currentTime;
      this.rainNodes.gain.gain.cancelScheduledValues(now);
      this.rainNodes.gain.gain.setTargetAtTime(active ? 0.08 : 0.0, now, 0.45);
    }
  }

  public playSeagull(): void {
    if (!this.ctx || !this.masterGain || !this.enabled || !this.unlocked) return;
    const now = this.ctx.currentTime;

    const chirp = (startTime: number, duration: number, pitchMul: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(1900 * pitchMul, startTime);
      osc.frequency.exponentialRampToValueAtTime(2400 * pitchMul, startTime + duration * 0.35);
      osc.frequency.exponentialRampToValueAtTime(1450 * pitchMul, startTime + duration);

      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(0.065, startTime + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(startTime);
      osc.stop(startTime + duration + 0.02);
    };

    chirp(now, 0.38, 1.0);
    if (Math.random() > 0.35) {
      chirp(now + 0.44, 0.32, 0.94);
    }
  }

  private scheduleNextSeagull(): void {
    if (this.seagullTimer !== null) {
      window.clearTimeout(this.seagullTimer);
    }
    const delay = 6000 + Math.random() * 4000;
    this.seagullTimer = window.setTimeout(() => {
      if (this.enabled && this.unlocked) {
        this.playSeagull();
      }
      this.scheduleNextSeagull();
    }, delay);
  }

  public playCannonFire(delayOffset = 0): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || !this.enabled || !this.unlocked) {
      return;
    }
    const t = this.ctx.currentTime + delayOffset;

    const subOsc = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    subOsc.type = "triangle";
    subOsc.frequency.setValueAtTime(60, t);
    subOsc.frequency.exponentialRampToValueAtTime(24, t + 0.42);
    subGain.gain.setValueAtTime(0.55, t);
    subGain.gain.exponentialRampToValueAtTime(0.001, t + 0.48);
    subOsc.connect(subGain);
    subGain.connect(this.masterGain);
    subOsc.start(t);
    subOsc.stop(t + 0.5);

    const noise = this.ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = "lowpass";
    bp.frequency.setValueAtTime(1400, t);
    bp.frequency.exponentialRampToValueAtTime(180, t + 0.65);

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(0.65, t);
    nGain.gain.exponentialRampToValueAtTime(0.001, t + 0.72);

    noise.connect(bp);
    bp.connect(nGain);
    nGain.connect(this.masterGain);
    noise.start(t);
    noise.stop(t + 0.75);
  }

  public playCoins(): void {
    if (!this.ctx || !this.masterGain || !this.enabled || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const ring = (freq: number, start: number, dur: number) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.22, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0008, start + dur);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    };
    ring(1567.98, now, 0.28);
    ring(2093.0, now + 0.09, 0.46);
  }

  public playDepartureHorn(): void {
    if (!this.ctx || !this.masterGain || !this.enabled || !this.unlocked) return;
    const now = this.ctx.currentTime;
    const freqs = [130.81, 196.0, 261.63];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(f * 0.985, now);
      osc.frequency.linearRampToValueAtTime(f, now + 0.16);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(320, now);
      filter.frequency.linearRampToValueAtTime(760 - idx * 80, now + 0.35);
      filter.frequency.linearRampToValueAtTime(420, now + 1.45);

      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.11, now + 0.18);
      g.gain.setValueAtTime(0.1, now + 0.95);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.55);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.6);
    });
  }

  public playSplashFanfare(): void {
    if (!this.ctx || !this.masterGain || !this.enabled || !this.unlocked) return;
    const now = this.ctx.currentTime;
    [261.63, 329.63, 392.0, 523.25].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      g.gain.setValueAtTime(0.001, now + i * 0.08);
      g.gain.linearRampToValueAtTime(0.15, now + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.35);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.38);
    });
  }

  public dispose(): void {
    if (this.seagullTimer !== null) {
      window.clearTimeout(this.seagullTimer);
      this.seagullTimer = null;
    }
    if (this.oceanNodes) {
      try {
        this.oceanNodes.src.stop();
        this.oceanNodes.lfo.stop();
      } catch {
        // Ignore already stopped audio nodes
      }
      this.oceanNodes = null;
    }
    if (this.rainNodes) {
      try {
        this.rainNodes.src.stop();
      } catch {
        // Ignore already stopped audio nodes
      }
      this.rainNodes = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.unlocked = false;
    this.oceanStarted = false;
  }
}
