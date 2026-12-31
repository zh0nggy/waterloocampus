import type { Player } from "./player";
import { skins, type Skin } from "./skins";

const storageKey = "waterloo.skin";

export async function setupSettings(
  guide: HTMLDialogElement, player: Player, paused: () => boolean,
  onOpen: () => void, redraw: () => void,
): Promise<void> {
  const tabs = [...guide.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
  const grid = guide.querySelector<HTMLElement>("#skin-grid")!;
  const status = guide.querySelector<HTMLElement>("#skin-status")!;
  const wardrobe = player.character.wardrobe;
  const buttons = new Map<Skin, HTMLButtonElement>();
  let requested: Skin = "campus";

  function markSelection(): void {
    for (const [id, button] of buttons) {
      button.setAttribute("aria-pressed", String(id === wardrobe?.active));
      button.toggleAttribute("data-pending", id === requested && id !== wardrobe?.active);
    }
  }

  async function selectSkin(skin: typeof skins[number], restore = false): Promise<void> {
    if (!wardrobe) return;
    requested = skin.id;
    markSelection();
    status.textContent = "Loading " + skin.name + "…";
    try {
      if (!await wardrobe.equip(skin.id) || requested !== skin.id) return;
    } catch (error) {
      if (requested !== skin.id) return;
      requested = wardrobe.active;
      markSelection();
      status.textContent = "Couldn't load " + skin.name + ". Select it to retry.";
      console.warn("Skin unavailable", error);
      return;
    }
    markSelection();
    status.textContent = skin.name + " equipped";
    if (!restore) {
      try {
        localStorage.setItem(storageKey, skin.id);
      } catch {
        status.textContent += " for this session";
      }
      // The simulation stays paused while the gear menu is open.
      if (guide.open) redraw();
    }
  }

  for (const skin of skins) {
    const button = document.createElement("button");
    button.dataset.skin = skin.id;
    button.disabled = !wardrobe;
    const image = new Image();
    image.alt = "";
    image.loading = "lazy";
    image.src = `/models/skins/${skin.id}.webp`;
    button.append(image, skin.name);
    button.onclick = () => void selectSkin(skin);
    grid.append(button);
    buttons.set(skin.id, button);
  }
  markSelection();
  status.textContent = wardrobe ? "Campus equipped" : "Character unavailable";

  function selectTab(target: HTMLButtonElement): void {
    for (const tab of tabs) {
      const active = tab === target;
      tab.tabIndex = active ? 0 : -1;
      tab.setAttribute("aria-selected", String(active));
      document.getElementById(tab.getAttribute("aria-controls")!)!.hidden = !active;
    }
    guide.scrollTop = 0;
    target.focus({ preventScroll: true });
  }
  for (const tab of tabs) {
    tab.onclick = () => selectTab(tab);
    tab.onkeydown = e => {
      if (!["Home", "End", "ArrowRight", "ArrowLeft"].includes(e.key)) return;
      e.preventDefault();
      selectTab(e.key === "Home" ? tabs[0] : e.key === "End" ? tabs[1] : tabs.find(t => t !== tab)!);
    };
  }
  function open(tab: HTMLButtonElement): void {
    onOpen();
    guide.querySelector("details")!.open = !matchMedia("(pointer: coarse)").matches;
    guide.showModal();
    selectTab(tab);
  }
  document.getElementById("open-controls")!.onclick = () => open(tabs[0]);
  addEventListener("keydown", e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || paused()) return;
    if (e.target instanceof HTMLElement && e.target.matches("input, textarea, select, [contenteditable]")) return;
    if (e.code === "KeyC" && !player.ghost) open(tabs[0]);
    else if (e.code === "Slash") open(tabs[1]);
    else return;
    e.preventDefault();
  });

  let saved: string | null;
  try { saved = localStorage.getItem(storageKey); } catch { return; }
  const skin = skins.find(item => item.id === saved);
  if (skin && skin.id !== "campus") await selectSkin(skin, true);
}
