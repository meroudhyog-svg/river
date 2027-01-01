/** Fully synthesised positional-aware soundscape (WebAudio, no external files) */
export interface Ambience {
  river: number; falls: number; wind: number; rain: number; forest: number; night: number;
  engine: number; throttle: number; boatSpeed: number;
}

export class Sound {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private noiseBuf!: AudioBuffer;
  private loops: Record<string, { g: GainNode; f: BiquadFilterNode }> = {};
  private engineOsc: OscillatorNode[] = [];
  private engineGain!: GainNode;
  private engineFilter!: BiquadFilterNode;
  private birdTimer = 1;
  private paddleTimer = 0;
  volume = 0.7;

  start() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try {
      this.ctx = new AudioContext();
    } catch {
      return;
    }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = this.volume;
    this.master.connect(c.destination);
    const len = c.sampleRate * 3;
    this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.02 * w) / 1.02;
      d[i] = w * 0.55 + last * 2.2;
    }
    const loop = (name: string, type: BiquadFilterType, freq: number, q = 0.5) => {
      const s = c.createBufferSource();
      s.buffer = this.noiseBuf;
      s.loop = true;
      s.playbackRate.value = 0.85 + Math.random() * 0.3;
      const f = c.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain();
      g.gain.value = 0;
      s.connect(f).connect(g).connect(this.master);
      s.start(0, Math.random() * 2);
      this.loops[name] = { g, f };
    };
    loop('river', 'bandpass', 520, 0.6);
    loop('falls', 'lowpass', 1400);
    loop('wind', 'lowpass', 320, 1.2);
    loop('rain', 'highpass', 2600);
    loop('wake', 'bandpass', 900, 0.4);

    this.engineGain = c.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = c.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 400;
    this.engineFilter.connect(this.engineGain).connect(this.master);
    for (const [type, mult] of [['sawtooth', 1], ['square', 0.5], ['sawtooth', 1.01]] as const) {
      const o = c.createOscillator();
      o.type = type;
      o.frequency.value = 50 * mult;
      o.connect(this.engineFilter);
      o.start();
      this.engineOsc.push(o);
    }
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.ctx) this.master.gain.value = v;
  }

  suspend() { void this.ctx?.suspend(); }
  resume() { void this.ctx?.resume(); }

  private burst(freq: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', delay = 0, q = 0.8) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noiseBuf;
    const f = c.createBiquadFilter();
    f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, vol), t + Math.min(0.03, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random() * 2, dur + 0.05);
  }

  private tone(f0: number, f1: number, dur: number, vol: number, delay = 0, type: OscillatorType = 'sine') {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  footstep(surface: 'grass' | 'sand' | 'wood' | 'water') {
    const f = { grass: 1500, sand: 800, wood: 260, water: 1100 }[surface];
    this.burst(f * (0.85 + Math.random() * 0.3), surface === 'water' ? 0.25 : 0.1, surface === 'wood' ? 0.35 : 0.16);
  }
  splash(vol = 0.4) { this.burst(700, 0.7, vol); this.burst(2400, 0.45, vol * 0.5, 'highpass', 0.05); }
  thud() { this.burst(140, 0.35, 0.9, 'lowpass'); }
  thunder() { this.burst(180, 3.5, 1.1, 'lowpass'); this.burst(90, 4.5, 1, 'lowpass', 0.4); this.burst(900, 0.25, 0.35); }
  chime(big = false) {
    const notes = big ? [523, 659, 784, 1047] : [880, 1320];
    notes.forEach((n, i) => this.tone(n, n, 0.35, 0.14, i * 0.09, 'triangle'));
  }
  /** a single synthesised note */
  note(freq: number, dur = 0.6, type: OscillatorType = 'triangle', vol = 0.12, delay = 0) { this.tone(freq, freq, dur, vol, delay, type); }

  private track = 'off';
  private nextBeat = 0;
  private beat = 0;
  /** gentle generative background music, scheduled a little ahead of time */
  music(track: string) {
    const c = this.ctx;
    if (!c) return;
    if (track !== this.track) { this.track = track; this.nextBeat = c.currentTime + 0.3; this.beat = 0; }
    if (track === 'off' || c.currentTime < this.nextBeat - 0.25) return;
    const songs: Record<string, { step: number; chords: number[][] }> = {
      lobby: { step: 0.62, chords: [[262, 330, 392, 494], [220, 262, 330, 392], [175, 220, 262, 330], [196, 247, 294, 349]] },
      bar: { step: 0.4, chords: [[196, 233, 294, 349], [262, 311, 392, 466], [196, 233, 294, 349], [294, 370, 440, 523]] },
      dance: { step: 0.24, chords: [[262, 330, 392, 523], [349, 440, 523, 698], [392, 494, 587, 784], [262, 330, 392, 523]] },
    };
    const s = songs[track];
    if (!s) return;
    const delay = Math.max(0, this.nextBeat - c.currentTime);
    const chord = s.chords[Math.floor(this.beat / 8) % s.chords.length];
    const order = [0, 2, 1, 3, 2, 3, 1, 2];
    this.tone(chord[order[this.beat % 8]] * 2, chord[order[this.beat % 8]] * 2, s.step * 2.4, 0.028, delay, 'triangle');
    if (this.beat % 4 === 0) {
      this.tone(chord[0] / 2, chord[0] / 2, s.step * 4, 0.05, delay, 'sine');
      for (const f of chord.slice(1, 3)) this.tone(f, f, s.step * 4, 0.016, delay, 'sine');
    }
    if (track === 'dance' && this.beat % 2 === 0) this.burst(110, 0.12, 0.25, 'lowpass', delay);
    this.beat++;
    this.nextBeat = Math.max(this.nextBeat, c.currentTime) + s.step;
  }

  click() { this.tone(620, 480, 0.07, 0.08, 0, 'triangle'); }
  beep(high = false) { this.tone(high ? 880 : 440, high ? 880 : 440, high ? 0.6 : 0.22, 0.18, 0, 'square'); }

  update(dt: number, a: Ambience) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const set = (n: string, v: number) => this.loops[n]?.g.gain.setTargetAtTime(v, t, 0.25);
    set('river', a.river * 0.17);
    set('falls', a.falls * 0.55);
    set('wind', a.wind * (0.13 + 0.06 * Math.sin(t * 0.37) * Math.sin(t * 0.13)));
    set('rain', a.rain * 0.22);
    set('wake', Math.min(0.28, a.boatSpeed * 0.018));
    this.engineGain.gain.setTargetAtTime(a.engine * (0.05 + Math.abs(a.throttle) * 0.07), t, 0.1);
    const rpm = 38 + a.boatSpeed * 4.5 + Math.abs(a.throttle) * 22;
    this.engineOsc.forEach((o, i) => o.frequency.setTargetAtTime(rpm * [1, 0.5, 1.012][i], t, 0.12));
    this.engineFilter.frequency.setTargetAtTime(220 + rpm * 4, t, 0.1);
    // paddling for unpowered boats
    if (a.engine === 0 && Math.abs(a.throttle) > 0.2 && a.boatSpeed > 0.3) {
      this.paddleTimer -= dt;
      if (this.paddleTimer <= 0) { this.paddleTimer = 0.9; this.burst(620, 0.5, 0.2); }
    }
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      this.birdTimer = 0.6 + Math.random() * 3.5;
      if (a.night > 0.6) {
        // crickets and an occasional owl
        for (let i = 0; i < 5; i++) this.tone(4300, 4250, 0.03, 0.018 * a.forest, i * 0.06);
        if (Math.random() < 0.08) { this.tone(390, 350, 0.45, 0.06); this.tone(360, 330, 0.6, 0.06, 0.6); }
      } else if (a.rain < 0.2 && a.forest > 0.05) {
        const base = 2000 + Math.random() * 2600;
        const n = 2 + Math.floor(Math.random() * 5);
        for (let i = 0; i < n; i++) this.tone(base * (1 + Math.random() * 0.2), base * (0.7 + Math.random() * 0.6), 0.08, 0.035 * a.forest, i * 0.12);
      }
    }
  }
}
