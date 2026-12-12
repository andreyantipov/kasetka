import { type ItemView, loadImage, type MarkStyle, type Media, paintLabel, peekImage } from "@kasetka/sdk";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type React from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { onThemeChange, resolveColor } from "../../shared/theme";
import { type Finish, markLook, type Placed, RING_MIN, ringOffset, rowChange, shellLook } from "./row";

type Vec3 = [number, number, number];

export interface PlatformLook {
  short: string;
  media: Media;
}

interface CarouselProps {
  items: ItemView[];
  selected: number;
  platforms: Record<string, PlatformLook>;
  /** Media for items whose platform defines none. */
  fallback: Media;
  /** Gap between neighbouring media, in scene units. */
  gap: number;
  sideTilt: number;
  sideDepth: number;
  focusScale: number;
  focusDepth: number;
  focusRotation: Vec3;
  camera: { position: Vec3; fov: number };
  light: { ambient: number; key: number; keyPosition: Vec3 };
  shadow: number;
  onActivate: () => void;
  /** Focus another item (a tap on it, or a drag). */
  onSelect: (index: number) => void;
  /** Which shelf and filter the items are from (kept for layouts that key on it; the row itself diffs items). */
  group: string;
  /** Styles of the marks items carry (/library/marks). */
  markStyles: Readonly<Record<string, MarkStyle>>;
}

/** A soft studio environment for metal finishes, made once per renderer and shared by every card
 *  (generating it is expensive: doing it per card stalled every row change). No files, no network. */
const studios = new WeakMap<THREE.WebGLRenderer, THREE.Texture>();
function useStudio(): THREE.Texture {
  const gl = useThree((s) => s.gl);
  let texture = studios.get(gl);
  if (!texture) {
    const pmrem = new THREE.PMREMGenerator(gl);
    texture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    studios.set(gl, texture);
  }
  return texture;
}

/** A card that left the row, still on screen while it animates out. */
type Ghost = Placed & { key: string };

/** Horizontal drag in progress, in scene units (cards follow the finger). */
type Drag = { current: number };

const noDrag: Drag = { current: 0 };
/** Seconds between neighbours arriving, and how far above (scene units) a new row starts. */
const STAGGER = 0.022;
/** How long a leaving card animates before it is removed (animation seconds). */
const EXIT_SECONDS = 0.3;
const ENTER_FROM = 1.6;
/** How far leaving cards fall (scene units): well past the bottom edge, so none hangs in view. */
const LEAVE_TO = -7;
/** The focused item starts showing off after this long, and eases into it over IDLE_RAMP. */
const IDLE_AFTER = 1.2;
const IDLE_RAMP = 0.8;
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Media further than this from the selection are not mounted, so long shelves stay cheap. */
const WINDOW = 5;
/** Beyond the neighbours, media turn away and sink back progressively, like a coverflow, so the row curves
 *  out of view at the edges instead of being cut off. */
const CURVE = { turn: 0.22, sink: 0.45, shrink: 0.1 };

/**
 * The 3D shelf: each item drawn as its platform's media (a Game Boy cartridge, a PS1 case, an SD card).
 * Every look-and-feel number comes from the spec and the platforms; nothing here is a design decision.
 */
export function Carousel(props: CarouselProps) {
  // Colors may be theme references ("var(--k-cart)"); re-resolve them when the palette changes.
  const [themeVersion, setThemeVersion] = useState(0);
  useEffect(
    () =>
      onThemeChange(() => {
        labelFont = undefined;
        setThemeVersion((v) => v + 1);
      }),
    [],
  );
  // The canvas measures itself on resize; under StrictMode's double mount the first measurement can be lost,
  // leaving a 300×150 canvas until something resizes. Nudge it once after mounting.
  useEffect(() => {
    const t = setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    return () => clearTimeout(t);
  }, []);

  const mediaOf = (item: ItemView): Media => props.platforms[item.platform]?.media ?? props.fallback;

  // When the row changes (another shelf, a filter, an item unpinned): items still in it glide to their new place,
  // the others drop out, new ones arrive from above. Cards that merely scroll into the window appear in place.
  const rowKey = props.items.map((i) => i.id).join("\n");
  const lastRowKey = useRef<string | null>(null);
  const lastPlaced = useRef<Placed[]>([]);
  const arriveUntil = useRef(performance.now() + 500);
  if (lastRowKey.current !== null && lastRowKey.current !== rowKey) arriveUntil.current = performance.now() + 500;
  const [ghosts, setGhosts] = useState<Ghost[]>([]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs per row change, reading the previous row
  useEffect(() => {
    if (lastRowKey.current === null || lastRowKey.current === rowKey) return;
    const stamp = Math.round(performance.now());
    const gone: Ghost[] = rowChange(lastPlaced.current, props.items).leaving.map((c) => ({ ...c, key: `${c.item.id}:out:${stamp}` }));
    if (gone.length === 0) return;
    setGhosts((g) => [...g, ...gone]);
  }, [rowKey]);
  // A leaving card reports when its animation is done (in animation time, so a stall cannot cut it short).
  const ghostGone = (key: string) => setGhosts((g) => g.filter((x) => x.key !== key));

  const mediaKey = [...new Set([...props.items, ...ghosts.map((c) => c.item)].map((i) => i.platform))].sort().join(",");
  const looks = useMemo(() => {
    const out = new Map<Media, { media: Media; body: THREE.BufferGeometry }>();
    for (const item of [...props.items, ...ghosts.map((c) => c.item)]) {
      const m = mediaOf(item);
      if (out.has(m)) continue;
      const media: Media = {
        ...m,
        color: resolveColor(m.color),
        label: { ...m.label, background: resolveColor(m.label.background), text: resolveColor(m.label.text), spineColor: resolveColor(m.label.spineColor) },
      };
      out.set(m, { media, body: mediaGeometry(media) });
    }
    return out;
    // biome-ignore lint/correctness/useExhaustiveDependencies: mediaKey stands for the items' media
  }, [mediaKey, props.platforms, props.fallback, themeVersion]);
  useEffect(() => () => looks.forEach((l) => l.body.dispose()), [looks]);

  // The row is a ring: past the last item comes the first (stepping wraps), so each item sits at its shortest
  // distance from the focus — wrapping is then an ordinary one-card step, not a sweep across the whole row.
  const n = props.items.length;
  const off = (i: number) => ringOffset(i, props.selected, n);
  // Centers along x relative to the selected item: media differ in width, so positions accumulate outward.
  const xs = useMemo(() => {
    const width = (i: number) => mediaOf(props.items[i]).width * (i === props.selected ? props.focusScale : 1);
    const byOffset = new Map<number, number>();
    props.items.forEach((_, i) => byOffset.set(ringOffset(i, props.selected, n), i));
    const out: number[] = [];
    out[props.selected] = 0;
    for (let o = 1; byOffset.has(o); o++) {
      const i = byOffset.get(o)!, prev = byOffset.get(o - 1)!;
      out[i] = out[prev] + width(prev) / 2 + props.gap + width(i) / 2;
    }
    for (let o = -1; byOffset.has(o); o--) {
      const i = byOffset.get(o)!, prev = byOffset.get(o + 1)!;
      out[i] = out[prev] - width(prev) / 2 - props.gap - width(i) / 2;
    }
    return out;
    // biome-ignore lint/correctness/useExhaustiveDependencies: n follows items
  }, [props.items, props.selected, props.gap, props.focusScale, props.platforms, props.fallback]);

  // Remember the row as committed (after the effect above has read the previous one).
  useEffect(() => {
    lastRowKey.current = rowKey;
    lastPlaced.current = props.items.flatMap((item, i) => (Math.abs(off(i)) <= WINDOW ? [{ item, x: xs[i] ?? 0, offset: off(i) }] : []));
  });

  // Touch: drag the row sideways; on release, land on the item nearest to where it was dragged.
  const drag = useRef(0);
  const touch = useRef<{ x: number; t: number; id: number; moved: boolean } | null>(null);
  const unitsPerPx = (el: HTMLElement) => (2 * props.camera.position[2] * Math.tan(((props.camera.fov / 2) * Math.PI) / 180)) / el.clientHeight;
  const pointer = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.isPrimary) touch.current = { x: e.clientX, t: e.timeStamp, id: e.pointerId, moved: false };
    },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const t = touch.current;
      if (!t || e.pointerId !== t.id) return;
      const dx = e.clientX - t.x;
      if (Math.abs(dx) > 10) t.moved = true;
      if (t.moved) drag.current = dx * unitsPerPx(e.currentTarget);
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      const t = touch.current;
      touch.current = null;
      if (!t || e.pointerId !== t.id || !t.moved) return;
      const dx = e.clientX - t.x;
      const step = mediaOf(props.items[props.selected] ?? props.items[0]).width + props.gap;
      let n = Math.round((-dx * unitsPerPx(e.currentTarget)) / step);
      if (n === 0 && Math.abs(dx) / Math.max(1, e.timeStamp - t.t) > 0.4) n = dx < 0 ? 1 : -1; // a quick flick moves one
      drag.current = 0;
      const len = props.items.length;
      const next = len >= RING_MIN ? (((props.selected + n) % len) + len) % len : Math.max(0, Math.min(len - 1, props.selected + n));
      if (next !== props.selected) props.onSelect(next);
    },
    onPointerCancel: () => {
      touch.current = null;
      drag.current = 0;
    },
  };

  return (
    <div style={{ position: "absolute", inset: 0, touchAction: "none" }} data-gesture-owner="x" {...pointer}>
      <Canvas camera={{ position: props.camera.position, fov: props.camera.fov }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
        <hemisphereLight args={["#ffffff", "#8a8798", props.light.ambient]} />
        <directionalLight position={props.light.keyPosition} intensity={props.light.key} />
        {props.items.map((item, i) => {
          if (Math.abs(off(i)) > WINDOW) return null;
          const look = looks.get(mediaOf(item))!;
          return (
            <Card
              key={item.id}
              {...props}
              arriveUntil={arriveUntil.current}
              index={i}
              drag={drag}
              item={item}
              x={xs[i] ?? 0}
              offset={off(i)}
              ringSize={n}
              ring={props.items}
              media={look.media}
              body={look.body}
              tag={props.platforms[item.platform]?.short ?? ""}
            />
          );
        })}
        {ghosts.map((c) => {
          const look = looks.get(mediaOf(c.item));
          if (!look) return null;
          return (
            <Card
              key={c.key}
              {...props}
              arriveUntil={0}
              index={-1}
              drag={noDrag}
              item={c.item}
              x={c.x}
              offset={c.offset === 0 ? 0.0001 : c.offset}
              media={look.media}
              body={look.body}
              tag={props.platforms[c.item.platform]?.short ?? ""}
              leaving
              onGone={() => ghostGone(c.key)}
            />
          );
        })}
      </Canvas>
    </div>
  );
}

function Card(
  props: CarouselProps & { item: ItemView; index: number; drag: Drag; x: number; offset: number; ringSize?: number; ring?: ReadonlyArray<unknown>; media: Media; body: THREE.BufferGeometry; tag: string; leaving?: boolean; onGone?: () => void; arriveUntil: number },
) {
  const { finish, badges } = markLook(props.item, props.markStyles);
  const studio = useStudio();
  const group = useRef<THREE.Group>(null);
  // Arrive from above, neighbours one after another outward from the focus; leave downwards the same way.
  // Its own animation clock: frame time clamped like the motion, so after a stall (a heavy frame) the
  // stagger and the exit still play out instead of being skipped.
  const age = useRef(0);
  const gone = useRef(false);
  const [arriving] = useState(() => !props.leaving && performance.now() < props.arriveUntil);
  const shadow = useRef<THREE.Mesh>(null);
  const showoff = useRef<THREE.Group>(null);
  const focusedFor = useRef(0);
  const idleWeight = useRef(0);
  // Where the card starts, set once: a `position` prop would be re-applied by R3F on every re-render
  // (every step changes x), snapping the card back instead of letting it glide.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on mount
  useLayoutEffect(() => {
    group.current?.position.set(props.x, arriving ? ENTER_FROM : 0, -props.sideDepth);
  }, []);
  const focused = props.offset === 0;
  // Crossing the ring's seam (a short row: the far-left card becomes the far-right one) would sweep a card across
  // the focus; instead it comes in from beyond its new side, like a card entering the row. Only a step within the
  // same row counts: when the row itself changes (a filter), staying cards glide to their new places.
  const lastOffset = useRef(props.offset);
  const lastRing = useRef(props.ring);
  const seam = useRef(false);
  if (!props.leaving && props.ringSize && lastRing.current === props.ring && Math.abs(props.offset - lastOffset.current) > props.ringSize / 2) seam.current = true;
  lastOffset.current = props.offset;
  lastRing.current = props.ring;
  const m = props.media;
  const label = useLabelTexture(props.item, m, props.tag, badges);
  const [top, right, bottom, left] = m.label.inset;
  const labelW = m.width - left - right;
  const labelH = m.height - top - bottom;

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    age.current += Math.min(dt, 0.05);
    if (props.leaving && !gone.current && age.current > EXIT_SECONDS + Math.abs(Math.round(props.offset)) * STAGGER) {
      gone.current = true;
      props.onGone?.();
    }
    let fall = 0;
    if (arriving || props.leaving) {
      const waited = age.current - Math.abs(Math.round(props.offset)) * STAGGER;
      if (waited < 0) return;
      // Leaving cards fall like dropped: slow first, then faster, out past the bottom edge (never easing to a stop).
      if (props.leaving) fall = Math.min(1, waited / EXIT_SECONDS) ** 2;
    }
    // Row changes are quick (arrivals and exits move faster than browsing) so switching never feels slow.
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * (props.leaving || (arriving && age.current < 0.6) ? 16 : 10));
    const side = Math.sign(props.offset);
    const far = Math.max(0, Math.abs(props.offset) - 1); // 0 for the neighbours, growing outwards
    // A special finish catches the light: the focused one sways gently.
    const sway = focused && finish ? Math.sin(state.clock.elapsedTime * 1.3) * 0.09 : 0;
    const target = {
      y: 0,
      x: props.x + props.drag.current,
      z: focused ? props.focusDepth : -props.sideDepth - far * CURVE.sink,
      rx: focused ? props.focusRotation[0] : 0,
      ry: focused ? props.focusRotation[1] + sway : -side * (props.sideTilt + far * CURVE.turn),
      rz: focused ? props.focusRotation[2] : 0,
      s: focused ? props.focusScale : Math.max(0.6, 1 - far * CURVE.shrink),
    };
    if (seam.current) {
      seam.current = false;
      g.position.x = target.x + side * (m.width + props.gap);
      g.scale.setScalar(target.s * 0.8);
    }
    g.position.x += (target.x - g.position.x) * k;
    if (props.leaving) g.position.y = LEAVE_TO * fall;
    else g.position.y += (target.y - g.position.y) * k;
    g.position.z += (target.z - g.position.z) * k;
    g.rotation.x += (target.rx - g.rotation.x) * k;
    g.rotation.y += (target.ry - g.rotation.y) * k;
    g.rotation.z += (target.rz - g.rotation.z) * k;
    g.scale.setScalar(g.scale.x + (target.s - g.scale.x) * k);
    if (shadow.current) shadow.current.position.x = g.position.x;

    // Showing off: after a moment in focus the item moves on its own, each kind of media in its own way.
    const step = Math.min(dt, 0.05);
    focusedFor.current = focused && !props.leaving ? focusedFor.current + step : 0;
    const want = focusedFor.current > IDLE_AFTER ? 1 : 0;
    idleWeight.current += Math.sign(want - idleWeight.current) * Math.min(Math.abs(want - idleWeight.current), step / (want ? IDLE_RAMP : 0.25));
    const s = showoff.current;
    if (s) {
      const w = smooth(idleWeight.current);
      const t = Math.max(0, focusedFor.current - IDLE_AFTER);
      s.position.set(0, 0, 0);
      s.rotation.set(0, 0, 0);
      if (w > 0) {
        switch (m.idle ?? "hover") {
          case "hover":
            s.position.y = Math.sin(t * 1.7) * 0.05 * w;
            s.rotation.y = Math.sin(t * 0.8) * 0.16 * w;
            s.rotation.z = Math.sin(t * 1.1) * 0.025 * w;
            break;
          case "spin": {
            // A full turn every few seconds, resting in between; unwinds if focus leaves mid-turn.
            const cycle = t % 5;
            s.rotation.y = smooth(Math.min(1, cycle / 1.4)) * Math.PI * 2 * w;
            s.position.y = Math.sin(t * 1.5) * 0.03 * w;
            break;
          }
          case "tilt":
            s.rotation.x = Math.sin(t * 1.2) * 0.12 * w;
            s.rotation.y = Math.sin(t * 0.6) * 0.14 * w;
            break;
        }
      }
    }
  });

  const ridges = Array.from({ length: m.ridges }, (_, i) => i);
  const ridgeTop = m.height / 2 - Math.max(m.notch, 0.06) - 0.02;
  return (
    <>
      <group
        ref={group}
        onClick={(e) => {
          if (e.delta > 10 || props.leaving) return; // the end of a drag, not a tap
          e.stopPropagation();
          if (focused) props.onActivate();
          else props.onSelect(props.index);
        }}
      >
        <group ref={showoff}>
        <mesh geometry={props.body}>
          <Shell color={m.color} roughness={0.55} finish={finish} studio={studio} />
        </mesh>
        {ridges.map((i) => (
          <mesh key={i} position={[-m.notch / 2, ridgeTop - i * 0.05, m.depth / 2 + 0.008]}>
            <boxGeometry args={[(m.width - m.notch) * 0.62, 0.022, 0.016]} />
            <Shell color={m.color} roughness={0.35} finish={finish} studio={studio} />
          </mesh>
        ))}
        <mesh position={[(left - right) / 2, (bottom - top) / 2, m.depth / 2 + 0.003]}>
          <planeGeometry args={[labelW, labelH]} />
          <meshStandardMaterial map={label} roughness={0.7} />
        </mesh>
        </group>
      </group>
      {props.shadow > 0 && (
        <mesh ref={shadow} visible={!props.leaving} position={[props.x, -m.height * 0.62, -0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[m.width * 0.5, 32]} />
          <meshBasicMaterial color="#000000" transparent opacity={props.shadow} depthWrite={false} />
        </mesh>
      )}
    </>
  );
}

/** A media body: a rounded rectangle, optionally with a cut top-right corner or stepped-in shoulders, extruded and bevelled. */
function mediaGeometry(m: Media): THREE.BufferGeometry {
  const w = m.width / 2;
  const h = m.height / 2;
  const r = Math.min(m.radius, w / 2, h / 2);
  const s = Math.min(m.shoulder, w / 3);
  const n = Math.min(m.notch, w, h);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  if (n > 0) {
    // Cut corner: straight diagonal from the right edge to the top edge.
    shape.lineTo(w, h - n);
    shape.lineTo(w - n, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
  } else if (s > 0) {
    shape.lineTo(w, h - s - r);
    shape.quadraticCurveTo(w, h - s, w - r, h - s);
    shape.lineTo(w - s + r, h - s);
    shape.quadraticCurveTo(w - s, h - s, w - s, h - s + r);
    shape.lineTo(w - s, h - r);
    shape.quadraticCurveTo(w - s, h, w - s - r, h);
    shape.lineTo(-w + s + r, h);
    shape.quadraticCurveTo(-w + s, h, -w + s, h - r);
    shape.lineTo(-w + s, h - s + r);
    shape.quadraticCurveTo(-w + s, h - s, -w + s - r, h - s);
    shape.lineTo(-w + r, h - s);
    shape.quadraticCurveTo(-w, h - s, -w, h - s - r);
  } else {
    shape.lineTo(w, h - r);
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
  }
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const bevel = Math.min(0.03, m.depth / 4);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: m.depth - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geometry.translate(0, 0, -(m.depth - bevel * 2) / 2);
  return geometry;
}

/** The media's plastic, or a special finish. A new material per finish (`key`), and every property set, so
 *  nothing of a previous finish (its reflections, its transparency) survives a change. */
function Shell({ color, roughness, finish, studio }: { color: string; roughness: number; finish?: Finish; studio: THREE.Texture }) {
  const look = shellLook(color, roughness, finish);
  return (
    <meshStandardMaterial
      key={finish ?? "plastic"}
      color={look.color}
      metalness={look.metalness}
      roughness={look.roughness}
      envMap={look.reflective ? studio : null}
      envMapIntensity={look.envMapIntensity}
      transparent={look.transparent}
      opacity={look.opacity}
    />
  );
}

/** The label: cover art, the app's icon over its name, or a generated cover (SDK paintLabel). */
/**
 * Painted labels, kept after their card leaves the screen: a card coming back (browsing back and forth, wrapping
 * round the ring) reuses its label instead of painting a canvas and uploading it again — that cost dropped frames.
 * Least recently used ones go first.
 */
const labels = new Map<string, THREE.CanvasTexture>();
const LABELS_KEPT = 48;
function keptLabel(key: string, make: () => THREE.CanvasTexture): { texture: THREE.CanvasTexture; fresh: boolean } {
  const had = labels.get(key);
  if (had) {
    labels.delete(key);
    labels.set(key, had);
    return { texture: had, fresh: false };
  }
  const texture = make();
  labels.set(key, texture);
  while (labels.size > LABELS_KEPT) {
    const [oldest, t] = labels.entries().next().value as [string, THREE.CanvasTexture];
    labels.delete(oldest);
    t.dispose();
  }
  return { texture, fresh: true };
}

/** The label font, read from the theme once (reading computed style per card forced a style recalculation). */
let labelFont: string | undefined;
const fontOf = () => (labelFont ??= getComputedStyle(document.documentElement).getPropertyValue("--k-font").trim() || "monospace");

function useLabelTexture(item: ItemView, m: Media, tag: string, badges: ReadonlyArray<string>): THREE.CanvasTexture {
  const [top, right, bottom, left] = m.label.inset;
  const aspect = (m.width - left - right) / (m.height - top - bottom);
  const key = [item.id, item.label, item.icon, item.cover, tag, badges.join(""), aspect.toFixed(4), m.label.background, m.label.text, m.label.spine, m.label.spineColor].join("|");
  const { texture, fresh } = useMemo(
    () =>
      keptLabel(key, () => {
        const canvas = document.createElement("canvas");
        canvas.height = 384;
        canvas.width = Math.round(384 * aspect);
        const t = new THREE.CanvasTexture(canvas);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 4;
        return t;
      }),
    // biome-ignore lint/correctness/useExhaustiveDependencies: the key covers everything painted
    [key],
  );

  // Painted before the first frame (layout effect, images already loaded taken as they are), so a card never
  // shows up blank; images still loading are painted in when they arrive. A kept label is already painted.
  useLayoutEffect(() => {
    if (!fresh) return;
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    let cancelled = false;
    const paint = (icon: HTMLImageElement | null, cover: HTMLImageElement | null) => {
      if (cancelled && labels.get(key) !== texture) return;
      paintLabel(ctx, canvas.width, canvas.height, {
        label: item.label,
        platform: tag,
        icon,
        cover,
        background: m.label.background,
        text: m.label.text,
        font: fontOf(),
        spine: m.label.spine,
        spineColor: m.label.spineColor,
        marks: badges,
      });
      texture.needsUpdate = true;
    };
    const icon = peekImage(item.icon);
    const cover = peekImage(item.cover);
    paint(icon ?? null, cover ?? null);
    // Images still loading land in the kept texture even if this card has left meanwhile.
    if (icon === undefined || cover === undefined) {
      Promise.all([loadImage(item.icon), loadImage(item.cover)]).then(([i, c]) => (i || c) && paint(i, c));
    }
    // Repaint once the bundled font is ready, so labels never stay in a fallback face.
    if (document.fonts && document.fonts.status !== "loaded") {
      document.fonts.ready.then(() => {
        labelFont = undefined;
        return Promise.all([loadImage(item.icon), loadImage(item.cover)]).then(([i, c]) => paint(i, c));
      });
    }
    return () => {
      cancelled = true;
    };
  }, [texture, fresh]);

  return texture;
}
