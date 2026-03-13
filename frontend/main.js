import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import { Player } from "./player.js";
import { Enemy } from "./enemy.js";
import { Bullet } from "./bullet.js";
import { UIManager } from "./ui.js";
import {
  changePassword,
  deleteAccount,
  fetchLoadouts,
  saveLoadouts,
  updatePreferences,
  fetchAchievements,
  fetchClanLeaderboard,
  fetchBestRun,
  fetchLeaderboard,
  getMissionTicket,
  getCurrentUser,
  logout,
  saveScoreWithUnits,
  updateProfile
} from "./api.js";

let activeUser = await getCurrentUser();
if (!activeUser) {
  window.location.href = "/";
}

const loadingScreen = document.getElementById("loading-screen");
const loadingStatus = document.getElementById("loading-status");
const loadingBar = document.getElementById("loading-bar");
const loadingPercent = document.getElementById("loading-percent");
const launchBtn = document.getElementById("launch-btn");
const missionBanner = document.getElementById("mission-banner");
const waveCinematic = document.getElementById("wave-cinematic");
const waveCinematicTitle = document.getElementById("wave-cinematic-title");
const waveCinematicSubtitle = document.getElementById("wave-cinematic-subtitle");
const bossUI = document.getElementById("boss-ui");
const bossHealthBar = document.getElementById("boss-health-bar");
const creditsRoll = document.getElementById("credits-roll");
const tutorialOverlay = document.getElementById("tutorial-overlay");
const tutorialCloseBtn = document.getElementById("tutorial-close");
const inGameBestRun = document.getElementById("in-game-best-run");

const isCoarsePointer = window.matchMedia("(hover: none), (pointer: coarse)").matches;
const deviceMemory = navigator.deviceMemory || 4;
const cpuCores = navigator.hardwareConcurrency || 4;
const screenPixels = window.innerWidth * window.innerHeight;
const lowEndDevice = isCoarsePointer && (deviceMemory <= 4 || cpuCores <= 6 || screenPixels > 3000000);
const veryLowEndDevice =
  isCoarsePointer && (deviceMemory <= 3 || cpuCores <= 4 || screenPixels > 4500000);
const targetFps = veryLowEndDevice ? 30 : lowEndDevice ? 40 : isCoarsePointer ? 50 : 60;
const frameInterval = 1 / targetFps;
const pixelRatioCap = lowEndDevice ? 1.35 : isCoarsePointer ? 1.75 : 2.6;
const leaderboardPollMs = veryLowEndDevice ? 20000 : lowEndDevice ? 15000 : 8000;

const canvas = document.getElementById("game-canvas");
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !lowEndDevice && !veryLowEndDevice,
  powerPreference: lowEndDevice ? "default" : "high-performance"
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, pixelRatioCap));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = !lowEndDevice;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const qualityOrder = ["ultra", "high", "medium", "low"];
const qualityProfiles = {
  ultra: {
    exposure: 1.45,
    stars: true,
    farStars: true,
    dust: true,
    asteroids: true,
    aurora: true,
    shadows: true,
    postFX: true,
    pixelCap: isCoarsePointer ? 1.8 : 2.7
  },
  high: {
    exposure: 1.33,
    stars: true,
    farStars: true,
    dust: true,
    asteroids: true,
    aurora: true,
    shadows: !lowEndDevice,
    postFX: true,
    pixelCap: isCoarsePointer ? 1.5 : 2.25
  },
  medium: {
    exposure: 1.2,
    stars: true,
    farStars: true,
    dust: false,
    asteroids: true,
    aurora: false,
    shadows: false,
    postFX: !veryLowEndDevice,
    pixelCap: isCoarsePointer ? 1.2 : 1.7
  },
  low: {
    exposure: 1.08,
    stars: true,
    farStars: false,
    dust: false,
    asteroids: false,
    aurora: false,
    shadows: false,
    postFX: false,
    pixelCap: veryLowEndDevice ? 0.9 : 1.05
  }
};
let graphicsQuality =
  localStorage.getItem("nebula_graphics_quality") ||
  (veryLowEndDevice ? "low" : lowEndDevice ? "medium" : isCoarsePointer ? "high" : "ultra");

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x08112b, 0.0095);
scene.background = new THREE.Color(0x030a1d);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(0, 6, 24);

const ambient = new THREE.AmbientLight(0xb7cbff, 0.55);
scene.add(ambient);

const hemiLight = new THREE.HemisphereLight(0x8ee6ff, 0x0b1027, 0.62);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xc2dcff, 1.55);
keyLight.position.set(6, 12, 8);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(1024, 1024);
keyLight.shadow.camera.near = 0.5;
keyLight.shadow.camera.far = 60;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.05);
rimLight.position.set(-8, 5, -12);
scene.add(rimLight);

const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(80, 220),
  new THREE.MeshStandardMaterial({
    color: 0x06132f,
    emissive: 0x030918,
    metalness: 0.34,
    roughness: 0.16
  })
);
floor.rotation.x = -Math.PI / 2;
floor.position.set(0, 0, -40);
floor.receiveShadow = true;
scene.add(floor);

const starsGeometry = new THREE.BufferGeometry();
const starsCount = veryLowEndDevice ? 900 : lowEndDevice ? 1600 : isCoarsePointer ? 2600 : 4600;
const starPositions = new Float32Array(starsCount * 3);
for (let i = 0; i < starsCount; i += 1) {
  starPositions[i * 3] = (Math.random() - 0.5) * 240;
  starPositions[i * 3 + 1] = Math.random() * 120 + 8;
  starPositions[i * 3 + 2] = (Math.random() - 0.5) * 260;
}
starsGeometry.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
const stars = new THREE.Points(
  starsGeometry,
  new THREE.PointsMaterial({
    color: 0xdbeafe,
    size: 0.7,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.95
  })
);
scene.add(stars);

const starsFarGeometry = new THREE.BufferGeometry();
const starsFarCount = veryLowEndDevice ? 350 : lowEndDevice ? 700 : isCoarsePointer ? 1400 : 3200;
const starsFarPositions = new Float32Array(starsFarCount * 3);
for (let i = 0; i < starsFarCount; i += 1) {
  starsFarPositions[i * 3] = (Math.random() - 0.5) * 360;
  starsFarPositions[i * 3 + 1] = Math.random() * 180 + 25;
  starsFarPositions[i * 3 + 2] = (Math.random() - 0.5) * 380;
}
starsFarGeometry.setAttribute("position", new THREE.BufferAttribute(starsFarPositions, 3));
const starsFar = new THREE.Points(
  starsFarGeometry,
  new THREE.PointsMaterial({
    color: 0x93c5fd,
    size: 1.1,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.4
  })
);
scene.add(starsFar);

const nebulaShell = new THREE.Mesh(
  new THREE.SphereGeometry(220, 32, 32),
  new THREE.MeshBasicMaterial({
    color: 0x13204a,
    transparent: true,
    opacity: 0.32,
    side: THREE.BackSide
  })
);
scene.add(nebulaShell);

const nebulaMist = new THREE.Mesh(
  new THREE.SphereGeometry(170, 24, 24),
  new THREE.MeshBasicMaterial({
    color: 0x1e3a8a,
    transparent: true,
    opacity: 0.22,
    side: THREE.BackSide
  })
);
scene.add(nebulaMist);

const nebulaCoreGlow = new THREE.Mesh(
  new THREE.SphereGeometry(52, 20, 20),
  new THREE.MeshBasicMaterial({
    color: 0x2563eb,
    transparent: true,
    opacity: 0.12,
    side: THREE.BackSide
  })
);
nebulaCoreGlow.position.set(0, 45, -70);
scene.add(nebulaCoreGlow);

const galaxyRibbon = new THREE.Mesh(
  new THREE.TorusGeometry(95, 8, 24, 140),
  new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.1
  })
);
galaxyRibbon.rotation.x = Math.PI / 2.6;
galaxyRibbon.position.set(0, 56, -48);
scene.add(galaxyRibbon);

const cosmicDustGeo = new THREE.BufferGeometry();
const cosmicDustCount = veryLowEndDevice ? 500 : lowEndDevice ? 1200 : isCoarsePointer ? 3000 : 7600;
const cosmicDustPos = new Float32Array(cosmicDustCount * 3);
for (let i = 0; i < cosmicDustCount; i += 1) {
  cosmicDustPos[i * 3] = (Math.random() - 0.5) * 160;
  cosmicDustPos[i * 3 + 1] = Math.random() * 60 + 1;
  cosmicDustPos[i * 3 + 2] = (Math.random() - 0.5) * 220;
}
cosmicDustGeo.setAttribute("position", new THREE.BufferAttribute(cosmicDustPos, 3));
const cosmicDust = new THREE.Points(
  cosmicDustGeo,
  new THREE.PointsMaterial({
    color: 0xbfdbfe,
    size: isCoarsePointer ? 0.3 : 0.42,
    transparent: true,
    opacity: 0.35
  })
);
scene.add(cosmicDust);

const distantPlanet = new THREE.Mesh(
  new THREE.SphereGeometry(16, 32, 32),
  new THREE.MeshStandardMaterial({
    color: 0x1d4ed8,
    emissive: 0x1e3a8a,
    emissiveIntensity: 0.2,
    roughness: 0.75,
    metalness: 0.08
  })
);
distantPlanet.position.set(35, 28, -130);
scene.add(distantPlanet);

const planetRing = new THREE.Mesh(
  new THREE.TorusGeometry(22, 1.6, 20, 120),
  new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.28
  })
);
planetRing.position.copy(distantPlanet.position);
planetRing.rotation.x = 1.1;
planetRing.rotation.y = 0.45;
scene.add(planetRing);

const asteroidField = new THREE.Group();
const asteroidCount = veryLowEndDevice ? 5 : lowEndDevice ? 9 : isCoarsePointer ? 16 : 34;
for (let i = 0; i < asteroidCount; i += 1) {
  const rock = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.35 + Math.random() * 0.8, 0),
    new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.85,
      metalness: 0.08
    })
  );
  rock.position.set(
    (Math.random() - 0.5) * 110,
    Math.random() * 40 + 1,
    -70 - Math.random() * 150
  );
  rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
  rock.userData.spin = new THREE.Vector3(
    (Math.random() - 0.5) * 0.5,
    (Math.random() - 0.5) * 0.5,
    (Math.random() - 0.5) * 0.5
  );
  asteroidField.add(rock);
}
scene.add(asteroidField);

const auroraGroup = new THREE.Group();
for (let i = 0; i < 8; i += 1) {
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 1.6, 42, 12, 1, true),
    new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0x22d3ee : 0x60a5fa,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide
    })
  );
  beam.position.set((Math.random() - 0.5) * 90, 18 + Math.random() * 12, -95 - Math.random() * 80);
  beam.rotation.z = (Math.random() - 0.5) * 0.35;
  beam.userData.speed = 0.2 + Math.random() * 0.6;
  auroraGroup.add(beam);
}
scene.add(auroraGroup);

const applyGraphicsQuality = (nextQuality) => {
  const profile = qualityProfiles[nextQuality] || qualityProfiles.high;
  graphicsQuality = nextQuality;
  renderer.toneMappingExposure = profile.exposure;
  renderer.shadowMap.enabled = profile.shadows;
  renderer.shadowMap.autoUpdate = profile.shadows;
  keyLight.castShadow = profile.shadows;
  keyLight.shadow.mapSize.set(profile.shadows ? 1024 : 256, profile.shadows ? 1024 : 256);
  stars.visible = profile.stars;
  starsFar.visible = profile.farStars;
  cosmicDust.visible = profile.dust;
  asteroidField.visible = profile.asteroids;
  auroraGroup.visible = profile.aurora;
  renderer.toneMapping = profile.postFX ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, profile.pixelCap));
  localStorage.setItem("nebula_graphics_quality", nextQuality);
  if (ui?.graphicsBtn) {
    ui.graphicsBtn.textContent = `Graphics: ${nextQuality[0].toUpperCase()}${nextQuality.slice(1)}`;
  }
};

const player = new Player(activeUser?.currentShip || "starter");
player.group.traverse((obj) => {
  if (obj.isMesh) obj.castShadow = true;
});
scene.add(player.group);

const ui = new UIManager();
applyGraphicsQuality(graphicsQuality);
const deleteAccountBtn = document.getElementById("delete-account-btn");
const settingsBtn = document.getElementById("settings-btn");
const settingsModal = document.getElementById("settings-modal");
const closeSettingsBtn = document.getElementById("close-settings-btn");
const profileForm = document.getElementById("profile-form");
const passwordForm = document.getElementById("password-form");
const settingsUsername = document.getElementById("settings-username");
const settingsEmail = document.getElementById("settings-email");
const currentPasswordInput = document.getElementById("current-password");
const newPasswordInput = document.getElementById("new-password");
const settingsMessage = document.getElementById("settings-message");
const logoutBtn = document.getElementById("logout-btn");
const controlLayoutSelect = document.getElementById("control-layout");
const controlScaleInput = document.getElementById("control-scale");
const colorModeSelect = document.getElementById("color-mode");
const largeHudToggle = document.getElementById("large-hud");
const reducedMotionToggle = document.getElementById("reduced-motion-toggle");
const aimAssistToggle = document.getElementById("aim-assist-toggle");
const hapticsToggle = document.getElementById("haptics-toggle");
const leftHandedToggle = document.getElementById("left-handed-toggle");
const bindLeftInput = document.getElementById("bind-left");
const bindRightInput = document.getElementById("bind-right");
const bindUpInput = document.getElementById("bind-up");
const bindDownInput = document.getElementById("bind-down");
const bindShootInput = document.getElementById("bind-shoot");
const bindDashInput = document.getElementById("bind-dash");
const bindEmpInput = document.getElementById("bind-emp");
const bindTimeWarpInput = document.getElementById("bind-timewarp");
const loadoutNameInput = document.getElementById("loadout-name");
const loadoutWeaponSelect = document.getElementById("loadout-weapon");
const loadoutUtilitySelect = document.getElementById("loadout-utility");
const loadoutPassiveSelect = document.getElementById("loadout-passive");
const touchJoystick = document.getElementById("touch-joystick");
const touchStick = document.getElementById("touch-stick");
const touchBindings = [
  { id: "touch-left", key: "left" },
  { id: "touch-right", key: "right" },
  { id: "touch-up", key: "up" },
  { id: "touch-down", key: "down" },
  { id: "touch-fire", key: "shoot" }
];

const bullets = [];
const enemies = [];
const explosions = [];
const powerups = [];
const engineTrail = [];
const enemyOrbs = [];
const unitDrops = [];

const input = { left: false, right: false, up: false, down: false, shoot: false };
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const onboardingSeen = localStorage.getItem("nebula_tutorial_seen") === "1";
const controlSettings = JSON.parse(
  localStorage.getItem("nebula_control_settings") || "{\"layout\":\"left-stick\",\"scale\":1}"
);
const gameplaySettings = JSON.parse(
  localStorage.getItem("nebula_gameplay_settings") ||
    "{\"aimAssist\":true,\"haptics\":true,\"leftHanded\":false,\"colorMode\":\"standard\",\"largeHud\":false,\"reducedMotion\":false,\"keybinds\":{\"left\":\"ArrowLeft\",\"right\":\"ArrowRight\",\"up\":\"ArrowUp\",\"down\":\"ArrowDown\",\"shoot\":\"Space\",\"dash\":\"KeyQ\",\"emp\":\"KeyE\",\"timeWarp\":\"KeyR\"}}"
);
let userLoadouts = [];
let activeLoadoutIndex = 0;

let score = 0;
let wave = 1;
const MAX_WAVES = 100;
let enemiesSpawnedInWave = 0;
let enemiesDefeatedInWave = 0;
let targetEnemiesInWave = 12;
let runUnits = 0;
let campaignComplete = false;
let enemySpawnTimer = 0;
let enemySpawnInterval = 1.4;
let enemyBaseSpeed = 4.2;
let shootCooldown = 0;
let paused = false;
let gameOver = false;
let scoreSubmitted = false;
let canStart = false;
let started = false;
let combo = 1;
let comboTimer = 0;
let rapidFireTimer = 0;
let shieldTimer = 0;
let shakeTimer = 0;
let shakeStrength = 0;
let missionBannerTimer = 0;
let bossActive = false;
let currentBoss = null;
let performanceTimer = 0;
let performanceSamples = [];
let waveBreakTimer = 0;
let missionStartTs = 0;
let dashCooldown = 0;
let empCooldown = 0;
let timeWarpCooldown = 0;
let timeWarpTimer = 0;
let completedObjectives = 0;
let currentObjective = null;
let objectivesCompletedByType = { kill: 0, survive: 0, collect: 0 };
let abilityUsage = { dash: 0, emp: 0, timeWarp: 0 };
let missionTicket = "";
let frameCarry = 0;
let cachedAchievements = [];
let cachedClan = null;

const clock = new THREE.Clock();

const setInput = (event, isDown) => {
  const code = event.code;
  const bind = gameplaySettings.keybinds || {};
  const leftKeys = new Set([bind.left || "ArrowLeft", "KeyA"]);
  const rightKeys = new Set([bind.right || "ArrowRight", "KeyD"]);
  const upKeys = new Set([bind.up || "ArrowUp", "KeyW"]);
  const downKeys = new Set([bind.down || "ArrowDown", "KeyS"]);

  if (leftKeys.has(code)) input.left = isDown;
  else if (rightKeys.has(code)) input.right = isDown;
  else if (upKeys.has(code)) input.up = isDown;
  else if (downKeys.has(code)) input.down = isDown;
  else if (code === (bind.shoot || "Space")) input.shoot = isDown;
  else if (isDown && code === (bind.dash || "KeyQ")) activateDash();
  else if (isDown && code === (bind.emp || "KeyE")) activateEMP();
  else if (isDown && code === (bind.timeWarp || "KeyR")) activateTimeWarp();

  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
    event.preventDefault();
  }
};

window.addEventListener("keydown", (event) => setInput(event, true));
window.addEventListener("keyup", (event) => setInput(event, false));
window.addEventListener("blur", () => {
  input.left = false;
  input.right = false;
  input.up = false;
  input.down = false;
  input.shoot = false;
});

for (const { id, key } of touchBindings) {
  const el = document.getElementById(id);
  if (!el) continue;

  const press = (event) => {
    event.preventDefault();
    input[key] = true;
  };
  const release = (event) => {
    event.preventDefault();
    input[key] = false;
  };

  el.addEventListener("touchstart", press, { passive: false });
  el.addEventListener("touchend", release, { passive: false });
  el.addEventListener("touchcancel", release, { passive: false });
  el.addEventListener("pointerdown", press);
  el.addEventListener("pointerup", release);
  el.addEventListener("pointercancel", release);
  el.addEventListener("pointerleave", release);
}

if (touchJoystick && touchStick) {
  let dragging = false;
  const maxRadius = 34;

  const resetStick = () => {
    touchStick.style.left = "50%";
    touchStick.style.top = "50%";
    input.left = false;
    input.right = false;
    input.up = false;
    input.down = false;
  };

  const updateStick = (clientX, clientY) => {
    const rect = touchJoystick.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const mag = Math.hypot(dx, dy) || 1;
    if (mag > maxRadius) {
      dx = (dx / mag) * maxRadius;
      dy = (dy / mag) * maxRadius;
    }
    touchStick.style.left = `${50 + (dx / rect.width) * 100}%`;
    touchStick.style.top = `${50 + (dy / rect.height) * 100}%`;

    input.left = dx < -8;
    input.right = dx > 8;
    input.up = dy < -8;
    input.down = dy > 8;
  };

  const onStart = (event) => {
    dragging = true;
    const point = event.touches ? event.touches[0] : event;
    updateStick(point.clientX, point.clientY);
    event.preventDefault();
  };
  const onMove = (event) => {
    if (!dragging) return;
    const point = event.touches ? event.touches[0] : event;
    updateStick(point.clientX, point.clientY);
    event.preventDefault();
  };
  const onEnd = () => {
    dragging = false;
    resetStick();
  };

  touchJoystick.addEventListener("touchstart", onStart, { passive: false });
  touchJoystick.addEventListener("touchmove", onMove, { passive: false });
  touchJoystick.addEventListener("touchend", onEnd);
  touchJoystick.addEventListener("touchcancel", onEnd);
  touchJoystick.addEventListener("pointerdown", onStart);
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onEnd);
}

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  const profile = qualityProfiles[graphicsQuality] || qualityProfiles.high;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, profile.pixelCap));
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const applyControlSettings = () => {
  const layout = controlSettings.layout === "right-stick" ? "right-stick" : "left-stick";
  const scale = Math.min(1.4, Math.max(0.8, Number(controlSettings.scale) || 1));
  if (controlLayoutSelect) controlLayoutSelect.value = layout;
  if (controlScaleInput) controlScaleInput.value = String(scale);
  if (touchJoystick) touchJoystick.style.transform = `scale(${scale})`;
  const controls = document.getElementById("mobile-controls");
  if (controls) controls.classList.toggle("layout-right", layout === "right-stick");
};

const applyGameplaySettings = () => {
  document.body.classList.toggle("large-hud", !!gameplaySettings.largeHud);
  document.body.classList.toggle(
    "reduced-motion-mode",
    !!gameplaySettings.reducedMotion || reducedMotion
  );
  document.body.dataset.colorMode = gameplaySettings.colorMode || "standard";

  if (colorModeSelect) colorModeSelect.value = gameplaySettings.colorMode || "standard";
  if (largeHudToggle) largeHudToggle.checked = !!gameplaySettings.largeHud;
  if (reducedMotionToggle) reducedMotionToggle.checked = !!gameplaySettings.reducedMotion;
  if (aimAssistToggle) aimAssistToggle.checked = gameplaySettings.aimAssist !== false;
  if (hapticsToggle) hapticsToggle.checked = gameplaySettings.haptics !== false;
  if (leftHandedToggle) leftHandedToggle.checked = !!gameplaySettings.leftHanded;
  const kb = gameplaySettings.keybinds || {};
  if (bindLeftInput) bindLeftInput.value = kb.left || "ArrowLeft";
  if (bindRightInput) bindRightInput.value = kb.right || "ArrowRight";
  if (bindUpInput) bindUpInput.value = kb.up || "ArrowUp";
  if (bindDownInput) bindDownInput.value = kb.down || "ArrowDown";
  if (bindShootInput) bindShootInput.value = kb.shoot || "Space";
  if (bindDashInput) bindDashInput.value = kb.dash || "KeyQ";
  if (bindEmpInput) bindEmpInput.value = kb.emp || "KeyE";
  if (bindTimeWarpInput) bindTimeWarpInput.value = kb.timeWarp || "KeyR";

  controlSettings.layout = gameplaySettings.leftHanded ? "right-stick" : controlSettings.layout;
};

const captureSettingsFromForm = () => {
  gameplaySettings.colorMode = colorModeSelect?.value || "standard";
  gameplaySettings.largeHud = !!largeHudToggle?.checked;
  gameplaySettings.reducedMotion = !!reducedMotionToggle?.checked;
  gameplaySettings.aimAssist = aimAssistToggle?.checked !== false;
  gameplaySettings.haptics = hapticsToggle?.checked !== false;
  gameplaySettings.leftHanded = !!leftHandedToggle?.checked;
  gameplaySettings.keybinds = {
    left: bindLeftInput?.value?.trim() || "ArrowLeft",
    right: bindRightInput?.value?.trim() || "ArrowRight",
    up: bindUpInput?.value?.trim() || "ArrowUp",
    down: bindDownInput?.value?.trim() || "ArrowDown",
    shoot: bindShootInput?.value?.trim() || "Space",
    dash: bindDashInput?.value?.trim() || "KeyQ",
    emp: bindEmpInput?.value?.trim() || "KeyE",
    timeWarp: bindTimeWarpInput?.value?.trim() || "KeyR"
  };
  localStorage.setItem("nebula_gameplay_settings", JSON.stringify(gameplaySettings));
  applyGameplaySettings();
  if (leftHandedToggle) {
    controlSettings.layout = gameplaySettings.leftHanded ? "right-stick" : "left-stick";
    localStorage.setItem("nebula_control_settings", JSON.stringify(controlSettings));
    applyControlSettings();
  }
};

const sha256Hex = async (message) => {
  const bytes = new TextEncoder().encode(message);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

const loadBestRunBanner = async () => {
  if (!inGameBestRun) return;
  try {
    const data = await fetchBestRun();
    if (!data?.bestRun) {
      inGameBestRun.textContent = "Best Run: -";
      return;
    }
    inGameBestRun.textContent = `Best Run: ${data.bestRun.score} (Wave ${data.bestRun.waveReached})`;
  } catch {
    inGameBestRun.textContent = "Best Run: unavailable";
  }
};

const createExplosion = (position) => {
  const particles = [];
  const particleCount = veryLowEndDevice ? 7 : lowEndDevice ? 10 : 15;
  for (let i = 0; i < particleCount; i += 1) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    mesh.position.copy(position);
    scene.add(mesh);
    particles.push({
      mesh,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 8,
        Math.random() * 4,
        (Math.random() - 0.5) * 8
      ),
      life: 0.45 + Math.random() * 0.35
    });
  }
  explosions.push(...particles);
};

const spawnEngineTrail = () => {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 6, 6),
    new THREE.MeshBasicMaterial({
      color: rapidFireTimer > 0 ? 0xfef08a : 0x67e8f9,
      transparent: true,
      opacity: 0.65
    })
  );
  mesh.position.copy(player.group.position);
  mesh.position.z += 1.7;
  mesh.position.y += 0.03;
  scene.add(mesh);
  engineTrail.push({
    mesh,
    life: 0.36,
    drift: (Math.random() - 0.5) * 0.4
  });
};

const spawnPowerup = (position) => {
  const roll = Math.random();
  if (roll > 0.2) return;

  let type = "heal";
  if (roll < 0.08) type = "rapid";
  else if (roll < 0.14) type = "shield";

  const colorMap = {
    heal: 0x4ade80,
    shield: 0x60a5fa,
    rapid: 0xfacc15
  };

  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.45, 0),
    new THREE.MeshStandardMaterial({
      color: colorMap[type],
      emissive: colorMap[type],
      emissiveIntensity: 0.4,
      metalness: 0.3,
      roughness: 0.2
    })
  );

  mesh.position.copy(position);
  mesh.position.y = 1.2;
  scene.add(mesh);
  powerups.push({ type, mesh, speed: 8.5, radius: 0.7, life: 8 });
};

const spawnUnitDrop = (position, amount = 120) => {
  const mesh = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.26, 0),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.7,
      roughness: 0.2,
      metalness: 0.35
    })
  );
  mesh.position.copy(position);
  mesh.position.y = 1.15;
  scene.add(mesh);
  unitDrops.push({
    mesh,
    amount,
    life: 9,
    speed: 6.4 + Math.random() * 2.5,
    radius: 0.62
  });
};

const spawnEnemyOrb = (origin, target) => {
  const direction = new THREE.Vector3().subVectors(target, origin).setY(0);
  if (direction.lengthSq() < 0.0001) direction.set(0, 0, 1);
  direction.normalize();

  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.28, 1),
    new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xbe123c,
      emissiveIntensity: 0.8,
      roughness: 0.18,
      metalness: 0.32
    })
  );
  mesh.position.copy(origin);
  mesh.position.y = 1.2;
  scene.add(mesh);

  enemyOrbs.push({
    mesh,
    velocity: direction.clone().multiplyScalar(12.5),
    life: 5.2,
    radius: 0.45
  });
};

const applyPowerup = (type) => {
  if (type === "heal") {
    player.health = Math.min(100, player.health + 22);
    return;
  }
  if (type === "shield") {
    shieldTimer = Math.max(shieldTimer, 9);
    return;
  }
  if (type === "rapid") {
    rapidFireTimer = Math.max(rapidFireTimer, 8);
  }
};

const spawnEnemy = () => {
  if (bossActive || enemiesSpawnedInWave >= targetEnemiesInWave) return;
  const x = (Math.random() - 0.5) * 24;
  const z = -72 - Math.random() * 35;
  const roll = Math.random();
  const faction = wave >= 18 ? "umbra-legion" : wave >= 8 ? "rift-raiders" : "solar-pirates";
  let type = "scout";

  if (wave >= 3 && roll < 0.26) type = "striker";
  if (wave >= 5 && roll > 0.84) type = "tank";

  const profile = {
    scout: {
      type: "scout",
      hp: 1 + Math.floor((wave - 1) / 6),
      radius: 0.75,
      points: 10,
      speed: enemyBaseSpeed + Math.random() * (0.6 + wave * 0.08),
      faction
    },
    striker: {
      type: "striker",
      hp: 1 + Math.floor((wave - 1) / 8),
      radius: 0.72,
      points: 14,
      speed: enemyBaseSpeed + 1.6 + Math.random() * 1.4,
      faction
    },
    tank: {
      type: "tank",
      hp: 4 + Math.floor((wave - 1) / 3),
      radius: 1,
      points: 30,
      speed: enemyBaseSpeed - 0.4 + Math.random() * 0.9,
      faction
    }
  }[type];

  const enemy = new Enemy(x, z, profile);
  enemies.push(enemy);
  scene.add(enemy.mesh);
  enemiesSpawnedInWave += 1;
};

const spawnBoss = () => {
  if (bossActive) return;
  bossActive = true;
  const isFinalBoss = wave === MAX_WAVES;
  const boss = new Enemy(0, -54, {
    type: "boss",
    hp: isFinalBoss ? 520 : 36 + Math.floor(wave * 1.8),
    radius: isFinalBoss ? 3.4 : 2.6,
    points: isFinalBoss ? 6000 : 550 + wave * 18,
    speed: 0
  });
  if (isFinalBoss) {
    boss.mesh.scale.setScalar(1.35);
  }
  currentBoss = boss;
  enemies.push(boss);
  scene.add(boss.mesh);
  showMissionMessage(
    isFinalBoss
      ? "WAVE 100: MAIN VILLAIN ARRIVED - THE VOID EMPEROR"
      : `BOSS WAVE ${wave}: THE RIFT EXECUTIONER HAS ARRIVED!`,
    4.3
  );
  showWaveCinematic(
    isFinalBoss ? "FINAL BATTLE" : `BOSS WAVE ${wave}`,
    isFinalBoss ? "Defeat the Void Emperor and end the Rift War." : "Eliminate the Rift Executioner"
  );
  shakeTimer = 0.35;
  shakeStrength = 0.65;
};

const isBossWave = (value) => value === MAX_WAVES || (value % 6 === 0 && value < MAX_WAVES);

const getWaveEnemyTarget = (value) => {
  if (isBossWave(value)) return 0;
  return Math.min(38, 10 + Math.floor(value * 1.8));
};

const createObjectiveForWave = (value) => {
  const typeCycle = ["kill", "collect", "survive"];
  const type = typeCycle[(value - 1) % typeCycle.length];
  if (type === "kill") {
    return {
      id: "kill",
      title: "Purge Rift Raiders",
      target: 8 + Math.floor(value * 1.4),
      progress: 0,
      rewardUnits: 420 + value * 28,
      awarded: false
    };
  }
  if (type === "collect") {
    return {
      id: "collect",
      title: "Recover Flux Units",
      target: 450 + value * 90,
      progress: 0,
      rewardUnits: 500 + value * 32,
      awarded: false
    };
  }
  return {
    id: "survive",
    title: "Hold The Corridor",
    target: 30 + value * 1.5,
    progress: 0,
    rewardUnits: 560 + value * 34,
    awarded: false
  };
};

const rewardObjectiveIfComplete = () => {
  if (!currentObjective || currentObjective.awarded) return;
  if (currentObjective.progress < currentObjective.target) return;

  currentObjective.awarded = true;
  runUnits += Math.floor(currentObjective.rewardUnits);
  score += Math.floor(currentObjective.rewardUnits / 5);
  completedObjectives += 1;
  objectivesCompletedByType[currentObjective.id] += 1;
  showMissionMessage(
    `Objective Complete: ${currentObjective.title}. Reward +${currentObjective.rewardUnits} units.`,
    3.2
  );
};

const updateObjectiveProgress = (kind, amount) => {
  if (!currentObjective || currentObjective.id !== kind || currentObjective.awarded) return;
  currentObjective.progress = Math.min(currentObjective.target, currentObjective.progress + amount);
  rewardObjectiveIfComplete();
};

const activateDash = () => {
  if (!started || paused || gameOver || dashCooldown > 0) return;
  const utilityLevel = activeUser?.upgrades?.utility || 0;
  player.group.position.z = THREE.MathUtils.clamp(player.group.position.z - (3.5 + utilityLevel * 0.45), player.bounds.zMin, player.bounds.zMax);
  dashCooldown = Math.max(1.9, 4.8 - utilityLevel * 0.35);
  abilityUsage.dash += 1;
  shakeTimer = 0.08;
  shakeStrength = Math.max(shakeStrength, 0.18);
  showMissionMessage("Dash engaged: evasive thrusters online.", 1.5);
};

const activateEMP = () => {
  if (!started || paused || gameOver || empCooldown > 0) return;
  const utilityLevel = activeUser?.upgrades?.utility || 0;
  const radius = 7.5 + utilityLevel * 0.9;
  let damaged = 0;
  for (const enemy of enemies) {
    if (enemy.mesh.position.distanceTo(player.group.position) <= radius) {
      enemy.takeDamage(enemy.isBoss ? 2 + utilityLevel : 3 + utilityLevel);
      damaged += 1;
    }
  }
  empCooldown = Math.max(5.5, 11 - utilityLevel * 0.6);
  abilityUsage.emp += 1;
  createExplosion(player.group.position.clone());
  showMissionMessage(`EMP pulse released. Targets disrupted: ${damaged}.`, 1.8);
};

const activateTimeWarp = () => {
  if (!started || paused || gameOver || timeWarpCooldown > 0) return;
  const utilityLevel = activeUser?.upgrades?.utility || 0;
  timeWarpTimer = 2.8 + utilityLevel * 0.4;
  timeWarpCooldown = Math.max(8.5, 16 - utilityLevel * 0.85);
  abilityUsage.timeWarp += 1;
  showMissionMessage("Temporal field active: hostile speed reduced.", 1.9);
};

const shoot = () => {
  const bulletOrigin = player.group.position.clone();
  bulletOrigin.y += 0.15;
  bulletOrigin.z -= 1.5;
  const isRapid = rapidFireTimer > 0;
  const weaponLevel = activeUser?.upgrades?.weapon || 0;
  let assistVelocityX = 0;
  if (gameplaySettings.aimAssist) {
    let nearest = null;
    let nearestDist = Infinity;
    for (const enemy of enemies) {
      if (enemy.mesh.position.z > player.group.position.z) continue;
      const d = enemy.mesh.position.distanceTo(player.group.position);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = enemy;
      }
    }
    if (nearest) {
      const deltaX = nearest.mesh.position.x - bulletOrigin.x;
      assistVelocityX = THREE.MathUtils.clamp(deltaX * 2.1, -8, 8);
    }
  }

  const activeLoadout = userLoadouts[activeLoadoutIndex] || {};
  const weaponMod = activeLoadout.weaponMod || "pulse";
  const weaponSpeedBonus = weaponMod === "rail" ? 5 : weaponMod === "scatter" ? -2 : 0;
  const weaponDamageBonus = weaponMod === "rail" ? 1 : 0;

  const bullet = new Bullet(bulletOrigin, {
    speed: (isRapid ? 38 : 32) + weaponLevel * 0.9 + weaponSpeedBonus,
    damage: (isRapid ? 2 : 1) + Math.floor(weaponLevel / 2) + weaponDamageBonus,
    color: isRapid ? 0xfef08a : weaponMod === "rail" ? 0xc4b5fd : 0x22d3ee,
    velocityX: assistVelocityX
  });
  bullet.mesh.castShadow = true;
  bullets.push(bullet);
  scene.add(bullet.mesh);
  if (gameplaySettings.haptics && navigator.vibrate) navigator.vibrate(8);
};

const removeBullet = (index) => {
  scene.remove(bullets[index].mesh);
  bullets.splice(index, 1);
};

const removeEnemy = (index) => {
  if (enemies[index] === currentBoss) {
    currentBoss = null;
    bossActive = false;
    showMissionMessage(`Boss defeated. Sector corridor stabilized.`, 3.8);
    showWaveCinematic("BOSS DEFEATED", "The corridor is clear. Prepare for next jump.", 3.3);
  }
  scene.remove(enemies[index].mesh);
  enemies.splice(index, 1);
};

const startWave = (value) => {
  wave = Math.min(MAX_WAVES, value);
  enemiesSpawnedInWave = 0;
  enemiesDefeatedInWave = 0;
  targetEnemiesInWave = getWaveEnemyTarget(wave);
  currentObjective = createObjectiveForWave(wave);
  enemySpawnInterval = Math.max(0.42, 1.4 - (wave - 1) * 0.11);
  enemyBaseSpeed = 4.2 + (wave - 1) * 0.45;

  if (isBossWave(wave)) {
    waveBreakTimer = 1.5;
    setTimeout(() => spawnBoss(), 1300);
    return;
  }

  const story = [
    "Long-range signatures detected in Rift smoke.",
    "Command reroutes support. Hold the corridor.",
    "Enemy raiders try to breach civilian lane.",
    "Rift storms scramble radar. Stay focused.",
    "Reinforcement drones inbound. Keep pressure.",
    "Signal beacons unstable. Protect the relay."
  ];
  showWaveCinematic(`WAVE ${wave}`, "Hostile fleet entering sector.", 2.5);
  showMissionMessage(
    `Wave ${wave}: ${story[wave % story.length]} Objective: ${currentObjective.title} (${Math.floor(currentObjective.target)})`,
    3.3
  );
};

const advanceWave = () => {
  if (campaignComplete || gameOver) return;
  if (wave >= MAX_WAVES) {
    campaignComplete = true;
    showWaveCinematic("CAMPAIGN COMPLETE", "The Orion Rift is secure. Humanity survives.", 4.5);
    showMissionMessage("Victory achieved. Preparing commendation broadcast...", 4.2);
    setTimeout(async () => {
      gameOver = true;
      const saved = await submitScoreIfNeeded("victory");
      ui.showGameOver(score, wave, !!saved, true);
      creditsRoll.classList.add("show");
    }, 2200);
    return;
  }

  waveBreakTimer = 2.6;
  showWaveCinematic(`WAVE ${wave} CLEARED`, "Jumping to the next sector...", 2.4);
  setTimeout(() => startWave(wave + 1), 1200);
};

const updateWaveProgress = () => {
  if (gameOver || campaignComplete || waveBreakTimer > 0) return;
  if (bossActive) return;
  if (isBossWave(wave)) return;

  if (enemiesDefeatedInWave >= targetEnemiesInWave && enemies.length === 0) {
    advanceWave();
  }
};

const showMissionMessage = (text, duration = 3.2) => {
  missionBanner.textContent = text;
  missionBanner.classList.add("show");
  missionBannerTimer = duration;
};

const showWaveCinematic = (title, subtitle, duration = 2.9) => {
  waveCinematicTitle.textContent = title;
  waveCinematicSubtitle.textContent = subtitle;
  waveCinematic.classList.add("show");
  setTimeout(() => waveCinematic.classList.remove("show"), duration * 1000);
};

const autoAdjustQuality = (delta) => {
  if (graphicsQuality === "low") return;
  performanceTimer += delta;
  performanceSamples.push(delta);
  if (performanceTimer < 5) return;

  const avgDelta = performanceSamples.reduce((a, b) => a + b, 0) / performanceSamples.length;
  const approxFps = 1 / Math.max(0.0001, avgDelta);
  performanceTimer = 0;
  performanceSamples = [];

  if (approxFps < (isCoarsePointer ? 32 : 42)) {
    const currentIndex = qualityOrder.indexOf(graphicsQuality);
    const next = qualityOrder[Math.min(currentIndex + 1, qualityOrder.length - 1)];
    if (next !== graphicsQuality) {
      applyGraphicsQuality(next);
      showMissionMessage(`Performance mode adjusted to ${next.toUpperCase()} for smoother gameplay.`, 2.8);
    }
  }
};

const checkCollisions = () => {
  for (let b = bullets.length - 1; b >= 0; b -= 1) {
    const bullet = bullets[b];
    for (let e = enemies.length - 1; e >= 0; e -= 1) {
      const enemy = enemies[e];
      const distance = bullet.mesh.position.distanceTo(enemy.mesh.position);
      if (distance < bullet.radius + enemy.radius) {
        const isDead = enemy.takeDamage(bullet.damage);
        removeBullet(b);
        if (enemy.isBoss && !isDead) {
          createExplosion(bullet.mesh.position);
        }
        if (isDead) {
          const burstCount = enemy.isBoss ? 6 : 1;
          for (let i = 0; i < burstCount; i += 1) {
            const offset = new THREE.Vector3(
              (Math.random() - 0.5) * (enemy.isBoss ? 4 : 1),
              0,
              (Math.random() - 0.5) * (enemy.isBoss ? 4 : 1)
            );
            createExplosion(enemy.mesh.position.clone().add(offset));
          }
          spawnPowerup(enemy.mesh.position);
          removeEnemy(e);
          if (enemy.isBoss) {
            for (let u = 0; u < 16; u += 1) {
              const pos = enemy.mesh.position.clone();
              pos.x += (Math.random() - 0.5) * 6.5;
              pos.z += (Math.random() - 0.5) * 5.5;
              spawnUnitDrop(pos, 220 + Math.floor(Math.random() * 160));
            }
            advanceWave();
          } else {
            enemiesDefeatedInWave += 1;
            updateObjectiveProgress("kill", 1);
          }
          combo = Math.min(6, combo + 0.25);
          comboTimer = 3.2;
          score += Math.round(enemy.points * combo);
          shakeTimer = 0.1;
          shakeStrength = Math.max(shakeStrength, 0.12);
          const flash = new THREE.PointLight(0xf97316, 2.2, 11, 2);
          flash.position.copy(enemy.mesh.position);
          scene.add(flash);
          setTimeout(() => scene.remove(flash), 70);
        }
        break;
      }
    }
  }

  for (let e = enemies.length - 1; e >= 0; e -= 1) {
    const enemy = enemies[e];
    const distance = enemy.mesh.position.distanceTo(player.group.position);
    const hitDistance = enemy.isBoss ? 2.2 : 1.25;
    if (distance < hitDistance) {
      createExplosion(enemy.mesh.position);
      if (!enemy.isBoss) {
        removeEnemy(e);
        enemiesDefeatedInWave += 1;
        updateObjectiveProgress("kill", 1);
      }
      const hullMitigation = Math.min(0.4, (activeUser?.upgrades?.hull || 0) * 0.06);
      const rawDamage = shieldTimer > 0 ? 4 : enemy.isBoss ? 20 : 12;
      player.takeDamage(Math.max(1, Math.floor(rawDamage * (1 - hullMitigation))));
      if (gameplaySettings.haptics && navigator.vibrate) navigator.vibrate([12, 20, 12]);
      combo = 1;
      comboTimer = 0;
      shakeTimer = 0.18;
      shakeStrength = 0.28;
    }
  }

  for (let i = enemyOrbs.length - 1; i >= 0; i -= 1) {
    const orb = enemyOrbs[i];
    const distance = orb.mesh.position.distanceTo(player.group.position);
    if (distance < orb.radius + 0.78) {
      createExplosion(orb.mesh.position);
      scene.remove(orb.mesh);
      enemyOrbs.splice(i, 1);
      const hullMitigation = Math.min(0.4, (activeUser?.upgrades?.hull || 0) * 0.06);
      const rawDamage = shieldTimer > 0 ? 3 : 9;
      player.takeDamage(Math.max(1, Math.floor(rawDamage * (1 - hullMitigation))));
      if (gameplaySettings.haptics && navigator.vibrate) navigator.vibrate(18);
      shakeTimer = 0.12;
      shakeStrength = Math.max(0.2, shakeStrength);
    }
  }

  for (let p = powerups.length - 1; p >= 0; p -= 1) {
    const item = powerups[p];
    if (item.mesh.position.distanceTo(player.group.position) < item.radius + 0.85) {
      applyPowerup(item.type);
      scene.remove(item.mesh);
      powerups.splice(p, 1);
    }
  }
};

const updateExplosions = (delta) => {
  for (let i = explosions.length - 1; i >= 0; i -= 1) {
    const p = explosions[i];
    p.life -= delta;
    p.mesh.position.addScaledVector(p.velocity, delta);
    p.mesh.material.opacity = Math.max(0, p.life * (veryLowEndDevice ? 2.8 : 2));
    p.mesh.material.transparent = true;

    if (p.life <= 0) {
      scene.remove(p.mesh);
      explosions.splice(i, 1);
    }
  }
};

const updateEngineTrail = (delta) => {
  for (let i = engineTrail.length - 1; i >= 0; i -= 1) {
    const trail = engineTrail[i];
    trail.life -= delta;
    trail.mesh.position.z += delta * 2.6;
    trail.mesh.position.x += trail.drift * delta;
    trail.mesh.scale.multiplyScalar(0.965);
    trail.mesh.material.opacity = Math.max(0, trail.life * 1.8);
    if (trail.life <= 0) {
      scene.remove(trail.mesh);
      engineTrail.splice(i, 1);
    }
  }
};

const updateEnemyOrbs = (delta) => {
  for (let i = enemyOrbs.length - 1; i >= 0; i -= 1) {
    const orb = enemyOrbs[i];
    orb.life -= delta;
    orb.mesh.position.addScaledVector(orb.velocity, delta);
    orb.mesh.rotation.x += delta * 2.6;
    orb.mesh.rotation.y += delta * 3.1;
    if (orb.life <= 0 || orb.mesh.position.z > 38) {
      scene.remove(orb.mesh);
      enemyOrbs.splice(i, 1);
    }
  }
};

const updateUnitDrops = (delta) => {
  for (let i = unitDrops.length - 1; i >= 0; i -= 1) {
    const drop = unitDrops[i];
    drop.life -= delta;
    drop.mesh.rotation.x += delta * 2.1;
    drop.mesh.rotation.y += delta * 2.5;
    drop.mesh.position.z += drop.speed * delta;
    drop.mesh.position.y = 1.1 + Math.sin(clock.elapsedTime * 4 + i) * 0.18;

    if (drop.mesh.position.distanceTo(player.group.position) < drop.radius + 0.84) {
      runUnits += drop.amount;
      score += Math.floor(drop.amount / 30);
      updateObjectiveProgress("collect", drop.amount);
      scene.remove(drop.mesh);
      unitDrops.splice(i, 1);
      continue;
    }

    if (drop.life <= 0 || drop.mesh.position.z > 40) {
      scene.remove(drop.mesh);
      unitDrops.splice(i, 1);
    }
  }
};

const updateCamera = (delta) => {
  const target = new THREE.Vector3(
    player.group.position.x * 0.35,
    5.5,
    player.group.position.z + 9.5
  );

  if (shakeTimer > 0) {
    shakeTimer -= delta;
    target.x += (Math.random() - 0.5) * shakeStrength;
    target.y += (Math.random() - 0.5) * shakeStrength;
  } else {
    shakeStrength = 0;
  }

  camera.position.lerp(target, 1 - Math.exp(-5 * delta));
  camera.lookAt(player.group.position.x * 0.2, 1.2, player.group.position.z - 9);
};

const cleanupOffscreen = (delta) => {
  for (let i = bullets.length - 1; i >= 0; i -= 1) {
    if (bullets[i].dead) removeBullet(i);
  }

  for (let i = enemies.length - 1; i >= 0; i -= 1) {
    if (enemies[i].mesh.position.z > 34) {
      if (!enemies[i].isBoss) enemiesDefeatedInWave += 1;
      removeEnemy(i);
    }
  }

  for (let i = powerups.length - 1; i >= 0; i -= 1) {
    powerups[i].life -= delta;
    if (powerups[i].life <= 0) {
      scene.remove(powerups[i].mesh);
      powerups.splice(i, 1);
    }
  }
};

const getOfflineScoreQueue = () => {
  try {
    return JSON.parse(localStorage.getItem("nebula_offline_scores") || "[]");
  } catch {
    return [];
  }
};

const setOfflineScoreQueue = (queue) => {
  localStorage.setItem("nebula_offline_scores", JSON.stringify(queue.slice(-20)));
};

const enqueueOfflineScore = (payload) => {
  const queue = getOfflineScoreQueue();
  queue.push(payload);
  setOfflineScoreQueue(queue);
};

const flushOfflineScores = async () => {
  if (!navigator.onLine) return;
  const queue = getOfflineScoreQueue();
  if (!queue.length) return;
  const pending = [...queue];
  const remaining = [];
  for (const item of pending) {
    try {
      await saveScoreWithUnits(
        item.score,
        item.runUnits,
        item.wave,
        item.durationSec,
        item.objectiveStats,
        item.replay
      );
    } catch {
      remaining.push(item);
    }
  }
  setOfflineScoreQueue(remaining);
};

const submitScoreIfNeeded = async (runOutcome = "defeat") => {
  if (scoreSubmitted) return;
  scoreSubmitted = true;
  let saved = false;
  try {
    const durationSec = Math.max(1, Math.floor((Date.now() - missionStartTs) / 1000));
    if (!missionTicket) {
      const ticketPayload = await getMissionTicket();
      missionTicket = ticketPayload?.missionTicket || "";
    }
    const replayChecksum = await sha256Hex(
      [
        activeUser?.id || "",
        score,
        runUnits,
        wave,
        durationSec,
        runOutcome,
        JSON.stringify(abilityUsage),
        JSON.stringify({ completedObjectives, byType: objectivesCompletedByType }),
        missionTicket
      ].join("|")
    );
    const objectiveStats = {
      completedObjectives,
      byType: objectivesCompletedByType
    };
    const replayPayload = {
      missionTicket,
      replayChecksum,
      runOutcome,
      abilityUsage
    };
    await saveScoreWithUnits(score, runUnits, wave, durationSec, objectiveStats, replayPayload);
    saved = true;
  } catch (error) {
    console.error("Unable to save score:", error.message);
    const durationSec = Math.max(1, Math.floor((Date.now() - missionStartTs) / 1000));
    enqueueOfflineScore({
      score,
      runUnits,
      wave,
      durationSec,
      objectiveStats: { completedObjectives, byType: objectivesCompletedByType },
      replay: {
        missionTicket,
        replayChecksum: "",
        runOutcome,
        abilityUsage
      }
    });
  }
  await loadLeaderboard();
  return saved;
};

const endGame = async () => {
  gameOver = true;
  const saved = await submitScoreIfNeeded("defeat");
  ui.showGameOver(score, wave, !!saved);
};

const animate = async () => {
  frameCarry += clock.getDelta();
  if (frameCarry < frameInterval) {
    requestAnimationFrame(animate);
    return;
  }
  const delta = Math.min(0.04, frameCarry);
  frameCarry = 0;

  if (!paused && !gameOver && started) {
    autoAdjustQuality(delta);
    player.update(delta, input, rapidFireTimer > 0, shieldTimer > 0);
    const trailRate = veryLowEndDevice ? 0.28 : lowEndDevice ? 0.48 : 0.75;
    if (Math.random() < trailRate && !reducedMotion) spawnEngineTrail();
    stars.rotation.y += delta * 0.015;
    stars.rotation.x += delta * 0.003;
    starsFar.rotation.y += delta * 0.007;
    cosmicDust.rotation.y += delta * 0.02;
    cosmicDust.position.z = player.group.position.z - 35;
    nebulaShell.rotation.y += delta * 0.0035;
    nebulaMist.rotation.y -= delta * 0.0045;
    nebulaCoreGlow.rotation.y += delta * 0.002;
    galaxyRibbon.rotation.z += delta * 0.0018;
    distantPlanet.rotation.y += delta * 0.04;
    planetRing.rotation.z += delta * 0.012;
    if (!veryLowEndDevice) {
      asteroidField.children.forEach((rock) => {
        rock.rotation.x += rock.userData.spin.x * delta;
        rock.rotation.y += rock.userData.spin.y * delta;
        rock.rotation.z += rock.userData.spin.z * delta;
        rock.position.z += delta * 1.4;
        if (rock.position.z > 35) rock.position.z = -190;
      });
      auroraGroup.children.forEach((beam, idx) => {
        beam.rotation.y += delta * beam.userData.speed;
        beam.material.opacity = 0.06 + Math.sin(clock.elapsedTime * (0.7 + idx * 0.08)) * 0.03;
      });
    }
    rapidFireTimer = Math.max(0, rapidFireTimer - delta);
    shieldTimer = Math.max(0, shieldTimer - delta);
    dashCooldown = Math.max(0, dashCooldown - delta);
    empCooldown = Math.max(0, empCooldown - delta);
    timeWarpCooldown = Math.max(0, timeWarpCooldown - delta);
    timeWarpTimer = Math.max(0, timeWarpTimer - delta);
    const activeLoadout = userLoadouts[activeLoadoutIndex] || {};
    if (activeLoadout.utilityMod === "overdrive") {
      dashCooldown = Math.max(0, dashCooldown - delta * 0.18);
      empCooldown = Math.max(0, empCooldown - delta * 0.12);
      timeWarpCooldown = Math.max(0, timeWarpCooldown - delta * 0.08);
    }

    if (currentObjective?.id === "survive" && !currentObjective.awarded) {
      updateObjectiveProgress("survive", delta);
    }

    if (comboTimer > 0) {
      comboTimer -= delta;
      if (comboTimer <= 0) combo = 1;
    }

    if (waveBreakTimer > 0) {
      waveBreakTimer -= delta;
    }

    if (missionBannerTimer > 0) {
      missionBannerTimer -= delta;
      if (missionBannerTimer <= 0) missionBanner.classList.remove("show");
    }

    shootCooldown -= delta;
    if (input.shoot && shootCooldown <= 0) {
      shoot();
      shootCooldown = rapidFireTimer > 0 ? 0.095 : 0.18;
    }

    enemySpawnTimer += delta;
    if (enemySpawnTimer >= enemySpawnInterval) {
      enemySpawnTimer = 0;
      if (waveBreakTimer <= 0 && !bossActive) spawnEnemy();
    }

    for (const bullet of bullets) bullet.update(delta);
    const enemyDelta = timeWarpTimer > 0 ? delta * 0.45 : delta;
    for (const enemy of enemies) {
      enemy.update(enemyDelta, player.group.position);
      if (enemy.isBoss && enemy.phase2Triggered && !enemy.phase2Announced) {
        enemy.phase2Announced = true;
        showWaveCinematic("BOSS PHASE 2", "Executioner enters berserk mode!", 2.7);
        showMissionMessage("Critical warning: boss power spike detected!", 2.6);
      }
      if (enemy.isBoss && enemy.fireCooldown <= 0) {
        spawnEnemyOrb(enemy.mesh.position.clone(), player.group.position.clone());
        if (Math.random() < 0.45) {
          const dropPos = enemy.mesh.position.clone();
          dropPos.x += (Math.random() - 0.5) * 5;
          dropPos.z += (Math.random() - 0.5) * 4;
          spawnUnitDrop(dropPos, 120 + Math.floor(Math.random() * 90));
        }
        if (wave >= 12) {
          const offsetTarget = player.group.position.clone();
          offsetTarget.x += (Math.random() - 0.5) * 6;
          spawnEnemyOrb(enemy.mesh.position.clone(), offsetTarget);
        }
        enemy.fireCooldown = Math.max(enemy.phase2 ? 0.2 : 0.28, (enemy.phase2 ? 0.68 : 0.92) - wave * 0.02);
      }
    }
    for (const item of powerups) {
      item.mesh.rotation.y += delta * 2.8;
      item.mesh.rotation.x += delta * 1.4;
      item.mesh.position.z += item.speed * delta;
      item.mesh.position.y = 1.2 + Math.sin(clock.elapsedTime * 3 + item.mesh.position.x) * 0.22;
    }
    updateExplosions(delta);
    updateEngineTrail(delta);
    updateEnemyOrbs(delta);
    updateUnitDrops(delta);
    checkCollisions();
    cleanupOffscreen(delta);
    updateWaveProgress();
    updateCamera(delta);

    if (player.health <= 0) {
      await endGame();
    }
  }

  let activePowerText =
    rapidFireTimer > 0 ? `Rapid Fire ${rapidFireTimer.toFixed(1)}s` : shieldTimer > 0 ? `Shield ${shieldTimer.toFixed(1)}s` : "None";
  if (bossActive && currentBoss) {
    activePowerText = `Boss HP ${Math.max(0, Math.ceil(currentBoss.hp))}`;
    bossUI.style.display = "block";
    const ratio = Math.max(0, currentBoss.hp / currentBoss.maxHp);
    bossHealthBar.style.width = `${Math.floor(ratio * 100)}%`;
  } else {
    bossUI.style.display = "none";
  }
  ui.updateStats({
    score,
    health: player.health,
    wave,
    combo,
    units: runUnits,
    powerupText: activePowerText
  });
  ui.updateAbilities({
    dashCd: dashCooldown,
    empCd: empCooldown,
    timeWarpCd: timeWarpCooldown
  });
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
};

const loadLeaderboard = async () => {
  if (document.hidden) return;
  try {
    const rows = await fetchLeaderboard();
    ui.renderLeaderboard(rows);
  } catch {
    ui.renderLeaderboard([]);
  }
};

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    paused = true;
    ui.setPauseState(true);
    return;
  }
  if (started && !gameOver && settingsModal?.classList.contains("hidden")) {
    paused = false;
    ui.setPauseState(false);
  }
});

const runLoadingSequence = () =>
  new Promise((resolve) => {
    const states = [
      "Initializing warp systems...",
      "Calibrating starfield...",
      "Syncing pilot interface...",
      "Charging photon cannons...",
      "Ready for launch"
    ];
    let progress = 0;
    const tick = () => {
      progress += Math.ceil(Math.random() * 9);
      if (progress > 100) progress = 100;
      const stateIndex = Math.min(states.length - 1, Math.floor(progress / 22));
      loadingStatus.textContent = states[stateIndex];
      loadingBar.style.width = `${progress}%`;
      loadingPercent.textContent = String(progress);
      if (progress < 100) {
        setTimeout(tick, 85 + Math.random() * 55);
        return;
      }
      canStart = true;
      launchBtn.disabled = false;
      resolve();
    };
    tick();
  });

const refreshActiveUser = async () => {
  activeUser = await getCurrentUser();
  if (!activeUser) {
    window.location.href = "/";
    return;
  }
  settingsUsername.value = activeUser.username;
  settingsEmail.value = activeUser.email;
  if (activeUser.preferences) {
    gameplaySettings.colorMode = activeUser.preferences.accessibility?.colorMode || gameplaySettings.colorMode;
    gameplaySettings.largeHud = !!activeUser.preferences.accessibility?.largeHud;
    gameplaySettings.reducedMotion = !!activeUser.preferences.accessibility?.reducedMotion;
    gameplaySettings.leftHanded = !!activeUser.preferences.controls?.leftHanded;
    gameplaySettings.aimAssist = activeUser.preferences.controls?.aimAssist !== false;
    gameplaySettings.haptics = activeUser.preferences.controls?.haptics !== false;
    gameplaySettings.keybinds = {
      ...gameplaySettings.keybinds,
      ...(activeUser.preferences.controls?.keybinds || {})
    };
    localStorage.setItem("nebula_gameplay_settings", JSON.stringify(gameplaySettings));
  }
  applyGameplaySettings();

  try {
    const loadoutData = await fetchLoadouts();
    userLoadouts = loadoutData.loadouts || userLoadouts;
    activeLoadoutIndex = loadoutData.activeLoadoutIndex || 0;
  } catch {
    userLoadouts = activeUser.loadouts || userLoadouts;
    activeLoadoutIndex = activeUser.activeLoadoutIndex || 0;
  }

  const activeLoadout = userLoadouts[activeLoadoutIndex] || {};
  if (loadoutNameInput) loadoutNameInput.value = activeLoadout.name || "Default Loadout";
  if (loadoutWeaponSelect) loadoutWeaponSelect.value = activeLoadout.weaponMod || "pulse";
  if (loadoutUtilitySelect) loadoutUtilitySelect.value = activeLoadout.utilityMod || "stabilizer";
  if (loadoutPassiveSelect) loadoutPassiveSelect.value = activeLoadout.passiveMod || "repair-drones";

  try {
    const a = await fetchAchievements();
    cachedAchievements = a.achievements || [];
  } catch {
    cachedAchievements = [];
  }
  try {
    const c = await fetchClanLeaderboard();
    cachedClan = c?.clan || null;
  } catch {
    cachedClan = null;
  }
};

const openSettings = async () => {
  settingsMessage.textContent = "";
  await refreshActiveUser();
  settingsModal.classList.remove("hidden");
  paused = true;
  ui.setPauseState(true);
};

const saveSettingsToServer = async () => {
  captureSettingsFromForm();
  const updatedLoadout = {
    name: loadoutNameInput?.value?.trim() || "Default Loadout",
    shipId: activeUser?.currentShip || "starter",
    weaponMod: loadoutWeaponSelect?.value || "pulse",
    utilityMod: loadoutUtilitySelect?.value || "stabilizer",
    passiveMod: loadoutPassiveSelect?.value || "repair-drones"
  };
  if (!Array.isArray(userLoadouts) || !userLoadouts.length) userLoadouts = [updatedLoadout];
  userLoadouts[activeLoadoutIndex] = updatedLoadout;
  try {
    await updatePreferences({
      accessibility: {
        colorMode: gameplaySettings.colorMode,
        largeHud: gameplaySettings.largeHud,
        reducedMotion: gameplaySettings.reducedMotion
      },
      controls: {
        leftHanded: gameplaySettings.leftHanded,
        aimAssist: gameplaySettings.aimAssist,
        haptics: gameplaySettings.haptics,
        keybinds: gameplaySettings.keybinds
      }
    });
    await saveLoadouts(userLoadouts, activeLoadoutIndex);
    settingsMessage.style.color = "#86efac";
    settingsMessage.textContent = "Gameplay settings synced.";
  } catch {
    settingsMessage.style.color = "#f59e0b";
    settingsMessage.textContent = "Settings saved locally. Sync will retry next login.";
  }
};

const closeSettings = () => {
  saveSettingsToServer();
  settingsModal.classList.add("hidden");
  if (started && !gameOver) {
    paused = false;
    ui.setPauseState(false);
  }
};

settingsBtn?.addEventListener("click", async () => {
  if (gameOver) return;
  await openSettings();
});

closeSettingsBtn?.addEventListener("click", () => {
  closeSettings();
});

profileForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  settingsMessage.textContent = "Updating profile...";
  try {
    const data = await updateProfile({
      username: settingsUsername.value.trim(),
      email: settingsEmail.value.trim()
    });
    settingsMessage.style.color = "#86efac";
    settingsMessage.textContent = data.message || "Profile updated.";
    activeUser = data.user || activeUser;
  } catch (error) {
    settingsMessage.style.color = "#fda4af";
    settingsMessage.textContent = error.message;
  }
});

passwordForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  settingsMessage.textContent = "Updating password...";
  try {
    const data = await changePassword({
      currentPassword: currentPasswordInput.value,
      newPassword: newPasswordInput.value
    });
    settingsMessage.style.color = "#86efac";
    settingsMessage.textContent = data.message || "Password updated.";
    currentPasswordInput.value = "";
    newPasswordInput.value = "";
  } catch (error) {
    settingsMessage.style.color = "#fda4af";
    settingsMessage.textContent = error.message;
  }
});

logoutBtn?.addEventListener("click", async () => {
  await logout();
  window.location.href = "/";
});

ui.pauseBtn?.addEventListener("click", () => {
  if (gameOver) return;
  paused = !paused;
  ui.setPauseState(paused);
});

ui.graphicsBtn?.addEventListener("click", () => {
  const currentIndex = qualityOrder.indexOf(graphicsQuality);
  const next = qualityOrder[(currentIndex + 1) % qualityOrder.length];
  applyGraphicsQuality(next);
});

deleteAccountBtn?.addEventListener("click", async () => {
  if (gameOver) return;
  const confirmText = "Type DELETE to permanently remove your account and all scores.";
  const typed = window.prompt(confirmText, "");
  if (typed !== "DELETE") return;

  const password = window.prompt("Enter your password to confirm permanent deletion:", "");
  if (!password) return;

  deleteAccountBtn.disabled = true;
  deleteAccountBtn.textContent = "Deleting...";

  try {
    await deleteAccount(password);
    window.alert("Your account and all game data have been permanently deleted.");
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/";
  } catch (error) {
    window.alert(error.message || "Failed to delete account.");
    deleteAccountBtn.disabled = false;
    deleteAccountBtn.textContent = "Delete Account";
  }
});

ui.restartBtn?.addEventListener("click", () => {
  window.location.reload();
});

controlLayoutSelect?.addEventListener("change", () => {
  controlSettings.layout = controlLayoutSelect.value;
  localStorage.setItem("nebula_control_settings", JSON.stringify(controlSettings));
  applyControlSettings();
});

controlScaleInput?.addEventListener("input", () => {
  controlSettings.scale = Number(controlScaleInput.value);
  localStorage.setItem("nebula_control_settings", JSON.stringify(controlSettings));
  applyControlSettings();
});

tutorialCloseBtn?.addEventListener("click", () => {
  if (tutorialOverlay) tutorialOverlay.classList.add("hidden");
  localStorage.setItem("nebula_tutorial_seen", "1");
  paused = false;
  ui.setPauseState(false);
});

loadLeaderboard();
loadBestRunBanner();
applyControlSettings();
applyGameplaySettings();
flushOfflineScores();
setInterval(loadLeaderboard, leaderboardPollMs);
setInterval(flushOfflineScores, 45000);
window.addEventListener("online", () => {
  flushOfflineScores();
});
runLoadingSequence().then(() => {
  launchBtn.addEventListener(async () => {
    if (!canStart) return;
    started = true;
    missionStartTs = Date.now();
    abilityUsage = { dash: 0, emp: 0, timeWarp: 0 };
    try {
      const ticketPayload = await getMissionTicket();
      missionTicket = ticketPayload?.missionTicket || "";
    } catch {
      missionTicket = "";
    }
    loadingScreen.classList.add("hidden");
    if (!onboardingSeen && tutorialOverlay) {
      tutorialOverlay.classList.remove("hidden");
      paused = true;
      ui.setPauseState(true);
    }
    showWaveCinematic("OPERATION NEBULA STRIKE", "Year 2247: Defend the Orion Rift corridor.", 3.2);
    showMissionMessage("Mission Start: Defend the Orion Rift corridor.");
    if (cachedAchievements.length) {
      setTimeout(
        () =>
          showMissionMessage(
            `Pilot record: ${cachedAchievements.length} badges${cachedClan ? ` | Clan ${cachedClan}` : ""}.`,
            2.4
          ),
        900
      );
    }
    setTimeout(() => startWave(1), 1200);
  });
});
animate();

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
