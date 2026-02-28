const express = require('express');
const http = require('http');
const path = require('path');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const WORLD_WIDTH = 2200;
const WORLD_HEIGHT = 1400;
const PLAYER_RADIUS = 16;
const ZOMBIE_RADIUS = 15;

app.use(express.static(path.join(__dirname, 'public')));

const gameState = {
  players: {},
  bullets: [],
  zombies: [],
  score: 0,
  wave: 1,
  gameOver: false,
};

const spawnPoint = () => ({
  x: Math.random() * (WORLD_WIDTH - 200) + 100,
  y: Math.random() * (WORLD_HEIGHT - 200) + 100,
});

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const normalize = (x, y) => {
  const length = Math.hypot(x, y) || 1;
  return { x: x / length, y: y / length };
};

const spawnWave = () => {
  const targetCount = 8 + gameState.wave * 4;
  while (gameState.zombies.length < targetCount) {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;

    if (edge === 0) {
      x = Math.random() * WORLD_WIDTH;
      y = 20;
    } else if (edge === 1) {
      x = WORLD_WIDTH - 20;
      y = Math.random() * WORLD_HEIGHT;
    } else if (edge === 2) {
      x = Math.random() * WORLD_WIDTH;
      y = WORLD_HEIGHT - 20;
    } else {
      x = 20;
      y = Math.random() * WORLD_HEIGHT;
    }

    gameState.zombies.push({
      id: `${Date.now()}-${Math.random()}`,
      x,
      y,
      speed: 0.9 + Math.random() * 0.5 + gameState.wave * 0.06,
      hp: 2 + Math.floor(gameState.wave / 2),
    });
  }
};

const resetGame = () => {
  gameState.bullets = [];
  gameState.zombies = [];
  gameState.score = 0;
  gameState.wave = 1;
  gameState.gameOver = false;

  for (const player of Object.values(gameState.players)) {
    const point = spawnPoint();
    player.x = point.x;
    player.y = point.y;
    player.hp = 100;
    player.fireCooldown = 0;
  }

  spawnWave();
};

spawnWave();

io.on('connection', (socket) => {
  const point = spawnPoint();
  gameState.players[socket.id] = {
    id: socket.id,
    x: point.x,
    y: point.y,
    hp: 100,
    color: `hsl(${Math.floor(Math.random() * 360)}, 72%, 58%)`,
    name: `Player ${Object.keys(gameState.players).length + 1}`,
    input: { moveX: 0, moveY: 0, aimX: 1, aimY: 0, firing: false },
    fireCooldown: 0,
  };

  socket.emit('init', {
    id: socket.id,
    world: { width: WORLD_WIDTH, height: WORLD_HEIGHT },
  });

  socket.on('playerInput', (input) => {
    const player = gameState.players[socket.id];
    if (!player || gameState.gameOver) {
      return;
    }

    player.input = {
      moveX: Number(input.moveX) || 0,
      moveY: Number(input.moveY) || 0,
      aimX: Number(input.aimX) || 1,
      aimY: Number(input.aimY) || 0,
      firing: Boolean(input.firing),
    };
  });

  socket.on('restart', () => {
    resetGame();
  });

  socket.on('disconnect', () => {
    delete gameState.players[socket.id];
    if (Object.keys(gameState.players).length === 0) {
      resetGame();
    }
  });
});

const TICK_RATE = 1000 / 60;
setInterval(() => {
  if (gameState.gameOver) {
    io.emit('state', gameState);
    return;
  }

  const players = Object.values(gameState.players);

  for (const player of players) {
    const movement = normalize(player.input.moveX, player.input.moveY);
    const speed = 3.4;
    player.x = clamp(player.x + movement.x * speed, PLAYER_RADIUS, WORLD_WIDTH - PLAYER_RADIUS);
    player.y = clamp(player.y + movement.y * speed, PLAYER_RADIUS, WORLD_HEIGHT - PLAYER_RADIUS);

    if (player.fireCooldown > 0) {
      player.fireCooldown -= 1;
    }

    if (player.input.firing && player.fireCooldown <= 0) {
      const aim = normalize(player.input.aimX, player.input.aimY);
      gameState.bullets.push({
        id: `${player.id}-${Date.now()}-${Math.random()}`,
        ownerId: player.id,
        x: player.x + aim.x * (PLAYER_RADIUS + 4),
        y: player.y + aim.y * (PLAYER_RADIUS + 4),
        dx: aim.x,
        dy: aim.y,
        life: 42,
      });
      player.fireCooldown = 8;
    }
  }

  for (const bullet of gameState.bullets) {
    bullet.x += bullet.dx * 12;
    bullet.y += bullet.dy * 12;
    bullet.life -= 1;
  }

  gameState.bullets = gameState.bullets.filter(
    (bullet) =>
      bullet.life > 0 &&
      bullet.x >= 0 &&
      bullet.x <= WORLD_WIDTH &&
      bullet.y >= 0 &&
      bullet.y <= WORLD_HEIGHT,
  );

  for (const zombie of gameState.zombies) {
    if (players.length === 0) {
      continue;
    }

    let closest = players[0];
    let bestDistance = Infinity;
    for (const player of players) {
      const distance = (player.x - zombie.x) ** 2 + (player.y - zombie.y) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        closest = player;
      }
    }

    const dir = normalize(closest.x - zombie.x, closest.y - zombie.y);
    zombie.x += dir.x * zombie.speed;
    zombie.y += dir.y * zombie.speed;
  }

  for (const bullet of gameState.bullets) {
    for (const zombie of gameState.zombies) {
      if ((bullet.x - zombie.x) ** 2 + (bullet.y - zombie.y) ** 2 <= (ZOMBIE_RADIUS + 3) ** 2) {
        const prevHp = zombie.hp;
        zombie.hp -= 1;
        bullet.life = 0;
        if (prevHp > 0 && zombie.hp <= 0) {
          gameState.score += 10;
        }
      }
    }
  }

  gameState.zombies = gameState.zombies.filter((zombie) => zombie.hp > 0);
  gameState.bullets = gameState.bullets.filter((bullet) => bullet.life > 0);

  for (const zombie of gameState.zombies) {
    for (const player of players) {
      if ((player.x - zombie.x) ** 2 + (player.y - zombie.y) ** 2 <= (PLAYER_RADIUS + ZOMBIE_RADIUS - 4) ** 2) {
        player.hp -= 0.25;
      }
    }
  }

  if (players.some((player) => player.hp <= 0)) {
    gameState.gameOver = true;
  }

  if (gameState.zombies.length === 0) {
    gameState.wave += 1;
    spawnWave();
  }

  io.emit('state', gameState);
}, TICK_RATE);

server.listen(PORT, () => {
  console.log(`Boxhead multiplayer server running on http://localhost:${PORT}`);
});
