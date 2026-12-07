class PixelSoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  constructor() {
    try {
      this.muted = localStorage.getItem('ajedrez_pixel_muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem('ajedrez_pixel_muted', muted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'square',
    gainLevel = 0.08,
    delaySec = 0,
    slideToFreq?: number,
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + durationSec);
    }

    gain.gain.setValueAtTime(gainLevel, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + durationSec + 0.01);
  }

  public playMove(): void {
    this.tone(330, 0.06, 'triangle', 0.11, 0, 220);
  }

  public playCapture(): void {
    this.tone(180, 0.09, 'sawtooth', 0.11, 0, 95);
    this.tone(420, 0.05, 'square', 0.06, 0.02, 160);
  }

  public playCastle(): void {
    this.tone(290, 0.05, 'triangle', 0.1, 0, 240);
    this.tone(380, 0.06, 'triangle', 0.1, 0.07, 320);
  }

  public playCheck(): void {
    this.tone(587.33, 0.08, 'square', 0.09, 0);
    this.tone(880, 0.14, 'square', 0.09, 0.08);
  }

  public playGameStart(): void {
    this.tone(392, 0.08, 'square', 0.07, 0);
    this.tone(493.88, 0.08, 'square', 0.07, 0.08);
    this.tone(587.33, 0.14, 'square', 0.08, 0.16);
  }

  public playGameOver(win: boolean): void {
    if (win) {
      this.tone(523.25, 0.09, 'square', 0.08, 0);
      this.tone(659.25, 0.09, 'square', 0.08, 0.09);
      this.tone(783.99, 0.09, 'square', 0.08, 0.18);
      this.tone(1046.5, 0.24, 'square', 0.09, 0.27);
    } else {
      this.tone(392, 0.12, 'triangle', 0.09, 0);
      this.tone(349.23, 0.12, 'triangle', 0.09, 0.12);
      this.tone(293.66, 0.24, 'triangle', 0.09, 0.24);
    }
  }

  public playChatPing(): void {
    this.tone(740, 0.05, 'sine', 0.06, 0);
    this.tone(987.77, 0.07, 'sine', 0.06, 0.05);
  }

  public playAchievement(): void {
    this.tone(523.25, 0.07, 'square', 0.07, 0);
    this.tone(659.25, 0.07, 'square', 0.07, 0.07);
    this.tone(783.99, 0.07, 'square', 0.07, 0.14);
    this.tone(1046.5, 0.18, 'square', 0.08, 0.21);
  }

  public playMeow(): void {
    this.tone(560, 0.11, 'triangle', 0.1, 0, 820);
    this.tone(820, 0.22, 'triangle', 0.09, 0.1, 410);
  }
}

export const pixelSfx = new PixelSoundEngine();
