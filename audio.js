// 舒缓圣诞钢琴 BGM 与电影感触发音效（纯 Web Audio API 合成，零外部依赖）

const NOTE = {
  G3: 196.00, A3: 220.00, B3: 246.94,
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, Fs5: 739.99, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50, D6: 1174.66, E6: 1318.51
};

// 舒缓温柔的圣诞钢琴编曲（Silent Night + 浪漫冬夜和弦分解）
const PIANO_SCORE = [
  // Silent Night 温柔钢琴主旋律
  ['G4', 0.85, ['C4', 'E4']], ['A4', 0.30, null], ['G4', 0.55, null], ['E4', 1.45, ['C4', 'G3']],
  ['G4', 0.85, ['C4', 'E4']], ['A4', 0.30, null], ['G4', 0.55, null], ['E4', 1.45, ['C4', 'G3']],
  ['D5', 1.05, ['G3', 'B3', 'F4']], ['D5', 0.55, null], ['B4', 1.45, ['G3', 'D4']],
  ['C5', 1.05, ['C4', 'E4', 'G4']], ['C5', 0.55, null], ['G4', 1.45, ['C4', 'E4']],
  ['A4', 1.00, ['F4', 'A3', 'C4']], ['A4', 0.55, null], ['C5', 0.85, ['F4']], ['B4', 0.30, null], ['A4', 0.55, null],
  ['G4', 0.85, ['C4', 'E4']], ['A4', 0.30, null], ['G4', 0.55, null], ['E4', 1.45, ['C4', 'G3']],
  ['D5', 1.00, ['G3', 'B3', 'F4']], ['D5', 0.55, null], ['F5', 0.85, ['G3']], ['D5', 0.30, null], ['B4', 0.55, null],
  ['C5', 1.45, ['C4', 'E4', 'G4']], ['E5', 1.35, ['C4', 'G4']],
  ['C5', 0.85, ['C4', 'G3']], ['G4', 0.55, null], ['E4', 0.85, null],
  ['G4', 0.85, ['G3', 'B3']], ['F4', 0.35, null], ['D4', 0.65, null], ['C4', 2.20, ['C4', 'E4', 'G4']],
  [null, 0.75, null]
];

export class ChristmasAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.delay = null;
    this.isPlaying = false;
    this.muted = false;
    this.step = 0;
    this.timer = null;

    // 自定义背景音乐状态（支持本地上传 Blob、同目录 bgm.mp3 或在线直链）
    this.customAudio = null;
    this.customBgmUrl = null;
    this.customBgmName = '';
    this.isObjectUrl = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.58;

    // 柔和音乐厅延迟混响
    this.delay = this.ctx.createDelay(0.6);
    this.delay.delayTime.value = 0.28;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.3;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200;

    this.delay.connect(lp);
    lp.connect(fb);
    fb.connect(this.delay);
    lp.connect(this.master);
    this.master.connect(this.ctx.destination);
  }

  _stopBuiltInPianoLoop() {
    if (this.timer) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  setCustomBgm(srcUrl, displayName = '自定义音乐', isObjectUrl = false, onFallback = null) {
    this._stopBuiltInPianoLoop();
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.src = '';
      this.customAudio = null;
    }
    if (this.isObjectUrl && this.customBgmUrl) {
      try { URL.revokeObjectURL(this.customBgmUrl); } catch { /* ignore */ }
    }

    this.customBgmUrl = srcUrl;
    this.customBgmName = displayName;
    this.isObjectUrl = isObjectUrl;

    const el = new Audio();
    el.src = srcUrl;
    el.loop = true;
    el.preload = 'auto';
    el.volume = 0.65;
    el.addEventListener('error', () => {
      // 音频加载失败时自动降级回内置钢琴曲，避免静音
      if (this.customAudio === el) {
        this.clearCustomBgm();
        if (typeof onFallback === 'function') onFallback();
      }
    });
    this.customAudio = el;

    if (this.isPlaying && !this.muted) {
      el.play().catch(() => { /* 等待用户下一次手势触发 */ });
    }
  }

  clearCustomBgm() {
    if (this.customAudio) {
      this.customAudio.pause();
      this.customAudio.src = '';
      this.customAudio = null;
    }
    if (this.isObjectUrl && this.customBgmUrl) {
      try { URL.revokeObjectURL(this.customBgmUrl); } catch { /* ignore */ }
    }
    this.customBgmUrl = null;
    this.customBgmName = '';
    this.isObjectUrl = false;

    if (this.isPlaying && !this.muted && !this.timer) {
      this.init();
      this._tick();
    }
  }

  startBgm() {
    this.init();
    this.isPlaying = true;
    this.muted = false;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(0.58, this.ctx.currentTime, 0.18);
    }

    if (this.customAudio) {
      this._stopBuiltInPianoLoop();
      this.customAudio.volume = 0.65;
      this.customAudio.play().catch(() => {
        // 若自定义音频播放受阻则保底启用内置钢琴
        if (!this.timer) this._tick();
      });
    } else if (this.ctx && !this.timer) {
      this._tick();
    }
  }

  toggleBgm() {
    this.init();
    if (this.isPlaying && !this.muted) {
      this.muted = true;
      if (this.master && this.ctx) {
        this.master.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.14);
      }
      if (this.customAudio) this.customAudio.pause();
      return false;
    }

    this.muted = false;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(0.58, this.ctx.currentTime, 0.18);
    }
    this.isPlaying = true;
    if (this.customAudio) {
      this._stopBuiltInPianoLoop();
      this.customAudio.play().catch(() => {});
    } else if (this.ctx && !this.timer) {
      this._tick();
    }
    return true;
  }

  _tick() {
    if (!this.isPlaying || this.customAudio) {
      this.timer = null;
      return;
    }
    const [melody, dur, chord] = PIANO_SCORE[this.step % PIANO_SCORE.length];
    this.step = (this.step + 1) % PIANO_SCORE.length;

    if (!this.muted && this.ctx && this.ctx.state === 'running') {
      if (melody && NOTE[melody]) {
        this._playPianoNote(NOTE[melody], 0.14, Math.max(1.4, dur * 1.9));
      }
      if (chord) {
        chord.forEach((n, idx) => {
          if (NOTE[n]) {
            window.setTimeout(() => {
              this._playPianoNote(NOTE[n], 0.055, 2.4);
            }, idx * 32);
          }
        });
      }
    }

    this.timer = window.setTimeout(() => this._tick(), dur * 1000);
  }

  // 温暖舒缓的电钢/毡音钢琴音色
  _playPianoNote(freq, vol = 0.12, decay = 1.8) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();

    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(2600, freq * 5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 1.6), now + decay * 0.7);

    const g2 = this.ctx.createGain();
    g2.gain.value = 0.16;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + decay);

    osc1.connect(filter);
    osc2.connect(g2);
    g2.connect(filter);
    filter.connect(gain);
    gain.connect(this.master);
    gain.connect(this.delay);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + decay + 0.06);
    osc2.stop(now + decay + 0.06);
  }

  playStarAwaken() {
    this.init();
    if (!this.ctx || this.muted) return;
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.09, 2.1), i * 110);
    });
  }

  playGatherSwell() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    [392.0, 523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.075, 1.8), i * 140);
    });
  }

  playSleighBell() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [2520, 3260, 4280, 5420].forEach((f, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f + (Math.random() - 0.5) * 120, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.02 / (i + 1), now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.master);
      gain.connect(this.delay);
      osc.start(now);
      osc.stop(now + 0.3);
    });
  }

  playCrownResonance() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98, 2093.0].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.11, 2.8), i * 55);
    });

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(44, now + 0.7);
    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(0.16, now + 0.03);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.8);
    sub.connect(subGain);
    subGain.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.85);
  }

  playBellOrnament() {
    this.playSleighBell();
    window.setTimeout(() => this.playSleighBell(), 110);
  }

  playMeteorChime() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    [1567.98, 1318.51, 1046.5, 783.99].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.085, 1.5), i * 65);
    });
  }

  playGiftOpen() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.1, 1.9), i * 70);
    });
  }

  playMagicSwirl() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    [440, 587.33, 739.99, 880, 1174.66].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.08, 1.6), i * 52);
    });
  }

  // 轻拂圣诞树：根据高度奏出轻柔五声音阶星光竖琴
  playHarpNote(heightNorm = 0.5) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const scale = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51, 1567.98];
    const idx = Math.max(0, Math.min(scale.length - 1, Math.floor(heightNorm * scale.length)));
    this._playPianoNote(scale[idx], 0.048, 0.95);
  }

  // 双击星空放烟花
  playFireworkPop() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(160, now);
    sub.frequency.exponentialRampToValueAtTime(48, now + 0.35);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
    sub.connect(g);
    g.connect(this.master);
    sub.start(now);
    sub.stop(now + 0.45);
    this._playPianoNote(1046.5 + Math.random() * 520, 0.06, 1.1);
  }

  // 集齐彩蛋终极浪漫庆典和弦
  playFinaleFanfare() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98, 2093.0];
    notes.forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.11, 2.6), i * 80);
    });
  }

  // 【星光八音盒 · 12 拍接力】弹出《Jingle Bells》经典副歌音符
  playMelodyStep(stepIdx = 0) {
    this.init();
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const jingle = [
      659.25, 659.25, 659.25, // E5 E5 E5
      659.25, 659.25, 659.25, // E5 E5 E5
      659.25, 783.99, 523.25, 587.33, 659.25, // E5 G5 C5 D5 E5
      1046.50 // 终拍高音 C6 绽放
    ];
    const freq = jingle[stepIdx % jingle.length];
    this._playPianoNote(freq, 0.15, 1.45);
    this._playPianoNote(freq * 2, 0.045, 0.9);
    if (stepIdx % jingle.length === jingle.length - 1) {
      [523.25, 659.25, 783.99, 1318.51, 1567.98].forEach((f, i) => {
        window.setTimeout(() => this._playPianoNote(f, 0.1, 2.2), (i + 1) * 65);
      });
    }
  }

  // 仙女棒手绘花火微光音
  playSparklerFizz() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const f = 1760 + Math.random() * 1400;
    this._playPianoNote(f, 0.022, 0.35);
  }

  // 小雪人俏皮跳跃音
  playSnowmanBoing() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    [392.0, 523.25, 659.25, 783.99].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.075, 0.8), i * 45);
    });
  }

  // 纸飞机起飞风铃上行音
  playPaperPlane() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    [587.33, 739.99, 880.0, 1174.66, 1479.98].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.085, 1.7), i * 68);
    });
  }

  // 刮刮卡揭晓 / 愿望勾选叮咚音
  playScratchReveal() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.09, 1.5), i * 55);
    });
  }

  // 拆启红色烤漆火漆印信封：清脆火漆开启轻响 + 梦幻竖琴上行琶音
  playEnvelopeUnseal() {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    // 轻巧清脆的火漆印开启泛音
    const pop = this.ctx.createOscillator();
    const popGain = this.ctx.createGain();
    pop.type = 'triangle';
    pop.frequency.setValueAtTime(540, now);
    pop.frequency.exponentialRampToValueAtTime(190, now + 0.09);
    popGain.gain.setValueAtTime(0.001, now);
    popGain.gain.linearRampToValueAtTime(0.11, now + 0.012);
    popGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);
    pop.connect(popGain);
    popGain.connect(this.master);
    pop.start(now);
    pop.stop(now + 0.12);

    // 璀璨圣诞风铃 + 竖琴上行琶音
    this.playSleighBell();
    [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      window.setTimeout(() => this._playPianoNote(f, 0.09, 2.0), 80 + i * 72);
    });
  }
}
