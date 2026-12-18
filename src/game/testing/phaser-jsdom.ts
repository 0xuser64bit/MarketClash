/**
 * Minimal jsdom shims for booting a HEADLESS Phaser game in Vitest. Import this before
 * Phaser. Adapted from Phaser's own test setup (node_modules/phaser/tests/setup.js):
 * jsdom has no image decoder, so Image never fires `load` and Phaser's TextureManager
 * would never emit READY.
 */

class LoadingImage {
  width = 32;
  height = 32;
  naturalWidth = 32;
  naturalHeight = 32;
  complete = false;
  crossOrigin = "";
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  #src = "";

  get src() {
    return this.#src;
  }

  set src(value: string) {
    this.#src = value;
    this.complete = true;
    setTimeout(() => this.onload?.(), 1);
  }

  addEventListener(type: string, listener: () => void) {
    if (type === "load") this.onload = listener;
  }

  removeEventListener() {}
}

globalThis.Image = LoadingImage as unknown as typeof Image;

/**
 * No-op 2D context. Phaser probes canvas features at import time; jsdom returns null
 * for getContext() unless a native canvas package is installed. WebGL stays unavailable,
 * which HEADLESS does not need.
 */
function createContext2dStub(canvas: HTMLCanvasElement): unknown {
  const state: Record<PropertyKey, unknown> = { canvas };
  const imageData = (...args: number[]) => {
    const [width = 1, height = 1] = args.length >= 4 ? args.slice(2) : args;
    return {
      width,
      height,
      data: new Uint8ClampedArray(Math.max(1, width * height) * 4),
    };
  };
  const methods: Record<PropertyKey, (...args: never[]) => unknown> = {
    getImageData: imageData,
    createImageData: imageData,
    measureText: (text: string) => ({
      width: text.length * 6,
      actualBoundingBoxAscent: 8,
      actualBoundingBoxDescent: 2,
    }),
    getLineDash: () => [],
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
    createPattern: () => ({}),
    isPointInPath: () => false,
  };
  return new Proxy(state, {
    get: (target, prop) =>
      prop in target ? target[prop] : (methods[prop] ?? (() => {})),
    set: (target, prop, value) => {
      target[prop] = value;
      return true;
    },
  });
}

HTMLCanvasElement.prototype.getContext = function getContext(
  this: HTMLCanvasElement,
  type: string,
) {
  return type.toLowerCase() === "2d" ? createContext2dStub(this) : null;
} as typeof HTMLCanvasElement.prototype.getContext;

// jsdom logs "Not implemented" for window.focus, which Phaser's visibility handler calls.
window.focus = () => {};
