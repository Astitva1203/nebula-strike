import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

export class Bullet {
  constructor(origin, options = {}) {
    const { speed = 32, damage = 1, color = 0x22d3ee, velocityX = 0 } = options;
    this.speed = speed;
    this.damage = damage;
    this.velocityX = velocityX;
    this.range = 50;
    this.traveled = 0;
    this.radius = 0.35;
    this.dead = false;
    this.time = Math.random() * 10;

    this.mesh = new THREE.Group();
    this.core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 1.35, 12),
      new THREE.MeshBasicMaterial({ color })
    );
    this.core.rotation.x = Math.PI / 2;
    this.mesh.add(this.core);

    this.aura = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 10, 10),
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.45
      })
    );
    this.mesh.add(this.aura);

    this.light = new THREE.PointLight(color, 0.6, 3.2, 2);
    this.mesh.add(this.light);
    this.mesh.position.copy(origin);
  }

  update(delta) {
    this.time += delta;
    const distance = this.speed * delta;
    this.traveled += distance;
    this.mesh.position.z -= distance;
    this.mesh.position.x += this.velocityX * delta;
    this.aura.scale.setScalar(0.85 + Math.sin(this.time * 28) * 0.12);
    this.light.intensity = 0.45 + Math.sin(this.time * 22) * 0.22;
    if (this.traveled > this.range) this.dead = true;
  }
}
