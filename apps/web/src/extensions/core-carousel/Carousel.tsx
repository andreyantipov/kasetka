import { type ItemView, loadImage, type MarkStyle, type Media, paintLabel } from "@kasetka/sdk";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type React from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { onThemeChange, resolveColor } from "../../shared/theme";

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
  /** Which shelf and filter the items are from: when it changes, the old row leaves and the new one arrives. */
  group: string;
  /** Styles of the marks items carry (/library/marks). */
  markStyles: Readonly<Record<string, MarkStyle>>;
}

type Finish = NonNullable<MarkStyle["finish"]>;
/** Special shells: metal reflects a soft studio environment; clear plastic shows the scene through. */
const FINISHES: Record<Finish, { color: string; metalness: number; roughness: number; opacity: number }> = {
  gold: { color: "#c8901c", metalness: 1, roughness: 0.3, opacity: 1 },
  silver: { color: "#d4d8e0", metalness: 1, roughness: 0.22, opacity: 1 },
  clear: { color: "#9b8cff", metalness: 0, roughness: 0.12, opacity: 0.55 },
};

/** A soft studio environment for metal finishes, made once per renderer (no files, no network). */
function useStudio(): THREE.Texture {
  const gl = useThree((s) => s.gl);
  const texture = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const t = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    return t;
  }, [gl]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** A card of the row that was just replaced, animating out. */
interface Leaving {
  item: ItemView;
  x: number;
  offset: number;
}

/** Horizontal drag in progress, in scene units (cards follow the finger). */
type Drag = { current: number };

const noDrag: Drag = { current: 0 };
/** Seconds between neighbours arriving, and how far above (scene units) a new row starts. */
const STAGGER = 0.045;
const ENTER_FROM = 3.2;
const LEAVE_TO = -3.4;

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
  useEffect(() => onThemeChange(() => setThemeVersion((v) => v + 1)), []);
  // The canvas measures itself on resize; under StrictMode's double mount the first measurement can be lost,
  // leaving a 300×150 canvas until something resizes. Nudge it once after mounting.
  useEffect(() => {
    const t = setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
    return () => clearTimeout(t);
  }, []);

  const mediaOf = (item: ItemView): Media => props.platforms[item.platform]?.media ?? props.fallback;

  // Switching shelf or filter: keep the old row on screen for a moment so it can leave.
  const lastRow = useRef<{ group: string; cards: Leaving[] } | null>(null);
  // Cards mounted before this moment (just after a switch or on start) arrive from above; ones that only
  // scroll into the window later appear in place, so browsing never makes cards jump.
  const arriveUntil = useRef(performance.now() + 500);
  if (lastRow.current && lastRow.current.group !== props.group) arriveUntil.current = performance.now() + 500;
  const [leaving, setLeaving] = useState<{ group: string; cards: Leaving[] } | null>(null);
  useEffect(() => {
    const last = lastRow.current;
    if (!last || last.group === props.group) return;
    setLeaving(last);
    const t = setTimeout(() => setLeaving(null), 450);
    return () => clearTimeout(t);
  }, [props.group]);

  const mediaKey = [...new Set([...props.items, ...(leaving?.cards.map((c) => c.item) ?? [])].map((i) => i.platform))].sort().join(",");
  const looks = useMemo(() => {
    const out = new Map<Media, { media: Media; body: THREE.BufferGeometry }>();
    for (const item of [...props.items, ...(leaving?.cards.map((c) => c.item) ?? [])]) {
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

  // Centers along x relative to the selected item: media differ in width, so positions accumulate.
  const xs = useMemo(() => {
    const width = (i: number) => mediaOf(props.items[i]).width * (i === props.selected ? props.focusScale : 1);
    const out: number[] = [];
    out[props.selected] = 0;
    for (let i = props.selected + 1; i < props.items.length; i++) out[i] = out[i - 1] + width(i - 1) / 2 + props.gap + width(i) / 2;
    for (let i = props.selected - 1; i >= 0; i--) out[i] = out[i + 1] - width(i + 1) / 2 - props.gap - width(i) / 2;
    return out;
  }, [props.items, props.selected, props.gap, props.focusScale, props.platforms, props.fallback]);

  // Remember the row as committed (after the effect above has read the previous one).
  useEffect(() => {
    lastRow.current = {
      group: props.group,
      cards: props.items.flatMap((item, i) => (Math.abs(i - props.selected) <= WINDOW ? [{ item, x: xs[i] ?? 0, offset: i - props.selected }] : [])),
    };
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
      const next = Math.max(0, Math.min(props.items.length - 1, props.selected + n));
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
          if (Math.abs(i - props.selected) > WINDOW) return null;
          const look = looks.get(mediaOf(item))!;
          return (
            <Card
              key={`${props.group}:${item.id}`}
              {...props}
              arriveUntil={arriveUntil.current}
              index={i}
              drag={drag}
              item={item}
              x={xs[i] ?? 0}
              offset={i - props.selected}
              media={look.media}
              body={look.body}
              tag={props.platforms[item.platform]?.short ?? ""}
            />
          );
        })}
        {leaving?.cards.map((c) => {
          const look = looks.get(mediaOf(c.item));
          if (!look) return null;
          return (
            <Card
              key={`${leaving.group}:${c.item.id}:out`}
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
            />
          );
        })}
      </Canvas>
    </div>
  );
}

function Card(
  props: CarouselProps & { item: ItemView; index: number; drag: Drag; x: number; offset: number; media: Media; body: THREE.BufferGeometry; tag: string; leaving?: boolean; arriveUntil: number },
) {
  const finish = props.item.marks.map((k) => props.markStyles[k]?.finish).find(Boolean);
  const badges = props.item.marks.filter((k) => props.markStyles[k]?.badge ?? !props.markStyles[k]?.finish);
  const studio = useStudio();
  const group = useRef<THREE.Group>(null);
  // Arrive from above, neighbours one after another outward from the focus; leave downwards the same way.
  const born = useRef<number | null>(null);
  const [arriving] = useState(() => !props.leaving && performance.now() < props.arriveUntil);
  const shadow = useRef<THREE.Mesh>(null);
  // Where the card starts, set once: a `position` prop would be re-applied by R3F on every re-render
  // (every step changes x), snapping the card back instead of letting it glide.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only on mount
  useLayoutEffect(() => {
    group.current?.position.set(props.x, arriving ? ENTER_FROM : 0, -props.sideDepth);
  }, []);
  const focused = props.offset === 0;
  const m = props.media;
  const label = useLabelTexture(props.item, m, props.tag, badges);
  const [top, right, bottom, left] = m.label.inset;
  const labelW = m.width - left - right;
  const labelH = m.height - top - bottom;

  useFrame((state, dt) => {
    const g = group.current;
    if (!g) return;
    born.current ??= state.clock.elapsedTime;
    if (arriving || props.leaving) {
      const waited = state.clock.elapsedTime - born.current - Math.abs(Math.round(props.offset)) * STAGGER;
      if (waited < 0) return;
    }
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * (props.leaving ? 9 : 10));
    const side = Math.sign(props.offset);
    const far = Math.max(0, Math.abs(props.offset) - 1); // 0 for the neighbours, growing outwards
    // A special finish catches the light: the focused one sways gently.
    const sway = focused && finish ? Math.sin(state.clock.elapsedTime * 1.3) * 0.09 : 0;
    const target = {
      y: props.leaving ? LEAVE_TO : 0,
      x: props.x + props.drag.current,
      z: focused ? props.focusDepth : -props.sideDepth - far * CURVE.sink,
      rx: focused ? props.focusRotation[0] : 0,
      ry: focused ? props.focusRotation[1] + sway : -side * (props.sideTilt + far * CURVE.turn),
      rz: focused ? props.focusRotation[2] : 0,
      s: focused ? props.focusScale : Math.max(0.6, 1 - far * CURVE.shrink),
    };
    g.position.x += (target.x - g.position.x) * k;
    g.position.y += (target.y - g.position.y) * k;
    g.position.z += (target.z - g.position.z) * k;
    g.rotation.x += (target.rx - g.rotation.x) * k;
    g.rotation.y += (target.ry - g.rotation.y) * k;
    g.rotation.z += (target.rz - g.rotation.z) * k;
    g.scale.setScalar(g.scale.x + (target.s - g.scale.x) * k);
    if (shadow.current) shadow.current.position.x = g.position.x;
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

/** The media's plastic, or a special finish. */
function Shell({ color, roughness, finish, studio }: { color: string; roughness: number; finish?: Finish; studio: THREE.Texture }) {
  if (!finish) return <meshStandardMaterial color={color} roughness={roughness} metalness={0.05} />;
  const f = FINISHES[finish];
  return (
    <meshStandardMaterial
      color={f.color}
      metalness={f.metalness}
      roughness={f.roughness}
      envMap={studio}
      envMapIntensity={1.1}
      transparent={f.opacity < 1}
      opacity={f.opacity}
    />
  );
}

/** The label: cover art, the app's icon over its name, or a generated cover (SDK paintLabel). */
function useLabelTexture(item: ItemView, m: Media, tag: string, badges: ReadonlyArray<string>): THREE.CanvasTexture {
  const [top, right, bottom, left] = m.label.inset;
  const aspect = (m.width - left - right) / (m.height - top - bottom);
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.height = 384;
    canvas.width = Math.round(384 * aspect);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [aspect]);

  useEffect(() => {
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const font = getComputedStyle(document.documentElement).getPropertyValue("--k-font").trim() || "monospace";
    let cancelled = false;
    const paint = (icon: HTMLImageElement | null, cover: HTMLImageElement | null) => {
      if (cancelled) return;
      paintLabel(ctx, canvas.width, canvas.height, {
        label: item.label,
        platform: tag,
        icon,
        cover,
        background: m.label.background,
        text: m.label.text,
        font,
        spine: m.label.spine,
        spineColor: m.label.spineColor,
        marks: badges,
      });
      texture.needsUpdate = true;
    };
    paint(null, null);
    Promise.all([loadImage(item.icon), loadImage(item.cover)]).then(([icon, cover]) => {
      if (icon || cover) paint(icon, cover);
    });
    // Repaint once the bundled font is ready, so labels never stay in a fallback face.
    document.fonts?.ready.then(() => Promise.all([loadImage(item.icon), loadImage(item.cover)]).then(([icon, cover]) => paint(icon, cover)));
    return () => {
      cancelled = true;
    };
  }, [item.icon, item.cover, item.label, badges.join(""), tag, m.label.background, m.label.text, m.label.spine, m.label.spineColor, texture]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}
