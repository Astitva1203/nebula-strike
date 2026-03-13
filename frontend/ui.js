export class UIManager {
  constructor() {
    this.scoreEl = document.getElementById("score");
    this.healthBarEl = document.getElementById("health-bar");
    this.healthValueEl = document.getElementById("health-value");
    this.waveEl = document.getElementById("wave");
    this.comboEl = document.getElementById("combo");
    this.unitsEl = document.getElementById("units");
    this.powerupEl = document.getElementById("powerup");
    this.pauseBtn = document.getElementById("pause-btn");
    this.graphicsBtn = document.getElementById("graphics-btn");
    this.dashCdEl = document.getElementById("dash-cd");
    this.empCdEl = document.getElementById("emp-cd");
    this.timeWarpCdEl = document.getElementById("timewarp-cd");
    this.gameOverEl = document.getElementById("game-over");
    this.finalScoreEl = document.getElementById("final-score");
    this.gameOverWaveEl = document.getElementById("game-over-wave");
    this.gameOverNoteEl = document.getElementById("game-over-note");
    this.restartBtn = document.getElementById("restart-btn");
    this.leaderboardEl = document.getElementById("leaderboard-list");
  }

  updateAbilities({ dashCd = 0, empCd = 0, timeWarpCd = 0 }) {
    if (this.dashCdEl) this.dashCdEl.textContent = dashCd > 0 ? `${dashCd.toFixed(1)}s` : "Ready";
    if (this.empCdEl) this.empCdEl.textContent = empCd > 0 ? `${empCd.toFixed(1)}s` : "Ready";
    if (this.timeWarpCdEl) {
      this.timeWarpCdEl.textContent = timeWarpCd > 0 ? `${timeWarpCd.toFixed(1)}s` : "Ready";
    }
  }

  updateStats({ score, health, wave, combo = 1, units = 0, powerupText = "None" }) {
    this.scoreEl.textContent = String(score);
    this.waveEl.textContent = `WAVE ${wave}`;
    this.comboEl.textContent = `x${combo.toFixed(1).replace(".0", "")}`;
    this.unitsEl.textContent = String(Math.floor(units));
    this.powerupEl.textContent = powerupText;
    this.healthValueEl.textContent = String(Math.max(0, Math.floor(health)));
    this.healthBarEl.style.width = `${Math.max(0, health)}%`;

    if (health < 30) {
      this.healthBarEl.style.background = "linear-gradient(90deg, #f43f5e, #fb7185)";
    } else if (health < 60) {
      this.healthBarEl.style.background = "linear-gradient(90deg, #f59e0b, #fcd34d)";
    } else {
      this.healthBarEl.style.background = "linear-gradient(90deg, #22c55e, #86efac)";
    }
  }

  setPauseState(isPaused) {
    this.pauseBtn.textContent = isPaused ? "Resume" : "Pause";
  }

  showGameOver(score, wave, saved = true, isVictory = false) {
    const titleEl = document.getElementById("game-over-title");
    if (titleEl) titleEl.textContent = isVictory ? "Campaign Complete" : "Mission Failed";
    this.finalScoreEl.textContent = String(score);
    this.gameOverWaveEl.textContent = isVictory ? `Cleared all ${wave} waves` : `Reached Wave ${wave}`;
    this.gameOverNoteEl.textContent = isVictory
      ? saved
        ? "Victory recorded. You are now a legend of the Orion Rift."
        : "Victory complete, but score sync failed."
      : saved
        ? "Score synced to leaderboard."
        : "Score could not be synced. Check connection and retry.";
    this.gameOverEl.classList.add("show");
  }

  renderLeaderboard(rows) {
    this.leaderboardEl.innerHTML = "";
    if (!rows.length) {
      this.leaderboardEl.innerHTML = "<li>No scores yet.</li>";
      return;
    }

    rows.forEach((item, index) => {
      const li = document.createElement("li");
      li.textContent = `#${index + 1} ${item.username} - ${item.score}`;
      this.leaderboardEl.appendChild(li);
    });
  }
}
