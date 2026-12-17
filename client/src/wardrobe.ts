import * as THREE from "three";
import { Character, colors, defaultLook, headwear, tops, type Look } from "./character";

const key = "waterloo.explorer.v1";
const palette = Object.keys(colors) as (keyof typeof colors)[];
const colorNames = {
  jacket: ["Gold", "Brick", "Spruce", "Blue", "Purple", "Cream", "Charcoal"],
  skin: ["Light", "Peach", "Tan", "Caramel", "Brown", "Deep brown"],
  hair: ["Espresso", "Brown", "Copper", "Blond", "Silver", "Black"],
  bag: ["Navy", "Pine", "Rust", "Plum", "Amber"],
};

export function loadLook(): Look {
  const look = { ...defaultLook };
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "{}");
    for (const field of palette) if (colors[field].includes(saved[field])) look[field] = saved[field];
    if (headwear.includes(saved.style)) look.style = saved.style;
    if (tops.includes(saved.top)) look.top = saved.top;
    look.backpack = saved.backpack !== false;
    look.glasses = saved.glasses === true;
  } catch { /* Storage is optional. */ }
  return look;
}

/** A small independent preview keeps the campus camera in place while trying on a look. */
export class Wardrobe {
  private canvas = document.querySelector<HTMLCanvasElement>("#model")!;
  private renderer?: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 20);
  private student = new Character();
  private angle = Math.PI - 0.38;
  private rotateTo = this.angle;
  private focus = 0;
  private zoom = document.querySelector<HTMLButtonElement>("[data-zoom]")!;
  private stride = document.querySelector<HTMLButtonElement>("[data-stride]")!;
  private draft: Look;
  private buttons = new Map<HTMLButtonElement, () => boolean>();
  private glasses = document.querySelector<HTMLInputElement>("#glasses")!;
  private backpack = document.querySelector<HTMLInputElement>("#backpack")!;

  constructor(readonly dialog: HTMLDialogElement, private outfit: Look, private apply: (look: Look) => void) {
    this.draft = { ...outfit };
    this.camera.position.set(0, 1.38, 5);
    this.camera.lookAt(0, 0.96, 0);
    const light = new THREE.DirectionalLight(0xfff3d7, 2.15);
    light.position.set(-3, 6, 4);
    const rim = new THREE.DirectionalLight(0xfff5d3, 1.55);
    rim.position.set(3, 4, -4);
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, 32),
      new THREE.MeshBasicMaterial({ color: 0x734927, transparent: true, opacity: 0.22 }),
    );
    shadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.student.root, light, rim, new THREE.HemisphereLight(0xe1edff, 0xffeedd, 1.53), shadow);

    for (const field of palette) {
      colors[field].forEach((value, index) => {
        const button = this.option(field, colorNames[field][index],
          () => this.draft[field] === value, () => { this.draft[field] = value; });
        button.className = "swatch";
        button.style.backgroundColor = "#" + value.toString(16).padStart(6, "0");
      });
    }
    for (const value of headwear) {
      this.option("style", value, () => this.draft.style === value,
        () => { this.draft.style = value; }).textContent = value;
    }
    for (const value of tops) {
      this.option("top", value, () => this.draft.top === value,
        () => { this.draft.top = value; }).textContent = value;
    }
    this.glasses.onchange = () => { this.draft.glasses = this.glasses.checked; this.refresh(); };
    this.backpack.onchange = () => { this.draft.backpack = this.backpack.checked; this.refresh(); };
    this.dialog.querySelector<HTMLButtonElement>("[data-reset]")!.onclick = () => {
      this.draft = { ...defaultLook };
      this.refresh();
    };
    this.dialog.querySelector<HTMLButtonElement>("[data-done]")!.onclick = () => {
      this.outfit = { ...this.draft };
      this.apply(this.outfit);
      try { localStorage.setItem(key, JSON.stringify(this.outfit)); } catch { /* Session only. */ }
      dialog.close();
    };
    const canvas = this.canvas;
    let startX = 0;
    canvas.onpointerdown = e => { startX = e.clientX; canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => {
      if (!canvas.hasPointerCapture(e.pointerId)) return;
      this.angle += (e.clientX - startX) * 0.023;
      this.rotateTo = this.angle;
      startX = e.clientX;
    };
    this.dialog.querySelector<HTMLButtonElement>("[data-spin]")!.onclick = () => { this.rotateTo += Math.PI; };
    for (const button of [this.zoom, this.stride]) {
      button.onclick = () => button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
    }
  }

  private option(field: string, name: string, selected: () => boolean, choose: () => void): HTMLButtonElement {
    const button = document.createElement("button");
    button.title = name;
    button.setAttribute("aria-label", name);
    button.onclick = () => { choose(); this.refresh(); };
    this.dialog.querySelector(`[data-options="${field}"]`)!.append(button);
    this.buttons.set(button, selected);
    return button;
  }

  private refresh(): void {
    for (const [button, selected] of this.buttons) button.setAttribute("aria-pressed", String(selected()));
    this.glasses.checked = this.draft.glasses;
    this.backpack.checked = this.draft.backpack;
    this.student.dress(this.draft);
  }

  open(): void {
    if (!this.renderer) {
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
      this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    }
    this.draft = { ...this.outfit };
    this.angle = this.rotateTo = Math.PI - 0.33;
    this.focus = 0;
    this.zoom.setAttribute("aria-pressed", "false");
    this.stride.setAttribute("aria-pressed", "false");
    this.refresh();
    this.dialog.showModal();
    this.draw(0);
  }

  draw(dt: number): void {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    const renderer = this.renderer!;
    if (this.canvas.width !== Math.floor(w * renderer.getPixelRatio()) ||
        this.canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
      renderer.setSize(w, h, false);
    }
    const target = Number(this.zoom.getAttribute("aria-pressed") === "true");
    this.focus = THREE.MathUtils.damp(this.focus, target, 15, dt);
    this.angle = THREE.MathUtils.damp(this.angle, this.rotateTo, 11, dt);
    const y = 0.99 + this.focus * 0.523;
    this.camera.position.y = y + 0.42;
    this.camera.lookAt(0, y, 0);
    this.camera.top = THREE.MathUtils.lerp(Math.max(1.13, 0.65 * h / w), Math.max(0.59, 0.42 * h / w), this.focus);
    this.camera.bottom = -this.camera.top;
    this.camera.right = this.camera.top * w / h;
    this.camera.left = -this.camera.right;
    this.camera.updateProjectionMatrix();
    this.student.root.rotation.y = this.angle;
    this.student.animate(dt, this.stride.getAttribute("aria-pressed") === "true" ? 1.85 : 0, true);
    renderer.render(this.scene, this.camera);
  }
}
