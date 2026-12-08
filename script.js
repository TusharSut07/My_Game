// ==========================================================
// ZOMBIE SURVIVAL — LAST STAND
// Student Project: HTML5 Canvas + CSS + Vanilla JavaScript
// ==========================================================

// DOM Elements
const canvas = document.getElementById("game-canvas");
const ctx = canvas.getContext("2d");
const canvasWrapper = document.getElementById("canvas-wrapper");

const healthFillEl = document.getElementById("health-fill");
const healthValueEl = document.getElementById("health-value");
const timerValueEl = document.getElementById("timer-value");
const scoreValueEl = document.getElementById("score-value");
const killsValueEl = document.getElementById("kills-value");
const highScoreValueEl = document.getElementById("highscore-value");

const difficultySelect = document.getElementById("difficulty-select");
const soundToggleBtn = document.getElementById("sound-toggle-btn");
const howToPlayBtn = document.getElementById("how-to-play-btn");
const helpModal = document.getElementById("help-modal");
const closeHelpBtn = document.getElementById("close-help-btn");

const startBtn = document.getElementById("start-btn");
const restartBtn = document.getElementById("restart-btn");
const resetBtn = document.getElementById("reset-btn");
const resetHsBtn = document.getElementById("reset-hs-btn");

const overlayEl = document.getElementById("game-overlay");
const overlayTagEl = document.getElementById("overlay-tag");
const overlayTitleEl = document.getElementById("overlay-title");
const overlayMessageEl = document.getElementById("overlay-message");
const overlayStatsEl = document.getElementById("overlay-stats");
const finalScoreEl = document.getElementById("final-score");
const finalKillsEl = document.getElementById("final-kills");
const finalHighScoreEl = document.getElementById("final-highscore");
const overlayStartBtn = document.getElementById("overlay-start-btn");

// Configuration
const HIGH_SCORE_STORAGE_KEY = "zombie_survival_high_score_v1";

const DIFFICULTY_CONFIG = {
  easy: { duration: 45, spawnInterval: 1.35, speedMultiplier: 0.85, maxZombies: 16, damageMultiplier: 0.8 },
  normal: { duration: 60, spawnInterval: 0.95, speedMultiplier: 1.0, maxZombies: 24, damageMultiplier: 1.0 },
  hard: { duration: 75, spawnInterval: 0.65, speedMultiplier: 1.25, maxZombies: 34, damageMultiplier: 1.25 }
};

const ZOMBIE_TYPES = {
  walker: { radius: 16, speed: 78, hp: 2, damage: 12, points: 10, color: "#84cc16", glow: "rgba(132, 204, 22, 0.32)" },
  runner: { radius: 13, speed: 132, hp: 1, damage: 10, points: 20, color: "#fb923c", glow: "rgba(251, 146, 60, 0.36)" },
  brute: { radius: 23, speed: 52, hp: 5, damage: 20, points: 35, color: "#c084fc", glow: "rgba(192, 132, 252, 0.36)" }
};

// Game State
let gameState = "idle"; // "idle" | "playing" | "paused" | "won" | "gameover"
let score = 0;
let kills = 0;
let highScore = loadHighScore();
let timeRemaining = DIFFICULTY_CONFIG.normal.duration;
let soundEnabled = true;

let lastFrameTime = 0;
let spawnTimer = 0;
let medkitTimer = 0;
let groanTimer = 2.5;
let shootCooldown = 0;
let animationFrameId = null;

// Input State
const keys = new Set();
const mouse = { x: canvas.width / 2, y: canvas.height / 2, down: false };

// Player Object
const player = {
  x: canvas.width / 2,
  y: canvas.height / 2,
  radius: 16,
  speed: 230,
  hp: 100,
  maxHp: 100,
  angle: 0,
  invulnTimer: 0
};

let bullets = [];
let zombies = [];
let particles = [];
let floatingTexts = [];
let pickups = [];

// ==========================================================
// Web Audio API Sound Effects (Zombie Groans + Combat)
// ==========================================================
let audioCtx = null;

function ensureAudioContext() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playNoiseBurst(duration, filterFreq, volume) {
  const ctxAudio = ensureAudioContext();
  if (!ctxAudio || !soundEnabled) return;

  const bufferSize = Math.floor(ctxAudio.sampleRate * duration);
  const buffer = ctxAudio.createBuffer(1, bufferSize, ctxAudio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const noise = ctxAudio.createBufferSource();
  noise.buffer = buffer;

  const filter = ctxAudio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(filterFreq, ctxAudio.currentTime);

  const gain = ctxAudio.createGain();
  gain.gain.setValueAtTime(volume, ctxAudio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctxAudio.currentTime + duration);

  noise.connect(filter);
  filter.connect(gain);
  gain.connect(ctxAudio.destination);
  noise.start();
}

function playZombieGroan(pitchBase = 88, duration = 0.55) {
  const ctxAudio = ensureAudioContext();
  if (!ctxAudio || !soundEnabled) return;

  const now = ctxAudio.currentTime;
  const osc = ctxAudio.createOscillator();
  const lfo = ctxAudio.createOscillator();
  const lfoGain = ctxAudio.createGain();
  const filter = ctxAudio.createBiquadFilter();
  const gain = ctxAudio.createGain();

  // Guttural sawtooth groan with vocal-like wobble
  osc.type = "sawtooth";
  osc.frequency.setValueAtTime(pitchBase, now);
  osc.frequency.linearRampToValueAtTime(pitchBase * 0.72, now + duration);

  lfo.type = "sine";
  lfo.frequency.setValueAtTime(14, now);
  lfoGain.gain.setValueAtTime(9, now);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  filter.type = "bandpass";
  filter.frequency.setValueAtTime(340, now);
  filter.Q.setValueAtTime(3.2, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.linearRampToValueAtTime(0.14, now + 0.08);
  gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctxAudio.destination);

  osc.start(now);
  lfo.start(now);
  osc.stop(now + duration);
  lfo.stop(now + duration);
}

function playSound(type) {
  const ctxAudio = ensureAudioContext();
  if (!ctxAudio || !soundEnabled) return;
  const now = ctxAudio.currentTime;

  if (type === "shoot") {
    playNoiseBurst(0.07, 1600, 0.14);
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.07);
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  } else if (type === "hit") {
    playNoiseBurst(0.05, 700, 0.1);
  } else if (type === "kill") {
    playZombieGroan(72, 0.3);
    playNoiseBurst(0.1, 500, 0.12);
  } else if (type === "groan") {
    const randomPitch = 76 + Math.random() * 28;
    playZombieGroan(randomPitch, 0.52);
  } else if (type === "hurt") {
    playZombieGroan(62, 0.28);
    playNoiseBurst(0.14, 420, 0.18);
  } else if (type === "pickup") {
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.16);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  } else if (type === "win") {
    playChord([523.25, 659.25, 783.99, 1046.5], 0.28, "triangle", 0.12);
  } else if (type === "gameover") {
    playZombieGroan(58, 0.75);
    playChord([196, 164.81, 130.81], 0.45, "sawtooth", 0.1);
  }
}

function playChord(frequencies, duration, waveType, volume) {
  const ctxAudio = ensureAudioContext();
  if (!ctxAudio || !soundEnabled) return;
  const now = ctxAudio.currentTime;

  frequencies.forEach((freq, idx) => {
    const osc = ctxAudio.createOscillator();
    const gain = ctxAudio.createGain();
    osc.type = waveType;
    osc.frequency.setValueAtTime(freq, now + idx * 0.06);
    gain.gain.setValueAtTime(volume, now + idx * 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + duration);
    osc.connect(gain);
    gain.connect(ctxAudio.destination);
    osc.start(now + idx * 0.06);
    osc.stop(now + idx * 0.06 + duration);
  });
}

// ==========================================================
// High Score (Local Storage)
// ==========================================================
function loadHighScore() {
  try {
    const saved = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    return saved ? Math.max(0, parseInt(saved, 10) || 0) : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(value) {
  try {
    localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(value));
  } catch {
    // Ignore storage errors
  }
}

// ==========================================================
// Modal Controls (How to Play)
// ==========================================================
let pausedByHelpModal = false;

function openHelpModal() {
  if (gameState === "playing") {
    pausedByHelpModal = true;
    gameState = "paused";
  }
  helpModal.classList.remove("hidden");
}

function closeHelpModal() {
  helpModal.classList.add("hidden");
  if (pausedByHelpModal && gameState === "paused") {
    pausedByHelpModal = false;
    gameState = "playing";
    lastFrameTime = performance.now();
  }
}

// ==========================================================
// Game Lifecycle Controls
// ==========================================================
function resetEntities() {
  const config = DIFFICULTY_CONFIG[difficultySelect.value];
  score = 0;
  kills = 0;
  timeRemaining = config.duration;
  spawnTimer = 0.4;
  medkitTimer = 10;
  groanTimer = 2.0;
  shootCooldown = 0;

  player.x = canvas.width / 2;
  player.y = canvas.height / 2;
  player.hp = player.maxHp;
  player.invulnTimer = 0;

  bullets = [];
  zombies = [];
  particles = [];
  floatingTexts = [];
  pickups = [];
}

function startGame() {
  ensureAudioContext();
  resetEntities();
  gameState = "playing";
  difficultySelect.disabled = true;
  hideOverlay();
  updateHUD();
  lastFrameTime = performance.now();
  if (!animationFrameId) {
    animationFrameId = requestAnimationFrame(gameLoop);
  }
}

function restartGame() {
  startGame();
}

function resetGameToIdle() {
  gameState = "idle";
  difficultySelect.disabled = false;
  resetEntities();
  updateHUD();
  drawScene();
  showOverlay(
    "☣ OUTBREAK ALERT",
    "LAST STAND",
    "Avoid or defeat approaching zombies until the countdown hits zero!",
    "▶ Start Game",
    false,
    ""
  );
}

function togglePause() {
  if (gameState === "playing") {
    gameState = "paused";
    showOverlay(
      "PAUSED",
      "GAME PAUSED",
      "Press <strong>P</strong> or click Resume to jump back into the arena.",
      "▶ Resume Game",
      false,
      ""
    );
  } else if (gameState === "paused") {
    gameState = "playing";
    hideOverlay();
    lastFrameTime = performance.now();
  }
}

function endGame(didWin) {
  gameState = didWin ? "won" : "gameover";
  difficultySelect.disabled = false;

  if (score > highScore) {
    highScore = score;
    saveHighScore(highScore);
  }

  updateHUD();
  playSound(didWin ? "win" : "gameover");

  if (didWin) {
    showOverlay(
      "MISSION ACCOMPLISHED",
      "YOU SURVIVED!",
      "You held off the zombie horde until extraction arrived!",
      "▶ Play Again",
      true,
      "win"
    );
  } else {
    showOverlay(
      "OVERRUN BY HORDE",
      "GAME OVER",
      "The zombies overwhelmed your position. Keep moving and watch your flank!",
      "↻ Try Again",
      true,
      "lose"
    );
  }
}

// ==========================================================
// Overlay & HUD Updates
// ==========================================================
function showOverlay(tag, title, messageHtml, buttonText, showStats, tagVariant) {
  overlayTagEl.textContent = tag;
  overlayTagEl.className = "overlay-tag" + (tagVariant ? ` ${tagVariant}` : "");
  overlayTitleEl.textContent = title;
  overlayMessageEl.innerHTML = messageHtml;
  overlayStartBtn.textContent = buttonText;

  if (showStats) {
    finalScoreEl.textContent = score;
    finalKillsEl.textContent = kills;
    finalHighScoreEl.textContent = highScore;
    overlayStatsEl.classList.remove("hidden");
  } else {
    overlayStatsEl.classList.add("hidden");
  }

  overlayEl.classList.add("visible");
}

function hideOverlay() {
  overlayEl.classList.remove("visible");
}

function formatTime(seconds) {
  const clamped = Math.max(0, Math.ceil(seconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function updateHUD() {
  const hpPercent = Math.max(0, (player.hp / player.maxHp) * 100);
  healthFillEl.style.width = `${hpPercent}%`;
  healthValueEl.textContent = `${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}`;

  if (hpPercent > 50) {
    healthFillEl.style.background = "linear-gradient(90deg, #84cc16, #22c55e)";
  } else if (hpPercent > 25) {
    healthFillEl.style.background = "linear-gradient(90deg, #d97706, #facc15)";
  } else {
    healthFillEl.style.background = "linear-gradient(90deg, #be123c, #f43f5e)";
  }

  timerValueEl.textContent = formatTime(timeRemaining);
  scoreValueEl.textContent = score;
  killsValueEl.textContent = kills;
  highScoreValueEl.textContent = highScore;
  startBtn.disabled = gameState === "playing";
}

function triggerScreenShake() {
  canvasWrapper.classList.remove("shake");
  void canvasWrapper.offsetWidth;
  canvasWrapper.classList.add("shake");
}

// ==========================================================
// Spawning & Combat
// ==========================================================
function spawnZombie() {
  const config = DIFFICULTY_CONFIG[difficultySelect.value];
  if (zombies.length >= config.maxZombies) return;

  const roll = Math.random();
  let typeKey = "walker";
  if (roll > 0.85) typeKey = "brute";
  else if (roll > 0.58) typeKey = "runner";

  const template = ZOMBIE_TYPES[typeKey];
  const margin = 30;
  const edge = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;

  if (edge === 0) { x = Math.random() * canvas.width; y = -margin; }
  else if (edge === 1) { x = canvas.width + margin; y = Math.random() * canvas.height; }
  else if (edge === 2) { x = Math.random() * canvas.width; y = canvas.height + margin; }
  else { x = -margin; y = Math.random() * canvas.height; }

  zombies.push({
    x,
    y,
    type: typeKey,
    radius: template.radius,
    speed: template.speed * config.speedMultiplier,
    hp: template.hp,
    maxHp: template.hp,
    damage: template.damage * config.damageMultiplier,
    points: template.points,
    color: template.color,
    glow: template.glow,
    hitFlash: 0
  });
}

function spawnMedkit() {
  const pad = 48;
  pickups.push({
    x: pad + Math.random() * (canvas.width - pad * 2),
    y: pad + Math.random() * (canvas.height - pad * 2),
    radius: 12,
    heal: 20,
    pulse: 0
  });
}

function fireBullet() {
  if (shootCooldown > 0 || gameState !== "playing") return;

  const angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);
  const speed = 580;
  const muzzleX = player.x + Math.cos(angle) * (player.radius + 9);
  const muzzleY = player.y + Math.sin(angle) * (player.radius + 9);

  bullets.push({
    x: muzzleX,
    y: muzzleY,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    radius: 4.5
  });

  createParticles(muzzleX, muzzleY, "#fde047", 4, 90);
  playSound("shoot");
  shootCooldown = 0.18;
}

function createParticles(x, y, color, count, maxSpeed) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * maxSpeed;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 2 + Math.random() * 2.8,
      color,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6
    });
  }
}

function addFloatingText(x, y, text, color) {
  floatingTexts.push({ x, y, text, color, life: 0.75 });
}

// ==========================================================
// Update Loop
// ==========================================================
function update(dt) {
  const config = DIFFICULTY_CONFIG[difficultySelect.value];

  timeRemaining -= dt;
  if (timeRemaining <= 0) {
    timeRemaining = 0;
    endGame(true);
    return;
  }

  if (shootCooldown > 0) shootCooldown -= dt;
  if (player.invulnTimer > 0) player.invulnTimer -= dt;

  // Periodic Zombie Groan Ambience
  groanTimer -= dt;
  if (groanTimer <= 0 && zombies.length > 0) {
    playSound("groan");
    groanTimer = 2.6 + Math.random() * 2.8;
  }

  // Player Movement
  let moveX = 0;
  let moveY = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) moveY -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) moveY += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) moveX -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) moveX += 1;

  if (moveX !== 0 || moveY !== 0) {
    const len = Math.hypot(moveX, moveY);
    moveX /= len;
    moveY /= len;
  }

  player.x = Math.max(player.radius, Math.min(canvas.width - player.radius, player.x + moveX * player.speed * dt));
  player.y = Math.max(player.radius, Math.min(canvas.height - player.radius, player.y + moveY * player.speed * dt));
  player.angle = Math.atan2(mouse.y - player.y, mouse.x - player.x);

  if (mouse.down || keys.has("Space")) {
    fireBullet();
  }

  // Spawn Zombies & Medkits
  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnZombie();
    spawnTimer = config.spawnInterval * (0.75 + Math.random() * 0.5);
  }

  medkitTimer -= dt;
  if (medkitTimer <= 0) {
    if (pickups.length < 2) spawnMedkit();
    medkitTimer = 11;
  }

  // Bullets
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (b.x < -20 || b.x > canvas.width + 20 || b.y < -20 || b.y > canvas.height + 20) {
      bullets.splice(i, 1);
    }
  }

  // Zombies & Collisions
  for (let i = zombies.length - 1; i >= 0; i--) {
    const z = zombies[i];
    if (z.hitFlash > 0) z.hitFlash -= dt;

    const dx = player.x - z.x;
    const dy = player.y - z.y;
    const dist = Math.hypot(dx, dy) || 1;
    z.x += (dx / dist) * z.speed * dt;
    z.y += (dy / dist) * z.speed * dt;

    let zombieDestroyed = false;
    for (let j = bullets.length - 1; j >= 0; j--) {
      const b = bullets[j];
      if (Math.hypot(b.x - z.x, b.y - z.y) < b.radius + z.radius) {
        bullets.splice(j, 1);
        z.hp -= 1;
        z.hitFlash = 0.1;
        createParticles(b.x, b.y, z.color, 5, 110);

        if (z.hp <= 0) {
          score += z.points;
          kills += 1;
          if (score > highScore) {
            highScore = score;
            saveHighScore(highScore);
          }
          createParticles(z.x, z.y, z.color, 14, 160);
          addFloatingText(z.x, z.y - 10, `+${z.points}`, z.color);
          playSound("kill");
          zombies.splice(i, 1);
          zombieDestroyed = true;
          break;
        } else {
          playSound("hit");
        }
      }
    }

    if (zombieDestroyed) continue;

    if (Math.hypot(player.x - z.x, player.y - z.y) < player.radius + z.radius) {
      if (player.invulnTimer <= 0) {
        player.hp = Math.max(0, player.hp - z.damage);
        player.invulnTimer = 0.55;
        triggerScreenShake();
        createParticles(player.x, player.y, "#f43f5e", 10, 140);
        addFloatingText(player.x, player.y - 18, `-${Math.round(z.damage)} HP`, "#f43f5e");
        playSound("hurt");

        if (player.hp <= 0) {
          endGame(false);
          return;
        }
      }
      z.x -= (dx / dist) * 18;
      z.y -= (dy / dist) * 18;
    }
  }

  // Pickups
  for (let i = pickups.length - 1; i >= 0; i--) {
    const p = pickups[i];
    p.pulse += dt * 4;
    if (Math.hypot(player.x - p.x, player.y - p.y) < player.radius + p.radius) {
      player.hp = Math.min(player.maxHp, player.hp + p.heal);
      score += 5;
      playSound("pickup");
      createParticles(p.x, p.y, "#22d3ee", 10, 120);
      addFloatingText(p.x, p.y - 10, `+${p.heal} HP`, "#22d3ee");
      pickups.splice(i, 1);
    }
  }

  // Particles & Floating Text
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 0.94;
    pt.vy *= 0.94;
    pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  for (let i = floatingTexts.length - 1; i >= 0; i--) {
    const ft = floatingTexts[i];
    ft.y -= 28 * dt;
    ft.life -= dt;
    if (ft.life <= 0) floatingTexts.splice(i, 1);
  }

  updateHUD();
}

// ==========================================================
// Rendering
// ==========================================================
function drawArenaFloor() {
  ctx.fillStyle = "#080d14";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Subtle radar grid
  ctx.strokeStyle = "rgba(132, 204, 22, 0.05)";
  ctx.lineWidth = 1;
  const step = 45;
  for (let x = 0; x <= canvas.width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y <= canvas.height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }

  // Center safe-zone ring
  ctx.strokeStyle = "rgba(34, 211, 238, 0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(canvas.width / 2, canvas.height / 2, 110, 0, Math.PI * 2);
  ctx.stroke();
}

function drawScene() {
  drawArenaFloor();

  // Medkits
  for (const p of pickups) {
    const scale = 1 + Math.sin(p.pulse) * 0.1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(scale, scale);
    ctx.fillStyle = "rgba(34, 211, 238, 0.22)";
    ctx.beginPath();
    ctx.arc(0, 0, p.radius + 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#06b6d4";
    ctx.fillRect(-10, -10, 20, 20);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-2.5, -6.5, 5, 13);
    ctx.fillRect(-6.5, -2.5, 13, 5);
    ctx.restore();
  }

  // Bullets
  for (const b of bullets) {
    ctx.save();
    ctx.fillStyle = "#fde047";
    ctx.shadowColor = "#facc15";
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Zombies (with outstretched arms + glowing red eyes)
  for (const z of zombies) {
    const angleToPlayer = Math.atan2(player.y - z.y, player.x - z.x);
    ctx.save();
    ctx.translate(z.x, z.y);

    // Aura
    ctx.fillStyle = z.glow;
    ctx.beginPath();
    ctx.arc(0, 0, z.radius + 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(angleToPlayer);

    // Outstretched zombie arms
    ctx.fillStyle = z.hitFlash > 0 ? "#ffffff" : z.color;
    ctx.fillRect(z.radius * 0.35, -z.radius * 0.85, z.radius * 0.8, 4.5);
    ctx.fillRect(z.radius * 0.35, z.radius * 0.85 - 4.5, z.radius * 0.8, 4.5);

    // Body
    ctx.beginPath();
    ctx.arc(0, 0, z.radius, 0, Math.PI * 2);
    ctx.fill();

    // Glowing red zombie eyes
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(z.radius * 0.45, -4.5, 2.6, 0, Math.PI * 2);
    ctx.arc(z.radius * 0.45, 4.5, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // HP bar for Brutes / multi-HP zombies
    if (z.maxHp > 1 && z.hp < z.maxHp) {
      ctx.rotate(-angleToPlayer);
      const barW = z.radius * 2;
      ctx.fillStyle = "rgba(0,0,0,0.65)";
      ctx.fillRect(-barW / 2, -z.radius - 11, barW, 4);
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(-barW / 2, -z.radius - 11, barW * (z.hp / z.maxHp), 4);
    }

    ctx.restore();
  }

  // Player Survivor
  ctx.save();
  ctx.translate(player.x, player.y);

  // Flashlight cone
  ctx.save();
  ctx.rotate(player.angle);
  const grad = ctx.createRadialGradient(0, 0, 10, 0, 0, 210);
  grad.addColorStop(0, "rgba(250, 204, 21, 0.16)");
  grad.addColorStop(1, "rgba(250, 204, 21, 0)");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, 210, -0.34, 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const blink = player.invulnTimer > 0 && Math.floor(player.invulnTimer * 18) % 2 === 0;
  ctx.fillStyle = blink ? "#fda4af" : "#22d3ee";
  ctx.shadowColor = "rgba(34, 211, 238, 0.55)";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(player.angle);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillRect(6, -3.5, 19, 7);
  ctx.restore();

  // Particles
  for (const pt of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Floating Text
  ctx.save();
  ctx.font = "bold 14px Segoe UI, sans-serif";
  ctx.textAlign = "center";
  for (const ft of floatingTexts) {
    ctx.globalAlpha = Math.max(0, ft.life / 0.75);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();
}

function gameLoop(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastFrameTime) / 1000);
  lastFrameTime = timestamp;

  if (gameState === "playing") {
    update(dt);
  }
  drawScene();

  animationFrameId = requestAnimationFrame(gameLoop);
}

// ==========================================================
// Event Listeners (addEventListener)
// ==========================================================
window.addEventListener("keydown", (event) => {
  keys.add(event.code);

  if (event.code === "Escape" && !helpModal.classList.contains("hidden")) {
    closeHelpModal();
    return;
  }

  if (event.code === "Space" && gameState === "playing") {
    event.preventDefault();
    fireBullet();
  }

  if (event.code === "KeyP" || event.code === "Escape") {
    if (gameState === "playing" || gameState === "paused") {
      togglePause();
    }
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

canvas.addEventListener("mousemove", (event) => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  mouse.x = (event.clientX - rect.left) * scaleX;
  mouse.y = (event.clientY - rect.top) * scaleY;
});

canvas.addEventListener("mousedown", (event) => {
  if (event.button === 0) {
    mouse.down = true;
    fireBullet();
  }
});

window.addEventListener("mouseup", (event) => {
  if (event.button === 0) {
    mouse.down = false;
  }
});

// Buttons & Modal Listeners
howToPlayBtn.addEventListener("click", openHelpModal);
closeHelpBtn.addEventListener("click", closeHelpModal);
helpModal.addEventListener("click", (event) => {
  if (event.target === helpModal) closeHelpModal();
});

startBtn.addEventListener("click", () => {
  if (gameState === "paused") togglePause();
  else startGame();
});

overlayStartBtn.addEventListener("click", () => {
  if (gameState === "paused") togglePause();
  else startGame();
});

restartBtn.addEventListener("click", restartGame);
resetBtn.addEventListener("click", resetGameToIdle);

resetHsBtn.addEventListener("click", () => {
  highScore = 0;
  saveHighScore(0);
  updateHUD();
});

difficultySelect.addEventListener("change", () => {
  if (gameState === "idle") {
    timeRemaining = DIFFICULTY_CONFIG[difficultySelect.value].duration;
    updateHUD();
  }
});

soundToggleBtn.addEventListener("click", () => {
  soundEnabled = !soundEnabled;
  soundToggleBtn.textContent = soundEnabled ? "🔊 Sound: ON" : "🔇 Sound: OFF";
  soundToggleBtn.setAttribute("aria-pressed", String(soundEnabled));
});

// Initialize
resetGameToIdle();
