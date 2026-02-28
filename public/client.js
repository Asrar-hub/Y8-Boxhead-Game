const socket = io();
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const waveEl = document.getElementById('wave');
const scoreEl = document.getElementById('score');
const playersEl = document.getElementById('players');
const hpEl = document.getElementById('hp');
const gameOverEl = document.getElementById('game-over');
const restartBtn = document.getElementById('restart-btn');

const joystickZone = document.getElementById('joystick-zone');
const joystickKnob = document.getElementById('joystick-knob');
const fireBtn = document.getElementById('fire-btn');

let myId = null;
let world = { width: 2200, height: 1400 };
let gameState = { players: {}, bullets: [], zombies: [], score: 0, wave: 1, gameOver: false };

const input = {
  moveX: 0,
  moveY: 0,
  aimX: 1,
  aimY: 0,
  firing: false,
};

const pointerState = {
  joystickPointer: null,
  firePointer: null,
};

const resize = () => {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(window.innerWidth * dpr);
  canvas.height = Math.floor(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
};
resize();
window.addEventListener('resize', resize);

const getMyPlayer = () => gameState.players?.[myId];

const updateAim = (clientX, clientY) => {
  const me = getMyPlayer();
  if (!me) return;

  const camera = {
    x: me.x - window.innerWidth / 2,
    y: me.y - window.innerHeight / 2,
  };

  const worldX = clientX + camera.x;
  const worldY = clientY + camera.y;
  const dx = worldX - me.x;
  const dy = worldY - me.y;
  const length = Math.hypot(dx, dy) || 1;

  input.aimX = dx / length;
  input.aimY = dy / length;
};

const emitInput = () => {
  socket.emit('playerInput', input);
};

const joystickCenter = () => {
  const rect = joystickZone.getBoundingClientRect();
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, radius: rect.width / 2 };
};

const resetJoystick = () => {
  joystickKnob.style.transform = 'translate(-50%, -50%)';
  input.moveX = 0;
  input.moveY = 0;
};

joystickZone.addEventListener('pointerdown', (event) => {
  pointerState.joystickPointer = event.pointerId;
  joystickZone.setPointerCapture(event.pointerId);
});

joystickZone.addEventListener('pointermove', (event) => {
  if (pointerState.joystickPointer !== event.pointerId) return;

  const center = joystickCenter();
  const dx = event.clientX - center.x;
  const dy = event.clientY - center.y;
  const distance = Math.hypot(dx, dy);
  const max = center.radius - 24;
  const scale = distance > max ? max / distance : 1;
  const x = dx * scale;
  const y = dy * scale;

  joystickKnob.style.transform = `translate(calc(-50% + ${x}px), calc(-50% + ${y}px))`;
  input.moveX = x / max;
  input.moveY = y / max;
});

const releaseJoystick = (event) => {
  if (pointerState.joystickPointer !== event.pointerId) return;
  pointerState.joystickPointer = null;
  resetJoystick();
};

joystickZone.addEventListener('pointerup', releaseJoystick);
joystickZone.addEventListener('pointercancel', releaseJoystick);

fireBtn.addEventListener('pointerdown', (event) => {
  pointerState.firePointer = event.pointerId;
  fireBtn.setPointerCapture(event.pointerId);
  input.firing = true;
  updateAim(event.clientX, event.clientY);
});

const stopFiring = (event) => {
  if (pointerState.firePointer !== event.pointerId) return;
  pointerState.firePointer = null;
  input.firing = false;
};
fireBtn.addEventListener('pointerup', stopFiring);
fireBtn.addEventListener('pointercancel', stopFiring);

canvas.addEventListener('pointerdown', (event) => {
  updateAim(event.clientX, event.clientY);
  input.firing = true;
});
canvas.addEventListener('pointermove', (event) => {
  updateAim(event.clientX, event.clientY);
});
canvas.addEventListener('pointerup', () => {
  input.firing = false;
});

window.addEventListener('keydown', (event) => {
  if (event.key.toLowerCase() === 'w') input.moveY = -1;
  if (event.key.toLowerCase() === 's') input.moveY = 1;
  if (event.key.toLowerCase() === 'a') input.moveX = -1;
  if (event.key.toLowerCase() === 'd') input.moveX = 1;
  if (event.key === ' ') input.firing = true;
});

window.addEventListener('keyup', (event) => {
  if (event.key.toLowerCase() === 'w' || event.key.toLowerCase() === 's') input.moveY = 0;
  if (event.key.toLowerCase() === 'a' || event.key.toLowerCase() === 'd') input.moveX = 0;
  if (event.key === ' ') input.firing = false;
});

restartBtn.addEventListener('click', () => {
  socket.emit('restart');
});

socket.on('init', (payload) => {
  myId = payload.id;
  world = payload.world;
});

socket.on('state', (state) => {
  gameState = state;
  waveEl.textContent = String(state.wave);
  scoreEl.textContent = String(state.score);
  playersEl.textContent = String(Object.keys(state.players).length);

  const me = getMyPlayer();
  hpEl.textContent = me ? String(Math.max(0, Math.ceil(me.hp))) : '-';
  gameOverEl.classList.toggle('hidden', !state.gameOver);
});

setInterval(emitInput, 1000 / 30);

const draw = () => {
  requestAnimationFrame(draw);

  const me = getMyPlayer();
  if (!me) {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    return;
  }

  const camera = {
    x: me.x - window.innerWidth / 2,
    y: me.y - window.innerHeight / 2,
  };

  ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);

  ctx.strokeStyle = 'rgba(90,160,255,0.12)';
  const step = 80;
  for (let x = 0; x <= world.width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x - camera.x, -camera.y);
    ctx.lineTo(x - camera.x, world.height - camera.y);
    ctx.stroke();
  }
  for (let y = 0; y <= world.height; y += step) {
    ctx.beginPath();
    ctx.moveTo(-camera.x, y - camera.y);
    ctx.lineTo(world.width - camera.x, y - camera.y);
    ctx.stroke();
  }

  for (const bullet of gameState.bullets) {
    ctx.fillStyle = '#f9ec8f';
    ctx.beginPath();
    ctx.arc(bullet.x - camera.x, bullet.y - camera.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const zombie of gameState.zombies) {
    ctx.fillStyle = '#83f395';
    ctx.beginPath();
    ctx.arc(zombie.x - camera.x, zombie.y - camera.y, 15, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const player of Object.values(gameState.players)) {
    const isMe = player.id === myId;
    ctx.fillStyle = player.color;
    ctx.beginPath();
    ctx.arc(player.x - camera.x, player.y - camera.y, 16, 0, Math.PI * 2);
    ctx.fill();

    const lookX = (isMe ? input.aimX : (player.input && player.input.aimX) || 1) * 25;
    const lookY = (isMe ? input.aimY : (player.input && player.input.aimY) || 0) * 25;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(player.x - camera.x, player.y - camera.y);
    ctx.lineTo(player.x - camera.x + lookX, player.y - camera.y + lookY);
    ctx.stroke();

    ctx.fillStyle = '#fff';
    ctx.font = '12px sans-serif';
    ctx.fillText(player.name, player.x - camera.x - 22, player.y - camera.y - 24);
  }
};

draw();
