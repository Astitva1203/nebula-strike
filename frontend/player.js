import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

export class Player {
  constructor(shipId = "starter") {
    this.group = new THREE.Group();
    this.elapsed = 0;
    this.shipId = shipId;

    const palette = {
      starter: {
        body: 0x38bdf8,
        wing: 0x94a3b8,
        cockpit: 0xa5f3fc,
        engine: 0x22d3ee
      },
      falcon: {
        body: 0x60a5fa,
        wing: 0xc4b5fd,
        cockpit: 0xbfdbfe,
        engine: 0x818cf8
      },
      wraith: {
        body: 0xf43f5e,
        wing: 0xfb7185,
        cockpit: 0xfda4af,
        engine: 0xfb7185
      }
    }[shipId] || {
      body: 0x38bdf8,
      wing: 0x94a3b8,
      cockpit: 0xa5f3fc,
      engine: 0x22d3ee
    };

    const body = new THREE.Mesh(
      new THREE.ConeGeometry(0.8, 2.2, 12),
      new THREE.MeshStandardMaterial({ color: palette.body, metalness: 0.4, roughness: 0.2 })
    );
    body.rotation.x = Math.PI / 2;
    this.group.add(body);

    const cockpit = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 14, 14),
      new THREE.MeshStandardMaterial({
        color: palette.cockpit,
        emissive: 0x0ea5e9,
        transparent: true,
        opacity: 0.7,
        roughness: 0.1,
        metalness: 0.6
      })
    );
    cockpit.position.set(0, 0.18, -0.35);
    this.group.add(cockpit);

    const wingMaterial = new THREE.MeshStandardMaterial({ color: palette.wing, metalness: 0.6, roughness: 0.3 });
    const wingGeo = new THREE.BoxGeometry(2.2, 0.08, 0.65);
    const wingLeft = new THREE.Mesh(wingGeo, wingMaterial);
    wingLeft.position.set(-0.2, -0.2, 0.2);
    this.group.add(wingLeft);

    const finMat = new THREE.MeshStandardMaterial({ color: palette.body, metalness: 0.5, roughness: 0.25 });
    const finL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.65, 0.85), finMat);
    finL.position.set(-0.95, 0.22, 0.34);
    this.group.add(finL);
    const finR = finL.clone();
    finR.position.x *= -1;
    this.group.add(finR);

    const engineGlow = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 10, 10),
      new THREE.MeshBasicMaterial({ color: palette.engine })
    );
    engineGlow.position.set(0, 0, 1.25);
    this.engineGlow = engineGlow;
    this.group.add(this.engineGlow);

    this.engineCore = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.95, 10),
      new THREE.MeshBasicMaterial({ color: palette.engine, transparent: true, opacity: 0.8 })
    );
    this.engineCore.rotation.x = -Math.PI / 2;
    this.engineCore.position.set(0, 0, 1.78);
    this.group.add(this.engineCore);

    this.engineLight = new THREE.PointLight(palette.engine, 1.5, 8, 2);
    this.engineLight.position.set(0, 0, 1.65);
    this.group.add(this.engineLight);

    this.gunLightL = new THREE.PointLight(palette.cockpit, 0.4, 2.8, 2);
    this.gunLightL.position.set(-0.72, -0.05, -0.9);
    this.group.add(this.gunLightL);
    this.gunLightR = this.gunLightL.clone();
    this.gunLightR.position.x *= -1;
    this.group.add(this.gunLightR);

    this.group.position.set(0, 1.2, 16);
    this.speed = 11;
    this.bounds = { x: 13, zMin: 3, zMax: 22 };
    this.health = 100;
  }

  update(delta, input, boost = false, shielded = false) {
    this.elapsed += delta;
    let moveX = 0;
    let moveZ = 0;

    if (input.left) moveX -= 1;
    if (input.right) moveX += 1;
    if (input.up) moveZ -= 1;
    if (input.down) moveZ += 1;

    if (moveX !== 0 || moveZ !== 0) {
      const length = Math.hypot(moveX, moveZ) || 1;
      moveX /= length;
      moveZ /= length;
    }

    this.group.position.x += moveX * this.speed * delta;
    this.group.position.z += moveZ * this.speed * delta;

    this.group.position.x = THREE.MathUtils.clamp(this.group.position.x, -this.bounds.x, this.bounds.x);
    this.group.position.z = THREE.MathUtils.clamp(this.group.position.z, this.bounds.zMin, this.bounds.zMax);

    const targetRoll = -moveX * 0.35;
    this.group.rotation.z = THREE.MathUtils.lerp(this.group.rotation.z, targetRoll, 0.14);
    this.group.rotation.x = THREE.MathUtils.lerp(this.group.rotation.x, moveZ * 0.09, 0.14);

    const intensityPulse = 1 + Math.sin(this.elapsed * 20) * 0.1;
    const boostMul = boost ? 1.55 : 1;
    this.engineGlow.scale.setScalar(0.9 * intensityPulse * boostMul);
    this.engineCore.scale.set(1, 1, 0.85 + Math.sin(this.elapsed * 28) * 0.1 * boostMul);
    this.engineLight.intensity = (1.25 + Math.sin(this.elapsed * 14) * 0.18) * boostMul;

    if (shielded) {
      if (!this.shieldMesh) {
        this.shieldMesh = new THREE.Mesh(
          new THREE.SphereGeometry(1.35, 18, 18),
          new THREE.MeshBasicMaterial({
            color: 0x60a5fa,
            transparent: true,
            opacity: 0.28,
            side: THREE.DoubleSide
          })
        );
        this.group.add(this.shieldMesh);
      }
      this.shieldMesh.visible = true;
      const pulse = 1 + Math.sin(this.elapsed * 12) * 0.08;
      this.shieldMesh.scale.setScalar(pulse);
      this.shieldMesh.material.opacity = 0.2 + Math.sin(this.elapsed * 10) * 0.06;
    } else if (this.shieldMesh) {
      this.shieldMesh.visible = false;
    }
  }

  takeDamage(amount) {
    this.health = Math.max(0, this.health - amount);
    return this.health;
  }
}
