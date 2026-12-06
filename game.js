'use strict';

(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');
  const levelValue = document.getElementById('levelValue');
  const scoreValue = document.getElementById('scoreValue');
  const targetValue = document.getElementById('targetValue');
  const ballsValue = document.getElementById('ballsValue');
  const timeValue = document.getElementById('timeValue');
  const statusText = document.getElementById('statusText');
  const messagePanel = document.getElementById('messagePanel');
  const messageKicker = messagePanel.querySelector('.message-kicker');
  const messageTitle = messagePanel.querySelector('h2');
  const messageDescription = messagePanel.querySelector('p:not(.message-kicker)');
  const startBtn = document.getElementById('startBtn');
  const restartBtn = document.getElementById('restartBtn');

  const WIDTH = canvas.width;
  const HEIGHT = canvas.height;
  const GOAL_PER_LEVEL = 5;
  const BALLS_PER_LEVEL = 5;
  const ROUND_SECONDS = 45;
  const field = { left: 34, right: WIDTH - 34, top: 30, bottom: HEIGHT - 30 };

  let level = 1;
  let score = 0;
  let hits = 0;
  let ballsRemaining = BALLS_PER_LEVEL;
  let timeLeft = ROUND_SECONDS;
  let running = false;
  let ended = false;
  let levelTransition = false;
  let lastFrame = 0;
  let timerAccumulator = 0;
  let animationId = 0;
  let targets = [];
  let hazards = [];
  let particles = [];
  let kick = null;
  let aim = { x: WIDTH * 0.72, y: HEIGHT * 0.48 };
  const ball = { x: WIDTH * 0.16, y: HEIGHT * 0.5, radius: 13 };

  function makeTargets() {
    targets = [];
    for (let i = 0; i < 3; i += 1) {
      targets.push({
        x: 490 + i * 115,
        y: 135 + (i % 2) * 210,
        radius: 24,
        phase: i * 1.7,
        baseY: 135 + (i % 2) * 210,
        speed: 1.1 + i * 0.25,
        alive: true
      });
    }
  }

  function makeHazards() {
    hazards = [];
    if (level !== 2) return;
    for (let i = 0; i < 2; i += 1) {
      hazards.push({ x: 360 + i * 230, y: 250, radius: 18, phase: i * Math.PI, baseX: 360 + i * 230, speed: 1.6 + i * 0.35 });
    }
  }

  function updateHud() {
    levelValue.textContent = `${level} / 2`;
    scoreValue.textContent = String(score);
    targetValue.textContent = `${hits} / ${GOAL_PER_LEVEL}`;
    ballsValue.textContent = String(ballsRemaining);
    timeValue.textContent = String(Math.max(0, Math.ceil(timeLeft)));
  }

  function showPanel(kicker, title, description, buttonText) {
    messageKicker.textContent = kicker;
    messageTitle.textContent = title;
    messageDescription.textContent = description;
    startBtn.textContent = buttonText;
    messagePanel.classList.remove('hidden');
  }

  function hidePanel() { messagePanel.classList.add('hidden'); }

  function resetGame() {
    cancelAnimationFrame(animationId);
    level = 1;
    score = 0;
    hits = 0;
    ballsRemaining = BALLS_PER_LEVEL;
    timeLeft = ROUND_SECONDS;
    running = false;
    ended = false;
    levelTransition = false;
    timerAccumulator = 0;
    kick = null;
    particles = [];
    ball.x = WIDTH * 0.16;
    ball.y = HEIGHT * 0.5;
    makeTargets();
    makeHazards();
    updateHud();
    statusText.textContent = 'Hit 5 targets using your 5 balls to unlock Level 2.';
    draw();
    showPanel('LEVEL 1 · TRAINING FIELD', 'Take your best shot!', 'Move your pointer to aim. Click the field or press Space to kick the ball at a moving target.', 'Start Game');
  }

  function beginLevel() {
    hits = 0;
    ballsRemaining = BALLS_PER_LEVEL;
    timeLeft = ROUND_SECONDS;
    timerAccumulator = 0;
    kick = null;
    particles = [];
    ball.x = WIDTH * 0.16;
    ball.y = HEIGHT * 0.5;
    makeTargets();
    makeHazards();
    running = true;
    ended = false;
    lastFrame = performance.now();
    updateHud();
    statusText.textContent = level === 1
      ? 'Level 1: hit 5 moving targets. You have 5 balls.'
      : 'Level 2: avoid the moving red hazards. You have 5 balls to hit 5 targets.';
    hidePanel();
    animationId = requestAnimationFrame(loop);
  }

  function finishLevel(won) {
    running = false;
    ended = true;
    cancelAnimationFrame(animationId);
    if (!won) {
      statusText.textContent = 'Time is up. Restart and try again!';
      showPanel('CHALLENGE OVER', 'Good try!', `You scored ${score} points and hit ${hits} of ${GOAL_PER_LEVEL} targets. You ran out of time or balls.`, 'Try Again');
      return;
    }
    if (level === 1) {
      level = 2;
      levelTransition = true;
      updateHud();
      statusText.textContent = 'Level 1 complete. Level 2 is ready!';
      showPanel('LEVEL 1 COMPLETE', 'The challenge gets tougher!', 'Level 2 adds moving hazards. Avoid the red orbs while aiming for the targets.', 'Start Level 2');
      return;
    }
    statusText.textContent = 'You completed both levels. Champion!';
    levelTransition = false;
    showPanel('GAME COMPLETE', 'You are a Target Soccer champion!', `Final score: ${score} points. Great control and accuracy!`, 'Play Again');
  }

  function kickBall() {
    if (!running || kick || ballsRemaining <= 0) return;
    const dx = aim.x - ball.x;
    const dy = aim.y - ball.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 1) return;
    const speed = 8.5;
    ballsRemaining -= 1;
    updateHud();
    kick = { x: ball.x, y: ball.y, vx: (dx / distance) * speed, vy: (dy / distance) * speed, life: 100 };
  }

  function addBurst(x, y, color) {
    for (let i = 0; i < 12; i += 1) {
      const angle = (Math.PI * 2 * i) / 12;
      particles.push({ x, y, vx: Math.cos(angle) * (1.5 + Math.random() * 2), vy: Math.sin(angle) * (1.5 + Math.random() * 2), life: 24, color });
    }
  }

  function update(delta) {
    const step = Math.min(delta / 16.67, 2.2);
    timerAccumulator += delta;
    if (timerAccumulator >= 1000) {
      const seconds = Math.floor(timerAccumulator / 1000);
      timeLeft -= seconds;
      timerAccumulator -= seconds * 1000;
      updateHud();
      if (timeLeft <= 0) { timeLeft = 0; updateHud(); finishLevel(false); return; }
    }

    targets.forEach((target) => {
      if (!target.alive) return;
      target.phase += 0.025 * target.speed * step;
      target.y = target.baseY + Math.sin(target.phase) * 70;
      target.x += Math.cos(target.phase * 0.65) * 0.35 * step;
      if (target.x > field.right - 35) target.x = field.right - 35;
      if (target.x < WIDTH * 0.48) target.x = WIDTH * 0.48;
    });

    hazards.forEach((hazard) => {
      hazard.phase += 0.035 * hazard.speed * step;
      hazard.x = hazard.baseX + Math.sin(hazard.phase) * 95;
      hazard.y = 260 + Math.cos(hazard.phase * 0.8) * 125;
    });

    if (kick) {
      kick.x += kick.vx * step;
      kick.y += kick.vy * step;
      kick.life -= step;
      let hitSomething = false;

      for (const target of targets) {
        if (!target.alive) continue;
        if (Math.hypot(kick.x - target.x, kick.y - target.y) < target.radius + ball.radius) {
          target.alive = false;
          hits += 1;
          score += 100;
          addBurst(target.x, target.y, '#d7f36a');
          hitSomething = true;
          updateHud();
          if (hits >= GOAL_PER_LEVEL) { kick = null; finishLevel(true); return; }
          // Replace the hit target so five goals remain possible with three on-screen targets.
          target.alive = true;
          target.phase += 1.35;
          target.baseY = 105 + Math.random() * 270;
          target.y = target.baseY;
          break;
        }
      }

      if (!hitSomething && level === 2) {
        for (const hazard of hazards) {
          if (Math.hypot(kick.x - hazard.x, kick.y - hazard.y) < hazard.radius + ball.radius) {
            score = Math.max(0, score - 25);
            addBurst(hazard.x, hazard.y, '#ff6969');
            hitSomething = true;
            updateHud();
            break;
          }
        }
      }

      if (hitSomething || kick.life <= 0 || kick.x < 0 || kick.x > WIDTH || kick.y < 0 || kick.y > HEIGHT) {
        kick = null;
        if (running && ballsRemaining === 0 && hits < GOAL_PER_LEVEL) {
          finishLevel(false);
          return;
        }
      }
    }

    particles = particles.filter((particle) => particle.life > 0);
    particles.forEach((particle) => {
      particle.x += particle.vx * step;
      particle.y += particle.vy * step;
      particle.life -= step;
    });
  }

  function drawField() {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#218153';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    for (let i = 0; i < 10; i += 1) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.035)';
      ctx.fillRect(field.left + i * 84, field.top, 84, field.bottom - field.top);
    }
    ctx.strokeStyle = 'rgba(238,255,244,.72)';
    ctx.lineWidth = 3;
    ctx.strokeRect(field.left, field.top, field.right - field.left, field.bottom - field.top);
    ctx.beginPath();
    ctx.moveTo(WIDTH / 2, field.top);
    ctx.lineTo(WIDTH / 2, field.bottom);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(WIDTH / 2, HEIGHT / 2, 65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(field.left, HEIGHT / 2 - 105, 115, 210);
    ctx.strokeRect(field.right - 115, HEIGHT / 2 - 105, 115, 210);
    ctx.fillStyle = '#e9fff2';
    ctx.fillRect(field.left - 9, HEIGHT / 2 - 52, 9, 104);
    ctx.fillRect(field.right, HEIGHT / 2 - 52, 9, 104);
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.font = '800 15px system-ui';
    ctx.fillText(level === 1 ? 'TRAINING FIELD' : 'HAZARD FIELD', 52, 57);
  }

  function drawTarget(target) {
    if (!target.alive) return;
    ctx.save();
    ctx.translate(target.x, target.y);
    ctx.shadowColor = '#d7f36a';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#f5fff0';
    ctx.beginPath(); ctx.arc(0, 0, target.radius, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#183d2b'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(0, 0, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#d7f36a';
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawHazard(hazard) {
    ctx.save();
    ctx.shadowColor = '#ff5555'; ctx.shadowBlur = 17;
    ctx.fillStyle = '#ff6464';
    ctx.beginPath(); ctx.arc(hazard.x, hazard.y, hazard.radius, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#7f202b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(hazard.x - 7, hazard.y - 7); ctx.lineTo(hazard.x + 7, hazard.y + 7); ctx.moveTo(hazard.x + 7, hazard.y - 7); ctx.lineTo(hazard.x - 7, hazard.y + 7); ctx.stroke();
    ctx.restore();
  }

  function drawBall(x, y, radius) {
    ctx.save();
    ctx.shadowColor = '#00150d'; ctx.shadowBlur = 9; ctx.shadowOffsetY = 4;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(x, y, radius, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#17231d';
    for (let i = 0; i < 5; i += 1) {
      const angle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      ctx.beginPath(); ctx.arc(x + Math.cos(angle) * radius * .48, y + Math.sin(angle) * radius * .48, radius * .22, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function draw() {
    drawField();
    targets.forEach(drawTarget);
    hazards.forEach(drawHazard);
    particles.forEach((particle) => {
      ctx.globalAlpha = Math.max(0, particle.life / 24);
      ctx.fillStyle = particle.color;
      ctx.beginPath(); ctx.arc(particle.x, particle.y, 4, 0, Math.PI * 2); ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (kick) drawBall(kick.x, kick.y, ball.radius);
    else drawBall(ball.x, ball.y, ball.radius);
    if (running && !kick && ballsRemaining > 0) {
      ctx.save();
      ctx.setLineDash([7, 8]); ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ball.x, ball.y); ctx.lineTo(aim.x, aim.y); ctx.stroke();
      ctx.restore();
    }
  }

  function loop(timestamp) {
    if (!running) return;
    const delta = Math.min(timestamp - lastFrame, 50);
    lastFrame = timestamp;
    update(delta);
    draw();
    if (running) animationId = requestAnimationFrame(loop);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = WIDTH / rect.width;
    const scaleY = HEIGHT / rect.height;
    return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
  }

  canvas.addEventListener('pointermove', (event) => {
    aim = pointerPosition(event);
    if (running && !kick && ballsRemaining > 0) draw();
  });
  canvas.addEventListener('pointerdown', (event) => {
    aim = pointerPosition(event);
    kickBall();
  });
  document.addEventListener('keydown', (event) => {
    if (event.code === 'Space') {
      event.preventDefault();
      if (running) kickBall();
      else if (!messagePanel.classList.contains('hidden')) startBtn.click();
    }
  });
  startBtn.addEventListener('click', () => {
    if (ended && !levelTransition) resetGame();
    levelTransition = false;
    beginLevel();
  });
  restartBtn.addEventListener('click', resetGame);

  resetGame();
})();
