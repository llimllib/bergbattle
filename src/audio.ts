// The soundtrack is BERGBATTLEYEAH (public/music/bergbattle-yeah.m4a), looping.
// Sound effects are synthesized with the Web Audio API: "piff" for snowball hits and a
// light ice crack.

const MUTE_KEY = "bergbattle.muted";
const MUSIC_VOLUME = 0.45;
const SFX_VOLUME = 0.55;
const SONG_URL = `${import.meta.env.BASE_URL}music/bergbattle-yeah.m4a`;

// --- Engine ---------------------------------------------------------------

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  muted: boolean;
  /** The soundtrack, streamed (not decoded up front) so it starts quickly. */
  private readonly song = new Audio(SONG_URL);
  /** Simple rate limiting so a wall of gatlings doesn't turn into static. */
  private readonly recent: Record<string, number[]> = {};
  private readonly listeners = new Set<() => void>();

  constructor() {
    let muted = false;
    try {
      muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch {
      // ignore
    }
    this.muted = muted;
    this.song.loop = true;
    this.song.preload = "auto";
    this.song.crossOrigin = "anonymous";
    // Browsers only allow audio after a user gesture: start on the first one.
    const unlock = () => {
      this.start();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("keydown", unlock);
  }

  onChange(fn: () => void): void {
    this.listeners.add(fn);
  }

  toggleMute(): void {
    this.muted = !this.muted;
    try {
      localStorage.setItem(MUTE_KEY, this.muted ? "1" : "0");
    } catch {
      // ignore
    }
    if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 1, this.ctx.currentTime, 0.05);
    for (const fn of this.listeners) fn();
  }

  private start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      void this.song.play().catch(() => {});
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 1;
    this.master.connect(ctx.destination);
    this.music = ctx.createGain();
    this.music.gain.value = MUSIC_VOLUME;
    this.music.connect(this.master);
    this.sfx = ctx.createGain();
    this.sfx.gain.value = SFX_VOLUME;
    this.sfx.connect(this.master);
    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // Route the soundtrack through the music gain, so mute and volume apply to it too.
    ctx.createMediaElementSource(this.song).connect(this.music);
    void this.song.play().catch(() => {});
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        void ctx.suspend();
        this.song.pause();
      } else {
        void ctx.resume();
        void this.song.play().catch(() => {});
      }
    });
  }

  dispose(): void {
    this.song.pause();
    void this.ctx?.close();
  }

  private env(t: number, peak: number, attack: number, decay: number, dest: AudioNode): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }

  private osc(
    type: OscillatorType,
    f: number,
    t: number,
    stop: number,
    dest: AudioNode,
  ): OscillatorNode {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.connect(dest);
    o.start(t);
    o.stop(stop);
    return o;
  }

  // --- Sound effects --------------------------------------------------------

  private allow(kind: string, perSecond: number): boolean {
    const ctx = this.ctx;
    if (!ctx || this.muted) return false;
    const now = ctx.currentTime;
    const list = (this.recent[kind] ??= []);
    while (list.length && list[0]! < now - 1) list.shift();
    if (list.length >= perSecond) return false;
    list.push(now);
    return true;
  }

  private noiseBurst(t: number, dest: AudioNode, duration: number): AudioBufferSourceNode {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noise;
    src.connect(dest);
    src.start(t, Math.random() * 0.5, duration);
    return src;
  }

  /** PIFF: a soft, puffy burst of snow. `volume` is 0..1 (distance falloff). */
  piff(volume = 1): void {
    if (volume <= 0.02 || !this.allow("piff", 14)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const pitch = 0.85 + Math.random() * 0.3;
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(2200 * pitch, t);
    bp.frequency.exponentialRampToValueAtTime(700 * pitch, t + 0.12);
    bp.Q.value = 0.9;
    bp.connect(this.env(t, 0.9 * volume, 0.003, 0.13, this.sfx));
    this.noiseBurst(t, bp, 0.2);
    // A tiny thump underneath so it feels like it landed.
    const o = this.osc(
      "sine",
      180 * pitch,
      t,
      t + 0.1,
      this.env(t, 0.35 * volume, 0.002, 0.06, this.sfx),
    );
    o.frequency.exponentialRampToValueAtTime(70, t + 0.07);
  }

  /** A light crack of ice: a couple of tiny crackles and a glassy tink. */
  crack(volume = 1): void {
    if (volume <= 0.02 || !this.allow("crack", 8)) return;
    const ctx = this.ctx!;
    const t = ctx.currentTime;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 3200;
    hp.connect(this.sfx);
    const clicks = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < clicks; i++) {
      const at = t + i * (0.012 + Math.random() * 0.02);
      const g = this.env(at, (0.5 - i * 0.08) * volume, 0.001, 0.02, hp);
      this.noiseBurst(at, g, 0.03);
    }
    const tink = 2600 + Math.random() * 1600;
    this.osc("sine", tink, t, t + 0.15, this.env(t + 0.005, 0.1 * volume, 0.002, 0.09, this.sfx));
    this.osc(
      "sine",
      tink * 1.51,
      t,
      t + 0.1,
      this.env(t + 0.005, 0.05 * volume, 0.002, 0.05, this.sfx),
    );
  }
}
