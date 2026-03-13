const mongoose = require("mongoose");

const scoreSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  username: {
    type: String,
    required: true,
    trim: true
  },
  score: {
    type: Number,
    required: true,
    min: 0
  },
  unitsEarned: {
    type: Number,
    default: 0,
    min: 0
  },
  waveReached: {
    type: Number,
    default: 1,
    min: 1
  },
  durationSec: {
    type: Number,
    default: 0,
    min: 0
  },
  objectiveStats: {
    type: Object,
    default: {}
  },
  replayChecksum: {
    type: String,
    default: ""
  },
  replaySignature: {
    type: String,
    default: ""
  },
  runOutcome: {
    type: String,
    enum: ["victory", "defeat", "unknown"],
    default: "unknown"
  },
  abilityUsage: {
    dash: { type: Number, default: 0, min: 0 },
    emp: { type: Number, default: 0, min: 0 },
    timeWarp: { type: Number, default: 0, min: 0 }
  },
  season: {
    type: String,
    required: true
  },
  date: {
    type: Date,
    default: Date.now
  }
});

scoreSchema.index({ season: 1, score: -1, date: 1 });
scoreSchema.index({ userId: 1, season: 1, score: -1, date: 1 });

module.exports = mongoose.model("Score", scoreSchema);
