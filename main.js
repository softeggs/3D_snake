import * as THREE from 'three';

const GRID_SIZE = 12;
const CELL_SIZE = 1;
const INITIAL_INTERVAL = 360;
const MIN_INTERVAL = 140;
const SPEED_STEP = 12;
const CAMERA_SMOOTHING = 8;

const canvas = document.getElementById('game');
const scoreEl = document.getElementById('score');
const lengthEl = document.getElementById('length');
const speedEl = document.getElementById('speed');
const overlayEl = document.getElementById('overlay');
const overlayTitleEl = document.getElementById('overlay-title');
const overlayTextEl = document.getElementById('overlay-text');
const restartBtn = document.getElementById('restart-btn');

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x050b14);
scene.fog = new THREE.Fog(0x050b14, 22, 38);

const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(14, 12, 14);

scene.add(new THREE.AmbientLight(0xffffff, 1.6));

const light = new THREE.DirectionalLight(0xaed8ff, 1.25);
light.position.set(8, 12, 6);
scene.add(light);

const gridHelper = new THREE.GridHelper(GRID_SIZE * CELL_SIZE, GRID_SIZE, 0x2f8fff, 0x1b3754);
gridHelper.position.y = -GRID_SIZE / 2;
scene.add(gridHelper);

const boundary = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(GRID_SIZE, GRID_SIZE, GRID_SIZE)),
  new THREE.LineBasicMaterial({ color: 0x2d86ff, transparent: true, opacity: 0.45 })
);
scene.add(boundary);

const starPositions = [];
for (let i = 0; i < 120; i++) {
  starPositions.push((Math.random() - 0.5) * 70, (Math.random() - 0.5) * 70, (Math.random() - 0.5) * 70);
}
const starField = new THREE.Points(
  new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3)),
  new THREE.PointsMaterial({ color: 0x8ac6ff, size: 0.06, transparent: true, opacity: 0.75 })
);
scene.add(starField);

const snakeGroup = new THREE.Group();
scene.add(snakeGroup);

const foodGeometry = new THREE.IcosahedronGeometry(0.32, 0);
const foodMaterial = new THREE.MeshStandardMaterial({
  color: 0xffb347,
  emissive: 0xff7a00,
  emissiveIntensity: 0.65,
  metalness: 0.1,
  roughness: 0.45,
});
const foodMesh = new THREE.Mesh(foodGeometry, foodMaterial);
scene.add(foodMesh);

const snakeGeometry = new THREE.BoxGeometry(0.84, 0.84, 0.84);
const headMaterial = new THREE.MeshStandardMaterial({ color: 0x53f2a4, emissive: 0x184c37, roughness: 0.4 });
const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x35c8ff, emissive: 0x10354f, roughness: 0.5 });

const directionMap = {
  KeyW: new THREE.Vector3(0, 0, -1),
  KeyS: new THREE.Vector3(0, 0, 1),
  KeyA: new THREE.Vector3(-1, 0, 0),
  KeyD: new THREE.Vector3(1, 0, 0),
  KeyQ: new THREE.Vector3(0, 1, 0),
  KeyE: new THREE.Vector3(0, -1, 0),
};

let snake = [];
let previousSnake = [];
let segmentMeshes = [];
let direction = new THREE.Vector3(1, 0, 0);
let nextDirection = direction.clone();
let food = new THREE.Vector3();
let score = 0;
let moveInterval = INITIAL_INTERVAL;
let accumulator = 0;
let paused = false;
let gameOver = false;
let pulseTime = 0;
const cameraTarget = new THREE.Vector3();
const cameraLookAt = new THREE.Vector3();

function cloneSnakeState(source) {
  return source.map((segment) => segment.clone());
}

function randomCell() {
  const half = GRID_SIZE / 2;
  return new THREE.Vector3(
    Math.floor(Math.random() * GRID_SIZE) - half + 0.5,
    Math.floor(Math.random() * GRID_SIZE) - half + 0.5,
    Math.floor(Math.random() * GRID_SIZE) - half + 0.5
  );
}

function sameCell(a, b) {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}

function isReverse(next, current) {
  return next.x === -current.x && next.y === -current.y && next.z === -current.z;
}

function toWorld(vec) {
  return new THREE.Vector3(vec.x * CELL_SIZE, vec.y * CELL_SIZE, vec.z * CELL_SIZE);
}

function ensureSegmentMeshes() {
  while (segmentMeshes.length < snake.length) {
    const mesh = new THREE.Mesh(snakeGeometry, bodyMaterial);
    snakeGroup.add(mesh);
    segmentMeshes.push(mesh);
  }
}

function syncSnakeMeshesImmediate() {
  ensureSegmentMeshes();

  for (let i = 0; i < segmentMeshes.length; i++) {
    const mesh = segmentMeshes[i];
    if (i < snake.length) {
      mesh.visible = true;
      mesh.material = i === 0 ? headMaterial : bodyMaterial;
      mesh.position.copy(toWorld(snake[i]));
      mesh.scale.setScalar(i === 0 ? 1.08 : 1);
    } else {
      mesh.visible = false;
    }
  }
}

function renderSnake(alpha) {
  ensureSegmentMeshes();

  for (let i = 0; i < segmentMeshes.length; i++) {
    const mesh = segmentMeshes[i];
    if (i >= snake.length) {
      mesh.visible = false;
      continue;
    }

    mesh.visible = true;
    mesh.material = i === 0 ? headMaterial : bodyMaterial;

    const current = snake[i];
    const fallback = snake[Math.min(i + 1, snake.length - 1)] ?? current;
    const previous = previousSnake[i] ?? fallback;

    const from = toWorld(previous);
    const to = toWorld(current);

    mesh.position.lerpVectors(from, to, alpha);
    mesh.scale.setScalar(i === 0 ? 1.08 + Math.sin(pulseTime * 8) * 0.03 : 1);
  }
}

function spawnFood() {
  do {
    food = randomCell();
  } while (snake.some((segment) => sameCell(segment, food)));
  foodMesh.position.copy(toWorld(food));
}

function updateHud() {
  scoreEl.textContent = String(score);
  lengthEl.textContent = String(snake.length);
  speedEl.textContent = `${(INITIAL_INTERVAL / moveInterval).toFixed(1)}x`;
}

function setOverlay(show, title = '', text = '') {
  overlayEl.classList.toggle('hidden', !show);
  overlayTitleEl.textContent = title;
  overlayTextEl.textContent = text;
}

function resetGame() {
  snake = [
    new THREE.Vector3(-1.5, 0.5, 0.5),
    new THREE.Vector3(-2.5, 0.5, 0.5),
    new THREE.Vector3(-3.5, 0.5, 0.5),
  ];
  previousSnake = cloneSnakeState(snake);
  direction = new THREE.Vector3(1, 0, 0);
  nextDirection = direction.clone();
  score = 0;
  moveInterval = INITIAL_INTERVAL;
  accumulator = 0;
  paused = false;
  gameOver = false;
  pulseTime = 0;
  syncSnakeMeshesImmediate();
  spawnFood();
  updateHud();
  setOverlay(false);
}

function endGame(reason) {
  gameOver = true;
  paused = true;
  setOverlay(true, '游戏结束', `${reason}，最终分数 ${score}`);
}

function step() {
  previousSnake = cloneSnakeState(snake);
  direction = nextDirection.clone();
  const newHead = snake[0].clone().add(direction);
  const half = GRID_SIZE / 2;

  if (
    newHead.x < -half + 0.5 || newHead.x > half - 0.5 ||
    newHead.y < -half + 0.5 || newHead.y > half - 0.5 ||
    newHead.z < -half + 0.5 || newHead.z > half - 0.5
  ) {
    endGame('撞墙了');
    return;
  }

  if (snake.some((segment) => sameCell(segment, newHead))) {
    endGame('撞到自己了');
    return;
  }

  snake.unshift(newHead);

  if (sameCell(newHead, food)) {
    score += 10;
    moveInterval = Math.max(MIN_INTERVAL, moveInterval - SPEED_STEP);
    if (previousSnake.length < snake.length) {
      previousSnake.push(previousSnake[previousSnake.length - 1].clone());
    }
    spawnFood();
  } else {
    snake.pop();
  }

  updateHud();
}

function updateCamera(delta, alpha) {
  if (!snake[0]) return;

  const previousHead = previousSnake[0] ?? snake[0];
  const interpolatedHead = new THREE.Vector3().lerpVectors(toWorld(previousHead), toWorld(snake[0]), alpha);
  const dir = direction.clone().normalize();
  const offset = new THREE.Vector3(5.8, 4.6, 5.8).add(dir.clone().multiplyScalar(1.8));

  cameraTarget.copy(interpolatedHead).add(offset);
  camera.position.lerp(cameraTarget, 1 - Math.exp(-delta * CAMERA_SMOOTHING));

  cameraLookAt.copy(interpolatedHead);
  camera.lookAt(cameraLookAt);
}

function animateFood(delta) {
  pulseTime += delta;
  foodMesh.rotation.y += delta * 1.25;
  foodMesh.rotation.x += delta * 0.55;
  const scale = 1 + Math.sin(pulseTime * 3.2) * 0.1;
  foodMesh.scale.setScalar(scale);
}

const clock = new THREE.Clock();
function animate() {
  const delta = Math.min(clock.getDelta(), 0.05);
  accumulator += delta * 1000;

  if (!paused && !gameOver) {
    while (accumulator >= moveInterval) {
      accumulator -= moveInterval;
      step();
      if (gameOver) break;
    }
  }

  const alpha = paused || gameOver ? 1 : THREE.MathUtils.clamp(accumulator / moveInterval, 0, 1);

  animateFood(delta);
  renderSnake(alpha);
  updateCamera(delta, alpha);
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (event) => {
  if (event.code === 'Space') {
    paused = !paused;
    if (paused && !gameOver) setOverlay(true, '已暂停', '按空格继续，或按 R 重开');
    if (!paused && !gameOver) setOverlay(false);
    return;
  }

  if (event.code === 'KeyR') {
    resetGame();
    return;
  }

  const mapped = directionMap[event.code];
  if (!mapped || gameOver) return;
  if (!isReverse(mapped, direction)) {
    nextDirection = mapped.clone();
  }
});

restartBtn.addEventListener('click', resetGame);

resetGame();
animate();
