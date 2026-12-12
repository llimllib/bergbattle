import { HATS, HEADBANDS, headbandTexture } from "./cosmetics";
import { CREATURES, SPECIES_ORDER, type Species, isUnlocked } from "./creatures";
import { ENEMY_MODELS, ENEMY_STATS, type EnemyKind } from "./enemies";
import { Penguin } from "./penguin";
import { loadCosmetics, loadFound, loadKnownMerges, loadLook, loadStats, saveLook } from "./save";
import { thumbnail } from "./thumbs";
import {
  MERGES,
  SHOP_ORDER,
  TOWER_INFO,
  TOWER_ORDER,
  type TowerKind,
  createTower,
  mergeKnown,
} from "./towers";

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
    const knownMerges = loadKnownMerges();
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
      h("h3", "", "Merges"),
      h(
        "p",
        "menu-sub",
        "Pick a defense and click it onto a matching one to merge them into something better. Every recipe starts out secret: experiment, or buy a rumor from the Puffin Peddler.",
      ),
      this.grid(
        MERGES.map((m) => {
          const revealed = mergeKnown(m, knownMerges);
          const card = this.weaponCard(m.result, revealed);
          if (revealed) {
            const facts = card.querySelector(".facts");
            if (facts) {
              facts.textContent = `${TOWER_INFO[m.parts[0]].name} + ${TOWER_INFO[m.parts[1]].name}`;
            }
          } else {
            const text = card.querySelector(".card-text");
            text?.replaceChildren(
              h("b", "", "??? + ???"),
              h("p", "", "A secret recipe. Try merging defenses, or ask the Puffin Peddler."),
            );
          }
          return card;
        }),
      ),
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

  showWardrobe(parent: HTMLElement): void {
    this.titleEl.textContent = "Wardrobe";
    this.renderWardrobe();
    parent.append(this.el);
  }

  private renderWardrobe(): void {
    const stats = loadStats();
    const found = loadCosmetics();
    const saved = loadLook();
    const look = {
      species: (saved.species in CREATURES && isUnlocked(saved.species as Species, stats)
        ? saved.species
        : "penguin") as Species,
      headband:
        saved.headband === "orange" || found.has(`band:${saved.headband}`)
          ? saved.headband
          : "orange",
      hat: saved.hat === "none" || found.has(`hat:${saved.hat}`) ? saved.hat : "none",
    };
    const choose = (change: Partial<typeof look>) => {
      saveLook({ ...look, ...change });
      const scroll = this.body.scrollTop;
      this.renderWardrobe();
      this.body.scrollTop = scroll;
    };

    // Left: the big preview.
    const preview = h("div", "wardrobe-preview");
    const img = h("img");
    img.src = picture(`look:${look.species}:${look.headband}:${look.hat}`, () => {
      const p = new Penguin({ look });
      p.animate(0, 0, false, 0);
      p.root.position.set(0, 0, 0);
      return thumbnail(p.root, { size: 300, yaw: 0.55 });
    });
    const info = CREATURES[look.species];
    preview.append(img, h("b", "", info.name), h("p", "", info.perk));

    // Right: the choices.
    const choices = h("div", "wardrobe-choices");
    choices.append(h("h3", "", "Creature"));
    choices.append(
      this.grid(
        SPECIES_ORDER.map((sp) => {
          const c = CREATURES[sp];
          const open = isUnlocked(sp, stats);
          const card = h(
            "button",
            `card pick${open ? "" : " locked"}${sp === look.species ? " chosen" : ""}`,
          );
          const pic = h("img");
          pic.src = picture(`creature:${sp}:${open}`, () => {
            const p = new Penguin({ look: { species: sp, headband: "orange", hat: "none" } });
            p.animate(0, 0, false, 0);
            p.root.position.set(0, 0, 0);
            return thumbnail(p.root, { silhouette: !open, yaw: 0.7 });
          });
          const text = h("div", "card-text");
          if (open) {
            text.append(h("b", "", c.name), h("p", "", c.blurb));
          } else {
            const u = c.unlock!;
            const have = Math.min(u.goal, u.progress(stats));
            const bar = h("div", "progress");
            bar.append(h("span"));
            (bar.firstChild as HTMLElement).style.width = `${(have / u.goal) * 100}%`;
            text.append(
              h("b", "", c.name),
              h("p", "", `🔒 ${u.text}`),
              bar,
              h("div", "facts", `${have.toLocaleString()} / ${u.goal.toLocaleString()}`),
            );
          }
          card.append(pic, text);
          card.disabled = !open;
          card.addEventListener("click", () => choose({ species: sp }));
          return card;
        }),
      ),
    );

    choices.append(h("h3", "", "Headband"));
    const bands = h("div", "swatches");
    for (const band of HEADBANDS) {
      const have = band.id === "orange" || found.has(`band:${band.id}`);
      const b = h(
        "button",
        `swatch${have ? "" : " locked"}${band.id === look.headband ? " chosen" : ""}`,
      );
      b.title = have ? band.name : "Not found yet: look for treasure in the sea!";
      if (have) {
        const canvas = headbandTexture(band).image as HTMLCanvasElement;
        b.style.backgroundImage = `url(${canvas.toDataURL()})`;
        b.append(h("span", "", band.name));
      } else {
        b.append(h("span", "", "???"));
      }
      b.disabled = !have;
      b.addEventListener("click", () => choose({ headband: band.id }));
      bands.append(b);
    }
    choices.append(bands);

    choices.append(h("h3", "", "Hat"));
    choices.append(
      this.grid(
        HATS.map((hat) => {
          const have = hat.id === "none" || found.has(`hat:${hat.id}`);
          const card = h(
            "button",
            `card pick small${have ? "" : " locked"}${hat.id === look.hat ? " chosen" : ""}`,
          );
          const pic = h("img");
          if (hat.id !== "none") {
            pic.src = picture(`hat:${hat.id}:${have}`, () =>
              thumbnail(hat.build(0.3), { silhouette: !have, yaw: 0.5 }),
            );
            card.append(pic);
          }
          card.append(
            h(
              "div",
              "card-text",
              `<b>${have ? hat.name : "???"}</b>${have ? "" : "<p>Look for treasure in the sea!</p>"}`,
            ),
          );
          card.disabled = !have;
          card.addEventListener("click", () => choose({ hat: hat.id }));
          return card;
        }),
      ),
    );
    const total = HEADBANDS.length + HATS.length - 2;
    const got = [...found].filter((id) => id.startsWith("band:") || id.startsWith("hat:")).length;
    choices.append(
      h(
        "p",
        "menu-sub",
        `Found ${got} of ${total} hats and headbands. Treasure chests float in the sea after some waves; sail the berg over them. The Walrus Warlord always drops one.`,
      ),
    );

    const layout = h("div", "wardrobe");
    layout.append(preview, choices);
    this.body.replaceChildren(layout);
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
        <li><b>Merging:</b> some defenses can be merged into something better. Pick a defense
        and hover it over one you've already built: a <b style="color:#ffc83c">gold</b> square
        means they'll merge, so click to find out what you get! Every recipe is a secret until you
        discover it (or buy a rumor from the Puffin Peddler).</li>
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
    title: "Creatures and treasure",
    html: `
      <ul>
        <li>Open the <b>Wardrobe</b> on the start screen to change who you play as and what you wear.</li>
        <li>New creatures are earned through achievements: repel wave 10, sink 50 otters, beat 4 Walrus
        Warlords… Each has a small perk, like walking faster or building further away.</li>
        <li>Hats and headbands are <b>found</b>. After some waves a treasure chest bobs up in the
        sea under a beam of golden light (it's a gold star on the radar). Sail the berg over it to
        haul it aboard. The Walrus Warlord always drops one.</li>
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
