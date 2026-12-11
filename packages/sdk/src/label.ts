/**
 * Labels for game media: the cover art when there is one, the app icon for apps, and otherwise a generated cover —
 * so every item looks like a finished product. Deterministic: the same title always gets the same art.
 * Used by layouts to paint a canvas (a WebGL texture, or an <img>-like tile).
 */

export interface LabelInput {
  label: string;
  /** Short platform name for the corner tag (e.g. "GBA"), or "". */
  platform: string;
  icon?: HTMLImageElement | null;
  cover?: HTMLImageElement | null;
  background: string;
  text: string;
  font: string;
  /** Left band (a disc case's spine) in label widths, and its color. */
  spine?: number;
  spineColor?: string;
  /** Marks set by extensions (e.g. "★"), drawn as badges in the top-right corner. */
  marks?: ReadonlyArray<string>;
}

const images = new Map<string, Promise<HTMLImageElement | null>>();
const ready = new Map<string, HTMLImageElement | null>();

/** An image loadImage already finished (or null), so a label can be painted complete in its first frame. */
export function peekImage(url: string): HTMLImageElement | null | undefined {
  return url ? ready.get(url) : null;
}

/** Loads (once) an image by URL; null when it fails. */
export function loadImage(url: string): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  let p = images.get(url);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => (ready.set(url, img), resolve(img));
      img.onerror = () => (ready.set(url, null), resolve(null));
      img.src = url;
    });
    images.set(url, p);
  }
  return p;
}

/** Paints a whole label onto `ctx` (w × h). */
export function paintLabel(ctx: CanvasRenderingContext2D, w: number, h: number, input: LabelInput): void {
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  const spine = Math.round((input.spine ?? 0) * w);
  if (spine > 0) {
    ctx.fillStyle = input.spineColor ?? "#111";
    ctx.fillRect(0, 0, spine, h);
    ctx.save();
    ctx.translate(spine / 2, h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = "#fff";
    ctx.font = `700 ${Math.round(spine * 0.45)}px ${input.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(input.platform.toUpperCase(), 0, 0);
    ctx.restore();
  }
  ctx.translate(spine, 0);
  const lw = w - spine;

  if (input.cover) paintImage(ctx, input.cover, lw, h);
  else if (input.icon) paintIcon(ctx, lw, h, input);
  else paintGenerated(ctx, lw, h, input);
  paintMarks(ctx, lw, h, input);
  ctx.restore();
}

/** Round gold badges, right to left from the top-right corner. */
export function paintMarks(ctx: CanvasRenderingContext2D, w: number, h: number, input: Pick<LabelInput, "marks" | "font">): void {
  const r = Math.round(Math.min(w, h) * 0.11);
  (input.marks ?? []).forEach((mark, i) => {
    const cx = w - r * 1.35 - i * r * 2.2;
    const cy = r * 1.35;
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.45)";
    ctx.shadowBlur = r * 0.5;
    ctx.fillStyle = "#f5c542";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = r * 0.14;
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.stroke();
    ctx.fillStyle = "#3a2a00";
    ctx.font = `700 ${Math.round(r * 1.25)}px ${input.font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(mark, cx, cy + r * 0.06);
    ctx.restore();
  });
}

/** Cover art, cropped to fill; small pixel art (title screens) is scaled up without blurring. */
function paintImage(ctx: CanvasRenderingContext2D, img: HTMLImageElement, w: number, h: number) {
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.imageSmoothingEnabled = img.naturalWidth > 320;
  ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  ctx.imageSmoothingEnabled = true;
}

function paintIcon(ctx: CanvasRenderingContext2D, w: number, h: number, input: LabelInput) {
  ctx.fillStyle = input.background;
  ctx.fillRect(0, 0, w, h);
  const size = Math.min(h * 0.52, w * 0.6);
  ctx.drawImage(input.icon!, (w - size) / 2, h * 0.12, size, size);
  ctx.fillStyle = input.text;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 ${Math.round(h * 0.085)}px ${input.font}`;
  lines(ctx, input.label, w * 0.86, 2).forEach((line, i) => ctx.fillText(line, w / 2, h * 0.76 + i * h * 0.1));
}

/** A generated cover: one of a few retro motifs in colors derived from the title, with the title set below. */
function paintGenerated(ctx: CanvasRenderingContext2D, w: number, h: number, input: LabelInput) {
  const rand = rng(hash(input.label));
  const hue = Math.floor(rand() * 360);
  const hue2 = (hue + 30 + Math.floor(rand() * 150)) % 360;
  const light = `hsl(${hue} 70% 62%)`;
  const mid = `hsl(${hue2} 60% 45%)`;
  const dark = `hsl(${hue2} 45% 16%)`;
  const art = h * 0.64;

  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, art);
  ctx.clip();
  motifs[Math.floor(rand() * motifs.length)](ctx, w, art, { light, mid, dark, rand });
  ctx.restore();

  // Title plate.
  ctx.fillStyle = "#fff";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const pad = w * 0.07;
  let size = Math.round(h * 0.12);
  let text: string[] = [];
  for (; size > h * 0.065; size -= 2) {
    ctx.font = `700 ${size}px ${input.font}`;
    text = lines(ctx, input.label.toUpperCase(), w - pad * 2, 2);
    if (!text.at(-1)?.endsWith("…")) break;
  }
  const lineH = size * 1.05;
  const top = art + (h - art - lineH * text.length) / 2 + size * 0.85;
  text.forEach((line, i) => ctx.fillText(line, pad, top + i * lineH));
  ctx.fillStyle = light;
  ctx.fillRect(0, art, w, Math.max(2, h * 0.012));

  if (input.platform) {
    ctx.font = `700 ${Math.round(h * 0.06)}px ${input.font}`;
    const tw = ctx.measureText(input.platform).width + h * 0.06;
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    roundRect(ctx, pad * 0.6, pad * 0.6, tw, h * 0.09, h * 0.02);
    ctx.fillStyle = "#fff";
    ctx.textBaseline = "middle";
    ctx.fillText(input.platform, pad * 0.6 + h * 0.03, pad * 0.6 + h * 0.047);
  }
}

type Motif = (ctx: CanvasRenderingContext2D, w: number, h: number, c: { light: string; mid: string; dark: string; rand: () => number }) => void;

const motifs: Motif[] = [
  // Sunset over a perspective grid.
  (ctx, w, h, c) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, c.dark);
    sky.addColorStop(1, c.mid);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    const horizon = h * 0.68;
    ctx.fillStyle = c.light;
    ctx.beginPath();
    ctx.arc(w * (0.35 + c.rand() * 0.3), horizon, h * 0.36, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = c.mid;
    for (let i = 0; i < 4; i++) ctx.fillRect(0, horizon - h * (0.05 + i * 0.07), w, h * 0.018 * (4 - i) * 0.5);
    ctx.fillStyle = c.dark;
    ctx.fillRect(0, horizon, w, h - horizon);
    ctx.strokeStyle = c.light;
    ctx.lineWidth = Math.max(1, h * 0.008);
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(w / 2 + i * w * 0.04, horizon);
      ctx.lineTo(w / 2 + i * w * 0.22, h);
      ctx.stroke();
    }
    for (let i = 1; i < 6; i++) {
      const y = horizon + (h - horizon) * (i / 6) ** 1.8;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  },
  // Diagonal racing stripes.
  (ctx, w, h, c) => {
    ctx.fillStyle = c.dark;
    ctx.fillRect(0, 0, w, h);
    const band = h * (0.12 + c.rand() * 0.08);
    [c.light, c.mid, "#f4efe6"].forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      const o = i * band * 1.25 + h * 0.2;
      ctx.moveTo(-w * 0.1, h - o);
      ctx.lineTo(w * 1.1, -o + h * 0.15);
      ctx.lineTo(w * 1.1, -o + h * 0.15 + band);
      ctx.lineTo(-w * 0.1, h - o + band);
      ctx.fill();
    });
  },
  // Pixel blocks, like a sprite sheet.
  (ctx, w, h, c) => {
    ctx.fillStyle = c.mid;
    ctx.fillRect(0, 0, w, h);
    const cell = h / 7;
    const colors = [c.light, c.dark, "#f4efe6", c.mid];
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < Math.ceil(w / cell); x++) {
        if (c.rand() < 0.45) continue;
        ctx.fillStyle = colors[Math.floor(c.rand() * colors.length)];
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
  },
  // Concentric rings off-center.
  (ctx, w, h, c) => {
    ctx.fillStyle = c.light;
    ctx.fillRect(0, 0, w, h);
    const cx = w * (0.2 + c.rand() * 0.6);
    const cy = h * (0.3 + c.rand() * 0.6);
    for (let r = Math.hypot(w, h), i = 0; r > 0; r -= h * 0.11, i++) {
      ctx.fillStyle = i % 2 ? c.light : i % 3 ? c.mid : c.dark;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  },
];

/** Word-wraps `text` into at most `max` lines; the last one ends with "…" when it does not fit. */
export function lines(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const out: string[] = [];
  let line = "";
  const words = text.split(/\s+/).filter(Boolean);
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(next).width <= width || !line) {
      line = next;
      continue;
    }
    out.push(line);
    line = words[i];
    if (out.length === max) {
      line = "";
      out[max - 1] = ellipsize(ctx, `${out[max - 1]} ${words.slice(i).join(" ")}`, width);
      break;
    }
  }
  if (line) out.push(ctx.measureText(line).width > width ? ellipsize(ctx, line, width) : line);
  return out;
}

function ellipsize(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
