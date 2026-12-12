import { markMergeKnown, resetProgress } from "./save";
import { MERGES, TOWER_INFO } from "./towers";

const CODES: Record<string, () => void> = {
  "12coolguy": revealSecretRecipes,
  rrr: confirmReset,
};
const LONGEST = Math.max(...Object.keys(CODES).map((c) => c.length));

/** Listens for typed cheat codes, anywhere in the game. */
export function installCheats(): void {
  let typed = "";
  window.addEventListener("keydown", (e) => {
    if (e.key.length !== 1 || e.repeat) return; // ignore Shift, arrows, held keys…
    if (document.getElementById("cheat")) return; // a cheat panel is already open
    typed = (typed + e.key.toLowerCase()).slice(-LONGEST);
    for (const [code, run] of Object.entries(CODES)) {
      if (typed.endsWith(code)) {
        typed = "";
        run();
        return;
      }
    }
  });
}

/** A modal cheat panel; returns a close function. Keys go to `onKey` while it's open. */
function openPanel(
  build: (panel: HTMLElement) => void,
  onKey: (e: KeyboardEvent) => void,
): () => void {
  document.getElementById("cheat")?.remove();
  const panel = document.createElement("div");
  panel.id = "cheat";
  build(panel);
  document.body.append(panel);
  const keys = (e: KeyboardEvent) => {
    // Swallow keys so they don't also steer, build or start the game.
    e.stopPropagation();
    e.preventDefault();
    onKey(e);
  };
  const close = () => {
    panel.remove();
    window.removeEventListener("keydown", keys, true);
  };
  window.addEventListener("keydown", keys, true);
  panel.addEventListener("pointerdown", (e) => e.stopPropagation());
  return close;
}

function resetAndRestart(): void {
  resetProgress();
  location.reload();
}

/** rrr: wipe all saved progress (after asking), then start over. */
function confirmReset(): void {
  const reset = resetAndRestart;
  const close = openPanel(
    (panel) => {
      panel.classList.add("danger");
      const title = document.createElement("h2");
      title.textContent = "🔥 Reset all progress?";
      const text = document.createElement("p");
      text.textContent =
        "This forgets every creature you've unlocked, every hat and headband you've found, every weapon and secret recipe you've discovered, and your saved look. It can't be undone.";
      const buttons = document.createElement("div");
      buttons.className = "cheat-buttons";
      const yes = document.createElement("button");
      yes.textContent = "Yes, reset (Y)";
      yes.className = "danger";
      yes.addEventListener("click", reset);
      const no = document.createElement("button");
      no.textContent = "No, keep it (N)";
      no.addEventListener("click", () => close());
      buttons.append(no, yes);
      panel.append(title, text, buttons);
    },
    (e) => {
      if (e.code === "KeyY" || e.code === "Enter") reset();
      else if (e.code === "KeyN" || e.code === "Escape") close();
    },
  );
}

/** 12coolguy: show (and permanently reveal) every secret merge recipe. */
function revealSecretRecipes(): void {
  const secrets = MERGES.filter((m) => m.secret);
  for (const m of secrets) markMergeKnown(m.result);

  const close = openPanel(
    (panel) => {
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
      panel.addEventListener("click", () => close());
    },
    (e) => {
      if (e.code === "Escape" || e.code === "Enter") close();
    },
  );
}
