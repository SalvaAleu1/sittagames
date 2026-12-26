/** Match sounds, made on the phone so there is nothing to download. */
export class Sound {
  private c?: AudioContext; private crowd?: GainNode; muted = false;
  start() {
    if (this.c) { this.c.resume(); return; } if (typeof AudioContext === "undefined") return;
    const c = (this.c = new AudioContext()), b = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.97 + (Math.random() * 2 - 1) * 0.03; d[i] = l * 9 * (0.75 + 0.25 * Math.sin((i / d.length) * Math.PI * 6)); }
    const s = c.createBufferSource(); s.buffer = b; s.loop = true; const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 620; f.Q.value = 0.5; this.crowd = c.createGain(); this.crowd.gain.value = 0.05; s.connect(f).connect(this.crowd).connect(c.destination); s.start(); this.mute(this.muted);
  }
  mute(m: boolean) { this.muted = m; if (this.c) { if (m) this.c.suspend(); else this.c.resume(); } }
  excite(level: number) { const c = this.c; if (c && this.crowd) this.crowd.gain.setTargetAtTime(0.035 + level * 0.1, c.currentTime, 0.4); }
  roar() { const c = this.c; if (c && this.crowd) { const g = this.crowd.gain; g.cancelScheduledValues(c.currentTime); g.setTargetAtTime(0.5, c.currentTime, 0.06); g.setTargetAtTime(0.06, c.currentTime + 2.4, 1); } }
  kick(hard: boolean) { const c = this.c; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.setValueAtTime(hard ? 190 : 140, t); o.frequency.exponentialRampToValueAtTime(50, t + 0.09); g.gain.setValueAtTime(hard ? 0.5 : 0.22, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.13); }
  tick() { const c = this.c; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime; o.frequency.value = 880; g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.08); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.09); }
  whistle(n = 1) { const c = this.c; if (!c) return; for (let i = 0; i < n; i++) { const t = c.currentTime + i * 0.38, o = c.createOscillator(), w = c.createOscillator(), wg = c.createGain(), g = c.createGain(); o.type = "square"; o.frequency.value = 2350; w.frequency.value = 34; wg.gain.value = 160; w.connect(wg).connect(o.frequency); const len = i === n - 1 ? 0.45 : 0.2; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.06, t + 0.02); g.gain.setValueAtTime(0.06, t + len - 0.05); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g).connect(c.destination); o.start(t); w.start(t); o.stop(t + len); w.stop(t + len); } }
  close() { this.c?.close(); this.c = undefined; }
}
