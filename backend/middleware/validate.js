const AppError = require("../utils/appError");

const usernameRegex = /^[a-zA-Z0-9_]{3,20}$/;
const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

const requireFields = (obj, fields) => {
  for (const field of fields) {
    if (obj[field] === undefined || obj[field] === null || obj[field] === "") {
      throw new AppError(`${field} is required.`, 400);
    }
  }
};

const validateAuthPayload = (req, _res, next) => {
  try {
    requireFields(req.body, ["email", "password"]);
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!isValidEmail(email)) throw new AppError("Please provide a valid email address.", 400);
    if (password.length < 6 || password.length > 64) {
      throw new AppError("Password must be between 6 and 64 characters.", 400);
    }
    req.body.email = email;
    req.body.password = password;
    return next();
  } catch (error) {
    return next(error);
  }
};

const validateSignupPayload = (req, _res, next) => {
  try {
    requireFields(req.body, ["username", "email", "password"]);
    const username = String(req.body.username || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (!usernameRegex.test(username)) {
      throw new AppError(
        "Username must be 3-20 characters and use only letters, numbers, or underscore.",
        400
      );
    }
    if (!isValidEmail(email)) throw new AppError("Please provide a valid email address.", 400);
    if (password.length < 6 || password.length > 64) {
      throw new AppError("Password must be between 6 and 64 characters.", 400);
    }
    req.body.username = username;
    req.body.email = email;
    req.body.password = password;
    return next();
  } catch (error) {
    return next(error);
  }
};

const validateScorePayload = (req, _res, next) => {
  try {
    const {
      score,
      unitsEarned = 0,
      waveReached = 1,
      durationSec = 0,
      objectiveStats = {},
      abilityUsage = {},
      runOutcome = "unknown"
    } = req.body;
    if (typeof score !== "number" || score < 0 || score > 10000000) {
      throw new AppError("Valid score is required.", 400);
    }
    if (typeof unitsEarned !== "number" || unitsEarned < 0 || unitsEarned > 500000) {
      throw new AppError("Invalid units earned value.", 400);
    }
    if (typeof waveReached !== "number" || waveReached < 1 || waveReached > 1000) {
      throw new AppError("Invalid wave reached value.", 400);
    }
    if (typeof durationSec !== "number" || durationSec < 0 || durationSec > 86400) {
      throw new AppError("Invalid mission duration value.", 400);
    }
    if (typeof objectiveStats !== "object" || Array.isArray(objectiveStats)) {
      throw new AppError("Invalid objective stats payload.", 400);
    }
    if (typeof abilityUsage !== "object" || Array.isArray(abilityUsage)) {
      throw new AppError("Invalid ability usage payload.", 400);
    }
    if (!["victory", "defeat", "unknown"].includes(String(runOutcome))) {
      throw new AppError("Invalid run outcome value.", 400);
    }
    req.body.unitsEarned = Math.floor(unitsEarned);
    req.body.waveReached = Math.floor(waveReached);
    req.body.durationSec = Math.floor(durationSec);
    req.body.objectiveStats = objectiveStats;
    req.body.abilityUsage = {
      dash: Math.max(0, Math.floor(abilityUsage?.dash || 0)),
      emp: Math.max(0, Math.floor(abilityUsage?.emp || 0)),
      timeWarp: Math.max(0, Math.floor(abilityUsage?.timeWarp || 0))
    };
    req.body.runOutcome = String(runOutcome);
    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  validateAuthPayload,
  validateSignupPayload,
  validateScorePayload,
  usernameRegex,
  isValidEmail
};
