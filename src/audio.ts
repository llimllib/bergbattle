// All of Bergbattle's sound is synthesized with the Web Audio API: no audio files.
// One goofy song on a loop, plus "piff" (snowball hits) and a light ice crack.

const MUTE_KEY = "bergbattle.muted";
const MUSIC_VOLUME = 0.22;
const SFX_VOLUME = 0.55;

const BPM = 104;
const EIGHTH = 60 / BPM / 2;
const LOOKAHEAD = 0.15; // seconds of music scheduled ahead

/** MIDI note number from a name like "C4", "F#5", "Bb3". */
function midi(name: string): number {
  const m = /^([A-G])([#b]?)(\d)$/.exec(name);
  if (!m) throw new Error(`bad note ${name}`);
  const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1] as "C"];
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + base + acc;
}
const hz = (n: number) => 440 * 2 ** ((n - 69) / 12);

// --- The song -------------------------------------------------------------
// A relaxed, bouncy little tune in C. Each bar is 8 eighth notes; "r" is a rest.
type Bar = [chord: string, melody: [string, number][]];

const A: Bar[] = [
  [
    "C",
    [
      ["E5", 1],
      ["r", 1],
      ["C5", 1],
      ["r", 1],
      ["G4", 1],
      ["A4", 1],
      ["G4", 2],
    ],
  ],
  [
    "G7",
    [
      ["F5", 1],
      ["r", 1],
      ["D5", 1],
      ["r", 1],
      ["B4", 1],
      ["C5", 1],
      ["D5", 2],
    ],
  ],
  [
    "C",
    [
      ["E5", 1],
      ["G5", 1],
      ["E5", 1],
      ["C5", 1],
      ["D5", 2],
      ["C5", 2],
    ],
  ],
  [
    "F",
    [
      ["A4", 2],
      ["C5", 1],
      ["A4", 1],
      ["F4", 2],
      ["r", 2],
    ],
  ],
  [
    "C",
    [
      ["E5", 1],
      ["r", 1],
      ["C5", 1],
      ["r", 1],
      ["G4", 1],
      ["A4", 1],
      ["G4", 2],
    ],
  ],
  [
    "G7",
    [
      ["F5", 1],
      ["E5", 1],
      ["D5", 1],
      ["C5", 1],
      ["B4", 2],
      ["G4", 2],
    ],
  ],
  [
    "C",
    [
      ["C5", 1],
      ["E5", 1],
      ["G5", 1],
      ["E5", 1],
      ["D5", 1],
      ["B4", 1],
      ["G4", 2],
    ],
  ],
  [
    "C",
    [
      ["C5", 3],
      ["r", 1],
      ["G4", 1],
      ["E4", 1],
      ["C4", 2],
    ],
  ],
];
const B: Bar[] = [
  [
    "F",
    [
      ["A4", 1],
      ["A4", 1],
      ["C5", 1],
      ["F5", 1],
      ["E5", 2],
      ["C5", 2],
    ],
  ],
  [
    "C",
    [
      ["G4", 1],
      ["G4", 1],
      ["C5", 1],
      ["E5", 1],
      ["D5", 2],
      ["C5", 2],
    ],
  ],
  [
    "G7",
    [
      ["B4", 1],
      ["D5", 1],
      ["F5", 1],
      ["D5", 1],
      ["B4", 1],
      ["G4", 1],
      ["A4", 1],
      ["B4", 1],
    ],
  ],
  [
    "C",
    [
      ["C5", 2],
      ["E5", 2],
      ["G5", 2],
      ["r", 2],
    ],
  ],
  [
    "F",
    [
      ["F5", 1],
      ["E5", 1],
      ["D5", 1],
      ["C5", 1],
      ["A4", 2],
      ["C5", 2],
    ],
  ],
  [
    "C",
    [
      ["G5", 1],
      ["F5", 1],
      ["E5", 1],
      ["D5", 1],
      ["C5", 2],
      ["E5", 2],
    ],
  ],
  [
    "Dm",
    [
      ["D5", 2],
      ["F5", 1],
      ["E5", 1],
      ["D5", 1],
      ["B4", 1],
      ["G4", 2],
    ],
  ],
  [
    "C",
    [
      ["C5", 2],
      ["G4", 1],
      ["E4", 1],
      ["C4", 2],
      ["r", 2],
    ],
  ],
];
const SONG: Bar[] = [...A, ...B, ...A];

const CHORDS: Record<string, { root: string; fifth: string; stab: string[] }> = {
  C: { root: "C2", fifth: "G2", stab: ["E4", "G4", "C5"] },
  F: { root: "F2", fifth: "C3", stab: ["F4", "A4", "C5"] },
  G7: { root: "G2", fifth: "D3", stab: ["F4", "B4", "D5"] },
  Dm: { root: "D2", fifth: "A2", stab: ["F4", "A4", "D5"] },
};

type Voice = "marimba" | "tuba" | "stab" | "block" | "whistle";
interface NoteEvent {
  step: number; // eighth-note index within the loop
  voice: Voice;
  midi: number;
  len: number; // in eighths
}

function compose(): { events: NoteEvent[]; steps: number } {
  const events: NoteEvent[] = [];
  SONG.forEach(([chordName, melody], bar) => {
    const s0 = bar * 8;
    const chord = CHORDS[chordName]!;
    // Oom-pah: tuba on 1 and 3, a soft chord stab on 2 and 4, a woodblock tick on the "and" of 4.
    events.push({ step: s0, voice: "tuba", midi: midi(chord.root), len: 2 });
    events.push({ step: s0 + 4, voice: "tuba", midi: midi(chord.fifth), len: 2 });
    for (const beat of [2, 6]) {
      for (const n of chord.stab)
        events.push({ step: s0 + beat, voice: "stab", midi: midi(n), len: 1 });
    }
    events.push({ step: s0 + 7, voice: "block", midi: 0, len: 1 });
    let s = s0;
    for (const [name, len] of melody) {
      if (name !== "r") events.push({ step: s, voice: "marimba", midi: midi(name), len });
      s += len;
    }
  });
  const steps = SONG.length * 8;
  // A slide whistle "wheee" right before the tune loops around.
  events.push({ step: steps - 2, voice: "whistle", midi: 0, len: 2 });
  return { events, steps };
}

// --- Engine ---------------------------------------------------------------

export class GameAudio {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private music!: GainNode;
  private sfx!: GainNode;
  private noise!: AudioBuffer;
  muted: boolean;
  private readonly song = compose();
  private step = 0;
  private nextTime = 0;
  private timer: number | undefined;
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

    this.nextTime = ctx.currentTime + 0.1;
    this.timer = window.setInterval(() => this.schedule(), 25);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) void ctx.suspend();
      else void ctx.resume();
    });
  }

  dispose(): void {
    if (this.timer !== undefined) clearInterval(this.timer);
    void this.ctx?.close();
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    // If we fell behind (tab was throttled), skip ahead rather than playing a pile-up.
    if (this.nextTime < ctx.currentTime - 0.1) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + LOOKAHEAD) {
      for (const e of this.song.events) {
        if (e.step === this.step) this.play(e, this.nextTime);
      }
      this.step = (this.step + 1) % this.song.steps;
      this.nextTime += EIGHTH * (this.step % 2 ? 1.08 : 0.92); // a lazy little swing
    }
  }

  private play(e: NoteEvent, t: number): void {
    const f = hz(e.midi);
    const dur = e.len * EIGHTH;
    switch (e.voice) {
      case "marimba":
        this.marimba(f, t, 0.5);
        break;
      case "stab":
        this.marimba(f, t, 0.12, 0.25);
        break;
      case "tuba":
        this.tuba(f, t, dur);
        break;
      case "block":
        this.woodblock(t);
        break;
      case "whistle":
        this.slideWhistle(t, dur);
        break;
    }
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

  /** Woody plink: a sine with a quick bright overtone. */
  private marimba(f: number, t: number, peak: number, decay = 0.5): void {
    this.osc("sine", f, t, t + decay + 0.05, this.env(t, peak, 0.004, decay, this.music));
    this.osc("sine", f * 4, t, t + 0.1, this.env(t, peak * 0.18, 0.002, 0.06, this.music));
  }

  /** A soft, slightly blatty tuba. */
  private tuba(f: number, t: number, dur: number): void {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 520;
    lp.connect(this.music);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55, t + 0.03);
    g.gain.setTargetAtTime(0.0001, t + dur * 0.55, 0.07);
    g.connect(lp);
    for (const type of ["triangle", "square"] as const) {
      const o = this.osc(type, f * 0.97, t, t + dur + 0.4, g);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.06); // the little "bwuh" scoop
      if (type === "square") o.detune.value = 4;
    }
  }

  private woodblock(t: number): void {
    this.osc("sine", 1250, t, t + 0.08, this.env(t, 0.12, 0.002, 0.05, this.music));
  }

  /** Wheee! */
  private slideWhistle(t: number, dur: number): void {
    const ctx = this.ctx!;
    const g = this.env(t, 0.12, 0.05, dur, this.music);
    const o = this.osc("sine", 700, t, t + dur + 0.1, g);
    o.frequency.exponentialRampToValueAtTime(1600, t + dur * 0.9);
    const vib = ctx.createOscillator();
    vib.frequency.value = 7;
    const depth = ctx.createGain();
    depth.gain.value = 18;
    vib.connect(depth).connect(o.frequency);
    vib.start(t);
    vib.stop(t + dur + 0.1);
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
