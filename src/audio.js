/* Процедурный звук: ветер, музыкальная шкатулка и звонки на WebAudio. */
export const AudioEngine = {
  ctx: null, master: null, muted: false, musicTimer: null, step: 0, nextNoteTime: 0,

  init() {
    if (this.ctx) { this.ctx.resume(); return }
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return
    this.ctx = new AC()
    this.master = this.ctx.createGain(); this.master.gain.value = 0.85
    this.master.connect(this.ctx.destination)
    this._wind(); this._startMusic()
  },
  toggle() {
    this.muted = !this.muted
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.85
    return this.muted
  },
  _wind() {
    const ctx = this.ctx
    const len = ctx.sampleRate * 3
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 380
    const g = ctx.createGain(); g.gain.value = 0.045
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.09
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.02
    lfo.connect(lfoG); lfoG.connect(g.gain)
    src.connect(filt); filt.connect(g); g.connect(this.master)
    src.start(); lfo.start()
  },
  _note(freq, t, vol = 0.12, dur = 1.1, type = 'sine', dest) {
    const ctx = this.ctx
    const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 3
    const g = ctx.createGain(); const g2 = ctx.createGain()
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur)
    g2.gain.setValueAtTime(vol * 0.28, t); g2.gain.exponentialRampToValueAtTime(0.0004, t + dur * 0.45)
    o.connect(g); o2.connect(g2); g2.connect(g)
    g.connect(dest || this.master)
    o.start(t); o.stop(t + dur + 0.05); o2.start(t); o2.stop(t + dur * 0.5)
  },
  _startMusic() {
    // Оригинальный вальс музыкальной шкатулки в до-мажоре
    const N = { C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99, A5: 880.0, C6: 1046.5, D6: 1174.66, E6: 1318.51, G4: 392.0, A4: 440.0, F4: 349.23, C4: 261.63, E4: 329.63, G3: 196.0, A3: 220.0, F3: 174.61 }
    const melody = [
      'E5', 'G5', 'A5', 'G5', 'E5', 'G5', 'C6', 'A5',
      'G5', 'E5', 'D5', 'E5', 'G5', 'E5', 'D5', null,
      'E5', 'G5', 'A5', 'C6', 'D6', 'C6', 'A5', 'G5',
      'A5', 'G5', 'E5', 'D5', 'E5', 'G5', 'C6', null,
    ]
    const bass = ['C4', 'A3', 'F4', 'G4']
    this.nextNoteTime = this.ctx.currentTime + 0.15
    this.musicTimer = setInterval(() => {
      if (!this.ctx) return
      while (this.nextNoteTime < this.ctx.currentTime + 0.6) {
        const s = this.step % 32
        const m = melody[s]
        if (m) this._note(N[m], this.nextNoteTime, 0.085, 1.3)
        if (s % 8 === 0) this._note(N[bass[Math.floor(s / 8)]], this.nextNoteTime, 0.045, 2.2, 'triangle')
        if (s % 4 === 2) this._note(N[bass[Math.floor(s / 8)]] * 2, this.nextNoteTime, 0.03, 1.4)
        this.nextNoteTime += 0.46
        this.step++
      }
    }, 180)
  },
  _each(freqs, gap = 0.11, vol = 0.12, type = 'sine') {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    freqs.forEach((f, i) => this._note(f, t + i * gap, vol, 1.2, type))
  },
  collect() { this._each([1318.51, 1046.5, 1567.98], 0.07, 0.09) },
  chime() { this._each([523.25, 659.25, 783.99, 1046.5], 0.09, 0.13) },
  questDone() { this._each([392.0, 523.25, 659.25, 783.99, 1046.5], 0.12, 0.12, 'triangle') },
  talk() { this._each([740], 0, 0.025, 'triangle') },
  bell() { this._each([392.0, 329.63, 392.0], 0.85, 0.22) },
  pop() {
    if (!this.ctx) return
    const ctx = this.ctx, t = ctx.currentTime
    const len = ctx.sampleRate * 0.35
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2)
    const src = ctx.createBufferSource(); src.buffer = buf
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(180, t + 0.3)
    const g = ctx.createGain(); g.gain.value = 0.5
    src.connect(f); f.connect(g); g.connect(this.master); src.start()
    this._note(95, t, 0.3, 0.3, 'sine')
  },
  crunch() {
    if (!this.ctx || this.muted) return
    const ctx = this.ctx, t = ctx.currentTime
    const len = ctx.sampleRate * 0.09
    const buf = ctx.createBuffer(1, len, ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len)
    const src = ctx.createBufferSource(); src.buffer = buf
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400
    const g = ctx.createGain(); g.gain.value = 0.05
    src.connect(f); f.connect(g); g.connect(this.master); src.start(t)
  },
}
