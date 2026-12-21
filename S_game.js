const counterDOM = document.getElementById('counter');  
const endDOM = document.getElementById('end');  

// Animation frame id and game state
let rafId = null;
let gameOver = false;

function endGame() {
  // show end screen and stop the animation loop
  endDOM.style.visibility = 'visible';
  gameOver = true;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = null;
  }
  // Always play game-over sound (collision)
  try {
    playSfx('sfxCollision');
  } catch(e) {
    // fallback: play web audio directly if playSfx fails
    if (typeof playWebAudioSfx === 'function') playWebAudioSfx('sfxCollision');
  }
}

const scene = new THREE.Scene();

const distance = 500;
const camera = new THREE.OrthographicCamera( window.innerWidth/-2, window.innerWidth/2, window.innerHeight / 2, window.innerHeight / -2, 0.1, 10000 );

camera.rotation.x = 50*Math.PI/180;
camera.rotation.y = 20*Math.PI/180;
camera.rotation.z = 10*Math.PI/180;

const initialCameraPositionY = -Math.tan(camera.rotation.x)*distance;
const initialCameraPositionX = Math.tan(camera.rotation.y)*Math.sqrt(distance**2 + initialCameraPositionY**2);
camera.position.y = initialCameraPositionY;
camera.position.x = initialCameraPositionX;
camera.position.z = distance;

const zoom = 2;

const chickenSize = 15;

const positionWidth = 42;
const columns = 17;
const boardWidth = positionWidth*columns;

const stepTime = 200; // Miliseconds it takes for the chicken to take a step forward, backward, left or right

// Difficulty settings: easy, medium, hard
let difficulty = 'medium';
const difficultySettings = {
  easy:  { speedMultiplier: 0.8, carCountRange: [1,2], truckCountRange: [0,1], treeCountRange: [1,2], stepTime: 260 },
  medium:{ speedMultiplier: 1.0, carCountRange: [2,3], truckCountRange: [1,2], treeCountRange: [2,3], stepTime: 200 },
  hard:  { speedMultiplier: 1.4, carCountRange: [3,4], truckCountRange: [2,3], treeCountRange: [3,4], stepTime: 140 }
};

let lanes;
let currentLane;
let currentColumn;

let previousTimestamp;
let startMoving;
let moves;
let stepStartTimestamp;

const carFrontTexture = new Texture(40,80,[{x: 0, y: 10, w: 30, h: 60 }]);
const carBackTexture = new Texture(40,80,[{x: 10, y: 10, w: 30, h: 60 }]);
const carRightSideTexture = new Texture(110,40,[{x: 10, y: 0, w: 50, h: 30 }, {x: 70, y: 0, w: 30, h: 30 }]);
const carLeftSideTexture = new Texture(110,40,[{x: 10, y: 10, w: 50, h: 30 }, {x: 70, y: 10, w: 30, h: 30 }]);

const truckFrontTexture = new Texture(30,30,[{x: 15, y: 0, w: 10, h: 30 }]);
const truckRightSideTexture = new Texture(25,30,[{x: 0, y: 15, w: 10, h: 10 }]);
const truckLeftSideTexture = new Texture(25,30,[{x: 0, y: 5, w: 10, h: 10 }]);

const generateLanes = () => [-9,-8,-7,-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6,7,8,9].map((index) => {
  const lane = new Lane(index);
  lane.mesh.position.y = index*positionWidth*zoom;
  scene.add( lane.mesh );
  return lane;
}).filter((lane) => lane.index >= 0);

const addLane = () => {
  const index = lanes.length;
  const lane = new Lane(index);
  lane.mesh.position.y = index*positionWidth*zoom;
  scene.add(lane.mesh);
  lanes.push(lane);
}

const chicken = new Chicken();
scene.add( chicken );

const hemiLight = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.6);
scene.add(hemiLight)

const initialDirLightPositionX = -100;
const initialDirLightPositionY = -100;
const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
dirLight.position.set(initialDirLightPositionX, initialDirLightPositionY, 200);
dirLight.castShadow = true;
dirLight.target = chicken;
scene.add(dirLight);

dirLight.shadow.mapSize.width = 2048;
dirLight.shadow.mapSize.height = 2048;
var d = 500;
dirLight.shadow.camera.left = - d;
dirLight.shadow.camera.right = d;
dirLight.shadow.camera.top = d;
dirLight.shadow.camera.bottom = - d;

// var helper = new THREE.CameraHelper( dirLight.shadow.camera );
// var helper = new THREE.CameraHelper( camera );
// scene.add(helper)

const backLight = new THREE.DirectionalLight(0x000000, .4);
backLight.position.set(200, 200, 50);
backLight.castShadow = true;
scene.add(backLight)

// Day / Night mode
let timeOfDay = 'day'; // 'day' or 'night'
function applyTimeOfDay(mode) {
  timeOfDay = mode;
  if (mode === 'night') {
    // darker background, bluish tint
    if (renderer && typeof renderer.setClearColor === 'function') renderer.setClearColor(new THREE.Color(0x071028));
    if (scene) scene.background = new THREE.Color(0x071028);
    if (hemiLight) { hemiLight.intensity = 0.15; hemiLight.color = new THREE.Color(0x99aaff); }
    if (dirLight)  { dirLight.intensity = 0.18; dirLight.color = new THREE.Color(0x88aaff); }
    if (backLight) { backLight.intensity = 0.12; backLight.color = new THREE.Color(0x334466); }
    // tint the chicken tail slightly (if present)
    try { if (chicken && chicken.bigTail) chicken.bigTail.traverse && chicken.bigTail.traverse((m) => { if (m.material && m.material.color) m.material.color.multiplyScalar(0.8); }); } catch(e){}
  } else {
    // day
    if (renderer && typeof renderer.setClearColor === 'function') renderer.setClearColor(new THREE.Color(0xcceaff));
    if (scene) scene.background = new THREE.Color(0xcceaff);
    if (hemiLight) { hemiLight.intensity = 0.6; hemiLight.color = new THREE.Color(0xffffff); }
    if (dirLight)  { dirLight.intensity = 0.6; dirLight.color = new THREE.Color(0xffffff); }
    if (backLight) { backLight.intensity = 0.4; backLight.color = new THREE.Color(0x000000); }
    try { if (chicken && chicken.bigTail) chicken.bigTail.traverse && chicken.bigTail.traverse((m) => { if (m.material && m.material.color) m.material.color.multiplyScalar(1.0); }); } catch(e){}
  }
  // update HUD label if present
  const el = document.getElementById('hud-timeofday'); if (el) el.innerText = mode.charAt(0).toUpperCase() + mode.slice(1);
  // toggle vehicle lights
  setVehicleLights(mode === 'night');
}

function setVehicleLights(on) {
  try {
    lanes && lanes.forEach(lane => {
      if (lane.vechicles && lane.vechicles.length) {
        lane.vechicles.forEach(v => {
          if (v && v.lights) {
            (v.lights.front || []).forEach(l => l.visible = on);
            (v.lights.rear  || []).forEach(l => l.visible = on);
          }
        });
      }
    });
  } catch(e) {}
}

const laneTypes = ['car', 'truck', 'forest'];
const laneSpeeds = [2, 2.5, 3];
// vehicle colors: red, yellow, green, plus several blue variants
const vechicleColors = [0xa52523, 0xbdb638, 0x78b14b, 0x3b82f6, 0x2563eb, 0x1e40af, 0x60a5fa];
const threeHeights = [20,45,60];

const initaliseValues = () => {
  lanes = generateLanes()

  currentLane = 0;
  currentColumn = Math.floor(columns/2);

  previousTimestamp = null;

  startMoving = false;
  moves = [];
  stepStartTimestamp;

  chicken.position.x = 0;
  chicken.position.y = 0;

  camera.position.y = initialCameraPositionY;
  camera.position.x = initialCameraPositionX;

  dirLight.position.x = initialDirLightPositionX;
  dirLight.position.y = initialDirLightPositionY;
}

initaliseValues();

const renderer = new THREE.WebGLRenderer({
  alpha: true,
  antialias: true
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setSize( window.innerWidth, window.innerHeight );
document.body.appendChild( renderer.domElement );


// Game statistics
let highScore = 0;
let attempts = 0;
let deaths = 0;
let lastScore = 0;
let totalScore = 0;
function getAverageScore() {
  return attempts > 0 ? Math.round(totalScore / attempts) : 0;
}

// SFX audio and HUD (no background music)
const audioState = {
  sfxCollision: null,
  sfxStep: null,
  sfxVolume: 0.9,
  audioContext: null,
  useFallback: false
};

function initWebAudio() {
  if (audioState.audioContext) return;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  audioState.audioContext = ctx;
}

function playWebAudioSfx(name) {
  try {
    if (!audioState.audioContext) initWebAudio();
    const ctx = audioState.audioContext;
    const now = ctx.currentTime;
    if (name === 'sfxStep') {
      const g = ctx.createGain(); g.gain.value = audioState.sfxVolume; g.connect(ctx.destination);
      const osc = ctx.createOscillator(); osc.frequency.value = 900; osc.connect(g); osc.start(now); osc.stop(now + 0.16);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    } else if (name === 'sfxCollision') {
      const bufferSize = ctx.sampleRate * 0.4;
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize / 8));
      const noise = ctx.createBufferSource(); noise.buffer = buffer;
      const ng = ctx.createGain(); ng.gain.value = audioState.sfxVolume; noise.connect(ng); ng.connect(ctx.destination);
      noise.start(now); noise.stop(now + 0.4);
    }
  } catch(e){}
}

function initAudio() {
  audioState.sfxCollision = new Audio('assets/audio/collision.wav');
  audioState.sfxCollision.volume = audioState.sfxVolume;
  audioState.sfxStep = new Audio('assets/audio/step.wav');
  audioState.sfxStep.volume = audioState.sfxVolume;
  function markFallback() { if (!audioState.useFallback) { audioState.useFallback = true; try { initWebAudio(); } catch(e){} } }
  [audioState.sfxCollision, audioState.sfxStep].forEach(a => { if (!a) return; a.addEventListener('error', markFallback); a.addEventListener('stalled', markFallback); });
}

function playSfx(name) {
  if (audioState.useFallback) { playWebAudioSfx(name); return; }
  const src = audioState[name];
  if (!src) { playWebAudioSfx(name); return; }
  try { const node = src.cloneNode(); node.volume = audioState.sfxVolume; node.play().catch(() => playWebAudioSfx(name)); } catch(e){ playWebAudioSfx(name); }
}
function createHud() {
  const hud = document.createElement('div');
  hud.id = 'game-hud';
  hud.style.position = 'fixed';
  hud.style.right = '2px';
  hud.style.top = '2px';
  hud.style.padding = '4px';
  hud.style.background = 'rgba(0,0,0,0.4)';
  hud.style.color = '#fff';
  hud.style.fontFamily = 'Segoe UI, Tahoma, sans-serif';
  hud.style.zIndex = 9999;
  hud.style.borderRadius = '8px';
  hud.style.backdropFilter = 'blur(4px)';

  hud.innerHTML = `
  <div style="display:flex;flex-direction:row;gap:6px;align-items:flex-start;min-width:200px">
    <!-- Scoreboard column -->
    <div style="display:flex;flex-direction:column;gap:4px;min-width:140px">
      <strong style="font-size:16px">Scoreboard</strong>
      <div id="hud-score" style="font-size:18px;font-weight:bold;">0</div>
      <div id="hud-highscore" style="font-size:12px">High Score: 0</div>
      <div id="hud-attempts" style="font-size:12px">Attempts: 0</div>
      <div id="hud-deaths" style="font-size:12px">Deaths: 0</div>
      <div id="hud-lastscore" style="font-size:12px">Last Score: 0</div>
      <div id="hud-avgscore" style="font-size:12px">Avg Score: 0</div>

      <!-- Time controls -->
      <div style="display:flex;gap:6px;margin-top:80px;align-items:center;">
        <span style="font-size:12px;margin-right:4px">Time:</span>
        <button id="time-day" style="padding:4px 6px;border-radius:4px;">Day</button>
        <button id="time-night" style="padding:4px 6px;border-radius:4px;">Night</button>
        <div id="hud-timeofday" style="margin-left:6px;font-size:12px">Day</div>
      </div>
    </div>

    <!-- Compass + Traffic Signs column -->
    <div style="display:flex;flex-direction:column;align-items:center;">
      <div id="hud-compass" style="width:72px;height:72px;display:flex;align-items:center;justify-content:center;position:relative;">
        <div style="position:absolute;inset:0;border-radius:50%;background:rgba(255,255,255,0.04);display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 6px rgba(0,0,0,0.2);">
          <svg viewBox="0 0 100 100" width="64" height="64" style="display:block">
            <circle cx="50" cy="50" r="46" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2"/>
            <text x="50" y="18" fill="#fff" font-size="10" text-anchor="middle">N</text>
            <text x="82" y="54" fill="#fff" font-size="10" text-anchor="middle">E</text>
            <text x="50" y="90" fill="#fff" font-size="10" text-anchor="middle">S</text>
            <text x="18" y="54" fill="#fff" font-size="10" text-anchor="middle">W</text>
            <g id="compass-arrow" transform="translate(50,50)"> <path d="M0,-30 L6,0 L0,-8 L-6,0 Z" fill="#ffd700" stroke="#b37f00" stroke-width="0.8" /> </g>
          </svg>
        </div>
      </div>

      <!-- Traffic signs -->
      <div id="hud-signs" style="display:flex;flex-direction:column;gap:6px;margin-top:6px;">
        <span class="hud-sign" title="Traffic Light" style="cursor:pointer;font-size:20px;">🚦</span>
        <span class="hud-sign" title="Stop Sign" style="cursor:pointer;font-size:20px;">🛑</span>
        <span class="hud-sign" title="Warning" style="cursor:pointer;font-size:20px;">⚠️</span>
        <span class="hud-sign" title="Pedestrian Crossing" style="cursor:pointer;font-size:20px;">🚸</span>
        <span class="hud-sign" title="No Entry" style="cursor:pointer;font-size:20px;">⛔</span>
        <span class="hud-sign" title="Finish" style="cursor:pointer;font-size:20px;">🏁</span>
      </div>
    </div>
  </div>
  `;

  document.body.appendChild(hud);
  // helpers to update stats
  window.updateHudScore = function(value) {
    const el = document.getElementById('hud-score');
    if (el) el.innerText = String(value);
  }
  window.updateHudHighScore = function(value) {
    const el = document.getElementById('hud-highscore');
    if (el) el.innerText = 'High Score: ' + String(value);
  }
  window.updateHudAttempts = function(value) {
    const el = document.getElementById('hud-attempts');
    if (el) el.innerText = 'Attempts: ' + String(value);
  }
  window.updateHudDeaths = function(value) {
    const el = document.getElementById('hud-deaths');
    if (el) el.innerText = 'Deaths: ' + String(value);
  }
  window.updateHudLastScore = function(value) {
    const el = document.getElementById('hud-lastscore');
    if (el) el.innerText = 'Last Score: ' + String(value);
  }
  window.updateHudAvgScore = function(value) {
    const el = document.getElementById('hud-avgscore');
    if (el) el.innerText = 'Avg Score: ' + String(value);
  }
  
  // interactive traffic signs
  const signs = hud.querySelectorAll('.hud-sign');
  const tooltip = hud.querySelector('#hud-sign-tooltip');
  signs.forEach(sign => {
    sign.addEventListener('click', () => {
      signs.forEach(s => s.style.background = '');
      sign.style.background = 'rgba(255,255,255,0.2)';
      tooltip.innerText = sign.getAttribute('title');
      tooltip.style.display = 'block';
      setTimeout(() => { tooltip.style.display = 'none'; sign.style.background = ''; }, 1200);
    });
    sign.addEventListener('mouseenter', () => {
      tooltip.innerText = sign.getAttribute('title');
      tooltip.style.display = 'block';
    });
    sign.addEventListener('mouseleave', () => {
      tooltip.style.display = 'none';
    });
  });
  // initialize with current stats
  updateHudScore(counterDOM ? counterDOM.innerHTML : 0);
  updateHudHighScore(highScore);
  updateHudAttempts(attempts);
  updateHudDeaths(deaths);
  updateHudLastScore(lastScore);
  updateHudAvgScore(getAverageScore());

  // Time of day controls wiring (Day / Night)
  const timeDay = document.getElementById('time-day');
  const timeNight = document.getElementById('time-night');
  const timeLabel = document.getElementById('hud-timeofday');
  if (timeDay) timeDay.addEventListener('click', () => applyTimeOfDay('day'));
  if (timeNight) timeNight.addEventListener('click', () => applyTimeOfDay('night'));
  if (timeLabel) timeLabel.innerText = timeOfDay.charAt(0).toUpperCase() + timeOfDay.slice(1);
}

initAudio(); createHud();
// initialize renderer/scene visuals to current time of day
applyTimeOfDay(timeOfDay);

// Track last move direction for compass
let lastMoveDirection = 'forward';
// Compass helper: update compass arrow rotation to reflect last move
function updateCompass() {
  const arrow = document.getElementById('compass-arrow');
  if (!arrow) return;
  // Map move direction to angle
  let angleDeg = 0;
  switch (lastMoveDirection) {
    case 'forward': angleDeg = 0; break;    // North
    case 'right':   angleDeg = 90; break;   // East
    case 'backward':angleDeg = 180; break;  // South
    case 'left':    angleDeg = 270; break;  // West
    default: angleDeg = 0;
  }
  arrow.setAttribute('transform', `translate(50,50) rotate(${angleDeg})`);
}
// initialize compass
updateCompass();

function Texture(width, height, rects) {
  const canvas = document.createElement( "canvas" );
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext( "2d" );
  context.fillStyle = "#ffffff";
  context.fillRect( 0, 0, width, height );
  context.fillStyle = "rgba(0,0,0,0.6)";  
  rects.forEach(rect => {
    context.fillRect(rect.x, rect.y, rect.w, rect.h);
  });
  return new THREE.CanvasTexture(canvas);
}

function Wheel() {
  const wheel = new THREE.Mesh( 
    new THREE.BoxBufferGeometry( 12*zoom, 33*zoom, 12*zoom ), 
    new THREE.MeshLambertMaterial( { color: 0x333333, flatShading: true } ) 
  );
  wheel.position.z = 6*zoom;
  return wheel;
}

function Car() {
  const car = new THREE.Group();
  const color = vechicleColors[Math.floor(Math.random() * vechicleColors.length)];
  
  const main = new THREE.Mesh(
    new THREE.BoxBufferGeometry( 60*zoom, 30*zoom, 15*zoom ), 
    new THREE.MeshPhongMaterial( { color, flatShading: true } )
  );
  main.position.z = 12*zoom;
  main.castShadow = true;
  main.receiveShadow = true;
  car.add(main)
  
  const cabin = new THREE.Mesh(
    new THREE.BoxBufferGeometry( 33*zoom, 24*zoom, 12*zoom ), 
    [
      new THREE.MeshPhongMaterial( { color: 0xcccccc, flatShading: true, map: carBackTexture } ),
      new THREE.MeshPhongMaterial( { color: 0xcccccc, flatShading: true, map: carFrontTexture } ),
      new THREE.MeshPhongMaterial( { color: 0xcccccc, flatShading: true, map: carRightSideTexture } ),
      new THREE.MeshPhongMaterial( { color: 0xcccccc, flatShading: true, map: carLeftSideTexture } ),
      new THREE.MeshPhongMaterial( { color: 0xcccccc, flatShading: true } ), // top
      new THREE.MeshPhongMaterial( { color: 0xcccccc, flatShading: true } ) // bottom
    ]
  );
  cabin.position.x = 6*zoom;
  cabin.position.z = 25.5*zoom;
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  car.add( cabin );
  
  const frontWheel = new Wheel();
  frontWheel.position.x = -18*zoom;
  car.add( frontWheel );

  const backWheel = new Wheel();
  backWheel.position.x = 18*zoom;
  car.add( backWheel );

  car.castShadow = true;
  car.receiveShadow = false;
  
  // Headlights and taillights (small emissive meshes that are toggled in night mode)
  car.lights = { front: [], rear: [] };
  try {
    const flMat = new THREE.MeshBasicMaterial({ color: 0xfff2b2 }); // warm headlight
    const rlMat = new THREE.MeshBasicMaterial({ color: 0xff3333 }); // red rear
    const lightGeo = new THREE.SphereBufferGeometry(2*zoom, 8, 6);
    const frontLeft = new THREE.Mesh(lightGeo, flMat);
    const frontRight = new THREE.Mesh(lightGeo, flMat);
    frontLeft.position.set(-30*zoom, 8*zoom, 10*zoom);
    frontRight.position.set(-30*zoom, -8*zoom, 10*zoom);
    frontLeft.visible = false; frontRight.visible = false;
    car.add(frontLeft); car.add(frontRight);
    car.lights.front.push(frontLeft, frontRight);

    const rearLeft = new THREE.Mesh(lightGeo, rlMat);
    const rearRight = new THREE.Mesh(lightGeo, rlMat);
    rearLeft.position.set(30*zoom, 8*zoom, 10*zoom);
    rearRight.position.set(30*zoom, -8*zoom, 10*zoom);
    rearLeft.visible = false; rearRight.visible = false;
    car.add(rearLeft); car.add(rearRight);
    car.lights.rear.push(rearLeft, rearRight);
  } catch(e) {}

  return car;  
}

function Truck() {
  const truck = new THREE.Group();
  const color = vechicleColors[Math.floor(Math.random() * vechicleColors.length)];


  const base = new THREE.Mesh(
    new THREE.BoxBufferGeometry( 100*zoom, 25*zoom, 5*zoom ), 
    new THREE.MeshLambertMaterial( { color: 0xb4c6fc, flatShading: true } )
  );
  base.position.z = 10*zoom;
  truck.add(base)

  const cargo = new THREE.Mesh(
    new THREE.BoxBufferGeometry( 75*zoom, 35*zoom, 40*zoom ), 
    new THREE.MeshPhongMaterial( { color: 0xb4c6fc, flatShading: true } )
  );
  cargo.position.x = 15*zoom;
  cargo.position.z = 30*zoom;
  cargo.castShadow = true;
  cargo.receiveShadow = true;
  truck.add(cargo)

  const cabin = new THREE.Mesh(
    new THREE.BoxBufferGeometry( 25*zoom, 30*zoom, 30*zoom ), 
    [
      new THREE.MeshPhongMaterial( { color, flatShading: true } ), // back
      new THREE.MeshPhongMaterial( { color, flatShading: true, map: truckFrontTexture } ),
      new THREE.MeshPhongMaterial( { color, flatShading: true, map: truckRightSideTexture } ),
      new THREE.MeshPhongMaterial( { color, flatShading: true, map: truckLeftSideTexture } ),
      new THREE.MeshPhongMaterial( { color, flatShading: true } ), // top
      new THREE.MeshPhongMaterial( { color, flatShading: true } ) // bottom
    ]
  );
  cabin.position.x = -40*zoom;
  cabin.position.z = 20*zoom;
  cabin.castShadow = true;
  cabin.receiveShadow = true;
  truck.add( cabin );

  const frontWheel = new Wheel();
  frontWheel.position.x = -38*zoom;
  truck.add( frontWheel );

  const middleWheel = new Wheel();
  middleWheel.position.x = -10*zoom;
  truck.add( middleWheel );

  const backWheel = new Wheel();
  backWheel.position.x = 30*zoom;
  truck.add( backWheel );

  // Lights
  truck.lights = { front: [], rear: [] };
  try {
    const flMat = new THREE.MeshBasicMaterial({ color: 0xfff2b2 });
    const rlMat = new THREE.MeshBasicMaterial({ color: 0xff3333 });
    const lightGeo = new THREE.SphereBufferGeometry(3*zoom, 8, 6);
    const front = new THREE.Mesh(lightGeo, flMat);
    front.position.set(-50*zoom, 0, 18*zoom);
    front.visible = false;
    truck.add(front);
    truck.lights.front.push(front);

    const rearL = new THREE.Mesh(lightGeo, rlMat);
    const rearR = new THREE.Mesh(lightGeo, rlMat);
    rearL.position.set(40*zoom, 6*zoom, 10*zoom);
    rearR.position.set(40*zoom, -6*zoom, 10*zoom);
    rearL.visible = false; rearR.visible = false;
    truck.add(rearL); truck.add(rearR);
    truck.lights.rear.push(rearL, rearR);
  } catch(e) {}

  return truck;  
}

function Three() {
  const three = new THREE.Group();

  const trunk = new THREE.Mesh(
    new THREE.BoxBufferGeometry( 15*zoom, 15*zoom, 20*zoom ), 
    new THREE.MeshPhongMaterial( { color: 0x4d2926, flatShading: true } )
  );
  trunk.position.z = 10*zoom;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  three.add(trunk);

  const height = threeHeights[Math.floor(Math.random()*threeHeights.length)];

  const crown = new THREE.Mesh(
    new THREE.BoxBufferGeometry( 30*zoom, 30*zoom, height*zoom ), 
    new THREE.MeshLambertMaterial( { color: 0x7aa21d, flatShading: true } )
  );
  crown.position.z = (height/2+20)*zoom;
  crown.castShadow = true;
  crown.receiveShadow = false;
  three.add(crown);

  return three;  
}

function Chicken() {
  const chicken = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.BoxBufferGeometry( chickenSize*zoom, chickenSize*zoom, 20*zoom ), 
    new THREE.MeshPhongMaterial( { color: 0xffffff, flatShading: true } )
  );
  body.position.z = 10*zoom;
  body.castShadow = true;
  body.receiveShadow = true;
  chicken.add(body);

  const rowel = new THREE.Mesh(
    new THREE.BoxBufferGeometry( 2*zoom, 4*zoom, 2*zoom ), 
    new THREE.MeshLambertMaterial( { color: 0xF0619A, flatShading: true } )
  );
  rowel.position.z = 21*zoom;
  rowel.castShadow = true;
  rowel.receiveShadow = false;
  chicken.add(rowel);

  // Big red fan tail
  const bigTail = new THREE.Group();
  const redMat = new THREE.MeshPhongMaterial({ color: 0xE94B4B, flatShading: true });
  const blades = 6;
  for (let i = 0; i < blades; i++) {
    const w = (3 + i*0.8) * zoom;
    const h = (6 + i*1.2) * zoom;
    const blade = new THREE.Mesh(
      new THREE.BoxBufferGeometry(w, h, 0.8*zoom),
      redMat
    );
    const spread = (i - (blades-1)/2) * 0.35;
    blade.position.set(spread*zoom, -3*zoom - i*0.6*zoom, 12*zoom + i*0.6*zoom);
    blade.rotation.x = -0.7 - i*0.03;
    blade.castShadow = true;
    blade.receiveShadow = false;
    bigTail.add(blade);
  }
  // position the tail behind and below the body so the blades appear under the chicken
  bigTail.position.set(0, 0*zoom, 0*zoom);
  chicken.add(bigTail);
  chicken.bigTail = bigTail;

  return chicken;  
}

function Road() {
  const road = new THREE.Group();

  const createSection = color => new THREE.Mesh(
    new THREE.PlaneBufferGeometry( boardWidth*zoom, positionWidth*zoom ), 
    new THREE.MeshPhongMaterial( { color } )
  );

  const middle = createSection(0x454A59);
  middle.receiveShadow = true;
  road.add(middle);

  const left = createSection(0x393D49);
  left.position.x = - boardWidth*zoom;
  road.add(left);

  const right = createSection(0x393D49);
  right.position.x = boardWidth*zoom;
  road.add(right);

  return road;
}

function Grass() {
  const grass = new THREE.Group();

  const createSection = color => new THREE.Mesh(
    new THREE.BoxBufferGeometry( boardWidth*zoom, positionWidth*zoom, 3*zoom ), 
    new THREE.MeshPhongMaterial( { color } )
  );

  const middle = createSection(0xbaf455);
  middle.receiveShadow = true;
  grass.add(middle);

  const left = createSection(0x99C846);
  left.position.x = - boardWidth*zoom;
  grass.add(left);

  const right = createSection(0x99C846);
  right.position.x = boardWidth*zoom;
  grass.add(right);

  grass.position.z = 1.5*zoom;
  return grass;
}

function Lane(index) {
  this.index = index;
  this.type = index <= 0 ? 'field' : laneTypes[Math.floor(Math.random()*laneTypes.length)];

  switch(this.type) {
    case 'field': {
      this.type = 'field';
      this.mesh = new Grass();
      break;
    }
    case 'forest': {
      this.mesh = new Grass();

      this.occupiedPositions = new Set();
      this.threes = [1,2,3,4].map(() => {
        const three = new Three();
        let position;
        do {
          position = Math.floor(Math.random()*columns);
        }while(this.occupiedPositions.has(position))
          this.occupiedPositions.add(position);
        three.position.x = (position*positionWidth+positionWidth/2)*zoom-boardWidth*zoom/2;
        this.mesh.add( three );
        return three;
      })
      break;
    }
    case 'car' : {
      this.mesh = new Road();
      this.direction = Math.random() >= 0.5;

      const occupiedPositions = new Set();
      this.vechicles = [1,2,3].map(() => {
        const vechicle = new Car();
        let position;
        do {
          position = Math.floor(Math.random()*columns/2);
        }while(occupiedPositions.has(position))
          occupiedPositions.add(position);
        vechicle.position.x = (position*positionWidth*2+positionWidth/2)*zoom-boardWidth*zoom/2;
        if(!this.direction) vechicle.rotation.z = Math.PI;
        this.mesh.add( vechicle );
        return vechicle;
      })

      this.speed = laneSpeeds[Math.floor(Math.random()*laneSpeeds.length)];
      break;
    }
    case 'truck' : {
      this.mesh = new Road();
      this.direction = Math.random() >= 0.5;

      const occupiedPositions = new Set();
      this.vechicles = [1,2].map(() => {
        const vechicle = new Truck();
        let position;
        do {
          position = Math.floor(Math.random()*columns/3);
        }while(occupiedPositions.has(position))
          occupiedPositions.add(position);
        vechicle.position.x = (position*positionWidth*3+positionWidth/2)*zoom-boardWidth*zoom/2;
        if(!this.direction) vechicle.rotation.z = Math.PI;
        this.mesh.add( vechicle );
        return vechicle;
      })

      this.speed = laneSpeeds[Math.floor(Math.random()*laneSpeeds.length)];
      break;
    }
  }
}

document.querySelector("#retry").addEventListener("click", () => {
  // clear lanes from scene and re-initialize
  lanes.forEach(lane => scene.remove( lane.mesh ));
  initaliseValues();
  endDOM.style.visibility = 'hidden';
  gameOver = false;
  attempts++;
  window.updateHudAttempts(attempts);
  window.updateHudAvgScore(getAverageScore());
  // restart animation loop if not running
  if (!rafId) {
    previousTimestamp = null; // reset timing
    rafId = requestAnimationFrame( animate );
  }
});

document.getElementById('forward').addEventListener("click", () => move('forward'));

document.getElementById('backward').addEventListener("click", () => move('backward'));

document.getElementById('left').addEventListener("click", () => move('left'));

document.getElementById('right').addEventListener("click", () => move('right'));

window.addEventListener("keydown", event => {
  if (event.keyCode == '38') {
    // up arrow
    move('forward');
  }
  else if (event.keyCode == '40') {
    // down arrow
    move('backward');
  }
  else if (event.keyCode == '37') {
    // left arrow
    move('left');
  }
  else if (event.keyCode == '39') {
    // right arrow
    move('right');
  }
});

function move(direction) {
  if (gameOver) return; // ignore input while game is over
  lastMoveDirection = direction; // update for compass
  updateCompass();
  const finalPositions = moves.reduce((position,move) => {
    if(move === 'forward') return {lane: position.lane+1, column: position.column};
    if(move === 'backward') return {lane: position.lane-1, column: position.column};
    if(move === 'left') return {lane: position.lane, column: position.column-1};
    if(move === 'right') return {lane: position.lane, column: position.column+1};
  }, {lane: currentLane, column: currentColumn})

  if (direction === 'forward') {
    if(lanes[finalPositions.lane+1].type === 'forest' && lanes[finalPositions.lane+1].occupiedPositions.has(finalPositions.column)) return;
    if(!stepStartTimestamp) startMoving = true;
    addLane();
  }
  else if (direction === 'backward') {
    if(finalPositions.lane === 0) return;
    if(lanes[finalPositions.lane-1].type === 'forest' && lanes[finalPositions.lane-1].occupiedPositions.has(finalPositions.column)) return;
    if(!stepStartTimestamp) startMoving = true;
  }
  else if (direction === 'left') {
    if(finalPositions.column === 0) return;
    if(lanes[finalPositions.lane].type === 'forest' && lanes[finalPositions.lane].occupiedPositions.has(finalPositions.column-1)) return;
    if(!stepStartTimestamp) startMoving = true;
  }
  else if (direction === 'right') {
    if(finalPositions.column === columns - 1 ) return;
    if(lanes[finalPositions.lane].type === 'forest' && lanes[finalPositions.lane].occupiedPositions.has(finalPositions.column+1)) return;
    if(!stepStartTimestamp) startMoving = true;
  }
  moves.push(direction);
}

function animate(timestamp) {
  // schedule next frame early so rafId can be used to cancel
  rafId = requestAnimationFrame( animate );
  if (gameOver) return; // stop processing when game is over

  if(!previousTimestamp) previousTimestamp = timestamp;
  const delta = timestamp - previousTimestamp;
  previousTimestamp = timestamp;

  // Animate cars and trucks moving on the lane
  lanes.forEach(lane => {
    if(lane.type === 'car' || lane.type === 'truck') {
      const aBitBeforeTheBeginingOfLane = -boardWidth*zoom/2 - positionWidth*2*zoom;
      const aBitAfterTheEndOFLane = boardWidth*zoom/2 + positionWidth*2*zoom;
      lane.vechicles.forEach(vechicle => {
        if(lane.direction) {
          vechicle.position.x = vechicle.position.x < aBitBeforeTheBeginingOfLane ? aBitAfterTheEndOFLane : vechicle.position.x -= lane.speed/16*delta;
        }else{
          vechicle.position.x = vechicle.position.x > aBitAfterTheEndOFLane ? aBitBeforeTheBeginingOfLane : vechicle.position.x += lane.speed/16*delta;
        }
      });
    }
  });

  if(startMoving) {
    stepStartTimestamp = timestamp;
    try { playSfx('sfxStep'); } catch(e){}
    startMoving = false;
  }

  if(stepStartTimestamp) {
    const moveDeltaTime = timestamp - stepStartTimestamp;
    const moveDeltaDistance = Math.min(moveDeltaTime/stepTime,1)*positionWidth*zoom;
    const jumpDeltaDistance = Math.sin(Math.min(moveDeltaTime/stepTime,1)*Math.PI)*8*zoom;
    switch(moves[0]) {
      case 'forward': {
        const positionY = currentLane*positionWidth*zoom + moveDeltaDistance;
        camera.position.y = initialCameraPositionY + positionY; 
        dirLight.position.y = initialDirLightPositionY + positionY; 
        chicken.position.y = positionY; // initial chicken position is 0

        chicken.position.z = jumpDeltaDistance;
        break;
      }
      case 'backward': {
        const positionY = currentLane*positionWidth*zoom - moveDeltaDistance;
        camera.position.y = initialCameraPositionY + positionY;
        dirLight.position.y = initialDirLightPositionY + positionY; 
        chicken.position.y = positionY;

        chicken.position.z = jumpDeltaDistance;
        break;
      }
      case 'left': {
        const positionX = (currentColumn*positionWidth+positionWidth/2)*zoom -boardWidth*zoom/2 - moveDeltaDistance;
        camera.position.x = initialCameraPositionX + positionX;     
        dirLight.position.x = initialDirLightPositionX + positionX; 
        chicken.position.x = positionX; // initial chicken position is 0
        chicken.position.z = jumpDeltaDistance;
        break;
      }
      case 'right': {
        const positionX = (currentColumn*positionWidth+positionWidth/2)*zoom -boardWidth*zoom/2 + moveDeltaDistance;
        camera.position.x = initialCameraPositionX + positionX;       
        dirLight.position.x = initialDirLightPositionX + positionX;
        chicken.position.x = positionX; 

        chicken.position.z = jumpDeltaDistance;
        break;
      }
    }
    // Once a step has ended
    if(moveDeltaTime > stepTime) {
      switch(moves[0]) {
        case 'forward': {
          currentLane++;
          counterDOM.innerHTML = currentLane;
          if (window.updateHudScore) updateHudScore(currentLane);
          break;
        }
        case 'backward': {
          currentLane--;
          counterDOM.innerHTML = currentLane;
          if (window.updateHudScore) updateHudScore(currentLane);
          break;
        }
        case 'left': {
          currentColumn--;
          break;
        }
        case 'right': {
          currentColumn++;
          break;
        }
      }
      moves.shift();
      // update compass after position change
      try{ updateCompass(); }catch(e){}
      // If more steps are to be taken then restart counter otherwise stop stepping
      stepStartTimestamp = moves.length === 0 ? null : timestamp;
    }
  }

  // Hit test
  if(lanes[currentLane].type === 'car' || lanes[currentLane].type === 'truck') {
    const chickenMinX = chicken.position.x - chickenSize*zoom/2;
    const chickenMaxX = chicken.position.x + chickenSize*zoom/2;
    const vechicleLength = { car: 60, truck: 105}[lanes[currentLane].type]; 
    lanes[currentLane].vechicles.forEach(vechicle => {
      const carMinX = vechicle.position.x - vechicleLength*zoom/2;
      const carMaxX = vechicle.position.x + vechicleLength*zoom/2;
      if(chickenMaxX > carMinX && chickenMinX < carMaxX) {
        // update high score if needed
        if (currentLane > highScore) {
          highScore = currentLane;
          window.updateHudHighScore(highScore);
        }
        deaths++;
        window.updateHudDeaths(deaths);
        lastScore = currentLane;
        window.updateHudLastScore(lastScore);
        totalScore += currentLane;
        window.updateHudAvgScore(getAverageScore());
        endGame();
        return; // stop checking further vehicles once game ended
      }
    });

  }
  renderer.render( scene, camera );	
}
// start the animation loop and keep the id so it can be cancelled on game over
rafId = requestAnimationFrame( animate );