const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
const path = require("path");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");
const connectDB = require("../config/db");
const Score = require("./models/Score");
const SeasonArchive = require("./models/SeasonArchive");
const authRoutes = require("./routes/auth");
const scoreRoutes = require("./routes/score");
const { notFound, errorHandler } = require("./middleware/errorHandler");
const logger = require("./utils/logger");
const { getCurrentSeason } = require("./utils/season");

dotenv.config({ path: path.join(__dirname, "..", ".env") });

const app = express();
const PORT = process.env.PORT || 5000;
let trackedSeason = getCurrentSeason();

connectDB();

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 220,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: "Too many requests. Please try again later." }
});

app.use((req, res, next) => {
  req.requestId = crypto.randomUUID();
  res.setHeader("X-Request-Id", req.requestId);
  next();
});

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: false
  })
);
app.use(limiter);
app.use(
  cors({
    origin: process.env.CORS_ORIGIN === "*" ? true : process.env.CORS_ORIGIN
  })
);
app.use(express.json({ limit: "64kb" }));

app.use((req, _res, next) => {
  logger.info("Incoming request", {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl
  });
  next();
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({ status: "ok", game: "Nebula Strike", season: getCurrentSeason() });
});

app.get("/api/meta/season", (_req, res) => {
  res.status(200).json({ season: getCurrentSeason() });
});

app.use("/api/auth", authRoutes);
app.use("/api/score", scoreRoutes);

const frontendPath = path.join(__dirname, "..", "frontend");

app.get("/", (_req, res) => {
  res.sendFile(path.join(frontendPath, "welcome.html"));
});

app.get("/login", (_req, res) => {
  res.redirect("/");
});

app.get("/signup", (_req, res) => {
  res.redirect("/");
});

app.get("/game", (_req, res) => {
  res.sendFile(path.join(frontendPath, "index.html"));
});

app.use(express.static(frontendPath, { index: false }));

app.use(notFound);
app.use(errorHandler);

const autoArchiveSeasonIfNeeded = async () => {
  const liveSeason = getCurrentSeason();
  if (liveSeason === trackedSeason) return;

  const previous = trackedSeason;
  trackedSeason = liveSeason;

  const [topRuns, totals, completion] = await Promise.all([
    Score.find({ season: previous })
      .sort({ score: -1, date: 1 })
      .limit(25)
      .select("username score waveReached unitsEarned durationSec date runOutcome")
      .lean(),
    Score.aggregate([
      { $match: { season: previous } },
      { $group: { _id: null, totalRuns: { $sum: 1 }, avgWave: { $avg: "$waveReached" } } }
    ]),
    Score.aggregate([
      { $match: { season: previous } },
      {
        $group: {
          _id: null,
          victories: { $sum: { $cond: [{ $eq: ["$runOutcome", "victory"] }, 1, 0] } },
          total: { $sum: 1 }
        }
      }
    ])
  ]);

  const totalRuns = totals?.[0]?.totalRuns || 0;
  const avgWave = totals?.[0]?.avgWave || 0;
  const completionRate = completion?.[0]?.total
    ? (completion[0].victories / completion[0].total) * 100
    : 0;

  await SeasonArchive.findOneAndUpdate(
    { season: previous },
    {
      season: previous,
      generatedAt: new Date(),
      summary: {
        totalRuns,
        avgWave: Math.round(avgWave * 100) / 100,
        completionRate: Math.round(completionRate * 100) / 100
      },
      topRuns: topRuns.map((run, index) => ({ ...run, rank: index + 1 }))
    },
    { upsert: true }
  );

  logger.info("Season archive automation executed", { previous, liveSeason });
};

setInterval(() => {
  autoArchiveSeasonIfNeeded().catch((error) =>
    logger.error("Season archive automation failed", { message: error.message })
  );
}, 6 * 60 * 60 * 1000);

app.listen(PORT, () => {
  logger.info(`Nebula Strike server running on http://localhost:${PORT}`);
});
