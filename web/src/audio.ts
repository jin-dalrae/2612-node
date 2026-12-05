// Synthesized placeholder soundscape: rain bed, Jing gong, Gayageum plucks and Daegeum breaths.
const pentatonic = [146.83, 164.81, 196.0, 220.0, 246.94, 293.66, 329.63, 392.0, 440.0];

export class Soundscape {
  private readonly ctx = new AudioContext();
  private readonly master = this.ctx.createGain();
  private timers: number[] = [];
  private playing = false;

  constructor() {
    const compressor = this.ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 4;
    this.master.connect(compressor).connect(this.ctx.destination);
    this.master.gain.value = 0.8;
  }

  get running(): boolean {
    return this.playing;
  }

  async start(): Promise<void> {
    await this.ctx.resume();
    this.playing = true;
    if (this.timers.length > 0) {
      return;
    }
    this.rainBed();
    this.repeat(() => this.droplet(), 40, 320);
    this.repeat(() => this.gayageum(), 1400, 4200);
    this.repeat(() => this.daegeum(), 9000, 18000);
  }

  async stop(): Promise<void> {
    this.playing = false;
    await this.ctx.suspend();
  }

  setVolume(value: number): void {
    this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.05);
  }

  gong(): void {
    if (!this.playing) {
      return;
    }
    const { ctx } = this;
    const t = ctx.currentTime;
    const base = 164;
    const partials: [number, number, number][] = [
      [1, 1, 7.5], [1.48, 0.5, 5.5], [2.02, 0.34, 4.2], [2.76, 0.24, 3.2], [3.42, 0.15, 2.4], [4.18, 0.1, 1.8],
    ];
    const out = ctx.createGain();
    out.gain.setValueAtTime(0.0001, t);
    out.gain.linearRampToValueAtTime(0.5, t + 0.25);
    out.connect(this.master);
    for (const [ratio, amp, decay] of partials) {
      for (const beat of [0, 0.7]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const frequency = base * ratio + beat;
        osc.frequency.setValueAtTime(frequency * 1.035, t);
        osc.frequency.exponentialRampToValueAtTime(frequency, t + 1.6);
        gain.gain.setValueAtTime(amp * 0.5, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + decay);
        osc.connect(gain).connect(out);
        osc.start(t);
        osc.stop(t + decay + 0.1);
      }
    }
  }

  private repeat(play: () => void, minMs: number, maxMs: number): void {
    const next = () => {
      if (this.playing) {
        play();
      }
      this.timers.push(window.setTimeout(next, minMs + Math.random() * (maxMs - minMs)));
    };
    this.timers.push(window.setTimeout(next, minMs));
  }

  private noiseBuffer(seconds: number): AudioBuffer {
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * seconds), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private rainBed(): void {
    const { ctx } = this;
    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer(4);
    source.loop = true;
    const lowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1800 });
    const highpass = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 280 });
    const gain = new GainNode(ctx, { gain: 0.09 });
    source.connect(lowpass).connect(highpass).connect(gain).connect(this.master);
    source.start();
  }

  private droplet(): void {
    const { ctx } = this;
    const t = ctx.currentTime;
    const osc = new OscillatorNode(ctx, { frequency: 1800 + Math.random() * 2600 });
    const gain = new GainNode(ctx, { gain: 0 });
    const pan = new StereoPannerNode(ctx, { pan: Math.random() * 2 - 1 });
    osc.frequency.exponentialRampToValueAtTime(osc.frequency.value * 0.6, t + 0.04);
    gain.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.02, t + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(gain).connect(pan).connect(this.master);
    osc.start(t);
    osc.stop(t + 0.06);
  }

  private gayageum(): void {
    const { ctx } = this;
    const frequency = pentatonic[Math.floor(Math.random() * pentatonic.length)];
    const rate = ctx.sampleRate;
    const period = Math.round(rate / frequency);
    const buffer = ctx.createBuffer(1, rate * 3, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < period; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    for (let i = period + 1; i < data.length; i++) {
      data[i] = 0.4985 * (data[i - period] + data[i - period - 1]);
    }
    const source = new AudioBufferSourceNode(ctx, { buffer });
    const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3200 });
    const gain = new GainNode(ctx, { gain: 0.22 });
    const pan = new StereoPannerNode(ctx, { pan: Math.random() * 1.4 - 0.7 });
    source.connect(tone).connect(gain).connect(pan).connect(this.master);
    source.start();
  }

  private daegeum(): void {
    const { ctx } = this;
    const t = ctx.currentTime;
    const frequency = pentatonic[3 + Math.floor(Math.random() * 5)] * 2;
    const osc = new OscillatorNode(ctx, { type: 'triangle', frequency });
    const vibrato = new OscillatorNode(ctx, { frequency: 5.2 });
    const depth = new GainNode(ctx, { gain: 0 });
    depth.gain.linearRampToValueAtTime(frequency * 0.008, t + 2.5);
    vibrato.connect(depth).connect(osc.frequency);
    const breath = new AudioBufferSourceNode(ctx, { buffer: this.noiseBuffer(5) });
    const breathBand = new BiquadFilterNode(ctx, { type: 'bandpass', frequency, Q: 6 });
    const breathGain = new GainNode(ctx, { gain: 0.25 });
    const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 2400 });
    const env = new GainNode(ctx, { gain: 0 });
    env.gain.linearRampToValueAtTime(0.07, t + 0.8);
    env.gain.setValueAtTime(0.07, t + 3.2);
    env.gain.linearRampToValueAtTime(0, t + 4.8);
    osc.connect(tone).connect(env);
    breath.connect(breathBand).connect(breathGain).connect(env);
    env.connect(this.master);
    for (const node of [osc, vibrato, breath]) {
      node.start(t);
      node.stop(t + 5);
    }
  }
}
