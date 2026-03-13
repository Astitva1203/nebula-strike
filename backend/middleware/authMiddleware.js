const jwt = require("jsonwebtoken");
const User = require("../models/User");

const authMiddleware = async (req, res, next) => {
  const authHeader = req.headers.authorization || "";
  const token = authHeader.startsWith("Bearer ")
    ? authHeader.split(" ")[1]
    : null;

  if (!token) {
    return res.status(401).json({ message: "Access denied. No token provided." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.id).select("_id username email refreshTokenVersion");
    if (!user) {
      return res.status(401).json({ message: "User not found." });
    }
    if ((decoded.tokenVersion || 0) !== (user.refreshTokenVersion || 0)) {
      return res.status(401).json({ message: "Session expired. Please login again." });
    }
    req.user = decoded;
    req.user.username = user.username;
    req.user.email = user.email;
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token." });
  }
};

module.exports = authMiddleware;
