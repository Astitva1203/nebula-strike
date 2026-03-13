import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

export class Enemy {
  constructor(x, z, options = {}) {
    const {
      type = "scout",
      speed = 4,
      hp = 1,
      radius = 0.75,
      points = 10,
      faction = "solar-pirates"
    } = options;

    this.type = type;
    this.speed = speed;
    this.hp = hp;
    this.maxHp = hp;
    this.radius = radius;
    this.points = points;
    this.faction = faction;
    this.dead = false;
    this.phase2 = false;
    this.phase2Triggered = false;
    this.time = Math.random() * Math.PI * 2;
    this.fireCooldown = 0.8 + Math.random() * 0.8;
    this.isBoss = type === "boss";

    const isTank = type === "tank";
    const isStriker = type === "striker";
    const isBoss = type === "boss";
    const geometry = isTank
      ? new THREE.DodecahedronGeometry(1.05, 0)
      : isBoss
        ? new THREE.IcosahedronGeometry(1.7, 1)
        : new THREE.IcosahedronGeometry(0.7, isStriker ? 0 : 1);

    const factionColors = {
      "solar-pirates": { color: 0xf97316, emissive: 0x7c2d12 },
      "rift-raiders": { color: 0x22d3ee, emissive: 0x0c4a6e },
      "umbra-legion": { color: 0xe879f9, emissive: 0x581c87 }
    };
    const palette = factionColors[faction] || factionColors["solar-pirates"];

    const material = new THREE.MeshStandardMaterial({
      color: isBoss ? 0x881337 : isTank ? 0xf43f5e : isStriker ? 0xfb923c : palette.color,
      emissive: isBoss ? 0x4c0519 : isTank ? 0x7f1d1d : isStriker ? 0x7c2d12 : palette.emissive,
      roughness: isBoss ? 0.35 : 0.5,
      metalness: isBoss ? 0.45 : 0.2
    });

    this.mesh = new THREE.Group();
    this.core = new THREE.Mesh(geometry, material);
    this.mesh.add(this.core);

    if (isBoss) {
      const shell = new THREE.Mesh(
        new THREE.IcosahedronGeometry(2.35, 0),
        new THREE.MeshStandardMaterial({
          color: 0xfb7185,
          emissive: 0x9f1239,
          transparent: true,
          opacity: 0.28,
          roughness: 0.35,
          metalness: 0.5
        })
      );
      this.mesh.add(shell);

      const spikeGeo = new THREE.ConeGeometry(0.24, 1.2, 6);
      const spikeMat = new THREE.MeshStandardMaterial({
        color: 0xf43f5e,
        emissive: 0x881337,
        roughness: 0.3,
        metalness: 0.5
      });
      for (let i = 0; i < 14; i += 1) {
        const spike = new THREE.Mesh(spikeGeo, spikeMat);
        const phi = Math.acos(1 - (2 * (i + 0.5)) / 14);
        const theta = Math.PI * (1 + Math.sqrt(5)) * i;
        spike.position.setFromSphericalCoords(2.15, phi, theta);
        spike.lookAt(spike.position.clone().multiplyScalar(1.7));
        this.mesh.add(spike);
      }
    }

    this.coreGlow = new THREE.PointLight(
      isBoss ? 0xfb7185 : isTank ? 0xfb7185 : isStriker ? 0xfdba74 : 0xfb923c,
      isBoss ? 2.1 : isTank ? 0.8 : 0.6,
      isBoss ? 16 : isTank ? 6 : 4,
      2
    );
    this.mesh.add(this.coreGlow);

    this.mesh.position.set(x, isBoss ? 1.8 : 1.1, z);
  }

  update(delta, targetPosition) {
    this.time += delta;

    const direction = new THREE.Vector3().subVectors(targetPosition, this.mesh.position).setY(0);
    if (direction.lengthSq() > 0.0001) direction.normalize();

    if (this.type === "boss") {
      const phaseSpeed = this.phase2 ? 1.25 : 0.9;
      const desiredZ = -19 + Math.sin(this.time * 0.85) * 5.2;
      this.mesh.position.z += (desiredZ - this.mesh.position.z) * delta * phaseSpeed;
      this.mesh.position.x += (targetPosition.x * 0.45 + Math.sin(this.time * 1.2) * 6 - this.mesh.position.x) * delta * phaseSpeed;
      this.mesh.rotation.y += delta * (this.phase2 ? 1.35 : 0.9);
      this.mesh.rotation.x = Math.sin(this.time * 1.8) * (this.phase2 ? 0.2 : 0.12);
      this.coreGlow.intensity = (this.phase2 ? 2.2 : 1.6) + Math.sin(this.time * 7.2) * 0.45;
      this.fireCooldown -= delta;
      return;
    }

    if (this.type === "striker") {
      direction.x += Math.sin(this.time * 4.8) * 0.42;
      direction.normalize();
    }
    if (this.faction === "rift-raiders") {
      direction.x += Math.sin(this.time * 2.8) * 0.14;
      direction.normalize();
    }
    if (this.faction === "umbra-legion") {
      direction.x += Math.cos(this.time * 3.4) * 0.24;
      direction.normalize();
    }

    this.mesh.position.addScaledVector(direction, this.speed * delta);
    this.mesh.rotation.y += delta * 1.8;
    this.mesh.rotation.x += delta * 0.8;
    this.coreGlow.intensity = 0.55 + Math.sin(this.time * 9) * 0.2;
  }

  takeDamage(amount) {
    this.hp -= amount;
    if (this.isBoss && !this.phase2Triggered && this.hp <= this.maxHp * 0.4) {
      this.phase2 = true;
      this.phase2Triggered = true;
      this.core.material.emissive = new THREE.Color(0x9f1239);
      this.core.material.color = new THREE.Color(0xbe123c);
    }
    if (this.hp <= 0) this.dead = true;
    return this.dead;
  }
}
