const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const chapterEl = document.getElementById("chapter");
const levelEl = document.getElementById("level");
const coinsEl = document.getElementById("coins");
const goalCountEl = document.getElementById("goalCount");
const caughtCountEl = document.getElementById("caughtCount");
const timeLeftEl = document.getElementById("timeLeft");
const livesDisplayEl = document.getElementById("livesDisplay");

const skipBtn = document.getElementById("skipBtn");
const restartBtn = document.getElementById("restartBtn");
const quitBtn = document.getElementById("quitBtn");

const overlay = document.getElementById("messageOverlay");
const messageTitle = document.getElementById("messageTitle");
const messageText = document.getElementById("messageText");
const continueBtn = document.getElementById("continueBtn");

// Screens
const screens = {
  home: document.getElementById("homeScreen"),
  name: document.getElementById("nameScreen"),
  leaderboard: document.getElementById("leaderboardScreen"),
  gameOver: document.getElementById("gameOverScreen"),
  game: document.getElementById("gameScreen")
};

const playBtn = document.getElementById("playBtn");
const leaderboardBtn = document.getElementById("leaderboardBtn");

const nameInput = document.getElementById("nameInput");
const nameError = document.getElementById("nameError");
const nameBackBtn = document.getElementById("nameBackBtn");
const nameStartBtn = document.getElementById("nameStartBtn");

const leaderboardList = document.getElementById("leaderboardList");
const leaderboardEmpty = document.getElementById("leaderboardEmpty");
const leaderboardMoreBtn = document.getElementById("leaderboardMoreBtn");
const leaderboardBackBtn = document.getElementById("leaderboardBackBtn");
const clearLeaderboardBtn = document.getElementById("clearLeaderboardBtn");

const gameOverText = document.getElementById("gameOverText");
const finalLevelEl = document.getElementById("finalLevel");
const finalCoinsEl = document.getElementById("finalCoins");
const newRecordBadge = document.getElementById("newRecordBadge");
const gameOverHomeBtn = document.getElementById("gameOverHomeBtn");
const gameOverRetryBtn = document.getElementById("gameOverRetryBtn");

const installBtn = document.getElementById("installBtn");
const installModal = document.getElementById("installModal");
const installInstructions = document.getElementById("installInstructions");
const installCloseBtn = document.getElementById("installCloseBtn");

// ---------- persistence ----------

const STORAGE_NAME_KEY = "fishCave_playerName";
const STORAGE_LEADERBOARD_KEY = "fishCave_leaderboard";
const MAX_LEADERBOARD_ENTRIES = 20;
const START_LIVES = 3;
const TOTAL_GAME_TIME = 30;
const BONUS_FISH_TIME = 10;
const HOOK_MARGIN_X_FRAC = 0.04;
const HOOK_MARGIN_TOP_FRAC = 0.167;
const HOOK_MARGIN_BOTTOM_FRAC = 0.067;

function getSavedName() {
  try {
    return localStorage.getItem(STORAGE_NAME_KEY) || "";
  } catch (e) {
    return "";
  }
}

function saveName(name) {
  try {
    localStorage.setItem(STORAGE_NAME_KEY, name);
  } catch (e) {
    /* storage unavailable; continue without persistence */
  }
}

function getLeaderboard() {
  try {
    const raw = localStorage.getItem(STORAGE_LEADERBOARD_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function saveLeaderboard(board) {
  try {
    localStorage.setItem(STORAGE_LEADERBOARD_KEY, JSON.stringify(board));
  } catch (e) {
    /* storage unavailable; continue without persistence */
  }
}

function recordScore(name, level, coins) {
  const board = getLeaderboard();
  const previousBest = board.reduce((max, entry) => Math.max(max, entry.coins || 0), 0);

  board.push({ name, level, coins, date: Date.now() });
  board.sort((a, b) => (b.coins - a.coins) || (b.level - a.level));
  const trimmed = board.slice(0, MAX_LEADERBOARD_ENTRIES);

  saveLeaderboard(trimmed);
  return coins > previousBest;
}

const LEADERBOARD_COLLAPSED_COUNT = 5;
let leaderboardExpanded = false;

function renderLeaderboard() {
  const board = getLeaderboard();
  leaderboardList.innerHTML = "";

  if (board.length === 0) {
    leaderboardEmpty.classList.remove("hidden");
    leaderboardMoreBtn.classList.add("hidden");
    return;
  }

  leaderboardEmpty.classList.add("hidden");

  const visibleCount = leaderboardExpanded
    ? board.length
    : Math.min(LEADERBOARD_COLLAPSED_COUNT, board.length);

  board.slice(0, visibleCount).forEach((entry, index) => {
    const li = document.createElement("li");
    if (index === 0) li.classList.add("rank-1");

    const nameSpan = document.createElement("span");
    nameSpan.className = "lb-name";
    nameSpan.textContent = entry.name || "Anonymous";

    const metaSpan = document.createElement("span");
    metaSpan.className = "lb-meta";
    const dateStr = entry.date ? new Date(entry.date).toLocaleDateString() : "";
    metaSpan.textContent = `Level ${entry.level} · ${dateStr}`;

    const scoreSpan = document.createElement("span");
    scoreSpan.className = "lb-score";
    scoreSpan.textContent = `${entry.coins} coins`;

    li.appendChild(nameSpan);
    li.appendChild(metaSpan);
    li.appendChild(scoreSpan);
    leaderboardList.appendChild(li);
  });

  if (board.length > LEADERBOARD_COLLAPSED_COUNT) {
    leaderboardMoreBtn.classList.remove("hidden");
    leaderboardMoreBtn.textContent = leaderboardExpanded ? "\u25B4 Show top 5" : "\u22EF";
  } else {
    leaderboardMoreBtn.classList.add("hidden");
  }
}

// ---------- screen management ----------

let currentScreen = "home";

const rotateHint = document.getElementById("rotateHint");
const rotateHintQuery = window.matchMedia("(orientation: portrait) and (max-width: 640px)");

function updateRotateHint() {
  const shouldShow = currentScreen === "game" && rotateHintQuery.matches;
  rotateHint.classList.toggle("show", shouldShow);
}

if (rotateHintQuery.addEventListener) {
  rotateHintQuery.addEventListener("change", updateRotateHint);
} else if (rotateHintQuery.addListener) {
  rotateHintQuery.addListener(updateRotateHint);
}
window.addEventListener("resize", updateRotateHint);

function showScreen(name) {
  currentScreen = name;
  Object.entries(screens).forEach(([key, el]) => {
    el.classList.toggle("hidden", key !== name);
  });
  updateRotateHint();
}

// ---------- game state ----------

const state = {
  level: 1,
  coins: 0,
  lives: START_LIVES,
  fishCaught: 0,
  goal: 2,
  fish: [],
  obstacles: [],
  running: false,
  timeLeft: TOTAL_GAME_TIME,
  obstacleClock: 0,
  playerName: "",
  mouse: { x: 500, y: 120 },
  hook: { x: 500, y: 120, radius: 14 }
};

const chapterThemes = [
  {
    name: "Blue Cave",
    bgTop: "#08111f",
    bgBottom: "#15395f",
    rock: "#2f4c67",
    glow: "#77d8ff"
  },
  {
    name: "Purple Crystal Cave",
    bgTop: "#140c2a",
    bgBottom: "#40226d",
    rock: "#5f4a8d",
    glow: "#d39cff"
  },
  {
    name: "Green Moss Cave",
    bgTop: "#0c1c10",
    bgBottom: "#224d2d",
    rock: "#456b4e",
    glow: "#98f5a7"
  }
];

function getChapter() {
  return Math.floor((state.level - 1) / 10) + 1;
}

function getTheme() {
  const chapterIndex = (getChapter() - 1) % chapterThemes.length;
  return chapterThemes[chapterIndex];
}

function showMessage(title, text, buttonText = "Continue") {
  messageTitle.textContent = title;
  messageText.textContent = text;
  continueBtn.textContent = buttonText;
  overlay.classList.remove("hidden");
  state.running = false;
}

function hideMessage() {
  overlay.classList.add("hidden");
  state.running = true;
}

function updateHUD() {
  chapterEl.textContent = getChapter();
  levelEl.textContent = state.level;
  coinsEl.textContent = state.coins;
  goalCountEl.textContent = state.goal;
  caughtCountEl.textContent = state.fishCaught;
  timeLeftEl.textContent = Math.ceil(state.timeLeft);
  livesDisplayEl.textContent = "\u2764\uFE0F".repeat(state.lives) + "\u2661".repeat(START_LIVES - state.lives);
  skipBtn.disabled = state.coins < 100;
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function createFish() {
  const speedBoost = Math.min(2.5, state.level * 0.08);
  const size = rand(18, 28);
  const dir = Math.random() > 0.5 ? 1 : -1;
  const x = dir === 1 ? rand(canvas.width * 0.06, canvas.width * 0.3) : rand(canvas.width * 0.7, canvas.width * 0.94);
  const y = rand(canvas.height * 0.3, canvas.height * 0.9);

  return {
    kind: "normal",
    spriteRow: Math.floor(Math.random() * 4),
    animationPhase: rand(0, 4),
    x,
    y,
    size,
    dir,
    speed: rand(1.2, 2.2) + speedBoost,
    bob: rand(0, Math.PI * 2),
    color: `hsl(${Math.floor(rand(170, 220))}, 80%, ${Math.floor(rand(55, 70))}%)`
  };
}

function createBonusFish() {
  const speedBoost = Math.min(4.5, state.level * 0.18);
  const size = rand(12, 16);
  const dir = Math.random() > 0.5 ? 1 : -1;
  const x = dir === 1 ? rand(canvas.width * 0.06, canvas.width * 0.3) : rand(canvas.width * 0.7, canvas.width * 0.94);
  const y = rand(canvas.height * 0.3, canvas.height * 0.9);

  return {
    kind: "bonus",
    spriteRow: 4,
    animationPhase: rand(0, 4),
    x,
    y,
    size,
    dir,
    speed: rand(3.8, 4.6) + speedBoost,
    bob: rand(0, Math.PI * 2),
    color: "#ffd447"
  };
}

function createObstacle(type, x, y, size, options = {}) {
  return {
    type,
    x,
    y,
    size,
    baseX: x,
    baseY: y,
    moving: !!options.moving,
    axis: options.axis || "x",
    range: options.range || 90,
    speed: options.speed || 1.2,
    phase: rand(0, Math.PI * 2)
  };
}

function updateObstacles(elapsedSeconds) {
  for (const ob of state.obstacles) {
    if (!ob.moving) continue;
    const offset = Math.sin(elapsedSeconds * ob.speed + ob.phase) * ob.range;
    if (ob.axis === "x") {
      ob.x = ob.baseX + offset;
    } else {
      ob.y = ob.baseY + offset;
    }
  }
}

function buildLevel() {
  state.fishCaught = 0;
  state.goal = Math.min(3 + Math.floor((state.level - 1) / 2), 8);
  state.fish = [];
  state.obstacles = [];

  // Helpers to place obstacles as fractions of the canvas, so the layout
  // holds up correctly regardless of the canvas's actual pixel resolution.
  const fx = (frac) => canvas.width * frac;
  const fy = (frac) => canvas.height * frac;
  const sizeScale = canvas.height / 600;
  const sz = (v) => v * sizeScale;

  const fishCount = state.goal + 2;
  for (let i = 0; i < fishCount; i++) {
    state.fish.push(createFish());
  }

  // Bonus "+10 second" fish: fast and rare, only every other level from level 6 on.
  if (state.level >= 6 && state.level % 2 === 0) {
    state.fish.push(createBonusFish());
  }

  if (state.level >= 3) {
    state.obstacles.push(createObstacle("rock", fx(0.36), fy(0.6), sz(40)));
  }

  // Right-edge hazard introduced early so hugging the side wall isn't automatically safe.
  if (state.level >= 4) {
    state.obstacles.push(createObstacle("spike", fx(0.89), fy(0.417), sz(28)));
  }

  if (state.level >= 5) {
    state.obstacles.push(createObstacle("spike", fx(0.62), fy(0.7), sz(32)));
  }

  if (state.level >= 6) {
    state.obstacles.push(
      createObstacle("spike", fx(0.5), fy(0.567), sz(26), {
        moving: true,
        axis: "x",
        range: fx(0.26),
        speed: rand(1, 1.6)
      })
    );
  }

  if (state.level >= 7) {
    state.obstacles.push(createObstacle("spike", fx(0.5), fy(0.433), sz(28)));
    // Left-edge hazard to match the earlier right-edge one.
    state.obstacles.push(createObstacle("rock", fx(0.12), fy(0.8), sz(42)));
  }

  // Top-edge hazard: keeps players from just parking the hook up near the surface.
  if (state.level >= 8) {
    state.obstacles.push(createObstacle("spike", fx(0.26), fy(0.317), sz(26)));
  }

  if (state.level >= 9) {
    state.obstacles.push(
      createObstacle("rock", fx(0.3), fy(0.55), sz(36), {
        moving: true,
        axis: "y",
        range: fy(0.35),
        speed: rand(0.8, 1.4)
      })
    );
  }

  // Bottom-edge hazards.
  if (state.level >= 10) {
    state.obstacles.push(createObstacle("spike", fx(0.25), fy(0.783), sz(34)));
    state.obstacles.push(createObstacle("rock", fx(0.85), fy(0.867), sz(40)));
  }

  const extraCount = Math.floor((state.level - 9) / 2);
  for (let i = 0; i < extraCount; i++) {
    const type = Math.random() > 0.5 ? "spike" : "rock";
    const moving = state.level >= 12 && Math.random() < 0.5;
    state.obstacles.push(
      createObstacle(
        type,
        rand(fx(0.08), fx(0.92)),
        rand(fy(0.233), fy(0.917)),
        sz(rand(25, 48)),
        moving
          ? {
              moving: true,
              axis: Math.random() > 0.5 ? "x" : "y",
              range: rand(fx(0.06), fx(0.14)),
              speed: rand(0.8, 1.8)
            }
          : {}
      )
    );
  }

  state.hook.x = canvas.width / 2;
  state.hook.y = canvas.height * HOOK_MARGIN_TOP_FRAC;
  state.mouse.x = state.hook.x;
  state.mouse.y = state.hook.y;

  updateHUD();
}

// Illustrated Blue Cave background; keep the original renderer as a fallback.
const blueCaveBackground = new Image();
blueCaveBackground.src = "./blue-cave.webp";

function drawBackground() {
  const theme = getTheme();
  const w = canvas.width;
  const h = canvas.height;

  if (theme.name === "Blue Cave" && blueCaveBackground.complete && blueCaveBackground.naturalWidth > 0) {
    const scale = Math.max(w / blueCaveBackground.naturalWidth, h / blueCaveBackground.naturalHeight);
    const dw = blueCaveBackground.naturalWidth * scale;
    const dh = blueCaveBackground.naturalHeight * scale;
    ctx.drawImage(blueCaveBackground, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return;
  }

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, theme.bgTop);
  grad.addColorStop(1, theme.bgBottom);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = "rgba(255,255,255,0.04)";
  for (let i = 0; i < 40; i++) {
    ctx.beginPath();
    ctx.arc((i * 113) % w, (i * 67) % h, (i % 4) + 1, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = theme.rock;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.2);
  ctx.quadraticCurveTo(w * 0.12, h * 0.067, w * 0.28, h * 0.183);
  ctx.quadraticCurveTo(w * 0.44, h * 0.25, w * 0.6, h * 0.133);
  ctx.quadraticCurveTo(w * 0.8, h * 0.017, w, h * 0.2);
  ctx.lineTo(w, 0);
  ctx.lineTo(0, 0);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.quadraticCurveTo(w * 0.18, h * 0.867, w * 0.32, h * 0.933);
  ctx.quadraticCurveTo(w * 0.52, h * 1.017, w * 0.72, h * 0.933);
  ctx.quadraticCurveTo(w * 0.86, h * 0.883, w, h);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = theme.glow;
  ctx.globalAlpha = 0.08;
  ctx.beginPath();
  ctx.arc(w * 0.18, h * 0.3, h * 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(w * 0.76, h * 0.267, h * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawRodAndLine() {
  const w = canvas.width;
  const h = canvas.height;

  ctx.strokeStyle = "#7a4e2c";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(w / 2, h * 0.033);
  ctx.lineTo(w / 2 + w * 0.03, h * HOOK_MARGIN_TOP_FRAC);
  ctx.stroke();

  ctx.strokeStyle = "#dbeafe";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w / 2 + w * 0.03, h * HOOK_MARGIN_TOP_FRAC);
  ctx.lineTo(state.hook.x, state.hook.y);
  ctx.stroke();

  ctx.strokeStyle = "#d1d5db";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(state.hook.x, state.hook.y, state.hook.radius, 0.2, Math.PI * 1.6);
  ctx.stroke();
}

// Atlas: 3 columns x 5 rows, each cell 384 x 256 pixels.
// Rows: moonfish, clownfish, jellyfish, gummy shark, mystical golden fish.
const fishAtlas = new Image();
fishAtlas.src = "./fish-sprites.webp";
const FISH_FRAME_WIDTH = 384;
const FISH_FRAME_HEIGHT = 256;
const SWIM_CYCLE = [0, 1, 2, 1];
// Scale visible bodies by gameplay radius, not by transparent cell padding.
const FISH_VISUALS = [
  { width: 2.25, sourceWidth: 220, fps: 6 },
  { width: 2.65, sourceWidth: 226, fps: 8 },
  { width: 2.75, sourceWidth: 255, fps: 4 },
  { width: 3.15, sourceWidth: 270, fps: 6 },
  { width: 4.0, sourceWidth: 325, fps: 9 }
];

function drawFishSprite(fish) {
  if (!fishAtlas.complete || fishAtlas.naturalWidth !== 1152 || fishAtlas.naturalHeight !== 1280) return false;
  const row = fish.kind === "bonus" ? 4 : (fish.spriteRow ?? 0);
  const visual = FISH_VISUALS[row];
  const phase = (state.obstacleClock * visual.fps * Math.min(1.8, Math.max(0.8, fish.speed / (row === 4 ? 4.5 : 2.2))) + (fish.animationPhase ?? 0));
  const frame = SWIM_CYCLE[Math.floor(phase) % SWIM_CYCLE.length];
  const scale = fish.size * visual.width / visual.sourceWidth;
  const w = FISH_FRAME_WIDTH * scale;
  const h = FISH_FRAME_HEIGHT * scale;
  ctx.save();
  ctx.translate(fish.x, fish.y);
  if (fish.dir < 0) ctx.scale(-1, 1);
  ctx.drawImage(fishAtlas, frame * FISH_FRAME_WIDTH, row * FISH_FRAME_HEIGHT,
    FISH_FRAME_WIDTH, FISH_FRAME_HEIGHT, -w / 2, -h / 2, w, h);
  ctx.restore();
  if (row === 4) {
    ctx.save();
    ctx.fillStyle = "#ffe9b0";
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.fillText("+10s", fish.x, fish.y - h / 2 - 2);
    ctx.restore();
  }
  return true;
}

function drawFish(fish) {
  if (drawFishSprite(fish)) return;
  // Original graphics remain available when the atlas is not installed or loaded.
  const isBonus = fish.kind === "bonus";

  if (isBonus) {
    ctx.save();
    ctx.translate(fish.x, fish.y);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffe9b0";
    ctx.beginPath();
    ctx.arc(0, 0, fish.size * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(fish.x, fish.y);
  if (fish.dir < 0) {
    ctx.scale(-1, 1);
  }

  ctx.fillStyle = fish.color;
  ctx.beginPath();
  ctx.ellipse(0, 0, fish.size, fish.size * 0.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-fish.size + 2, 0);
  ctx.lineTo(-fish.size - 14, -10);
  ctx.lineTo(-fish.size - 14, 10);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(fish.size * 0.4, -4, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#111827";
  ctx.beginPath();
  ctx.arc(fish.size * 0.4, -4, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  if (isBonus) {
    ctx.save();
    ctx.fillStyle = "#ffe9b0";
    ctx.font = "bold 13px Arial";
    ctx.textAlign = "center";
    ctx.fillText("+10s", fish.x, fish.y - fish.size - 8);
    ctx.restore();
  }
}

function drawObstacle(ob) {
  if (ob.type === "rock") {
    ctx.fillStyle = "#5b6472";
    ctx.beginPath();
    ctx.moveTo(ob.x - ob.size, ob.y + ob.size * 0.4);
    ctx.lineTo(ob.x - ob.size * 0.5, ob.y - ob.size);
    ctx.lineTo(ob.x + ob.size * 0.6, ob.y - ob.size * 0.8);
    ctx.lineTo(ob.x + ob.size, ob.y + ob.size * 0.2);
    ctx.lineTo(ob.x + ob.size * 0.2, ob.y + ob.size);
    ctx.lineTo(ob.x - ob.size * 0.8, ob.y + ob.size * 0.8);
    ctx.closePath();
    ctx.fill();
  } else if (ob.type === "spike") {
    ctx.fillStyle = "#d62828";
    ctx.beginPath();
    ctx.moveTo(ob.x, ob.y - ob.size);
    ctx.lineTo(ob.x + ob.size * 0.8, ob.y + ob.size);
    ctx.lineTo(ob.x - ob.size * 0.8, ob.y + ob.size);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#ff9e9e";
    ctx.beginPath();
    ctx.moveTo(ob.x, ob.y - ob.size * 0.7);
    ctx.lineTo(ob.x + ob.size * 0.35, ob.y + ob.size * 0.4);
    ctx.lineTo(ob.x - ob.size * 0.35, ob.y + ob.size * 0.4);
    ctx.closePath();
    ctx.fill();
  }
}

function updateFish() {
  for (let i = state.fish.length - 1; i >= 0; i--) {
    const fish = state.fish[i];
    fish.bob += 0.05;
    fish.x += fish.speed * fish.dir;
    fish.y += Math.sin(fish.bob) * 0.6;

    if (fish.x < -60) fish.x = canvas.width + 60;
    if (fish.x > canvas.width + 60) fish.x = -60;

    const dx = fish.x - state.hook.x;
    const dy = fish.y - state.hook.y;
    const distance = Math.hypot(dx, dy);

    if (distance < fish.size + state.hook.radius) {
      state.fish.splice(i, 1);

      if (fish.kind === "bonus") {
        state.timeLeft = Math.min(999, state.timeLeft + BONUS_FISH_TIME);
        updateHUD();
        continue;
      }

      state.fishCaught++;

      if (state.fishCaught < state.goal) {
        state.fish.push(createFish());
      }

      updateHUD();

      if (state.fishCaught >= state.goal) {
        finishLevel();
        return;
      }
    }
  }
}

function checkObstacleHit() {
  for (const ob of state.obstacles) {
    const dx = ob.x - state.hook.x;
    const dy = ob.y - state.hook.y;
    const distance = Math.hypot(dx, dy);
    const hitRadius = ob.type === "rock" ? ob.size * 0.9 : ob.size * 0.8;

    if (distance < hitRadius + state.hook.radius * 0.7) {
      loseLife(`hit a ${ob.type}`);
      return;
    }
  }
}

function loseLife(reasonText) {
  state.lives = Math.max(0, state.lives - 1);
  updateHUD();

  if (state.lives <= 0) {
    triggerGameOver(`${state.playerName}, you ${reasonText} and ran out of lives.`);
    return;
  }

  state.running = false;
  showMessage(
    "Ouch!",
    `You ${reasonText}. Lives left: ${state.lives}.`,
    "Try Again"
  );
}

function triggerGameOver(message) {
  state.running = false;
  overlay.classList.add("hidden");

  const isNewRecord = recordScore(state.playerName, state.level, state.coins);

  gameOverText.textContent = message;
  finalLevelEl.textContent = state.level;
  finalCoinsEl.textContent = state.coins;
  newRecordBadge.classList.toggle("hidden", !isNewRecord);

  showScreen("gameOver");
}

function finishLevel() {
  state.coins += 10;
  state.level += 1;
  updateHUD();

  showMessage(
    "Level Complete!",
    "You caught enough fish and earned 10 fish coins.",
    "Next Level"
  );
}

function skipLevel() {
  if (state.coins < 100) return;
  state.coins -= 100;
  state.level += 1;
  state.coins += 10;
  updateHUD();

  showMessage(
    "Level Skipped!",
    "You spent 100 fish coins, skipped a level, and got 10 fish coins.",
    "Continue"
  );
}

function startNextPhase() {
  buildLevel();
  hideMessage();
}

function clampHookToCave() {
  state.hook.x += (state.mouse.x - state.hook.x) * 0.18;
  state.hook.y += (state.mouse.y - state.hook.y) * 0.18;

  const marginX = canvas.width * HOOK_MARGIN_X_FRAC;
  const marginTop = canvas.height * HOOK_MARGIN_TOP_FRAC;
  const marginBottom = canvas.height * HOOK_MARGIN_BOTTOM_FRAC;

  if (state.hook.x < marginX) state.hook.x = marginX;
  if (state.hook.x > canvas.width - marginX) state.hook.x = canvas.width - marginX;
  if (state.hook.y < marginTop) state.hook.y = marginTop;
  if (state.hook.y > canvas.height - marginBottom) state.hook.y = canvas.height - marginBottom;
}

// ---------- game loop with delta-time timer ----------

let lastTimestamp = null;

function gameLoop(timestamp) {
  if (currentScreen !== "game") {
    lastTimestamp = null;
    return;
  }

  if (lastTimestamp === null) lastTimestamp = timestamp;
  const dt = (timestamp - lastTimestamp) / 1000;
  lastTimestamp = timestamp;

  if (state.running) {
    state.obstacleClock += dt;
    updateObstacles(state.obstacleClock);
  }

  drawBackground();

  for (const ob of state.obstacles) {
    drawObstacle(ob);
  }

  if (state.running) {
    state.timeLeft -= dt;
    if (state.timeLeft <= 0) {
      state.timeLeft = 0;
      timeLeftEl.textContent = 0;
      triggerGameOver(`${state.playerName}, time's up! You made it to level ${state.level}.`);
    } else {
      timeLeftEl.textContent = Math.ceil(state.timeLeft);
    }
  }

  if (state.running) {
    updateFish();
  }

  for (const fish of state.fish) {
    drawFish(fish);
  }

  clampHookToCave();
  drawRodAndLine();

  if (state.running) {
    checkObstacleHit();
  }

  requestAnimationFrame(gameLoop);
}

function startGameLoop() {
  lastTimestamp = null;
  requestAnimationFrame(gameLoop);
}

// ---------- navigation & flow ----------

function beginRun() {
  state.level = 1;
  state.coins = 0;
  state.lives = START_LIVES;
  state.timeLeft = TOTAL_GAME_TIME;
  state.obstacleClock = 0;
  buildLevel();
  showScreen("game");
  startGameLoop();
  showMessage(
    "Fish Cave Adventure",
    `Good luck, ${state.playerName}! You have 30 seconds and 3 lives to clear as many levels as you can. Catch golden fish for +10 seconds, and watch for moving hazards.`,
    "Start Game"
  );
}

playBtn.addEventListener("click", () => {
  nameInput.value = getSavedName();
  nameError.classList.add("hidden");
  showScreen("name");
});

nameBackBtn.addEventListener("click", () => {
  showScreen("home");
});

nameStartBtn.addEventListener("click", () => {
  const name = nameInput.value.trim();
  if (!name) {
    nameError.classList.remove("hidden");
    return;
  }
  nameError.classList.add("hidden");
  state.playerName = name;
  saveName(name);
  beginRun();
});

nameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    nameStartBtn.click();
  }
});

leaderboardBtn.addEventListener("click", () => {
  leaderboardExpanded = false;
  renderLeaderboard();
  showScreen("leaderboard");
});

leaderboardMoreBtn.addEventListener("click", () => {
  leaderboardExpanded = !leaderboardExpanded;
  renderLeaderboard();
});

leaderboardBackBtn.addEventListener("click", () => {
  showScreen("home");
});

clearLeaderboardBtn.addEventListener("click", () => {
  saveLeaderboard([]);
  leaderboardExpanded = false;
  renderLeaderboard();
});

gameOverHomeBtn.addEventListener("click", () => {
  showScreen("home");
});

gameOverRetryBtn.addEventListener("click", () => {
  beginRun();
});

quitBtn.addEventListener("click", () => {
  overlay.classList.add("hidden");
  showScreen("home");
});

function updateHookTarget(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;

  state.mouse.x = (clientX - rect.left) * scaleX;
  state.mouse.y = (clientY - rect.top) * scaleY;
}

canvas.addEventListener("mousemove", (event) => {
  updateHookTarget(event.clientX, event.clientY);
});

canvas.addEventListener(
  "touchstart",
  (event) => {
    event.preventDefault();
    const touch = event.touches[0];
    if (touch) updateHookTarget(touch.clientX, touch.clientY);
  },
  { passive: false }
);

canvas.addEventListener(
  "touchmove",
  (event) => {
    event.preventDefault();
    const touch = event.touches[0];
    if (touch) updateHookTarget(touch.clientX, touch.clientY);
  },
  { passive: false }
);

skipBtn.addEventListener("click", () => {
  skipLevel();
});

restartBtn.addEventListener("click", () => {
  buildLevel();
  hideMessage();
});

continueBtn.addEventListener("click", () => {
  startNextPhase();
});

// ---------- PWA install prompt ----------

let deferredInstallPrompt = null;

function isRunningStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function isIOSDevice() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;
}

if (!isRunningStandalone()) {
  installBtn.classList.remove("hidden");
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  installBtn.classList.remove("hidden");
});

window.addEventListener("appinstalled", () => {
  installBtn.classList.add("hidden");
  deferredInstallPrompt = null;
});

installBtn.addEventListener("click", async () => {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    deferredInstallPrompt = null;
    if (choice.outcome === "accepted") {
      installBtn.classList.add("hidden");
    }
    return;
  }

  if (isIOSDevice()) {
    installInstructions.textContent =
      'Tap the Share icon in Safari\u2019s toolbar, then choose "Add to Home Screen". The game will open full-screen next time, without the browser bar.';
  } else {
    installInstructions.textContent =
      'Open your browser menu and choose "Add to Home Screen" or "Install App" to play full-screen, without the browser bar.';
  }
  installModal.classList.remove("hidden");
});

installCloseBtn.addEventListener("click", () => {
  installModal.classList.add("hidden");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("service-worker.js").catch(() => {
      /* offline caching is a bonus, not required for the game to run */
    });
  });
}

// ---------- boot ----------

updateHUD();
showScreen("home");
