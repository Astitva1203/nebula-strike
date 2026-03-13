const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 24
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },
    password: {
      type: String,
      required: true,
      minlength: 6
    },
    units: {
      type: Number,
      default: 0,
      min: 0
    },
    unlockedShips: {
      type: [String],
      default: ["starter"]
    },
    currentShip: {
      type: String,
      default: "starter"
    },
    refreshTokenVersion: {
      type: Number,
      default: 0
    },
    upgrades: {
      weapon: { type: Number, default: 0, min: 0, max: 5 },
      hull: { type: Number, default: 0, min: 0, max: 5 },
      utility: { type: Number, default: 0, min: 0, max: 5 }
    },
    cosmetics: {
      trail: { type: String, default: "ion-blue" }
    },
    contracts: {
      daily: {
        id: { type: String, default: "" },
        title: { type: String, default: "" },
        target: { type: Number, default: 0, min: 0 },
        progress: { type: Number, default: 0, min: 0 },
        rewardUnits: { type: Number, default: 0, min: 0 },
        dateKey: { type: String, default: "" },
        claimed: { type: Boolean, default: false }
      },
      weekly: {
        id: { type: String, default: "" },
        title: { type: String, default: "" },
        target: { type: Number, default: 0, min: 0 },
        progress: { type: Number, default: 0, min: 0 },
        rewardUnits: { type: Number, default: 0, min: 0 },
        dateKey: { type: String, default: "" },
        claimed: { type: Boolean, default: false }
      }
    },
    stats: {
      totalRuns: { type: Number, default: 0, min: 0 },
      totalObjectivesCompleted: { type: Number, default: 0, min: 0 },
      totalContractsClaimed: { type: Number, default: 0, min: 0 },
      maxWaveReached: { type: Number, default: 1, min: 1 },
      bossKills: { type: Number, default: 0, min: 0 },
      abilityUsage: {
        dash: { type: Number, default: 0, min: 0 },
        emp: { type: Number, default: 0, min: 0 },
        timeWarp: { type: Number, default: 0, min: 0 }
      }
    },
    achievements: {
      type: [String],
      default: []
    },
    loadouts: {
      type: [
        {
          name: { type: String, default: "Default Loadout" },
          shipId: { type: String, default: "starter" },
          weaponMod: { type: String, default: "pulse" },
          utilityMod: { type: String, default: "stabilizer" },
          passiveMod: { type: String, default: "repair-drones" }
        }
      ],
      default: [{ name: "Default Loadout", shipId: "starter", weaponMod: "pulse", utilityMod: "stabilizer", passiveMod: "repair-drones" }]
    },
    activeLoadoutIndex: {
      type: Number,
      default: 0,
      min: 0
    },
    preferences: {
      accessibility: {
        colorMode: { type: String, default: "standard" },
        largeHud: { type: Boolean, default: false },
        reducedMotion: { type: Boolean, default: false }
      },
      controls: {
        leftHanded: { type: Boolean, default: false },
        aimAssist: { type: Boolean, default: true },
        haptics: { type: Boolean, default: true },
        keybinds: {
          left: { type: String, default: "ArrowLeft" },
          right: { type: String, default: "ArrowRight" },
          up: { type: String, default: "ArrowUp" },
          down: { type: String, default: "ArrowDown" },
          shoot: { type: String, default: "Space" },
          dash: { type: String, default: "KeyQ" },
          emp: { type: String, default: "KeyE" },
          timeWarp: { type: String, default: "KeyR" }
        }
      }
    },
    social: {
      clan: { type: String, default: "" },
      friends: { type: [String], default: [] }
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model("User", userSchema);
