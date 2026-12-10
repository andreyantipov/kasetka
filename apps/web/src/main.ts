import * as THREE from "three";
import { launchApp, listApps } from "./bridge";
import { installPad, onPress } from "./input/pad";
import { Carousel } from "./scene/carousel";

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color("#101014");
scene.add(new THREE.HemisphereLight("#ffffff", "#30303a", 1.6));
const key = new THREE.DirectionalLight("#ffffff", 1.4);
key.position.set(2, 3, 5);
scene.add(key);

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
camera.position.set(0, 0.3, 7);

const carousel = new Carousel();
scene.add(carousel.group);
carousel.setItems(listApps().map((app) => ({ id: app.package, label: app.label })));

const title = document.getElementById("title")!;

installPad();
onPress((button) => {
  if (button === "left") carousel.move(-1);
  if (button === "right") carousel.move(1);
  if (button === "a" && carousel.current) launchApp(carousel.current.id);
});

function resize(): void {
  const { innerWidth: w, innerHeight: h } = window;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener("resize", resize);
resize();

let last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  carousel.update(dt);
  title.textContent = carousel.current?.label ?? "";
  renderer.render(scene, camera);
});
