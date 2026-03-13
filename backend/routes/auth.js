const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");
const Score = require("../models/Score");
const authMiddleware = require("../middleware/authMiddleware");
const asyncHandler = require("../middleware/asyncHandler");
const AppError = require("../utils/appError");
const { issueAuthTokens } = require("../utils/tokens");
const {
  validateAuthPayload,
  validateSignupPayload,
  usernameRegex,
  isValidEmail
} = require("../middleware/validate");

const router = express.Router();

const SHIP_CATALOG = [
  { id: "starter", name: "Nova Spear", cost: 0 },
  { id: "falcon", name: "Astra Falcon", cost: 10000 },
  { id: "wraith", name: "Void Wraith", cost: 15000 },
  { id: "sentinel", name: "Rift Sentinel", cost: 24000 },
  { id: "eclipse", name: "Eclipse Vanguard", cost: 36000 }
];
const SHIP_IDS = new Set(SHIP_CATALOG.map((s) => s.id));

const TRAIL_SKINS = ["ion-blue", "solar-gold", "rift-rose", "void-violet"];

const toClientUser = (user) => ({
  id: user._id,
  username: user.username,
  email: user.email,
  units: user.units || 0,
  unlockedShips: user.unlockedShips || ["starter"],
  currentShip: user.currentShip || "starter",
  upgrades: user.upgrades || { weapon: 0, hull: 0, utility: 0 },
  cosmetics: user.cosmetics || { trail: "ion-blue" },
  contracts: user.contracts || { daily: {}, weekly: {} },
  stats: user.stats || {
    totalRuns: 0,
    totalObjectivesCompleted: 0,
    totalContractsClaimed: 0,
    maxWaveReached: 1,
    bossKills: 0,
    abilityUsage: { dash: 0, emp: 0, timeWarp: 0 }
  },
  achievements: user.achievements || [],
  loadouts: user.loadouts || [],
  activeLoadoutIndex: user.activeLoadoutIndex || 0,
  preferences: user.preferences || {
    accessibility: { colorMode: "standard", largeHud: false, reducedMotion: false },
    controls: {
      leftHanded: false,
      aimAssist: true,
      haptics: true,
      keybinds: {
        left: "ArrowLeft",
        right: "ArrowRight",
        up: "ArrowUp",
        down: "ArrowDown",
        shoot: "Space",
        dash: "KeyQ",
        emp: "KeyE",
        timeWarp: "KeyR"
      }
    }
  },
  social: user.social || { clan: "", friends: [] }
});

const getDateKey = () => new Date().toISOString().slice(0, 10);
const getWeekKey = () => {
  const now = new Date();
  const day = now.getUTCDay() || 7;
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  first.setUTCDate(first.getUTCDate() - day + 1);
  return first.toISOString().slice(0, 10);
};

const ensureContracts = (user) => {
  const dailyKey = getDateKey();
  const weeklyKey = getWeekKey();

  if (user.contracts?.daily?.dateKey !== dailyKey) {
    user.contracts.daily = {
      id: `daily-${dailyKey}`,
      title: "Daily Patrol: Neutralize 120 Rift Raiders",
      target: 120,
      progress: 0,
      rewardUnits: 2200,
      dateKey: dailyKey,
      claimed: false
    };
  }

  if (user.contracts?.weekly?.dateKey !== weeklyKey) {
    user.contracts.weekly = {
      id: `weekly-${weeklyKey}`,
      title: "Weekly Defense: Survive 45 Waves",
      target: 45,
      progress: 0,
      rewardUnits: 10000,
      dateKey: weeklyKey,
      claimed: false
    };
  }
};

const getUpgradeCost = (category, level) => {
  const base = { weapon: 2500, hull: 2000, utility: 2200 }[category] || 2000;
  return base + level * level * 900;
};

const evaluateAchievements = (user) => {
  const existing = new Set(user.achievements || []);
  if ((user.stats?.totalObjectivesCompleted || 0) >= 25) existing.add("ranger-25-objectives");
  if ((user.stats?.totalContractsClaimed || 0) >= 10) existing.add("command-trusted-10-contracts");
  if ((user.stats?.maxWaveReached || 0) >= 50) existing.add("rift-warden-wave-50");
  if ((user.stats?.bossKills || 0) >= 8) existing.add("boss-breaker-8");
  user.achievements = Array.from(existing);
};

router.post(
  "/signup",
  validateSignupPayload,
  asyncHandler(async (req, res) => {
    const { username, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) throw new AppError("Email already in use.", 409);

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = await User.create({ username, email, password: hashedPassword });
    ensureContracts(user);
    await user.save();

    const tokens = issueAuthTokens(user);

    return res.status(201).json({
      message: "Signup successful.",
      token: tokens.accessToken,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: toClientUser(user),
      shipCatalog: SHIP_CATALOG,
      trailSkins: TRAIL_SKINS
    });
  })
);

router.post(
  "/login",
  validateAuthPayload,
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) throw new AppError("Invalid credentials.", 401);

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) throw new AppError("Invalid credentials.", 401);

    ensureContracts(user);
    await user.save();

    const tokens = issueAuthTokens(user);

    return res.status(200).json({
      message: "Login successful.",
      token: tokens.accessToken,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: toClientUser(user),
      shipCatalog: SHIP_CATALOG,
      trailSkins: TRAIL_SKINS
    });
  })
);

router.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const refreshToken = String(req.body.refreshToken || "").trim();
    if (!refreshToken) throw new AppError("Refresh token is required.", 400);

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_SECRET);
    } catch {
      throw new AppError("Invalid or expired refresh token.", 401);
    }

    const user = await User.findById(decoded.id);
    if (!user) throw new AppError("User not found.", 404);
    if ((decoded.tokenVersion || 0) !== (user.refreshTokenVersion || 0)) {
      throw new AppError("Session expired. Please login again.", 401);
    }

    const tokens = issueAuthTokens(user);
    return res.status(200).json({
      token: tokens.accessToken,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      user: toClientUser(user)
    });
  })
);

router.post(
  "/logout",
  authMiddleware,
  asyncHandler(async (req, res) => {
    await User.findByIdAndUpdate(req.user.id, { $inc: { refreshTokenVersion: 1 } });
    return res.status(200).json({ message: "Logged out successfully." });
  })
);

router.get(
  "/me",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).select(
      "_id username email units unlockedShips currentShip upgrades cosmetics contracts stats achievements loadouts activeLoadoutIndex preferences social"
    );
    if (!user) throw new AppError("User not found.", 404);

    ensureContracts(user);
    await user.save();

    return res.status(200).json({
      user: toClientUser(user),
      shipCatalog: SHIP_CATALOG,
      trailSkins: TRAIL_SKINS
    });
  })
);

router.put(
  "/profile",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const username = String(req.body.username || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();

    if (!username || !email) throw new AppError("Username and email are required.", 400);
    if (!usernameRegex.test(username)) {
      throw new AppError(
        "Username must be 3-20 characters and use only letters, numbers, or underscore.",
        400
      );
    }
    if (!isValidEmail(email)) throw new AppError("Please provide a valid email address.", 400);

    const existing = await User.findOne({ email, _id: { $ne: req.user.id } });
    if (existing) throw new AppError("Email already in use by another account.", 409);

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { username, email },
      { new: true }
    ).select(
      "_id username email units unlockedShips currentShip upgrades cosmetics contracts stats achievements loadouts activeLoadoutIndex preferences social"
    );

    if (!user) throw new AppError("User not found.", 404);

    return res.status(200).json({
      message: "Profile updated successfully.",
      user: toClientUser(user)
    });
  })
);

router.put(
  "/password",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const currentPassword = String(req.body.currentPassword || "");
    const newPassword = String(req.body.newPassword || "");

    if (!currentPassword || !newPassword) {
      throw new AppError("Current and new password are required.", 400);
    }
    if (newPassword.length < 6 || newPassword.length > 64) {
      throw new AppError("Password must be between 6 and 64 characters.", 400);
    }

    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) throw new AppError("Current password is incorrect.", 401);

    user.password = await bcrypt.hash(newPassword, 10);
    user.refreshTokenVersion = (user.refreshTokenVersion || 0) + 1;
    await user.save();

    return res.status(200).json({
      message: "Password changed successfully. Please login again on all devices."
    });
  })
);

router.put(
  "/ships/select",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const shipId = String(req.body.shipId || "").trim();
    if (!SHIP_IDS.has(shipId)) throw new AppError("Unknown ship.", 400);

    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);
    if (!user.unlockedShips.includes(shipId)) throw new AppError("Ship is locked.", 403);

    user.currentShip = shipId;
    await user.save();

    return res.status(200).json({
      message: "Ship selected.",
      user: toClientUser(user)
    });
  })
);

router.post(
  "/ships/unlock",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const shipId = String(req.body.shipId || "").trim();
    const ship = SHIP_CATALOG.find((s) => s.id === shipId);
    if (!ship || ship.id === "starter") {
      throw new AppError("Invalid ship unlock request.", 400);
    }

    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);
    if (user.unlockedShips.includes(shipId)) throw new AppError("Ship already unlocked.", 400);
    if ((user.units || 0) < ship.cost) {
      throw new AppError(`Not enough units. Need ${ship.cost} units.`, 400);
    }

    user.units -= ship.cost;
    user.unlockedShips.push(shipId);
    user.currentShip = shipId;
    await user.save();

    return res.status(200).json({
      message: `${ship.name} unlocked.`,
      user: toClientUser(user)
    });
  })
);

router.get(
  "/contracts",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);
    ensureContracts(user);
    await user.save();
    return res.status(200).json({ contracts: user.contracts });
  })
);

router.post(
  "/contracts/claim",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const type = req.body.type === "weekly" ? "weekly" : "daily";
    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);

    ensureContracts(user);
    const contract = user.contracts[type];
    if (!contract || !contract.id) throw new AppError("Contract unavailable.", 400);
    if (contract.claimed) throw new AppError("Contract already claimed.", 400);
    if (contract.progress < contract.target) throw new AppError("Contract not complete yet.", 400);

    contract.claimed = true;
    user.units += contract.rewardUnits;
    user.stats.totalContractsClaimed = (user.stats.totalContractsClaimed || 0) + 1;
    evaluateAchievements(user);
    await user.save();

    return res.status(200).json({
      message: `Contract reward claimed: +${contract.rewardUnits} units.`,
      user: toClientUser(user),
      contracts: user.contracts
    });
  })
);

router.get(
  "/achievements",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).select("achievements stats");
    if (!user) throw new AppError("User not found.", 404);
    evaluateAchievements(user);
    await user.save();
    return res.status(200).json({ achievements: user.achievements || [], stats: user.stats || {} });
  })
);

router.get(
  "/loadouts",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).select("loadouts activeLoadoutIndex");
    if (!user) throw new AppError("User not found.", 404);
    return res.status(200).json({
      loadouts: user.loadouts || [],
      activeLoadoutIndex: user.activeLoadoutIndex || 0
    });
  })
);

router.put(
  "/loadouts",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const loadouts = Array.isArray(req.body.loadouts) ? req.body.loadouts.slice(0, 6) : null;
    const activeLoadoutIndex = Number.isInteger(req.body.activeLoadoutIndex)
      ? req.body.activeLoadoutIndex
      : 0;
    if (!loadouts || !loadouts.length) throw new AppError("At least one loadout is required.", 400);
    const sanitized = loadouts.map((item, index) => ({
      name: String(item.name || `Loadout ${index + 1}`).slice(0, 32),
      shipId: String(item.shipId || "starter"),
      weaponMod: String(item.weaponMod || "pulse"),
      utilityMod: String(item.utilityMod || "stabilizer"),
      passiveMod: String(item.passiveMod || "repair-drones")
    }));

    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);
    user.loadouts = sanitized;
    user.activeLoadoutIndex = Math.max(0, Math.min(sanitized.length - 1, activeLoadoutIndex));
    await user.save();

    return res.status(200).json({
      message: "Loadouts saved.",
      loadouts: user.loadouts,
      activeLoadoutIndex: user.activeLoadoutIndex,
      user: toClientUser(user)
    });
  })
);

router.put(
  "/preferences",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);

    const pref = req.body.preferences || {};
    if (pref.accessibility) {
      user.preferences.accessibility.colorMode = String(
        pref.accessibility.colorMode || user.preferences.accessibility.colorMode
      );
      user.preferences.accessibility.largeHud = !!pref.accessibility.largeHud;
      user.preferences.accessibility.reducedMotion = !!pref.accessibility.reducedMotion;
    }
    if (pref.controls) {
      user.preferences.controls.leftHanded = !!pref.controls.leftHanded;
      user.preferences.controls.aimAssist = pref.controls.aimAssist !== false;
      user.preferences.controls.haptics = pref.controls.haptics !== false;
      if (pref.controls.keybinds && typeof pref.controls.keybinds === "object") {
        const keys = ["left", "right", "up", "down", "shoot", "dash", "emp", "timeWarp"];
        keys.forEach((k) => {
          if (pref.controls.keybinds[k]) {
            user.preferences.controls.keybinds[k] = String(pref.controls.keybinds[k]).slice(0, 20);
          }
        });
      }
    }

    await user.save();
    return res.status(200).json({ message: "Preferences updated.", user: toClientUser(user) });
  })
);

router.get(
  "/clan/leaderboard",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const me = await User.findById(req.user.id).select("social.clan");
    if (!me) throw new AppError("User not found.", 404);
    if (!me.social?.clan) return res.status(200).json({ clan: null, leaderboard: [] });
    const members = await User.find({ "social.clan": me.social.clan })
      .select("username units stats.maxWaveReached achievements")
      .sort({ units: -1 })
      .limit(25)
      .lean();
    return res.status(200).json({ clan: me.social.clan, leaderboard: members });
  })
);

router.get(
  "/progression",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const user = await User.findById(req.user.id).select("units upgrades cosmetics");
    if (!user) throw new AppError("User not found.", 404);

    const costs = {
      weapon: getUpgradeCost("weapon", user.upgrades.weapon),
      hull: getUpgradeCost("hull", user.upgrades.hull),
      utility: getUpgradeCost("utility", user.upgrades.utility)
    };

    return res.status(200).json({
      units: user.units,
      upgrades: user.upgrades,
      cosmetics: user.cosmetics,
      nextCosts: costs
    });
  })
);

router.post(
  "/upgrades/apply",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const category = String(req.body.category || "").trim();
    if (!["weapon", "hull", "utility"].includes(category)) {
      throw new AppError("Unknown upgrade category.", 400);
    }

    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);

    const currentLevel = user.upgrades?.[category] || 0;
    if (currentLevel >= 5) throw new AppError("Upgrade already maxed.", 400);

    const cost = getUpgradeCost(category, currentLevel);
    if ((user.units || 0) < cost) throw new AppError(`Not enough units. Need ${cost}.`, 400);

    user.units -= cost;
    user.upgrades[category] = currentLevel + 1;
    await user.save();

    return res.status(200).json({
      message: `${category} upgraded to level ${user.upgrades[category]}.`,
      user: toClientUser(user),
      nextCost: getUpgradeCost(category, user.upgrades[category])
    });
  })
);

router.put(
  "/cosmetics/trail",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const trail = String(req.body.trail || "").trim();
    if (!TRAIL_SKINS.includes(trail)) throw new AppError("Unknown trail skin.", 400);

    const user = await User.findByIdAndUpdate(
      req.user.id,
      { "cosmetics.trail": trail },
      { new: true }
    ).select("_id username email units unlockedShips currentShip upgrades cosmetics contracts stats achievements loadouts activeLoadoutIndex preferences social");

    if (!user) throw new AppError("User not found.", 404);

    return res.status(200).json({
      message: "Trail updated.",
      user: toClientUser(user),
      trailSkins: TRAIL_SKINS
    });
  })
);

router.delete(
  "/delete-account",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const password = String(req.body.password || "");
    if (!password) throw new AppError("Password is required to delete account.", 400);

    const user = await User.findById(req.user.id);
    if (!user) throw new AppError("User not found.", 404);

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) throw new AppError("Incorrect password.", 401);

    await Score.deleteMany({ userId: user._id });
    await User.deleteOne({ _id: user._id });

    return res.status(200).json({
      message: "Account and all associated scores were permanently deleted."
    });
  })
);

module.exports = router;
