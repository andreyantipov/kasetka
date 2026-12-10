import { Canvas, useFrame } from "@react-three/fiber";
import { useRef } from "react";
import * as THREE from "three";

type Vec3 = [number, number, number];

interface CarouselProps {
  items: { id: string; label: string }[];
  selected: number;
  spacing: number;
  tilt: number;
  focusScale: number;
  focusDepth: number;
  cardSize: Vec3;
  camera: { position: Vec3; fov: number };
  light: { ambient: number; key: number; keyPosition: Vec3 };
  saturation: number;
  lightness: number;
  onActivate: () => void;
}

/** The 3D shelf. Every look-and-feel number comes from the spec; nothing here is a design decision. */
export function Carousel(props: CarouselProps) {
  return (
    <div style={{ flex: 1, minHeight: 0 }}>
      <Canvas camera={{ position: props.camera.position, fov: props.camera.fov }} dpr={[1, 2]}>
        <hemisphereLight args={["#ffffff", "#30303a", props.light.ambient]} />
        <directionalLight position={props.light.keyPosition} intensity={props.light.key} />
        {props.items.map((item, i) => (
          <Card key={item.id} id={item.id} offset={i - props.selected} {...props} />
        ))}
      </Canvas>
    </div>
  );
}

function Card(props: CarouselProps & { id: string; offset: number }) {
  const mesh = useRef<THREE.Mesh>(null);
  const focused = props.offset === 0;

  useFrame((_, dt) => {
    const m = mesh.current;
    if (!m) return;
    const k = 1 - Math.exp(-Math.min(dt, 0.05) * 10);
    m.position.x += (props.offset * props.spacing - m.position.x) * k;
    m.position.z += ((focused ? props.focusDepth : 0) - m.position.z) * k;
    m.rotation.y += ((focused ? 0 : -props.offset * props.tilt) - m.rotation.y) * k;
    const s = focused ? props.focusScale : 1;
    m.scale.setScalar(m.scale.x + (s - m.scale.x) * k);
  });

  return (
    <mesh ref={mesh} position={[props.offset * props.spacing, 0, 0]} onClick={focused ? props.onActivate : undefined}>
      <boxGeometry args={props.cardSize} />
      <meshStandardMaterial color={colorFor(props.id, props.saturation, props.lightness)} roughness={0.55} />
    </mesh>
  );
}

function colorFor(id: string, saturation: number, lightness: number): THREE.Color {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return new THREE.Color().setHSL((h % 360) / 360, saturation, lightness);
}
