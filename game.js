// Uses global THREE from three.min.js

// --- Constants ---
const ARENA_SIZE = 24;
const ARENA_HEIGHT = 8;
const WALL_THICKNESS = 2;
const MOVE_SPEED = 0.18;
const TURN_SPEED = 0.04;
const ENEMY_MOVE_SPEED = 0.12;
const ENEMY_TURN_SPEED = 0.03;
const BULLET_SPEED = 1.2;
const BULLET_RANGE = 40;
const DAMAGE = 25;
const ENEMY_DAMAGE = 15;
const SHOOT_COOLDOWN_MS = 400;
const ENEMY_SHOOT_COOLDOWN_MS = 800;
const PLAYER_HEIGHT = 1.6;
const ENEMY_HEIGHT = 1.6;

// --- State ---
let scene, camera, renderer;
let arena, playerMesh, enemyMesh;
let player = { x: 0, z: 0, yaw: 0, health: 100 };
let enemy = { x: 8, z: 8, yaw: 0, health: 100 };
let keys = { up: false, down: false, left: false, right: false };
let projectiles = [];
let enemyProjectiles = [];
let lastShoot = 0;
let enemyLastShoot = 0;
let gameOver = false;
let raycaster, mouse;
let shootTarget = new THREE.Vector3(0, 0, -1);

// --- DOM ---
const startScreen = document.getElementById('start-screen');
const gameContainer = document.getElementById('game-container');
const gameOverEl = document.getElementById('game-over');
const gameOverTitle = document.getElementById('game-over-title');
const gameOverMessage = document.getElementById('game-over-message');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const playerHealthEl = document.getElementById('player-health');
const enemyHealthEl = document.getElementById('enemy-health');
const playerHpEl = document.getElementById('player-hp');
const enemyHpEl = document.getElementById('enemy-hp');

function init() {
  const canvas = document.getElementById('game-canvas');
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0a12);
  scene.fog = new THREE.Fog(0x0a0a12, 15, 45);

  camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(0, PLAYER_HEIGHT, 0);
  camera.rotation.order = 'YXZ';

  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  raycaster = new THREE.Raycaster();
  mouse = new THREE.Vector2(0, 0);

  buildArena();
  buildPlayerVisual();
  buildEnemy();
  addLights();

  window.addEventListener('resize', onResize);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  startBtn.addEventListener('click', beginGame);
  restartBtn.addEventListener('click', restartGame);

  animate();
}

function addLights() {
  const ambient = new THREE.AmbientLight(0x404060, 0.6);
  scene.add(ambient);

  const top = new THREE.DirectionalLight(0x88aaff, 0.9);
  top.position.set(0, 20, 0);
  top.castShadow = true;
  top.shadow.mapSize.width = 1024;
  top.shadow.mapSize.height = 1024;
  top.shadow.camera.near = 0.5;
  top.shadow.camera.far = 50;
  top.shadow.camera.left = -20;
  top.shadow.camera.right = 20;
  top.shadow.camera.top = 20;
  top.shadow.camera.bottom = -20;
  scene.add(top);

  const fill = new THREE.DirectionalLight(0x00ff88, 0.15);
  fill.position.set(-10, 5, -10);
  scene.add(fill);
}

function buildArena() {
  arena = new THREE.Group();

  const half = ARENA_SIZE / 2;
  const floorGeo = new THREE.PlaneGeometry(ARENA_SIZE + WALL_THICKNESS * 2, ARENA_SIZE + WALL_THICKNESS * 2);
  const floorMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a22,
    roughness: 0.9,
    metalness: 0.1,
  });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  arena.add(floor);

  const gridTex = new THREE.CanvasTexture(makeGridCanvas());
  gridTex.wrapS = gridTex.wrapT = THREE.RepeatWrapping;
  gridTex.repeat.set(6, 6);
  const floorGrid = new THREE.Mesh(
    new THREE.PlaneGeometry(ARENA_SIZE, ARENA_SIZE),
    new THREE.MeshStandardMaterial({
      color: 0x16161e,
      map: gridTex,
      transparent: true,
      opacity: 0.9,
      roughness: 0.95,
      metalness: 0,
    })
  );
  floorGrid.rotation.x = -Math.PI / 2;
  floorGrid.receiveShadow = true;
  arena.add(floorGrid);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0x252530,
    roughness: 0.8,
    metalness: 0.2,
  });

  const wallHeight = ARENA_HEIGHT;
  const thick = WALL_THICKNESS;

  const walls = [
    { size: [ARENA_SIZE + thick * 2, wallHeight, thick], pos: [0, wallHeight / 2, -half - thick / 2] },
    { size: [ARENA_SIZE + thick * 2, wallHeight, thick], pos: [0, wallHeight / 2, half + thick / 2] },
    { size: [thick, wallHeight, ARENA_SIZE + thick * 2], pos: [-half - thick / 2, wallHeight / 2, 0] },
    { size: [thick, wallHeight, ARENA_SIZE + thick * 2], pos: [half + thick / 2, wallHeight / 2, 0] },
  ];

  walls.forEach(({ size, pos }) => {
    const g = new THREE.BoxGeometry(size[0], size[1], size[2]);
    const m = new THREE.Mesh(g, wallMat);
    m.position.set(pos[0], pos[1], pos[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    arena.add(m);
  });

  scene.add(arena);
}

function makeGridCanvas() {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0e0e14';
  ctx.fillRect(0, 0, s, s);
  ctx.strokeStyle = 'rgba(0, 255, 136, 0.12)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= s; i += 16) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(s, i);
    ctx.stroke();
  }
  return c;
}

function buildPlayerVisual() {
  playerMesh = new THREE.Group();
  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(0.15, 0.15, 0.5),
    new THREE.MeshStandardMaterial({ color: 0x333340 })
  );
  gun.position.set(0.25, -0.2, -0.4);
  gun.rotation.y = Math.PI / 2;
  playerMesh.add(gun);
  playerMesh.visible = false;
  scene.add(playerMesh);
}

function buildEnemy() {
  enemyMesh = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.35, 0.9, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0xcc2244, roughness: 0.7, metalness: 0.2 })
  );
  body.castShadow = true;
  enemyMesh.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.25, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xaa1133 })
  );
  head.position.y = 0.7;
  head.castShadow = true;
  enemyMesh.add(head);

  const gun = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.12, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x222230 })
  );
  gun.position.set(0.3, 0.2, -0.35);
  gun.rotation.y = Math.PI / 2;
  enemyMesh.add(gun);

  scene.add(enemyMesh);
}

function addBullet(x, z, yaw, isEnemy) {
  const geometry = new THREE.SphereGeometry(0.08, 6, 6);
  const material = new THREE.MeshBasicMaterial({
    color: isEnemy ? 0xff3366 : 0x00ff88,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, PLAYER_HEIGHT - 0.2, z);
  mesh.userData = { yaw, isEnemy, dist: 0 };
  scene.add(mesh);

  if (isEnemy) {
    enemyProjectiles.push(mesh);
  } else {
    projectiles.push(mesh);
  }
}

function updatePlayer(dt) {
  const cos = Math.cos(player.yaw);
  const sin = Math.sin(player.yaw);
  let dx = 0, dz = 0;
  if (keys.up) {
    dx -= sin;
    dz -= cos;
  }
  if (keys.down) {
    dx += sin;
    dz += cos;
  }
  if (keys.left) player.yaw += TURN_SPEED;
  if (keys.right) player.yaw -= TURN_SPEED;

  if (dx !== 0 || dz !== 0) {
    const len = Math.sqrt(dx * dx + dz * dz);
    dx = (dx / len) * MOVE_SPEED;
    dz = (dz / len) * MOVE_SPEED;
    const nx = player.x + dx;
    const nz = player.z + dz;
    if (inArena(nx, nz)) {
      player.x = nx;
      player.z = nz;
    }
  }

  camera.position.set(player.x, PLAYER_HEIGHT, player.z);
  camera.rotation.y = player.yaw;
  camera.rotation.x = 0;
  camera.rotation.z = 0;
}

function updateEnemy(dt) {
  const dx = player.x - enemy.x;
  const dz = player.z - enemy.z;
  const dist = Math.sqrt(dx * dx + dz * dz) || 0.001;
  const targetYaw = Math.atan2(-dx, -dz);

  let dyaw = targetYaw - enemy.yaw;
  while (dyaw > Math.PI) dyaw -= Math.PI * 2;
  while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  enemy.yaw += THREE.MathUtils.clamp(dyaw, -ENEMY_TURN_SPEED, ENEMY_TURN_SPEED);

  const moveDist = Math.min(ENEMY_MOVE_SPEED, Math.max(0, dist - 6));
  if (moveDist > 0 && dist > 3) {
    const nx = enemy.x + (-Math.sin(enemy.yaw) * moveDist);
    const nz = enemy.z + (-Math.cos(enemy.yaw) * moveDist);
    if (inArena(nx, nz)) {
      enemy.x = nx;
      enemy.z = nz;
    }
  }

  enemyMesh.position.set(enemy.x, 0, enemy.z);
  enemyMesh.rotation.y = enemy.yaw;

  const now = performance.now();
  if (now - enemyLastShoot >= ENEMY_SHOOT_COOLDOWN_MS && dist < 18) {
    addBullet(enemy.x, enemy.z, enemy.yaw, true);
    enemyLastShoot = now;
  }
}

function inArena(x, z) {
  const h = ARENA_SIZE / 2 - 0.5;
  return Math.abs(x) <= h && Math.abs(z) <= h;
}

function updateProjectiles(dt) {
  const toRemove = [];
  projectiles.forEach((mesh) => {
    const u = mesh.userData;
    const dx = -Math.sin(u.yaw) * BULLET_SPEED;
    const dz = -Math.cos(u.yaw) * BULLET_SPEED;
    mesh.position.x += dx;
    mesh.position.z += dz;
    u.dist += BULLET_SPEED;

    if (u.dist >= BULLET_RANGE) {
      toRemove.push(mesh);
      return;
    }

    const dist = Math.hypot(mesh.position.x - enemy.x, mesh.position.z - enemy.z);
    if (dist < 0.8) {
      enemy.health = Math.max(0, enemy.health - DAMAGE);
      toRemove.push(mesh);
    }
  });
  toRemove.forEach((m) => {
    scene.remove(m);
    projectiles = projectiles.filter((p) => p !== m);
  });

  const toRemoveE = [];
  enemyProjectiles.forEach((mesh) => {
    const u = mesh.userData;
    const dx = -Math.sin(u.yaw) * BULLET_SPEED;
    const dz = -Math.cos(u.yaw) * BULLET_SPEED;
    mesh.position.x += dx;
    mesh.position.z += dz;
    u.dist += BULLET_SPEED;

    if (u.dist >= BULLET_RANGE) {
      toRemoveE.push(mesh);
      return;
    }

    const dist = Math.hypot(mesh.position.x - player.x, mesh.position.z - player.z);
    if (dist < 0.6) {
      player.health = Math.max(0, player.health - ENEMY_DAMAGE);
      toRemoveE.push(mesh);
    }
  });
  toRemoveE.forEach((m) => {
    scene.remove(m);
    enemyProjectiles = enemyProjectiles.filter((p) => p !== m);
  });
}

function updateHUD() {
  const p = Math.max(0, player.health);
  const e = Math.max(0, enemy.health);
  playerHealthEl.style.width = p + '%';
  enemyHealthEl.style.width = e + '%';
  playerHpEl.textContent = Math.ceil(p);
  enemyHpEl.textContent = Math.ceil(e);
}

function checkGameOver() {
  if (gameOver) return;
  if (player.health <= 0) {
    gameOver = true;
    endGame(false);
  } else if (enemy.health <= 0) {
    gameOver = true;
    endGame(true);
  }
}

function beginGame() {
  startScreen.classList.add('hidden');
  gameContainer.classList.remove('hidden');
  gameOver = false;
  player = { x: 0, z: 0, yaw: 0, health: 100 };
  enemy = { x: 8, z: 8, yaw: Math.PI / 4, health: 100 };
  projectiles.forEach((m) => scene.remove(m));
  enemyProjectiles.forEach((m) => scene.remove(m));
  projectiles = [];
  enemyProjectiles = [];
  lastShoot = 0;
  enemyLastShoot = 0;
  updateHUD();
  gameOverEl.classList.add('hidden');
  document.getElementById('game-canvas')?.requestPointerLock?.();
}

function endGame(won) {
  gameOverEl.classList.remove('hidden');
  gameOverTitle.textContent = won ? 'Victory' : 'Defeat';
  gameOverTitle.className = won ? 'win' : 'lose';
  gameOverMessage.textContent = won
    ? 'You eliminated the opponent.'
    : 'You were eliminated.';
  document.exitPointerLock?.();
}

function restartGame() {
  gameOverEl.classList.add('hidden');
  beginGame();
}

function onKeyDown(e) {
  if (gameOver) return;
  switch (e.code) {
    case 'ArrowUp':
      keys.up = true;
      e.preventDefault();
      break;
    case 'ArrowDown':
      keys.down = true;
      e.preventDefault();
      break;
    case 'ArrowLeft':
      keys.left = true;
      e.preventDefault();
      break;
    case 'ArrowRight':
      keys.right = true;
      e.preventDefault();
      break;
    case 'Space':
      e.preventDefault();
      const now = performance.now();
      if (now - lastShoot >= SHOOT_COOLDOWN_MS) {
        addBullet(player.x, player.z, player.yaw, false);
        lastShoot = now;
      }
      break;
  }
}

function onKeyUp(e) {
  switch (e.code) {
    case 'ArrowUp':
      keys.up = false;
      break;
    case 'ArrowDown':
      keys.down = false;
      break;
    case 'ArrowLeft':
      keys.left = false;
      break;
    case 'ArrowRight':
      keys.right = false;
      break;
  }
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

let lastTime = performance.now();
function animate() {
  requestAnimationFrame(animate);
  const now = performance.now();
  const dt = Math.min((now - lastTime) / 1000, 0.1);
  lastTime = now;

  if (gameContainer.classList.contains('hidden')) {
    renderer.render(scene, camera);
    return;
  }

  if (!gameOver) {
    updatePlayer(dt);
    updateEnemy(dt);
    updateProjectiles(dt);
    updateHUD();
    checkGameOver();
  }

  renderer.render(scene, camera);
}

init();
