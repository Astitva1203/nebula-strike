const express = require("express");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const Score = require("../models/Score");
const User = require("../models/User");
const SeasonArchive = require("../models/SeasonArchive");
const authMiddleware = require("../middleware/authMiddleware");
const asyncHandler = require("../middleware/asyncHandler");
const AppError = require("../utils/appError");
const { validateScorePayload } = require("../middleware/validate");
const { getCurrentSeason } = require("../utils/season");

const router = express.Router();

const leaderboardCache = new Map();
const CACHE_TTL_MS = 20000;

const parsePositiveInt = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n) || n <= 0) return fallback;
  return n;
};

const toFixed2 = (value) => Math.round(value * 100) / 100;

const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
const hmacSha256 = (value, secret) => crypto.createHmac("sha256", secret).update(value).digest("hex");

const validateAntiCheat = ({ score, unitsEarned, durationSec, waveReached, abilityUsage = {} }) => {
  const effectiveDuration = Math.max(30, durationSec || 0);
  const pointsPerSecond = score / effectiveDuration;
  const unitsPerSecond = unitsEarned / effectiveDuration;
  const abilityTotal = (abilityUsage.dash || 0) + (abilityUsage.emp || 0) + (abilityUsage.timeWarp || 0);

  if (pointsPerSecond > 3500) {
    throw new AppError("Run rejected by anti-cheat: impossible score velocity.", 400);
  }
  if (unitsPerSecond > 350) {
    throw new AppError("Run rejected by anti-cheat: impossible unit gain.", 400);
  }

  const plausibleScoreCap = waveReached * 12000 + 220000;
  if (score > plausibleScoreCap) {
    throw new AppError("Run rejected by anti-cheat: score exceeds wave progression cap.", 400);
  }

  if (abilityTotal > Math.max(40, Math.floor(effectiveDuration / 1.8))) {
    throw new AppError("Run rejected by anti-cheat: impossible ability usage frequency.", 400);
  }
};

const evaluateAchievements = (user, score, runOutcome) => {
  const existing = new Set(user.achievements || []);
  const maybeAdd = (id) => {
    if (!existing.has(id)) existing.add(id);
  };

  if ((user.stats?.totalObjectivesCompleted || 0) >= 25) maybeAdd("ranger-25-objectives");
  if ((user.stats?.totalContractsClaimed || 0) >= 10) maybeAdd("command-trusted-10-contracts");
  if ((user.stats?.maxWaveReached || 0) >= 50) maybeAdd("rift-warden-wave-50");
  if ((user.stats?.bossKills || 0) >= 8) maybeAdd("boss-breaker-8");
  if (score >= 150000) maybeAdd("ace-score-150k");
  if (runOutcome === "victory") maybeAdd("orion-savior");

  user.achievements = Array.from(existing);
};

const updateContractsFromRun = (user, waveReached, score) => {
  if (!user.contracts) return;

  if (user.contracts.daily?.id) {
    user.contracts.daily.progress = Math.min(
      user.contracts.daily.target,
      (user.contracts.daily.progress || 0) + Math.max(1, Math.floor(score / 4000))
    );
  }

  if (user.contracts.weekly?.id) {
    user.contracts.weekly.progress = Math.min(
      user.contracts.weekly.target,
      (user.contracts.weekly.progress || 0) + waveReached
    );
  }
};

const buildSeasonArchive = async (season) => {
  const [topRuns, totals, completion, waveDropRaw] = await Promise.all([
    Score.find({ season })
      .sort({ score: -1, date: 1 })
      .limit(25)
      .select("username score waveReached unitsEarned durationSec date runOutcome")
      .lean(),
    Score.aggregate([
      { $match: { season } },
      {
        $group: {
          _id: null,
          totalRuns: { $sum: 1 },
          avgWave: { $avg: "$waveReached" }
        }
      }
    ]),
    Score.aggregate([
      { $match: { season } },
      {
        $group: {
          _id: null,
          victories: { $sum: { $cond: [{ $eq: ["$runOutcome", "victory"] }, 1, 0] } },
          total: { $sum: 1 }
        }
      }
    ]),
    Score.aggregate([
      { $match: { season } },
      { $group: { _id: "$waveReached", count: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ])
  ]);

  const totalRuns = totals?.[0]?.totalRuns || 0;
  const avgWave = totals?.[0]?.avgWave || 0;
  const completionRate = completion?.[0]?.total
    ? (completion[0].victories / completion[0].total) * 100
    : 0;

  return {
    season,
    generatedAt: new Date(),
    summary: {
      totalRuns,
      avgWave: toFixed2(avgWave),
      completionRate: toFixed2(completionRate)
    },
    topRuns: topRuns.map((run, index) => ({ ...run, rank: index + 1 })),
    waveDistribution: waveDropRaw
  };
};

router.post(
  "/mission-ticket",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const payload = {
      id: req.user.id,
      nonce: crypto.randomBytes(16).toString("hex"),
      season: getCurrentSeason()
    };
    const ticket = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "20m" });
    return res.status(200).json({ missionTicket: ticket, nonce: payload.nonce, season: payload.season });
  })
);

router.post(
  "/",
  authMiddleware,
  validateScorePayload,
  asyncHandler(async (req, res) => {
    const {
      score,
      unitsEarned = 0,
      waveReached = 1,
      durationSec = 0,
      objectiveStats = {},
      missionTicket = "",
      replayChecksum = "",
      runOutcome = "unknown",
      abilityUsage = { dash: 0, emp: 0, timeWarp: 0 }
    } = req.body;

    validateAntiCheat({ score, unitsEarned, durationSec, waveReached, abilityUsage });

    let season = getCurrentSeason();
    let replaySignature = "unverified";
    let expectedChecksum = "";
    if (missionTicket && replayChecksum) {
      let ticketPayload;
      try {
        ticketPayload = jwt.verify(String(missionTicket), process.env.JWT_SECRET);
      } catch {
        throw new AppError("Run rejected: invalid mission ticket.", 400);
      }

      if (String(ticketPayload.id) !== String(req.user.id)) {
        throw new AppError("Run rejected: mission ticket user mismatch.", 400);
      }

      season = String(ticketPayload.season || getCurrentSeason());
      const checksumInput = [
        req.user.id,
        score,
        unitsEarned,
        waveReached,
        durationSec,
        runOutcome,
        JSON.stringify(abilityUsage),
        JSON.stringify(objectiveStats),
        missionTicket
      ].join("|");

      expectedChecksum = sha256(checksumInput);
      if (expectedChecksum !== String(replayChecksum)) {
        throw new AppError("Run rejected: replay checksum mismatch.", 400);
      }

      const replaySecret = process.env.REPLAY_SECRET || process.env.JWT_SECRET;
      replaySignature = hmacSha256(`${expectedChecksum}|${ticketPayload.nonce}`, replaySecret);
    }

    const newScore = await Score.create({
      userId: req.user.id,
      username: req.user.username,
      score,
      unitsEarned,
      waveReached,
      durationSec,
      objectiveStats,
      replayChecksum: expectedChecksum,
      replaySignature,
      runOutcome: ["victory", "defeat", "unknown"].includes(runOutcome) ? runOutcome : "unknown",
      abilityUsage: {
        dash: Math.max(0, Math.floor(abilityUsage?.dash || 0)),
        emp: Math.max(0, Math.floor(abilityUsage?.emp || 0)),
        timeWarp: Math.max(0, Math.floor(abilityUsage?.timeWarp || 0))
      },
      season
    });

    const user = await User.findById(req.user.id);
    if (user) {
      user.units = (user.units || 0) + Math.floor(unitsEarned);
      updateContractsFromRun(user, waveReached, score);
      user.stats.totalRuns = (user.stats.totalRuns || 0) + 1;
      user.stats.maxWaveReached = Math.max(user.stats.maxWaveReached || 1, waveReached);
      user.stats.totalObjectivesCompleted =
        (user.stats.totalObjectivesCompleted || 0) +
        Math.max(0, Math.floor(objectiveStats?.completedObjectives || 0));
      user.stats.bossKills = (user.stats.bossKills || 0) + (waveReached >= 6 ? Math.floor(waveReached / 6) : 0);
      user.stats.abilityUsage.dash = (user.stats.abilityUsage.dash || 0) + Math.floor(abilityUsage?.dash || 0);
      user.stats.abilityUsage.emp = (user.stats.abilityUsage.emp || 0) + Math.floor(abilityUsage?.emp || 0);
      user.stats.abilityUsage.timeWarp =
        (user.stats.abilityUsage.timeWarp || 0) + Math.floor(abilityUsage?.timeWarp || 0);
      evaluateAchievements(user, score, runOutcome);
      await user.save();
    }

    leaderboardCache.clear();

    return res.status(201).json({
      message: "Score saved successfully.",
      season,
      score: newScore,
      replaySignature
    });
  })
);

router.get(
  "/leaderboard",
  asyncHandler(async (req, res) => {
    const page = parsePositiveInt(req.query.page, 1);
    const limit = Math.min(50, parsePositiveInt(req.query.limit, 10));
    const season = String(req.query.season || getCurrentSeason());
    const skip = (page - 1) * limit;

    const cacheKey = `${season}:${page}:${limit}`;
    const cached = leaderboardCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return res.status(200).json(cached.payload);
    }

    let [leaderboard, total] = await Promise.all([
      Score.find({ season })
        .sort({ score: -1, date: 1 })
        .skip(skip)
        .limit(limit)
        .select("username score waveReached unitsEarned durationSec date season runOutcome replaySignature -_id")
        .lean(),
      Score.countDocuments({ season })
    ]);

    if (!total) {
      const archive = await SeasonArchive.findOne({ season }).lean();
      if (archive?.topRuns?.length) {
        leaderboard = archive.topRuns.slice(skip, skip + limit);
        total = archive.topRuns.length;
      }
    }

    const payload = {
      season,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      leaderboard
    };

    leaderboardCache.set(cacheKey, { timestamp: Date.now(), payload });
    return res.status(200).json(payload);
  })
);

router.get(
  "/seasons",
  asyncHandler(async (_req, res) => {
    const liveSeasons = await Score.distinct("season");
    const archivedSeasons = await SeasonArchive.distinct("season");
    const all = new Set(
      [...liveSeasons, ...archivedSeasons, getCurrentSeason()].filter(
        (season) => typeof season === "string" && season.trim()
      )
    );
    const seasons = Array.from(all).sort().reverse();
    return res.status(200).json({ seasons, currentSeason: getCurrentSeason() });
  })
);

router.get(
  "/my-rank",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const season = String(req.query.season || getCurrentSeason());

    const topRun = await Score.findOne({ userId: req.user.id, season })
      .sort({ score: -1, date: 1 })
      .select("score waveReached unitsEarned durationSec date season runOutcome replaySignature")
      .lean();

    if (!topRun) {
      return res.status(200).json({ season, rank: null, run: null });
    }

    const rank =
      (await Score.countDocuments({
        season,
        $or: [
          { score: { $gt: topRun.score } },
          { score: topRun.score, date: { $lt: topRun.date } }
        ]
      })) + 1;

    return res.status(200).json({ season, rank, run: topRun });
  })
);

router.get(
  "/best-run",
  authMiddleware,
  asyncHandler(async (req, res) => {
    const season = String(req.query.season || getCurrentSeason());
    const bestRun = await Score.findOne({ userId: req.user.id, season })
      .sort({ score: -1, date: 1 })
      .select("score waveReached unitsEarned durationSec date season runOutcome replaySignature")
      .lean();
    return res.status(200).json({ season, bestRun: bestRun || null });
  })
);

router.get(
  "/telemetry",
  asyncHandler(async (req, res) => {
    const season = String(req.query.season || getCurrentSeason());

    const [summaryRaw, waveDropRaw, abilityRaw] = await Promise.all([
      Score.aggregate([
        { $match: { season } },
        {
          $group: {
            _id: null,
            totalRuns: { $sum: 1 },
            avgWave: { $avg: "$waveReached" },
            victories: { $sum: { $cond: [{ $eq: ["$runOutcome", "victory"] }, 1, 0] } }
          }
        }
      ]),
      Score.aggregate([
        { $match: { season } },
        { $group: { _id: "$waveReached", count: { $sum: 1 } } },
        { $sort: { _id: 1 } }
      ]),
      Score.aggregate([
        { $match: { season } },
        {
          $group: {
            _id: null,
            dash: { $avg: "$abilityUsage.dash" },
            emp: { $avg: "$abilityUsage.emp" },
            timeWarp: { $avg: "$abilityUsage.timeWarp" }
          }
        }
      ])
    ]);

    const summary = summaryRaw?.[0] || { totalRuns: 0, avgWave: 0, victories: 0 };
    const completionRate = summary.totalRuns ? (summary.victories / summary.totalRuns) * 100 : 0;

    return res.status(200).json({
      season,
      completionRate: toFixed2(completionRate),
      avgWave: toFixed2(summary.avgWave || 0),
      totalRuns: summary.totalRuns || 0,
      waveDropoff: waveDropRaw,
      avgAbilityUsage: {
        dash: toFixed2(abilityRaw?.[0]?.dash || 0),
        emp: toFixed2(abilityRaw?.[0]?.emp || 0),
        timeWarp: toFixed2(abilityRaw?.[0]?.timeWarp || 0)
      }
    });
  })
);

router.post(
  "/archive/run",
  asyncHandler(async (req, res) => {
    const adminKey = req.headers["x-admin-key"];
    if (!process.env.ADMIN_KEY || adminKey !== process.env.ADMIN_KEY) {
      throw new AppError("Unauthorized archive request.", 403);
    }

    const season = String(req.body.season || getCurrentSeason());
    const archivePayload = await buildSeasonArchive(season);
    const archive = await SeasonArchive.findOneAndUpdate(
      { season },
      archivePayload,
      { upsert: true, new: true }
    ).lean();

    return res.status(200).json({ message: `Season ${season} archived.`, archive });
  })
);

module.exports = router;
