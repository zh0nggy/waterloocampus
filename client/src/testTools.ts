import type { Player } from "./player";

const SPEED_STOPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 7, 10] as const;

export interface TestToolsOptions {
  player: Player;
  paused: () => boolean;
  onToggleGhost: () => void;
  notify: (text: string) => void;
}

export interface TestToolsHandle {
  sync(): void;
}

function formatSpeed(multiplier: number): string {
  const rounded = Math.round(multiplier * 100) / 100;
  return `${Number.isInteger(rounded) ? rounded.toFixed(1) : String(rounded)}×`;
}

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

/**
 * Test-server-only HUD controls (Ghost mode toggle + Speed slider + `[` / `]` speed hotkeys).
 * Dynamically imported only when `import.meta.env.MODE === "test"` so dev/prod builds drop it completely.
 */
export function mountTestTools({ player, paused, onToggleGhost, notify }: TestToolsOptions): TestToolsHandle {
  const container = document.getElementById("hud-right-stack") ?? document.getElementById("hud");
  if (!container) {
    return { sync() {} };
  }

  const existing = document.getElementById("test-tools");
  existing?.remove();

  const panel = document.createElement("div");
  panel.id = "test-tools";
  panel.className = "panel";
  panel.setAttribute("aria-label", "Test tools");

  const ghostBtn = document.createElement("button");
  ghostBtn.type = "button";
  ghostBtn.className = "test-ghost-btn";
  ghostBtn.title = "Toggle Ghost mode (G)";
  ghostBtn.setAttribute("aria-keyshortcuts", "G");

  const speedRow = document.createElement("div");
  speedRow.className = "test-speed-row";

  const speedLabel = document.createElement("label");
  speedLabel.className = "test-speed-label";
  speedLabel.htmlFor = "test-speed-slider";
  speedLabel.textContent = "Speed";

  const speedReadout = document.createElement("button");
  speedReadout.type = "button";
  speedReadout.className = "test-speed-value";
  speedReadout.title = "Click to reset speed to 1.0×";

  speedRow.append(speedLabel, speedReadout);

  const slider = document.createElement("input");
  slider.id = "test-speed-slider";
  slider.className = "test-speed-slider";
  slider.type = "range";
  slider.min = "0.25";
  slider.max = "10";
  slider.step = "0.25";
  slider.value = String(player.speedMultiplier);
  slider.setAttribute("aria-label", "Movement speed multiplier");

  const hint = document.createElement("div");
  hint.className = "test-tools-hint";
  hint.textContent = "G ghost · Space/C fly · [ ] speed";

  panel.append(ghostBtn, speedRow, slider, hint);
  container.append(panel);

  const sync = (): void => {
    const ghostOn = player.ghost;
    ghostBtn.textContent = ghostOn ? "Ghost: ON" : "Ghost: OFF";
    ghostBtn.setAttribute("aria-pressed", String(ghostOn));
    ghostBtn.classList.toggle("active", ghostOn);

    const speed = player.speedMultiplier;
    slider.value = String(speed);
    speedReadout.textContent = formatSpeed(speed);
  };

  const applySpeed = (next: number, showNotice = false): void => {
    const applied = player.setSpeedMultiplier(next);
    sync();
    if (showNotice) notify(`Speed: ${formatSpeed(applied)}`);
  };

  ghostBtn.addEventListener("click", () => {
    onToggleGhost();
    ghostBtn.blur();
  });

  speedReadout.addEventListener("click", () => {
    applySpeed(1, true);
    speedReadout.blur();
  });

  slider.addEventListener("input", () => {
    applySpeed(Number(slider.value), false);
  });

  const releaseSliderFocus = (): void => {
    slider.blur();
  };
  slider.addEventListener("change", releaseSliderFocus);
  slider.addEventListener("pointerup", releaseSliderFocus);
  slider.addEventListener("keydown", e => {
    if (e.code === "Escape" || e.code === "Enter") {
      slider.blur();
    }
  });

  addEventListener("keydown", e => {
    if (paused() || e.altKey || e.ctrlKey || e.metaKey || isEditableTarget(e.target)) return;
    if (e.code === "BracketLeft") {
      e.preventDefault();
      const cur = player.speedMultiplier;
      let target: number = SPEED_STOPS[0];
      for (let i = SPEED_STOPS.length - 1; i >= 0; i--) {
        if (SPEED_STOPS[i] < cur - 1e-6) {
          target = SPEED_STOPS[i];
          break;
        }
      }
      applySpeed(target, true);
    } else if (e.code === "BracketRight") {
      e.preventDefault();
      const cur = player.speedMultiplier;
      let target: number = SPEED_STOPS[SPEED_STOPS.length - 1];
      for (let i = 0; i < SPEED_STOPS.length; i++) {
        if (SPEED_STOPS[i] > cur + 1e-6) {
          target = SPEED_STOPS[i];
          break;
        }
      }
      applySpeed(target, true);
    }
  });

  sync();
  return { sync };
}
