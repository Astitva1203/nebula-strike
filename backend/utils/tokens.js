const jwt = require("jsonwebtoken");

const ACCESS_TOKEN_TTL = "30m";
const REFRESH_TOKEN_TTL = "14d";

const makeTokenPayload = (user) => ({
  id: user._id,
  username: user.username,
  email: user.email,
  tokenVersion: user.refreshTokenVersion || 0
});

const signAccessToken = (user) =>
  jwt.sign(makeTokenPayload(user), process.env.JWT_SECRET, { expiresIn: ACCESS_TOKEN_TTL });

const signRefreshToken = (user) =>
  jwt.sign(makeTokenPayload(user), process.env.JWT_SECRET, { expiresIn: REFRESH_TOKEN_TTL });

const issueAuthTokens = (user) => ({
  accessToken: signAccessToken(user),
  refreshToken: signRefreshToken(user)
});

module.exports = {
  issueAuthTokens
};
