const isNativeRuntime =
  window.location.protocol === "capacitor:" ||
  window.location.protocol === "ionic:" ||
  window.location.protocol === "app:";

const API_BASE_URL =
  window.API_BASE_URL ||
  localStorage.getItem("api_base_url") ||
  (isNativeRuntime
    ? "https://YOUR_BACKEND_DOMAIN/api"
    : window.location.protocol === "file:"
      ? "http://localhost:5000/api"
      : `${window.location.origin}/api`);

const ACCESS_KEY = "token";
const REFRESH_KEY = "refresh_token";

const handleResponse = async (response) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || "Request failed.");
  }
  return data;
};

const saveAuth = (payload) => {
  const access = payload.accessToken || payload.token;
  if (access) localStorage.setItem(ACCESS_KEY, access);
  if (payload.refreshToken) localStorage.setItem(REFRESH_KEY, payload.refreshToken);
  if (payload.user) localStorage.setItem("user", JSON.stringify(payload.user));
  if (Array.isArray(payload.shipCatalog)) {
    localStorage.setItem("ship_catalog", JSON.stringify(payload.shipCatalog));
  }
  if (Array.isArray(payload.trailSkins)) {
    localStorage.setItem("trail_skins", JSON.stringify(payload.trailSkins));
  }
};

export const getToken = () => localStorage.getItem(ACCESS_KEY);
export const getRefreshToken = () => localStorage.getItem(REFRESH_KEY);

export const getUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
};

export const logout = async () => {
  const token = getToken();
  if (token) {
    try {
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` }
      });
    } catch {
      // Ignore logout network failures.
    }
  }
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem("user");
};

const refreshSession = async () => {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error("Session expired. Please sign in again.");

  const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshToken })
  });

  const data = await handleResponse(response);
  saveAuth(data);
  return data;
};

const request = async (path, options = {}, retry = true) => {
  const headers = { ...(options.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  if (response.status !== 401 || !retry) {
    return handleResponse(response);
  }

  try {
    await refreshSession();
  } catch {
    await logout();
    throw new Error("Session expired. Please sign in again.");
  }

  return request(path, options, false);
};

export const signup = async ({ username, email, password }) => {
  const data = await request("/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email, password })
  });
  saveAuth(data);
  return data;
};

export const login = async ({ email, password }) => {
  const data = await request("/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  });
  saveAuth(data);
  return data;
};

export const saveScore = async (score) =>
  request("/score", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ score })
  });

export const saveScoreWithUnits = async (
  score,
  unitsEarned,
  waveReached = 1,
  durationSec = 0,
  objectiveStats = {},
  replay = {}
) =>
  request("/score", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      score,
      unitsEarned,
      waveReached,
      durationSec,
      objectiveStats,
      missionTicket: replay.missionTicket || "",
      replayChecksum: replay.replayChecksum || "",
      runOutcome: replay.runOutcome || "unknown",
      abilityUsage: replay.abilityUsage || { dash: 0, emp: 0, timeWarp: 0 }
    })
  });

export const getMissionTicket = async () => request("/score/mission-ticket", { method: "POST" });

export const fetchLeaderboard = async ({ page = 1, limit = 10, season } = {}) => {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (season) query.set("season", season);
  const data = await request(`/score/leaderboard?${query.toString()}`, { method: "GET" });
  return data.leaderboard || [];
};

export const fetchLeaderboardPage = async ({ page = 1, limit = 10, season } = {}) => {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (season) query.set("season", season);
  return request(`/score/leaderboard?${query.toString()}`, { method: "GET" });
};

export const fetchMyRank = async (season) => {
  const query = new URLSearchParams();
  if (season) query.set("season", season);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/score/my-rank${suffix}`, { method: "GET" });
};

export const fetchBestRun = async (season) => {
  const query = new URLSearchParams();
  if (season) query.set("season", season);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/score/best-run${suffix}`, { method: "GET" });
};

export const fetchSeasons = async () => request("/score/seasons", { method: "GET" });

export const fetchTelemetry = async (season) => {
  const query = new URLSearchParams();
  if (season) query.set("season", season);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return request(`/score/telemetry${suffix}`, { method: "GET" });
};

export const deleteAccount = async (password) =>
  request("/auth/delete-account", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ password })
  });

export const getCurrentUser = async () => {
  if (!getToken()) return null;
  try {
    const data = await request("/auth/me", { method: "GET" });
    if (!data?.user) return null;
    saveAuth(data);
    return data.user;
  } catch {
    await logout();
    return null;
  }
};

export const updateProfile = async ({ username, email }) => {
  const data = await request("/auth/profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username, email })
  });
  if (data?.user) localStorage.setItem("user", JSON.stringify(data.user));
  return data;
};

export const changePassword = async ({ currentPassword, newPassword }) =>
  request("/auth/password", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ currentPassword, newPassword })
  });

export const unlockShip = async (shipId) => {
  const data = await request("/auth/ships/unlock", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shipId })
  });
  if (data?.user) localStorage.setItem("user", JSON.stringify(data.user));
  return data;
};

export const selectShip = async (shipId) => {
  const data = await request("/auth/ships/select", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ shipId })
  });
  if (data?.user) localStorage.setItem("user", JSON.stringify(data.user));
  return data;
};

export const fetchContracts = async () => request("/auth/contracts", { method: "GET" });

export const claimContract = async (type = "daily") =>
  request("/auth/contracts/claim", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type })
  });

export const fetchProgression = async () => request("/auth/progression", { method: "GET" });

export const fetchAchievements = async () => request("/auth/achievements", { method: "GET" });
export const fetchLoadouts = async () => request("/auth/loadouts", { method: "GET" });
export const saveLoadouts = async (loadouts, activeLoadoutIndex = 0) =>
  request("/auth/loadouts", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ loadouts, activeLoadoutIndex })
  });
export const updatePreferences = async (preferences) =>
  request("/auth/preferences", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preferences })
  });
export const fetchClanLeaderboard = async () => request("/auth/clan/leaderboard", { method: "GET" });

export const applyUpgrade = async (category) =>
  request("/auth/upgrades/apply", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ category })
  });

export const setTrail = async (trail) =>
  request("/auth/cosmetics/trail", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trail })
  });

export const getShipCatalog = () => {
  try {
    return (
      JSON.parse(localStorage.getItem("ship_catalog") || "null") || [
        { id: "starter", name: "Nova Spear", cost: 0 },
        { id: "falcon", name: "Astra Falcon", cost: 10000 },
        { id: "wraith", name: "Void Wraith", cost: 15000 },
        { id: "sentinel", name: "Rift Sentinel", cost: 24000 },
        { id: "eclipse", name: "Eclipse Vanguard", cost: 36000 }
      ]
    );
  } catch {
    return [
      { id: "starter", name: "Nova Spear", cost: 0 },
      { id: "falcon", name: "Astra Falcon", cost: 10000 },
      { id: "wraith", name: "Void Wraith", cost: 15000 },
      { id: "sentinel", name: "Rift Sentinel", cost: 24000 },
      { id: "eclipse", name: "Eclipse Vanguard", cost: 36000 }
    ];
  }
};

export const getTrailSkins = () => {
  try {
    return (
      JSON.parse(localStorage.getItem("trail_skins") || "null") ||
      ["ion-blue", "solar-gold", "rift-rose", "void-violet"]
    );
  } catch {
    return ["ion-blue", "solar-gold", "rift-rose", "void-violet"];
  }
};
