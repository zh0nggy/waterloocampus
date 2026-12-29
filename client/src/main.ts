export interface LoadingHooks {
  revisions: {
    revision: string;
    terrainRevision: string;
    pavingRevision: string;
  };
  setProgress: (pct: number, message: string, expectedMs?: number) => void;
  finishLoading: () => Promise<void>;
  showStartPrompt: () => Promise<void>;
}

const revision = "__CAMPUS_REVISION__";
const terrainRevision = "__TERRAIN_REVISION__";
const pavingRevision = "__PAVING_REVISION__";

const overlay = document.getElementById("overlay")!;
const loadingInfo = document.querySelector<HTMLElement>(".loading-info")!;
const statusEl = document.getElementById("status")!;
const loadingWrap = document.getElementById("loading-wrap")!;
const loadingFill = document.getElementById("loading-fill")!;
const loadingRider = document.querySelector<HTMLElement>(".loading-rider")!;
const startPage = document.querySelector<HTMLButtonElement>("#start-page")!;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const params = new URLSearchParams(location.search);
const skipOverlay = params.get("overlay") === "0";

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);

function setAnimRate(anim: Animation | undefined, rate: number): void {
  if (!anim) return;
  if (typeof anim.updatePlaybackRate === "function") anim.updatePlaybackRate(rate);
  else anim.playbackRate = rate;
}

class LoadingController {
  private realTarget = 0;
  private isReady = false;
  private failed = false;
  private finished = false;
  private pos = 0;
  private vel = 0;
  private appliedVel = 0;
  private pedalRate = 1;
  private appliedPedalRate = 1;
  private lastTick = 0;
  private rafId = 0;
  private fillAnim: Animation | undefined;
  private riderAnim: Animation | undefined;
  private pedalAnim: Animation | undefined;
  private trackReady: Promise<void> = Promise.resolve();
  private lastStatusAt = performance.now();
  private pendingStatus: string | undefined;
  private resolveFinish!: () => void;
  private readonly finishPromise: Promise<void>;

  constructor() {
    this.finishPromise = new Promise<void>(resolve => {
      this.resolveFinish = resolve;
    });
    if (!skipOverlay && !reducedMotion.matches && typeof loadingFill.animate === "function") {
      this.startCompositorTrack();
    }
    document.addEventListener("visibilitychange", this.onVisibilityChange);
  }

  private findPedalAnim(): Animation | undefined {
    if (this.pedalAnim) return this.pedalAnim;
    const riderSpan = loadingRider.firstElementChild;
    if (!riderSpan || typeof document.getAnimations !== "function") return undefined;
    for (const anim of document.getAnimations()) {
      const eff = anim.effect as KeyframeEffect | null;
      if (eff && eff.target === riderSpan && eff.pseudoElement === "::after") {
        this.pedalAnim = anim;
        return anim;
      }
    }
    return undefined;
  }

  private startCompositorTrack(): void {
    const opts: KeyframeAnimationOptions = { duration: 1000, easing: "linear", fill: "both" };
    this.fillAnim = loadingFill.animate(
      [{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }],
      opts,
    );
    this.riderAnim = loadingRider.animate(
      [{ transform: "translateX(0%)" }, { transform: "translateX(100%)" }],
      opts,
    );
    // Set initial playbackRate synchronously before first compositor commit so frame 1
    // immediately begins gliding smoothly without a pending updatePlaybackRate stall.
    this.vel = 0.2;
    this.appliedVel = this.vel;
    this.fillAnim.playbackRate = this.vel;
    this.riderAnim.playbackRate = this.vel;
    this.trackReady = Promise.all([
      this.fillAnim.ready.catch(() => {}),
      this.riderAnim.ready.catch(() => {}),
    ]).then(() => {});
    this.lastTick = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  /** Resolves once frame 1 of the loading poster & rider track has committed to the compositor. */
  waitForVisibleStart(): Promise<void> {
    return new Promise(resolve => {
      if (typeof requestAnimationFrame !== "function") {
        setTimeout(resolve, 0);
        return;
      }
      // Fallback ensures a backgrounded tab or cold GPU boot still starts loading promptly.
      const timeout = new Promise<void>(r => setTimeout(r, 120));
      Promise.race([this.trackReady, timeout]).then(() => {
        requestAnimationFrame(() => setTimeout(resolve, 0));
      });
    });
  }

  private onVisibilityChange = (): void => {
    if (this.failed || this.finished || !this.fillAnim) return;
    if (document.hidden && !this.isReady) {
      this.appliedVel = 0;
      setAnimRate(this.fillAnim, 0);
      setAnimRate(this.riderAnim, 0);
    } else if (!document.hidden) {
      this.lastTick = performance.now();
      this.appliedVel = this.vel;
      setAnimRate(this.fillAnim, this.vel);
      setAnimRate(this.riderAnim, this.vel);
    }
  };

  private applyStatus(now: number, force = false): void {
    if (!this.pendingStatus) return;
    if (this.pendingStatus === statusEl.textContent) {
      this.pendingStatus = undefined;
      return;
    }
    // Avoid frantic text flickering on fast (~350 ms) cached loads.
    if (!force && now - this.lastStatusAt < 360) return;
    statusEl.textContent = this.pendingStatus;
    this.pendingStatus = undefined;
    this.lastStatusAt = now;
  }

  private tick = (now: number): void => {
    if (this.failed || this.finished) return;
    const dt = clamp((now - this.lastTick) / 1000, 0.001, 0.05);
    this.lastTick = now;

    // Read actual compositor progress so we stay seamlessly synced through any main-thread work.
    if (this.fillAnim) {
      const cur = Number(this.fillAnim.currentTime ?? 0);
      if (Number.isFinite(cur)) {
        if (!this.isReady && cur >= 950) {
          this.fillAnim.currentTime = 950;
          if (this.riderAnim) this.riderAnim.currentTime = 950;
          this.pos = 0.95;
        } else {
          this.pos = clamp(cur / 1000, 0, 1);
          if (this.riderAnim) {
            const riderCur = Number(this.riderAnim.currentTime ?? cur);
            if (Math.abs(riderCur - cur) > 1.5) this.riderAnim.currentTime = cur;
          }
        }
      }
    }

    loadingWrap.setAttribute("aria-valuenow", String(Math.round(this.pos * 100)));

    if (this.isReady && (this.pos >= 0.998 || this.fillAnim?.playState === "finished")) {
      this.completeVisual();
      return;
    }

    let desiredVel: number;
    if (!this.isReady) {
      // Gently lead from 0% right away, track real milestones smoothly, and maintain a soft
      // asymptotic creep (< 92%) so the cyclist never stops dead while waiting on a heavy phase.
      const lead = Math.max(this.realTarget, 0.22);
      const ceiling = Math.min(0.95, Math.max(lead, Math.min(0.94, this.realTarget + 0.06)));
      const gap = Math.max(0, ceiling - this.pos);
      const creep = this.pos < 0.92 ? Math.max(0.018, (0.92 - this.pos) * 0.05) : 0;
      desiredVel = gap > 0.002 ? Math.min(0.68, Math.max(creep, gap * 1.65)) : creep;
      this.applyStatus(now, false);
    } else {
      // Smooth constant-deceleration quadratic ease-out (v = sqrt(2 * a * rem)) into 100%.
      // Keeps fast subsequent starts buttery smooth (~0.75-0.95s ride) without teleporting.
      const rem = Math.max(0, 1 - this.pos);
      const brakeVel = Math.sqrt(4.2 * rem);
      desiredVel = Math.min(1.25, Math.max(0.2, brakeVel));
      if (this.pos >= 0.78) this.applyStatus(now, true);
    }

    const maxDelta = (desiredVel > this.vel ? 3.2 : 4.6) * dt;
    this.vel += clamp(desiredVel - this.vel, -maxDelta, maxDelta);
    if (!this.isReady && this.pos >= 0.948) this.vel = 0;

    // Only push playbackRate updates when velocity meaningfully changes and the compositor
    // is not already committing a prior rate change, preventing per-frame re-sync stutters.
    const canUpdateRate = !this.fillAnim?.pending && !this.riderAnim?.pending;
    if (canUpdateRate && (Math.abs(this.vel - this.appliedVel) >= 0.025 || (this.vel === 0 && this.appliedVel !== 0))) {
      this.appliedVel = this.vel;
      setAnimRate(this.fillAnim, this.vel);
      setAnimRate(this.riderAnim, this.vel);
    }

    // Match the rider's pedal cadence gently to travel speed.
    const pedal = this.findPedalAnim();
    if (pedal) {
      const targetPedal = clamp(0.8 + this.vel * 0.6, 0.76, 1.55);
      this.pedalRate += (targetPedal - this.pedalRate) * Math.min(1, dt * 8);
      if (!pedal.pending && Math.abs(this.pedalRate - this.appliedPedalRate) >= 0.04) {
        this.appliedPedalRate = this.pedalRate;
        setAnimRate(pedal, this.pedalRate);
      }
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  private completeVisual(): void {
    if (this.finished) return;
    this.finished = true;
    cancelAnimationFrame(this.rafId);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.pos = 1;
    loadingWrap.setAttribute("aria-valuenow", "100");
    if (this.pendingStatus) {
      statusEl.textContent = this.pendingStatus;
      this.pendingStatus = undefined;
    }
    if (this.fillAnim) {
      this.fillAnim.currentTime = 1000;
      setAnimRate(this.fillAnim, 0);
    }
    if (this.riderAnim) {
      this.riderAnim.currentTime = 1000;
      setAnimRate(this.riderAnim, 0);
    }
    loadingWrap.style.setProperty("--progress", "1");
    this.resolveFinish();
  }

  setProgress = (pct: number, message: string, _expectedMs = 500): void => {
    if (this.failed || loadingWrap.classList.contains("error")) return;
    const clampedPct = clamp(pct, 0, 100);
    const target = clampedPct / 100;
    if (target > this.realTarget) this.realTarget = target;
    if (message) this.pendingStatus = message;

    if (target >= 1) this.isReady = true;

    if (skipOverlay || reducedMotion.matches || !this.fillAnim) {
      this.pos = Math.max(this.pos, this.realTarget);
      loadingWrap.setAttribute("aria-valuenow", String(Math.round(this.pos * 100)));
      if (message && statusEl.textContent !== message) statusEl.textContent = message;
      loadingWrap.style.setProperty("--progress", String(this.pos));
      if (this.isReady) this.completeVisual();
    }
  };

  finishLoading = (): Promise<void> => {
    if (!this.isReady) this.setProgress(100, "Campus ready");
    return this.finishPromise;
  };

  showStartPrompt = async (): Promise<void> => {
    startPage.hidden = false;
    // Force style flush so the CSS opacity/transform transition plays cleanly from its initial state.
    void startPage.offsetWidth;
    overlay.classList.add("ready");
    loadingInfo.setAttribute("aria-hidden", "true");
    startPage.focus({ preventScroll: true });
    await new Promise<void>(resolve => {
      startPage.addEventListener("click", () => resolve(), { once: true });
    });
  };

  fail(err: unknown): void {
    console.error(err);
    this.failed = true;
    cancelAnimationFrame(this.rafId);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    this.fillAnim?.cancel();
    this.riderAnim?.cancel();
    this.fillAnim = this.riderAnim = undefined;
    loadingWrap.classList.add("error");
    statusEl.textContent = "Couldn't load the campus.";
    const retry = document.querySelector<HTMLButtonElement>("#retry")!;
    retry.hidden = false;
    retry.onclick = () => location.reload();
  }
}

const loader = new LoadingController();

(async () => {
  if (!skipOverlay) await loader.waitForVisibleStart();
  const { boot } = await import("./app");
  await boot({
    revisions: { revision, terrainRevision, pavingRevision },
    setProgress: loader.setProgress,
    finishLoading: loader.finishLoading,
    showStartPrompt: loader.showStartPrompt,
  });
})().catch(err => loader.fail(err));
