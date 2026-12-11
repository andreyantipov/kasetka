import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { onThemeChange, resolveColor } from "../../features/theme/dom";

type Vec3 = [number, number, number];

interface CarouselItem {
  id: string;
  label: string;
  icon: string;
  kind: string;
}

interface Cartridge {
  width: number;
  height: number;
  depth: number;
  radius: number;
  /** How far the top corners step in (the "shoulders" of a cartridge); 0 for a plain rounded slab. */
  shoulder: number;
  color: string;
  /** Label area as insets from the front face [top, right, bottom, left], in scene units. */
  label: { inset: [number, number, number, number]; background: string; text: string };
}

interface CarouselProps {
  items: CarouselItem[];
  selected: number;
  spacing: number;
  sideTilt: number;
  sideDepth: number;
  focusScale: number;
  focusDepth: number;
  focusRotation: Vec3;
  cartridge: Cartridge;
  camera: { position: Vec3; fov: number };
  light: { ambient: number; key: number; keyPosition: Vec3 };
  shadow: number;
  onActivate: () => void;
}

/** Cards further than this from the selection are not mounted, so long shelves stay cheap. */
const WINDOW = 5;

/** The 3D shelf. Every look-and-feel number comes from the spec; nothing here is a design decision. */
export function Carousel(props: CarouselProps) {
  const body = useMemo(() => cartridgeGeometry(props.cartridge), [props.cartridge]);
  useEffect(() => () => body.dispose(), [body]);
  // Colors may be theme references ("var(--k-cart)"); re-resolve them when the palette changes.
  const [themeVersion, setThemeVersion] = useState(0);
  useEffect(() => onThemeChange(() => setThemeVersion((v) => v + 1)), []);
  const cartridge = useMemo<Cartridge>(() => {
    const c = props.cartridge;
    return { ...c, color: resolveColor(c.color), label: { ...c.label, background: resolveColor(c.label.background), text: resolveColor(c.label.text) } };
  }, [props.cartridge, themeVersion]);

  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <Canvas camera={{ position: props.camera.position, fov: props.camera.fov }} dpr={[1, 2]} gl={{ alpha: true, antialias: true }}>
        <hemisphereLight args={["#ffffff", "#8a8798", props.light.ambient]} />
        <directionalLight position={props.light.keyPosition} intensity={props.light.key} />
        {props.items.map((item, i) =>
          Math.abs(i - props.selected) <= WINDOW ? (
            <Card key={item.id} {...props} item={item} offset={i - props.selected} body={body} cartridge={cartridge} />
          ) : null,
        )}
      </Canvas>
    </div>
  );
}

function Card(props: CarouselProps & { item: CarouselItem; offset: number; body: THREE.BufferGeometry }) {
  const group = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const focused = props.offset === 0;
  const c = props.cartridge;
  const label = useLabelTexture(props.item, c);
  const [top, right, bottom, left] = c.label.inset;
  const labelW = c.width - left - right;
  const labelH = c.height - top - bottom;

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 10);
    const side = Math.sign(props.offset);
    const target = {
      x: props.offset * props.spacing + side * (props.focusScale - 1) * c.width * 0.5,
      z: focused ? props.focusDepth : -props.sideDepth,
      rx: focused ? props.focusRotation[0] : 0,
      ry: focused ? props.focusRotation[1] : -side * props.sideTilt,
      rz: focused ? props.focusRotation[2] : 0,
      s: focused ? props.focusScale : 1,
    };
    g.position.x += (target.x - g.position.x) * k;
    g.position.z += (target.z - g.position.z) * k;
    g.rotation.x += (target.rx - g.rotation.x) * k;
    g.rotation.y += (target.ry - g.rotation.y) * k;
    g.rotation.z += (target.rz - g.rotation.z) * k;
    g.scale.setScalar(g.scale.x + (target.s - g.scale.x) * k);
    if (shadow.current) shadow.current.position.x = g.position.x;
  });

  return (
    <>
      <group ref={group} position={[props.offset * props.spacing, 0, 0]} onClick={focused ? props.onActivate : undefined}>
        <mesh geometry={props.body}>
          <meshStandardMaterial color={c.color} roughness={0.55} metalness={0.05} />
        </mesh>
        <mesh position={[(left - right) / 2, (bottom - top) / 2, c.depth / 2 + 0.002]}>
          <planeGeometry args={[labelW, labelH]} />
          <meshStandardMaterial map={label} roughness={0.7} />
        </mesh>
      </group>
      {props.shadow > 0 && (
        <mesh ref={shadow} position={[props.offset * props.spacing, -c.height * 0.62, -0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[c.width * 0.5, 32]} />
          <meshBasicMaterial color="#000000" transparent opacity={props.shadow} depthWrite={false} />
        </mesh>
      )}
    </>
  );
}

/** A cartridge body: a rounded rectangle with stepped-in top corners, extruded and bevelled. */
function cartridgeGeometry(c: Cartridge): THREE.BufferGeometry {
  const w = c.width / 2;
  const h = c.height / 2;
  const r = Math.min(c.radius, w / 2, h / 2);
  const s = Math.min(c.shoulder, w / 3);
  const shape = new THREE.Shape();
  shape.moveTo(-w + r, -h);
  shape.lineTo(w - r, -h);
  shape.quadraticCurveTo(w, -h, w, -h + r);
  shape.lineTo(w, h - s - r);
  if (s > 0) {
    // Right shoulder: step in, then up to the top edge.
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
    shape.quadraticCurveTo(w, h, w - r, h);
    shape.lineTo(-w + r, h);
    shape.quadraticCurveTo(-w, h, -w, h - r);
  }
  shape.lineTo(-w, -h + r);
  shape.quadraticCurveTo(-w, -h, -w + r, -h);

  const bevel = Math.min(0.03, c.depth / 4);
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth: c.depth - bevel * 2,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geometry.translate(0, 0, -(c.depth - bevel * 2) / 2);
  return geometry;
}

/** The sticker: the app's icon over its name, or just the title (ROMs), on the label color. */
function useLabelTexture(item: CarouselItem, c: Cartridge): THREE.CanvasTexture {
  const [top, right, bottom, left] = c.label.inset;
  const aspect = (c.width - left - right) / (c.height - top - bottom);
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.height = 320;
    canvas.width = Math.round(320 * aspect);
    const t = new THREE.CanvasTexture(canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [aspect]);

  useEffect(() => {
    const canvas = texture.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    const { width: w, height: h } = canvas;
    const font = getComputedStyle(document.documentElement).getPropertyValue("--k-font").trim() || "monospace";
    let cancelled = false;

    const paint = (icon?: HTMLImageElement) => {
      ctx.fillStyle = c.label.background;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = c.label.text;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (icon) {
        const size = h * 0.52;
        ctx.drawImage(icon, (w - size) / 2, h * 0.12, size, size);
        ctx.font = `700 ${Math.round(h * 0.085)}px ${font}`;
        const lines = wrap(ctx, item.label, w * 0.86).slice(0, 2);
        lines.forEach((line, i) => ctx.fillText(line, w / 2, h * 0.76 + i * h * 0.1));
      } else {
        ctx.font = `700 ${Math.round(h * 0.11)}px ${font}`;
        const lines = wrap(ctx, item.label, w * 0.84).slice(0, 4);
        lines.forEach((line, i) => ctx.fillText(line, w / 2, h / 2 + (i - (lines.length - 1) / 2) * h * 0.13));
      }
      texture.needsUpdate = true;
    };

    paint();
    if (item.icon) {
      const img = new Image();
      img.onload = () => !cancelled && paint(img);
      img.src = item.icon;
    }
    // Repaint once the bundled font is ready, so labels never stay in a fallback face.
    document.fonts?.ready.then(() => !cancelled && !item.icon && paint());
    return () => {
      cancelled = true;
    };
  }, [item.icon, item.label, c.label.background, c.label.text, texture]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}
