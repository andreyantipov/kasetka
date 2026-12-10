import * as THREE from "three";

export interface CarouselItem {
  id: string;
  label: string;
}

const SPACING = 2.4;

/**
 * A horizontal row of cartridge-shaped cards; the selected one sits in front, tilted toward the camera.
 * Placeholder geometry for now: real cartridge/disc models and label art come later.
 */
export class Carousel {
  readonly group = new THREE.Group();
  private cards: THREE.Mesh[] = [];
  private selected = 0;

  setItems(items: CarouselItem[]): void {
    this.group.clear();
    this.cards = items.map((item, i) => {
      const card = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.8, 0.25),
        new THREE.MeshStandardMaterial({ color: colorFor(item.id), roughness: 0.55, metalness: 0.05 }),
      );
      card.userData.item = item;
      card.position.x = i * SPACING;
      this.group.add(card);
      return card;
    });
    this.select(0);
  }

  get current(): CarouselItem | undefined {
    return this.cards[this.selected]?.userData.item as CarouselItem | undefined;
  }

  move(delta: number): void {
    this.select(Math.max(0, Math.min(this.cards.length - 1, this.selected + delta)));
  }

  private select(index: number): void {
    this.selected = index;
  }

  /** Eases every card toward its target pose; call once per frame. */
  update(dt: number): void {
    const k = 1 - Math.exp(-dt * 10);
    this.cards.forEach((card, i) => {
      const offset = i - this.selected;
      const focused = offset === 0;
      card.position.x += (offset * SPACING - card.position.x) * k;
      card.position.z += ((focused ? 1.2 : 0) - card.position.z) * k;
      card.rotation.y += ((focused ? 0 : -offset * 0.35) - card.rotation.y) * k;
      const s = focused ? 1.15 : 0.9;
      card.scale.setScalar(card.scale.x + (s - card.scale.x) * k);
    });
  }
}

function colorFor(id: string): THREE.Color {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return new THREE.Color().setHSL((h % 360) / 360, 0.35, 0.55);
}
