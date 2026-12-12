import { markMergeKnown } from "./save";
import { MERGES, TOWER_INFO } from "./towers";

const CODE = "12coolguy";

/** Listens for typed cheat codes, anywhere in the game. */
export function installCheats(): void {
  let typed = "";
  window.addEventListener("keydown", (e) => {
    if (e.key.length !== 1) return; // ignore Shift, arrows, etc.
    typed = (typed + e.key.toLowerCase()).slice(-CODE.length);
    if (typed === CODE) {
      typed = "";
      revealSecretRecipes();
    }
  });
}

/** 12coolguy: show (and permanently reveal) every secret merge recipe. */
function revealSecretRecipes(): void {
  const secrets = MERGES.filter((m) => m.secret);
  for (const m of secrets) markMergeKnown(m.result);

  document.getElementById("cheat")?.remove();
  const panel = document.createElement("div");
  panel.id = "cheat";
  const title = document.createElement("h2");
  title.textContent = "🤫 12coolguy: every secret recipe";
  const list = document.createElement("ul");
  for (const m of secrets) {
    const li = document.createElement("li");
    const [a, b] = m.parts;
    li.innerHTML = `<b>${TOWER_INFO[a].name}</b> + <b>${TOWER_INFO[b].name}</b> → <span>${TOWER_INFO[m.result].name}</span><p>${TOWER_INFO[m.result].blurb}</p>`;
    list.append(li);
  }
  const hint = document.createElement("div");
  hint.className = "cheat-hint";
  hint.textContent = "They're in your Weapons guide now too. Click or press Esc to close.";
  panel.append(title, list, hint);
  document.body.append(panel);

  const close = () => {
    panel.remove();
    window.removeEventListener("keydown", onKey, true);
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  window.addEventListener("keydown", onKey, true);
  panel.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    close();
  });
}
