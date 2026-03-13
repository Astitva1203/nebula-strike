const mongoose = require("mongoose");

const seasonArchiveSchema = new mongoose.Schema(
  {
    season: { type: String, required: true, unique: true },
    generatedAt: { type: Date, default: Date.now },
    summary: {
      totalRuns: { type: Number, default: 0 },
      avgWave: { type: Number, default: 0 },
      completionRate: { type: Number, default: 0 }
    },
    topRuns: {
      type: [Object],
      default: []
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("SeasonArchive", seasonArchiveSchema);
