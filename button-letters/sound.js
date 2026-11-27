/* Original, short physical sounds. No files, autoplay, music, or animation loops. */
export class ButtonSounds {
  constructor() {
    this.enabled = false;
    this.context = null;
    this.voices = new Set();
    this.lastPlayed = new Map();
    this.lastSound = -Infinity;
    this.version = 0;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.context) { this.stop(); this.context.suspend().catch(() => {}); }
    });
  }

  async setEnabled(enabled) {
    const version = ++this.version;
    this.enabled = enabled;
    if (!enabled) {
      this.stop();
      if (this.context) await this.context.suspend().catch(() => {});
      return false;
    }
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) { this.enabled = false; return false; }
    try {
      if (!this.context || this.context.state === 'closed') {
        this.context = new Audio();
        this.master = this.context.createGain();
        this.master.gain.value = .28;
        const compressor = this.context.createDynamicsCompressor();
        compressor.threshold.value = -22;
        compressor.ratio.value = 5;
        compressor.attack.value = .003;
        compressor.release.value = .12;
        this.master.connect(compressor).connect(this.context.destination);
        this.noise = this.context.createBuffer(1, Math.ceil(this.context.sampleRate * .3), this.context.sampleRate);
        const data = this.noise.getChannelData(0);
        let previous = 0;
        for (let i = 0; i < data.length; i++) {
          previous = (previous + (Math.random() * 2 - 1) * .15) / 1.15;
          data[i] = previous * 2;
        }
      }
      await this.context.resume();
      if (version !== this.version || !this.enabled) return false;
      this.master.gain.setValueAtTime(.28, this.context.currentTime);
      return true;
    } catch { this.enabled = false; return false; }
  }

  stop() {
    if (this.master) this.master.gain.setValueAtTime(0, this.context.currentTime);
    for (const voice of this.voices) { try { voice.stop(); } catch {} }
    this.voices.clear();
  }

  track(source, nodes) {
    this.voices.add(source);
    source.onended = () => { this.voices.delete(source); source.disconnect(); nodes.forEach(node => node.disconnect()); };
  }

  tap(time, strength = .08, pitch = 780) {
    const ctx = this.context;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, time);
    osc.frequency.exponentialRampToValueAtTime(pitch * .48, time + .045);
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(strength, time + .002);
    gain.gain.exponentialRampToValueAtTime(.0001, time + .065);
    osc.connect(gain).connect(this.master);
    this.track(osc, [gain]);
    osc.start(time); osc.stop(time + .075);
    this.brush(time, .028, strength * .6, 1350);
  }

  brush(time, duration, strength, frequency) {
    const ctx = this.context;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = this.noise;
    filter.type = 'bandpass'; filter.frequency.value = frequency; filter.Q.value = .65;
    gain.gain.setValueAtTime(.0001, time);
    gain.gain.exponentialRampToValueAtTime(strength, time + Math.min(.018, duration * .2));
    gain.gain.exponentialRampToValueAtTime(.0001, time + duration);
    source.connect(filter).connect(gain).connect(this.master);
    this.track(source, [filter, gain]);
    source.start(time); source.stop(time + duration + .01);
  }

  play(kind = 'click', { hover = false } = {}) {
    if (!this.enabled || !this.context || document.hidden) return false;
    const now = performance.now();
    const cooldown = hover ? 900 : kind === 'shake' ? 900 : kind === 'scatter' ? 650 : kind === 'sew' ? 550 : 130;
    if (now - this.lastSound < 110 || now - (this.lastPlayed.get(kind) ?? -Infinity) < cooldown) return false;
    if (this.context.state !== 'running') {
      this.context.resume().then(() => { if (this.enabled && !document.hidden) this.play(kind, { hover }); }).catch(() => {});
      return false;
    }
    this.master.gain.setValueAtTime(.28, this.context.currentTime);
    this.lastSound = now; this.lastPlayed.set(kind, now);
    const time = this.context.currentTime + .006;
    if (kind === 'sew') {
      this.brush(time, .19, .15, 700);
      this.tap(time + .025, .025, 480); this.tap(time + .145, .018, 550);
    } else if (kind === 'scatter' || kind === 'shake' || kind === 'wiggle') {
      const count = kind === 'shake' ? 11 : kind === 'scatter' ? 7 : 3;
      for (let i = 0; i < count; i++) {
        const delay = i * (kind === 'wiggle' ? .034 : .045) + Math.random() * .012;
        this.tap(time + delay, (kind === 'shake' ? .085 : .05) * (1 - i / (count * 1.5)), 620 + Math.random() * 520);
      }
    } else this.tap(time, kind === 'bounce' ? .12 : .085, kind === 'bounce' ? 390 : 720);
    return true;
  }
}
