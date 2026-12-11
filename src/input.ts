export class Input {
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  /** Accumulated wheel delta since last frame. */
  zoom = 0;

  constructor(target: Window) {
    target.addEventListener("keydown", (e) => {
      if (!e.repeat) this.pressed.add(e.code);
      this.down.add(e.code);
      if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
    });
    target.addEventListener("keyup", (e) => this.down.delete(e.code));
    target.addEventListener("blur", () => this.down.clear());
    target.addEventListener(
      "wheel",
      (e) => {
        this.zoom += Math.sign(e.deltaY);
        e.preventDefault();
      },
      { passive: false },
    );
  }

  held(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  /** True only on the frame the key went down. */
  tapped(code: string): boolean {
    return this.pressed.has(code);
  }

  axis(neg: string[], pos: string[]): number {
    return (this.held(...pos) ? 1 : 0) - (this.held(...neg) ? 1 : 0);
  }

  endFrame(): void {
    this.pressed.clear();
    this.zoom = 0;
  }
}
