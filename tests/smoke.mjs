// Browser smoke test: boots the game in headless Chromium against a Vite dev server
// and exercises the core loop. Uses the dev-only `window.bb` debug handle.
//
//   mise run smoke
//
// Set BB_CHROMIUM to a Chromium executable to override Playwright's managed browser.
import { chromium } from "playwright";
import { createServer } from "vite";

const W = 1280;
const H = 800;

const server = await createServer({
  root: new URL("..", import.meta.url).pathname,
  logLevel: "error",
  server: { port: 0, strictPort: false },
});
await server.listen();
const url = server.resolvedUrls?.local[0];
if (!url) throw new Error("vite did not report a URL");

const executablePath = process.env.BB_CHROMIUM || undefined;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const page = await browser.newPage({ viewport: { width: W, height: H } });

const errors = [];
page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
page.on("console", (m) => {
  if (m.type() === "error") errors.push(`console.error: ${m.text()}`);
});

let failed = 0;
async function check(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    console.log(`  ✓ ${name} (${Date.now() - t0}ms)`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}\n      ${String(e?.message ?? e).split("\n")[0]}`);
  }
}
function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

/** Screen coordinates of a berg-local deck point. */
const screenOf = (x, z) =>
  page.evaluate(
    ([lx, lz, w, h]) => {
      const { THREE, berg, chase } = window.bb;
      berg.root.updateMatrixWorld();
      const v = berg.root.localToWorld(new THREE.Vector3(lx, 2.4, lz)).project(chase.camera);
      return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h];
    },
    [x, z, W, H],
  );
/** Teleport the penguin, then let the chase camera settle so clicks land where expected. */
async function setPenguin(x, z) {
  await page.evaluate(([lx, lz]) => window.bb.penguin.local.set(lx, 2.4, lz), [x, z]);
  await page.waitForTimeout(1500);
}
async function clickDeck(x, z, button = "left") {
  const [sx, sy] = await screenOf(x, z);
  await page.mouse.move(sx, sy);
  await page.waitForTimeout(200);
  await page.mouse.down({ button });
  await page.mouse.up({ button });
  await page.waitForTimeout(150);
}

console.log(`smoke test against ${url}`);
try {
  await check("title screen shows, Start flies into the game", async () => {
    await page.goto(url);
    await page.waitForFunction(() => window.bb?.renderer, null, { timeout: 15000 });
    await page.waitForSelector("#title .logo .cracked", { state: "visible" });
    const logo = await page.getAttribute("#title .logo", "aria-label");
    assert(logo === "BERGBATTLE", `unexpected logo: ${logo}`);
    // Nothing should be ticking behind the title.
    const countdown = await page.evaluate(() => window.bb.spawner.countdown);
    await page.waitForTimeout(1000);
    const later = await page.evaluate(() => window.bb.spawner.countdown);
    assert(later === countdown, "wave timer ran behind the title screen");
    // Weapons field guide in a fresh browser.
    await page.click("#weapons");
    await page.waitForSelector(".menu-panel .card-grid");
    const cards = await page.$$eval(".menu-panel .card", (els) => els.length);
    const locked = await page.$$eval(".menu-panel .card.locked", (els) => els.length);
    // 8 starting + 10 shop + 7 merges; 10 shop weapons and 5 secret recipes are still hidden.
    assert(cards === 25 && locked === 15, `weapons guide: ${cards} cards, ${locked} locked`);
    await page.keyboard.press("Escape");
    // Wardrobe: a fresh player is a plain penguin; everything else is locked or unfound.
    await page.click("#wardrobe");
    await page.waitForSelector(".wardrobe");
    const creatures = await page.$$eval(".wardrobe .card-grid:first-of-type .card.pick", (els) =>
      els.map((e) => e.classList.contains("locked")),
    );
    assert(
      creatures.length === 8 && creatures.filter((l) => !l).length === 1,
      `wardrobe creatures: ${JSON.stringify(creatures)}`,
    );
    await page.keyboard.press("Escape");
    // How to Play: page through to the end.
    await page.click("#howto");
    let pages = 1;
    // oxlint-disable-next-line no-await-in-loop -- each click depends on the last page
    while ((await page.textContent(".menu-btn.primary")) !== "Got it!" && pages < 20) {
      // oxlint-disable-next-line no-await-in-loop
      await page.click(".menu-btn.primary");
      pages++;
    }
    assert(pages >= 5, `how-to-play had only ${pages} pages`);
    await page.click(".menu-btn.primary");
    assert((await page.$(".menu-panel")) === null, "how-to-play didn't close");
    await page.click("#start");
    await page.waitForFunction(() => window.bb.title.state === "done", null, { timeout: 20000 });
    assert((await page.$("#title")) === null, "title overlay not removed");
    const hud = await page.textContent("#wave");
    assert(hud?.includes("Wave 1"), `unexpected wave text: ${hud}`);
  });

  await check("penguin waddles", async () => {
    const before = await page.evaluate(() => window.bb.penguin.local.toArray());
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(800);
    await page.keyboard.up("KeyW");
    const after = await page.evaluate(() => window.bb.penguin.local.toArray());
    assert(Math.hypot(after[0] - before[0], after[2] - before[2]) > 0.3, "penguin didn't move");
  });

  await check("take the wheel and sail", async () => {
    await page.evaluate(() => {
      const { berg, penguin } = window.bb;
      penguin.local.set(berg.helmPos.x + 0.2, 2.4, berg.helmPos.z + 1.6);
    });
    await page.waitForTimeout(100);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(200);
    assert((await page.textContent("#controls"))?.includes("turn the wheel"), "not at the helm");
    // The penguin should walk around the pedestal, never through it.
    const minDist = await page.evaluate(
      () =>
        new Promise((res) => {
          const { berg, penguin } = window.bb;
          let min = Infinity;
          const t0 = performance.now();
          const tick = () => {
            min = Math.min(min, penguin.local.distanceTo(berg.helmPos));
            if (performance.now() - t0 < 2500) requestAnimationFrame(tick);
            else res(min);
          };
          tick();
        }),
    );
    assert(minDist > 0.7, `penguin clipped the helm pedestal (closest ${minDist.toFixed(2)})`);
    const start = await page.evaluate(() => window.bb.berg.position.toArray());
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(1200);
    await page.keyboard.up("KeyW");
    await page.waitForFunction(
      ([x, z]) => Math.hypot(window.bb.berg.position.x - x, window.bb.berg.position.z - z) > 0.5,
      start,
      { timeout: 15000 },
    );
    await page.keyboard.press("Space");
    await page.keyboard.press("KeyE");
  });

  await check("build a blaster, it kills a raider and pays out", async () => {
    await page.evaluate(() => {
      const { berg } = window.bb;
      berg.throttle = 0;
      berg.speed = 0;
      window.bb.addFish(100);
    });
    await setPenguin(0, 0);
    await page.keyboard.press("Digit1");
    await clickDeck(2, 2);
    await page.keyboard.press("Escape");
    const towers = await page.evaluate(() =>
      window.bb.builder.towers.map((t) => [t.root.position.x, t.root.position.z]),
    );
    assert(
      towers.length === 1 && towers[0][0] === 2 && towers[0][1] === 2,
      `expected one tower at (2, 2), got ${JSON.stringify(towers)} (${await page.textContent("#toast")})`,
    );
    const fish0 = await page.evaluate(() => document.getElementById("fish").textContent);
    await page.evaluate(() => {
      const { berg, spawn } = window.bb;
      window.smokeTarget = spawn("raft", berg.position.x + 4, berg.position.z + 18);
    });
    await page.waitForFunction(() => !window.smokeTarget.alive, null, { timeout: 45000 });
    await page.waitForTimeout(200);
    const fish1 = await page.evaluate(() => document.getElementById("fish").textContent);
    assert(fish1 !== fish0, `fish didn't change on kill (${fish0} -> ${fish1})`);
  });

  await check("a blaster merges with a frost sprayer into a blizzard blaster", async () => {
    await page.evaluate(() => window.bb.addFish(50));
    await page.keyboard.press("Digit1");
    await clickDeck(-2, 2);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Digit3");
    await clickDeck(-2, 2);
    await page.keyboard.press("Escape");
    const kinds = await page.evaluate(() =>
      window.bb.builder.towers.map((t) => `${t.kind}@${t.root.position.x},${t.root.position.z}`),
    );
    assert(
      kinds.includes("blizzard@-2,2"),
      `no merge: ${kinds} (${await page.textContent("#toast")})`,
    );
    // Sell it back so later checks start from the same deck.
    await clickDeck(-2, 2, "right");
  });

  await check(
    "secret recipe: cannon + frost sprayer is discovered as a glacier cannon",
    async () => {
      await page.keyboard.press("Digit2");
      await clickDeck(-2, 2);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Digit3");
      const [sx, sy] = await screenOf(-2, 2);
      await page.mouse.move(sx, sy);
      await page.waitForTimeout(250);
      const hint = await page.textContent("#toolinfo");
      assert(hint?.includes("might merge"), `secret not kept secret: ${hint}`);
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(150);
      await page.keyboard.press("Escape");
      const toast = await page.textContent("#toast");
      assert(toast?.includes("Glacier Cannon"), `no discovery: ${toast}`);
      const known = await page.evaluate(() => localStorage.getItem("bergbattle.merges"));
      assert(known?.includes("glacier"), `discovery not saved: ${known}`);
      await clickDeck(-2, 2, "right");
    },
  );

  await check("rim-only defense is refused on the open deck", async () => {
    await page.keyboard.press("Digit4");
    await clickDeck(0, 2);
    await page.keyboard.press("Escape");
    const toast = await page.textContent("#toast");
    assert(toast?.includes("edge"), `unexpected message: ${toast}`);
  });

  await check("sell refunds two thirds", async () => {
    const before = await page.evaluate(() =>
      Number(document.getElementById("fish").textContent.replace(/\D/g, "")),
    );
    await clickDeck(2, 2, "right");
    const after = await page.evaluate(() =>
      Number(document.getElementById("fish").textContent.replace(/\D/g, "")),
    );
    const toast = await page.textContent("#toast");
    assert(after - before === 3, `blaster sold for ${after - before}, expected 3 (${toast})`);
  });

  await check("puffin peddler sells a weapon that can then be built", async () => {
    await page.evaluate(() => {
      // He only stays between waves, so hold the break open while we shop.
      const { spawner } = window.bb;
      spawner.state = "intermission";
      spawner.countdown = 999;
      window.bb.addFish(100);
      window.bb.shop.summon();
    });
    await page.waitForFunction(() => window.bb.shop.state === "docked", null, { timeout: 30000 });
    await page.waitForSelector("#shop-items .offer button", { state: "visible" });
    const kind = await page.evaluate(() => window.bb.shop.offers[0]);
    await page.click("#shop-items .offer button");
    const unlocked = await page.evaluate(() => window.bb.shop.unlocked);
    assert(unlocked.includes(kind), `expected ${kind} unlocked, got ${unlocked}`);
    const row = await page.textContent("#row-shop");
    assert(row?.includes("⇧1"), `shop row not shown: ${row}`);
    // Rim-only weapons need a rim cell; everything else goes on the open deck.
    const [px, pz, x, z] = ["decoy", "golem"].includes(kind) ? [-5, 0, -8, 0] : [0, 0, -2, 2];
    await setPenguin(px, pz);
    await page.keyboard.down("Shift");
    await page.keyboard.press("Digit1");
    await page.keyboard.up("Shift");
    await clickDeck(x, z);
    await page.keyboard.press("Escape");
    const built = await page.evaluate(() => window.bb.builder.towers.map((t) => t.kind));
    assert(built.includes(kind), `couldn't build ${kind}: ${await page.textContent("#toast")}`);
  });

  await check("treasure chests are collected by sailing over them", async () => {
    await page.evaluate(() => window.bb.spawnTreasure("hat:beanie"));
    await page.waitForFunction(() => window.bb.treasure.chests.length === 1);
    await page.evaluate(() => {
      const c = window.bb.treasure.chests[0];
      window.bb.berg.position.set(c.pos.x, 0, c.pos.z);
    });
    await page.waitForFunction(() => window.bb.treasure.chests.length === 0, null, {
      timeout: 5000,
    });
    const found = await page.evaluate(() => localStorage.getItem("bergbattle.cosmetics"));
    assert(found?.includes("hat:beanie"), `beanie not saved: ${found}`);
  });

  await check("every enemy type spawns and sinks", async () => {
    await page.evaluate(() => {
      const { berg, spawn } = window.bb;
      const kinds = ["raft", "kayak", "otter", "narwhal", "icebreaker", "skua", "warlord"];
      window.parade = kinds.map((k, i) => {
        const a = (i / kinds.length) * Math.PI * 2;
        const e = spawn(k, berg.position.x + Math.sin(a) * 40, berg.position.z + Math.cos(a) * 40);
        return e;
      });
    });
    await page.waitForTimeout(500);
    await page.evaluate(() => window.parade.forEach((e) => e.damage(1000)));
    await page.waitForFunction(() => window.bb.enemies.length === 0, null, { timeout: 20000 });
  });

  await check("no page errors", async () => {
    assert(errors.length === 0, errors.join("; "));
  });
} finally {
  await browser.close();
  await server.close();
}

console.log(failed ? `\n${failed} check(s) failed` : "\nall checks passed");
process.exit(failed ? 1 : 0);
