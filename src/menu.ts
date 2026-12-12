import { ENEMY_MODELS, ENEMY_STATS, type EnemyKind } from "./enemies";
import { loadFound } from "./save";
import { thumbnail } from "./thumbs";
import { SHOP_ORDER, TOWER_INFO, TOWER_ORDER, type TowerKind, createTower } from "./towers";

/** Cache rendered pictures: they only need drawing once per page load. */
const pictures = new Map<string, string>();
function picture(key: string, make: () => string): string {
  let url = pictures.get(key);
  if (!url) {
    url = make();
    pictures.set(key, url);
  }
  return url;
}

const towerPicture = (kind: TowerKind, found: boolean) =>
  picture(`${kind}:${found}`, () =>
    thumbnail(createTower(kind).root, { silhouette: !found, yaw: 0.6 }),
  );
const enemyPicture = (kind: EnemyKind) =>
  picture(`enemy:${kind}`, () => thumbnail(ENEMY_MODELS[kind]().model, { yaw: 0.9 }));

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  cls?: string,
  html?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

/** A modal panel over the title screen. */
export class MenuPanel {
  readonly el = h("div", "menu-panel");
  private readonly body = h("div", "menu-body");
  private readonly titleEl = h("h2");

  constructor(private readonly onClose: () => void) {
    const head = h("div", "menu-head");
    const close = h("button", "menu-close", "✕");
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => this.close());
    head.append(this.titleEl, close);
    this.el.append(head, this.body);
    this.el.addEventListener("pointerdown", (e) => e.stopPropagation());
  }

  get open(): boolean {
    return this.el.isConnected;
  }

  close(): void {
    this.el.remove();
    this.onClose();
  }

  showWeapons(parent: HTMLElement): void {
    this.titleEl.textContent = "Weapons";
    const found = loadFound();
    const total = TOWER_ORDER.length + SHOP_ORDER.length;
    const known = TOWER_ORDER.length + SHOP_ORDER.filter((k) => found.has(k)).length;
    this.body.replaceChildren(
      h("p", "menu-sub", `You've found <b>${known}</b> of ${total} weapons.`),
      h("h3", "", "Starting defenses"),
      this.grid(TOWER_ORDER.map((k) => this.weaponCard(k, true))),
      h("h3", "", "Puffin Peddler wares"),
      h(
        "p",
        "menu-sub",
        "The Puffin Peddler sails up after every third wave. Buy a weapon from him to add it to your field guide.",
      ),
      this.grid(SHOP_ORDER.map((k) => this.weaponCard(k, found.has(k)))),
    );
    parent.append(this.el);
  }

  private grid(cards: HTMLElement[]): HTMLElement {
    const g = h("div", "card-grid");
    g.append(...cards);
    return g;
  }

  private weaponCard(kind: TowerKind, found: boolean): HTMLElement {
    const info = TOWER_INFO[kind];
    const card = h("div", found ? "card" : "card locked");
    const img = h("img");
    img.src = towerPicture(kind, found);
    img.alt = found ? info.name : "Undiscovered weapon";
    const text = h("div", "card-text");
    if (!found) {
      text.append(
        h("b", "", "???"),
        h("p", "", "Not found yet. Keep an eye out for the Puffin Peddler."),
      );
    } else {
      const facts = [`🐟 ${info.cost} to build`];
      if (info.unlock) facts.push(`🐟 ${info.unlock} to unlock`);
      if (info.range) facts.push(`range ${info.range}`);
      text.append(
        h("b", "", info.name),
        h("div", "facts", facts.join(" · ")),
        h("p", "", info.blurb),
      );
    }
    card.append(img, text);
    return card;
  }

  private page = 0;

  showHowToPlay(parent: HTMLElement): void {
    this.titleEl.textContent = "How to Play";
    this.page = 0;
    this.renderPage();
    parent.append(this.el);
  }

  private renderPage(): void {
    const pages = HOW_TO_PLAY;
    const p = pages[this.page]!;
    const content = h("div", "lesson");
    content.append(h("h3", "", `${this.page + 1}. ${p.title}`), h("div", "lesson-body", p.html));
    if (p.enemies) {
      content.append(
        this.grid(
          p.enemies.map(([kind, tip]) => {
            const card = h("div", "card");
            const img = h("img");
            img.src = enemyPicture(kind);
            img.alt = ENEMY_STATS[kind].name;
            const text = h("div", "card-text");
            text.append(h("b", "", ENEMY_STATS[kind].name), h("p", "", tip));
            card.append(img, text);
            return card;
          }),
        ),
      );
    }
    const nav = h("div", "lesson-nav");
    const back = h("button", "menu-btn", "← Back");
    back.disabled = this.page === 0;
    back.addEventListener("click", () => {
      this.page--;
      this.renderPage();
    });
    const dots = h("div", "dots");
    pages.forEach((_, i) => dots.append(h("span", i === this.page ? "dot on" : "dot")));
    const last = this.page === pages.length - 1;
    const next = h("button", "menu-btn primary", last ? "Got it!" : "Next →");
    next.addEventListener("click", () => {
      if (last) {
        this.close();
        return;
      }
      this.page++;
      this.renderPage();
    });
    nav.append(back, dots, next);
    this.body.replaceChildren(content, nav);
    this.body.scrollTop = 0;
  }
}

interface Lesson {
  title: string;
  html: string;
  enemies?: [EnemyKind, string][];
}

const k = (s: string) => `<kbd>${s}</kbd>`;

const HOW_TO_PLAY: Lesson[] = [
  {
    title: "Your berg",
    html: `
      <p>You're a penguin in an orange bandanna, and this iceberg is your fortress. Raiders want to
      chew it to pieces. Hold out for as many waves as you can.</p>
      <ul>
        <li>${k("W")} / ${k("S")} waddle forward and back, ${k("A")} / ${k("D")} turn.</li>
        <li>The camera follows from above and behind. Scroll the mouse wheel to zoom.</li>
        <li>The blue bar at the top is your berg's health. If it runs out, the berg has fallen!</li>
      </ul>`,
  },
  {
    title: "Building defenses",
    html: `
      <ul>
        <li>Press ${k("1")}–${k("8")} (or click the buttons at the bottom) to pick a defense.</li>
        <li>Move the mouse over the deck: a <b style="color:#66ff99">green</b> square means you can
        build there, <b style="color:#ff6666">red</b> means you can't.</li>
        <li>You build with your flippers, so you can only build inside the <b style="color:#ff9a4a">orange
        ring</b> around you. Waddle over to build somewhere else.</li>
        <li>Click to build. Right-click a defense to sell it for two thirds of what it cost.</li>
        <li>Some defenses only fit on the edge of the berg (Avalanche Chute), or the front edge
        (Spiked Prow).</li>
        <li>Everything costs 🐟 fish. You earn fish by sinking raiders and surviving waves. A
        Fishing Hole catches more.</li>
      </ul>`,
  },
  {
    title: "Raiders",
    html: `
      <ul>
        <li>Raiders arrive in waves. The countdown at the top tells you when the next one comes;
        press ${k("N")} to call it early if you're ready.</li>
        <li>The radar in the top-right corner shows raiders on their way.</li>
        <li>When raiders reach the berg they grab on and gnaw away at its health until you sink
        them. Defenses that knock them off the hull (Avalanche Chute, Snow Golem, Foghorn) are
        very handy.</li>
      </ul>`,
  },
  {
    title: "Sailing the berg",
    html: `
      <ul>
        <li>Walk to the ice wheel and press ${k("E")} to take the helm.</li>
        <li>${k("A")} / ${k("D")} turn the wheel, ${k("W")} / ${k("S")} set the throttle, ${k("Space")}
        stops everything, ${k("E")} lets go. The wheel and throttle stay where you leave them.</li>
        <li>Why sail? Ram raiders with a Spiked Prow, outrun slow rafts, leave raiders behind
        chasing a decoy, and Fishing Holes catch fish twice as fast while you're moving.</li>
        <li>Harpoon Stations are manned the same way: walk up, press ${k("E")}, aim with the mouse
        and click to fire.</li>
      </ul>`,
  },
  {
    title: "The Puffin Peddler",
    html: `
      <ul>
        <li>After every third wave, a puffin merchant sails up beside the berg. He stays for the
        break and sets sail when the next wave starts, so don't press ${k("N")} until you're done shopping!</li>
        <li>He offers three new weapons. Buying one unlocks it for the rest of the game. It shows
        up in a second row of buttons, picked with ${k("Shift")} + a number.</li>
        <li>He also sells Snow Patches that repair your berg.</li>
        <li>Everything you buy goes into your Weapons field guide on the start screen.</li>
      </ul>`,
  },
  {
    title: "Know your enemy",
    html: `<p>Tips for each kind of raider:</p>`,
    enemies: [
      ["raft", "Slow and sturdy. Your bread-and-butter target."],
      ["kayak", "Quick but fragile. Snowball Blasters handle them."],
      [
        "otter",
        "Come in packs. Splash damage (Ice Cannon, Penguin Catapult) sinks several at once.",
      ],
      ["narwhal", "Charge at full speed and hit hard on arrival. Slow them down early."],
      [
        "icebreaker",
        "Armored: small hits barely scratch it. Use big hitters like Harpoons and Cannons.",
      ],
      [
        "skua",
        "Fly over the deck dropping bombs. Cannons, mortars and catapults can't aim that high: use Blasters, Gatlings, Frost Sprayers, Freeze Bombs, Aurora Lanterns, Ice Lenses, Harpoons or barracks troops.",
      ],
      ["warlord", "Leads every fifth wave. Enormous, armored, and very angry."],
    ],
  },
];
