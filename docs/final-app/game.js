// 종강까지 버텨라 3D: 게임 본체
"use strict";

// ───── 1. 바뀌지 않는 값 ─────
const WEEKS = 16, LANE = 2.6, LANES = [0, 1, 2];
const LANE_NAMES = ["왼쪽", "가운데", "오른쪽"];
const C = { ink: 0x1d2b44, white: 0xffffff, red: 0xe23b43, teal: 0x14997f, gold: 0xffbf2b, blue: 0x3f7fd0, wood: 0xe9a23b, skin: 0xffd3ae, pink: 0xf7a6b4, hair: 0x4a2f27, brown: 0x7a4a2b, leaf: 0x6fbf6a };
const FONT = '"Black Han Sans","Apple SD Gothic Neo","Malgun Gothic",sans-serif';
const SAVE = "jonggang3d-v1";
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const query = new URLSearchParams(location.search);
const BOT = query.get("bot");                                  // 테스트용 자동 플레이: ?bot=coin / random / stay / noob(안 피함) / human(사람 흉내)
const FAST = BOT ? Math.max(1, +query.get("fast") || 1) : 1;
const FIRST_WEEK = Math.min(WEEKS, Math.max(1, Math.floor(+query.get("week")) || 1));   // 발표용: ?week=8이면 중간고사부터

// 학기 일정. 주차마다 나오는 것이 달라진다
const EVENTS = { 1: "개강", 2: "수강정정", 3: "첫 과제", 4: "팀플 시작", 5: "쪽지시험", 6: "과제 폭탄", 7: "시험 D-7", 8: "중간고사", 9: "축제", 10: "팀플 잠수", 11: "보강 주간", 12: "과제 폭탄", 13: "쪽지시험", 14: "팀플 발표", 15: "시험 D-7", 16: "기말고사" };
const isExam = w => w === 8 || w === 16;
const isTeamWeek = w => w === 4 || w === 10 || w === 14;
const isWorkWeek = w => w === 6 || w === 7 || w === 12 || w === 15;
const themeOf = w => isExam(w) ? "night" : [6, 7, 14, 15].includes(w) ? "dusk" : "day";
const isQuizWeek = w => w === 5 || w === 13;
// 쪽지시험: 수업에서 배운 내용. true면 O가 정답
const QUIZ = [["XOR은 직선 하나로 나눌 수 있다", false], ["데이터가 치우치면 AI도 치우친다", true], ["LLM은 모르면 항상 모른다고 한다", false], ["테스트 데이터로 학습하면 안 된다", true],
  ["학습 오차는 작을수록 무조건 좋다", false], ["정확도 99%면 무조건 좋은 모델이다", false], ["K-means는 정답 없이 배운다", true], ["풀링 층에도 학습할 파라미터가 있다", false],
  ["LLM은 다음 토큰을 확률로 고른다", true], ["에폭은 학습 데이터를 한 번 다 본 것", true], ["성별 칸만 지우면 차별이 사라진다", false], ["온도를 높이면 답이 더 다양해진다", true]];
const weekTitle = w => (hard ? "대학원 " : "") + `${w}주차` + (EVENTS[w] ? ` ${EVENTS[w]}` : "");
let hard = false;                                              // 대학원 모드: 종강하면 열린다

// 난이도(level 0~80): 뒤로 갈수록 빨라지고 피할 시간이 짧아진다
const speedAt = l => (24 + 18 * Math.min(1, l / 80)) * (hard ? 1.14 : 1);
const gapSeconds = l => (1.36 - 0.42 * Math.min(1, l / 80)) * (hard ? 0.9 : 1);     // 줄 사이 시간
const dodgeSeconds = l => (0.72 - 0.22 * Math.min(1, l / 80)) * (hard ? 0.92 : 1);   // 도장이 보이고 닿을 때까지
const JUMP = 12.4, GRAVITY = 42, CLEAR = 0.8;                  // 점프 속도, 중력, 넘었다고 보는 높이
const RUSH = 4;                                                // 커피 질주 시간(초)

const $ = id => document.getElementById(id);
const pick = a => a[Math.floor(Math.random() * a.length)];
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const laneX = l => (l - 1) * LANE;
const percent = v => Math.round(v * 100) + "%";

// ───── 2. 저장 (이 브라우저 안에만 남는다) ─────
function load() {
  try { const s = JSON.parse(localStorage.getItem(SAVE)); if (s && Array.isArray(s.games)) return s; } catch { /* 저장이 없거나 막힘 */ }
  return { brain: null, games: [], best: {} };
}
function store() { try { localStorage.setItem(SAVE, JSON.stringify({ brain, games: saved.games, best: saved.best })); } catch { /* 저장이 막히면 이번 판만 기억 */ } }
let saved = load();
if (!saved.best) saved.best = {};
let brain = new Brain(saved.brain);

// ───── 3. 3D 화면과 재료 ─────
// 멀리 있는 것일수록 아래로 내려서 지평선이 둥글게 보이게 한다. 그림자 계산은 원래대로 둔다
const flatVertex = THREE.ShaderChunk.project_vertex, BEND = "mvPosition.y -= mvPosition.z * mvPosition.z * 0.00055;\n";
for (const k of ["depth", "distanceRGBA"]) THREE.ShaderLib[k].vertexShader = THREE.ShaderLib[k].vertexShader.replace("#include <project_vertex>", flatVertex);
THREE.ShaderChunk.project_vertex = flatVertex.replace("gl_Position =", BEND + "gl_Position =");
THREE.ShaderLib.sprite.vertexShader = THREE.ShaderLib.sprite.vertexShader.replace("gl_Position =", BEND + "gl_Position =");
const renderer = new THREE.WebGLRenderer({ canvas: $("game"), antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();
renderer.info.autoReset = false;
scene.fog = new THREE.Fog(0xbfe3f5, 55, 160);
const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 260);
const hemi = new THREE.HemisphereLight(0xffffff, 0xb9cfae, 2);
const sun = new THREE.DirectionalLight(0xfff2d8, 2.1);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 46, bottom: -16, near: 1, far: 100 });
sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.04;
scene.add(hemi, sun, sun.target);

// 색을 세 단계로만 칠해서 만화처럼 보이게 한다
const steps = new THREE.DataTexture(new Uint8Array([140, 210, 255]), 3, 1, THREE.RedFormat);
steps.needsUpdate = true;
const store3d = {};                                            // 같은 모양과 재료는 한 번만 만든다
const once = (key, make) => store3d[key] || (store3d[key] = make());
const rim = { value: new THREE.Color(0xffffff) };              // 윤곽을 따라 도는 빛. 시간대마다 색이 바뀐다
function rimmed(material) {
  material.onBeforeCompile = shader => {
    shader.uniforms.rim = rim;
    shader.fragmentShader = "uniform vec3 rim;\n" + shader.fragmentShader.replace("#include <opaque_fragment>", "float edge = 1.0 - abs(dot(normalize(vViewPosition), normal));\noutgoingLight += rim * diffuseColor.rgb * smoothstep(0.55, 0.95, edge) * (0.55 + 0.45 * normal.y);\n#include <opaque_fragment>");
  };
  return material;
}
const toon = color => once("m" + color, () => rimmed(new THREE.MeshToonMaterial({ color, gradientMap: steps })));
const glow = color => once("g" + color, () => new THREE.MeshBasicMaterial({ color }));
const inkLine = new THREE.MeshBasicMaterial({ color: C.ink, side: THREE.BackSide });

function solid(geometry, big, color, x, y, z) {                // 물체 + 잉크 테두리
  const mesh = new THREE.Mesh(geometry, toon(color));
  mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true;
  if (big) mesh.add(new THREE.Mesh(big, inkLine));
  return mesh;
}
function roundGeometry(w, h, d, r) {                           // 모서리가 둥근 상자
  return once(`r${w},${h},${d},${r}`, () => {
    const b = r * 0.55, x = w / 2 - b, y = h / 2 - b, c = Math.min(r, x, y), s = new THREE.Shape();
    s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.quadraticCurveTo(x, -y, x, -y + c); s.lineTo(x, y - c); s.quadraticCurveTo(x, y, x - c, y);
    s.lineTo(-x + c, y); s.quadraticCurveTo(-x, y, -x, y - c); s.lineTo(-x, -y + c); s.quadraticCurveTo(-x, -y, -x + c, -y);
    const g = new THREE.ExtrudeGeometry(s, { depth: d - b * 2, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 5 });
    g.translate(0, 0, -(d - b * 2) / 2); return g;
  });
}
const soft = (w, h, d, r, color, x = 0, y = 0, z = 0, line = 0.08) => solid(roundGeometry(w, h, d, r), line && roundGeometry(w + line, h + line, d + line, r + line / 2), color, x, y, z);
const boxGeometry = (w, h, d) => once(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const box = (w, h, d, color, x = 0, y = 0, z = 0, line = 0.09) => solid(boxGeometry(w, h, d), line && boxGeometry(w + line, h + line, d + line), color, x, y, z);
const tubeGeometry = (a, b, h, n) => once(`t${a},${b},${h},${n}`, () => new THREE.CylinderGeometry(a, b, h, n));
const tube = (a, b, h, color, x = 0, y = 0, z = 0, n = 20, line = 0.05) => solid(tubeGeometry(a, b, h, n), line && tubeGeometry(a + line, b + line, h + line * 2, n), color, x, y, z);
const ballGeometry = r => once("s" + r, () => new THREE.IcosahedronGeometry(r, 2));
const ball = (r, color, x = 0, y = 0, z = 0, line = 0.06) => solid(ballGeometry(r), line && ballGeometry(r + line), color, x, y, z);
const group = (...parts) => { const g = new THREE.Group(); g.add(...parts); return g; };

// 여러 조각을 한 덩어리로 합친다. 그리는 횟수가 줄어서 휴대폰에서도 가볍다
const paint = rimmed(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: steps }));
function bake(source) {
  const parts = { fill: [[], [], []], ink: [[], [], []] }, out = new THREE.Group(), tone = new THREE.Color(); source.updateMatrixWorld(true);
  source.traverse(o => {
    if (o.isSprite) { const c = o.clone(); c.position.setFromMatrixPosition(o.matrixWorld); out.add(c); return; }
    if (!o.isMesh) return;
    const ink = o.material === inkLine;
    if (!ink && !o.material.isMeshToonMaterial) { const c = new THREE.Mesh(o.geometry, o.material); c.applyMatrix4(o.matrixWorld); c.receiveShadow = o.receiveShadow; out.add(c); return; }
    const flat = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrixWorld), [p, n, c] = parts[ink ? "ink" : "fill"], count = flat.attributes.position.count;
    for (const v of flat.attributes.position.array) p.push(v);
    if (!ink) { for (const v of flat.attributes.normal.array) n.push(v); tone.copy(o.material.color); for (let i = 0; i < count; i++) c.push(tone.r, tone.g, tone.b); }
  });
  for (const [kind, [p, n, c]] of Object.entries(parts)) {
    if (!p.length) continue;
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    if (kind === "fill") { geometry.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3)); geometry.setAttribute("color", new THREE.Float32BufferAttribute(c, 3)); }
    const mesh = new THREE.Mesh(geometry, kind === "ink" ? inkLine : paint); if (kind === "fill") mesh.castShadow = mesh.receiveShadow = true; out.add(mesh);
  }
  return out;
}
// 같은 물건은 몇 가지 모양만 만들어 두고 복제해서 쓴다
const variant = (key, count, make) => once(`v${key}/${Math.floor(Math.random() * count)}`, () => bake(make())).clone();

function drawn(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function write(g, text, x, y, size, color, width) {
  g.fillStyle = color; g.textAlign = "center"; g.textBaseline = "middle";
  do { g.font = `400 ${size}px ${FONT}`; size -= 4; } while (width && g.measureText(text).width > width && size > 12);
  g.fillText(text, x, y);
}
// 글자가 적힌 판
function plate(text, w, h, background, color, extra) {
  const material = once(`p${text}${w}${background}`, () => new THREE.MeshBasicMaterial({ map: drawn(512, Math.round(512 * h / w), (g, cw, ch) => {
    g.fillStyle = background; g.fillRect(0, 0, cw, ch); if (extra) extra(g, cw, ch); write(g, text, cw / 2, ch * 0.54, ch * 0.62, color, cw * 0.9);
  }) }));
  return new THREE.Mesh(once(`pl${w},${h}`, () => new THREE.PlaneGeometry(w, h)), material);
}
// 항상 카메라를 보는 말풍선
function bubble(text, background = "#ffffff", color = "#1d2b44", scale = 1) {
  const material = once(`u${text}${background}`, () => new THREE.SpriteMaterial({ map: drawn(512, 176, g => {
    g.fillStyle = background; g.strokeStyle = "#1d2b44"; g.lineWidth = 12; g.beginPath(); g.roundRect(10, 10, 492, 124, 40); g.fill(); g.stroke();
    g.beginPath(); g.moveTo(220, 130); g.lineTo(256, 168); g.lineTo(292, 130); g.fill(); g.stroke(); g.fillRect(222, 120, 68, 14);
    write(g, text, 256, 76, 74, color, 440);
  }), fog: false }));
  const s = new THREE.Sprite(material); s.scale.set(3.4 * scale, 1.17 * scale, 1); return s;
}

// ───── 4. 배경: 캠퍼스 ─────
const lawn = drawn(512, 512, (g, w) => {
  g.fillStyle = "#a9d487"; g.fillRect(0, 0, w, w);
  for (let i = 0; i < 90; i++) { const x = rand(0, w), y = rand(0, w), r = rand(14, 46); g.fillStyle = pick(["#b7de93", "#9dcb7b", "#b0d98c"]); for (const dx of [-w, 0, w]) for (const dy of [-w, 0, w]) { g.beginPath(); g.ellipse(x + dx, y + dy, r, r * 0.55, 0, 0, 7); g.fill(); } }
  g.strokeStyle = "#8fc06d"; g.lineWidth = 3; g.lineCap = "round"; for (let i = 0; i < 150; i++) { const x = rand(8, w - 8), y = rand(14, w - 8); g.beginPath(); g.moveTo(x - 4, y - 7); g.lineTo(x, y); g.lineTo(x + 4, y - 8); g.stroke(); }
});
lawn.wrapS = lawn.wrapT = THREE.RepeatWrapping; lawn.repeat.set(20, 20);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400, 1, 80), new THREE.MeshLambertMaterial({ map: lawn }));
ground.rotation.x = -Math.PI / 2; ground.position.y = -0.24; ground.receiveShadow = true;
const roadTexture = drawn(512, 256, (g, w, h) => {
  g.fillStyle = "#fffdf6"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#cfe0ea"; for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 4);
  g.fillStyle = "#1d2b44"; g.fillRect(0, 0, 10, h); g.fillRect(w - 10, 0, 10, h);
  g.fillStyle = "#8aa0b3"; for (const x of [w / 3, w * 2 / 3]) g.fillRect(x - 4, 20, 8, h / 2);
});
roadTexture.wrapT = THREE.RepeatWrapping; roadTexture.repeat.set(1, 75);
const road = new THREE.Mesh(new THREE.PlaneGeometry(LANE * 3 + 0.5, 300, 1, 60), new THREE.MeshLambertMaterial({ map: roadTexture }));
road.rotation.x = -Math.PI / 2; road.receiveShadow = true;
const brickTexture = drawn(128, 128, (g, w) => { g.fillStyle = "#efdcc0"; g.fillRect(0, 0, w, w); g.strokeStyle = "#d9c09c"; g.lineWidth = 5; g.strokeRect(0, 0, w, w / 2); g.strokeRect(-w / 2, w / 2, w, w / 2); g.strokeRect(w / 2, w / 2, w, w / 2); });
brickTexture.wrapS = brickTexture.wrapT = THREE.RepeatWrapping; brickTexture.repeat.set(7, 150);
const sidewalk = new THREE.Mesh(new THREE.PlaneGeometry(14, 300, 1, 60), new THREE.MeshLambertMaterial({ map: brickTexture }));
sidewalk.rotation.x = -Math.PI / 2; sidewalk.position.y = -0.1; sidewalk.receiveShadow = true;
scene.add(ground, sidewalk, road);
const curbs = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 300, 1, 1, 60), toon(0xf4efe4)), curbSet = new THREE.Group(); curbs.receiveShadow = true;
for (const cx of [-7.05, -4.3, 4.3, 7.05]) { const c = curbs.clone(); c.position.x = cx; curbSet.add(c); }
scene.add(curbSet);
// 풀포기와 꽃: 40칸짜리 묶음 네 개를 번갈아 앞으로 옮긴다
const tuft = (() => { const g = new THREE.BufferGeometry(), p = []; for (const [a, h] of [[0, 0.62], [1.1, 0.48], [2.2, 0.55], [3.6, 0.42]]) { const c = Math.cos(a) * 0.2, d = Math.sin(a) * 0.2; p.push(-0.06 + c * 0.3, 0, d * 0.3, 0.06 + c * 0.3, 0, d * 0.3, c * 1.3, h, d * 1.3); } g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); return g; })();
const meadow = [0, 1, 2, 3].map(() => {
  const at = new THREE.Object3D(), tone = new THREE.Color(), set = new THREE.Group();
  const scatter = (geometry, material, count, colors, low, size) => { const m = new THREE.InstancedMesh(geometry, material, count); for (let i = 0; i < count; i++) { at.position.set((i % 2 ? 1 : -1) * rand(7.5, 17), low, rand(-20, 20)); at.rotation.y = rand(0, 6); at.scale.setScalar(rand(size[0], size[1])); at.updateMatrix(); m.setMatrixAt(i, at.matrix); m.setColorAt(i, tone.set(pick(colors))); } m.frustumCulled = false; set.add(m); };
  scatter(tuft, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 150, [0x7fbf5c, 0x93cf6e, 0x6fb053], -0.24, [1, 1.9]);
  scatter(ballGeometry(0.13), new THREE.MeshLambertMaterial(), 46, [0xffffff, 0xffd75e, 0xff9db5, 0xc9a4f5], 0.12, [0.8, 1.4]);
  scene.add(set); return set;
});

// 하늘: 위아래 색이 다르고, 해 주변이 밝고, 밤에는 별이 뜬다
const skyUniforms = { top: { value: new THREE.Color(0x5fb4ec) }, low: { value: new THREE.Color(0xd9f1fb) }, glowColor: { value: new THREE.Color(0xfff3cf) }, night: { value: 0 }, time: { value: 0 } };
const dome = new THREE.Mesh(new THREE.SphereGeometry(235, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUniforms,
  vertexShader: "varying vec3 dir; void main() { dir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: `varying vec3 dir; uniform vec3 top, low, glowColor; uniform float night, time;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
    void main() {
      vec3 d = normalize(dir); vec3 c = mix(low, top, smoothstep(-0.02, 0.5, d.y));
      float s = max(0.0, dot(d, normalize(vec3(-0.42, 0.16, -0.9)))); c += glowColor * (pow(s, 6.0) * 0.28 + pow(s, 60.0) * 0.5) * (1.0 - night);
      vec2 g = vec2(atan(d.x, -d.z), asin(d.y)) * 42.0, cell = floor(g); float r = hash(cell); vec2 o = fract(g) - 0.5 - (vec2(hash(cell + 3.0), hash(cell + 7.0)) - 0.5) * 0.7;
      c += vec3(1.0, 0.95, 0.8) * step(0.86, r) * smoothstep(0.09, 0.0, length(o)) * (0.7 + 0.5 * sin(time * 2.0 + r * 90.0)) * night * smoothstep(0.05, 0.3, d.y) * 1.6;
      gl_FragColor = vec4(c, 1.0);
      #include <colorspace_fragment>
    }` }));
dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);
const cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), cloudShade = new THREE.MeshBasicMaterial({ color: 0xc4dcec, fog: false });
const sky = new THREE.Group();
for (let i = 0; i < 9; i++) {
  const c = new THREE.Group(), n = 4 + i % 3;
  for (const [material, dy, dz] of [[cloudShade, -1.3, -0.6], [cloudMaterial, 0, 0.6]]) for (let k = 0; k < n; k++) { const m = new THREE.Mesh(ballGeometry(4), material), mid = 1 - Math.abs(k - (n - 1) / 2) / n; m.position.set((k - (n - 1) / 2) * 4.6, mid * 2.6 + dy, dz); m.scale.set(1.1, 0.45 + mid * 0.6, 0.12); c.add(m); }
  c.position.set((i - 4) * 40 + Math.sin(i * 7) * 12, 62 + (i * 13) % 30, -185); c.scale.setScalar(0.8 + (i * 5 % 4) * 0.15); sky.add(c);
}
const moon = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false, transparent: true, opacity: 0 }));
moon.position.set(46, 84, -183); sky.add(moon);
// 멀리 보이는 산과 도시, 남산타워
const ridge = (seed, height, city) => drawn(2048, 256, (g, w, h) => {
  g.fillStyle = "#ffffff"; g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) g.lineTo(x, h - height * (0.55 + 0.25 * Math.sin(x * 0.006 + seed) + 0.14 * Math.sin(x * 0.017 + seed * 3) + 0.05 * Math.sin(x * 0.05)));
  g.lineTo(w, h); g.fill();
  if (city) { for (let x = 0; x < w; x += rand(22, 46)) g.fillRect(x, h - rand(0.35, 0.85) * height, rand(18, 40), h); g.fillRect(1290, h - 235, 8, 150); g.fillRect(1276, h - 178, 36, 26); }
});
const farHills = new THREE.MeshBasicMaterial({ map: ridge(1, 170, false), transparent: true, fog: false }), nearCity = new THREE.MeshBasicMaterial({ map: ridge(4, 110, true), transparent: true, fog: false });
[[farHills, -181, 62], [nearCity, -178, 50]].forEach(([m, pz, high]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(420, high), m); p.position.set(0, high / 2 + 8, pz); sky.add(p); });
scene.add(sky);

// 건물: 밤이 되면 창문에 불이 켜진다
const lights = [];
const buildingMaterial = i => once("building" + i, () => {
  const wall = ["#d9785f", "#f0dcb4", "#9cc3d8", "#e9a77c"][i], lit = LANES.concat(3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15).map(() => Math.random() < 0.7);
  const face = dark => drawn(512, 512, g => {
    g.fillStyle = dark ? "#000" : wall; g.fillRect(0, 0, 512, 512);
    if (!dark) {
      g.fillStyle = "rgba(29,43,68,.09)"; for (let y = 0; y < 512; y += 16) for (let x = y % 32 ? 0 : 20; x < 512; x += 40) if (Math.random() < 0.5) g.fillRect(x, y, 36, 13);
      g.fillStyle = "rgba(255,255,255,.55)"; for (let k = 0; k < 4; k++) g.fillRect(0, 112 + k * 120, 512, 9);
      const shade = g.createLinearGradient(0, 0, 0, 512); shade.addColorStop(0, "rgba(255,255,255,.18)"); shade.addColorStop(1, "rgba(29,43,68,.28)"); g.fillStyle = shade; g.fillRect(0, 0, 512, 512);
    }
    for (let k = 0; k < 16; k++) {
      const x = 26 + k % 4 * 121, y = 30 + Math.floor(k / 4) * 120;
      if (dark) { if (!lit[k]) continue; const warm = g.createLinearGradient(0, y, 0, y + 74); warm.addColorStop(0, "#fff0b8"); warm.addColorStop(1, "#ffb84d"); g.fillStyle = warm; g.fillRect(x, y, 92, 74); g.fillStyle = "#000"; g.fillRect(x + 43, y, 6, 74); if (k % 5 === 1) { g.fillStyle = "#5a3a12"; g.beginPath(); g.arc(x + 24, y + 48, 11, 0, 7); g.fill(); g.fillRect(x + 9, y + 56, 30, 18); } continue; }
      g.fillStyle = "#1d2b44"; g.fillRect(x - 7, y - 7, 106, 88); const glass = g.createLinearGradient(x, y, x + 92, y + 74); glass.addColorStop(0, "#9fd6ee"); glass.addColorStop(0.5, "#e4f6fc"); glass.addColorStop(0.52, "#8ecbe6"); glass.addColorStop(1, "#b9e4f3"); g.fillStyle = glass; g.fillRect(x, y, 92, 74);
      g.fillStyle = "#1d2b44"; g.fillRect(x + 43, y, 6, 74); g.fillStyle = "#ffffff"; g.fillRect(x - 11, y + 81, 114, 9);
      if (k % 7 === 3) { g.fillStyle = "#f7a6b4"; g.fillRect(x, y, 22, 74); g.fillRect(x + 70, y, 22, 74); }
    }
  });
  const m = new THREE.MeshLambertMaterial({ map: face(false), emissive: 0xffffff, emissiveMap: face(true), emissiveIntensity: 0 });
  lights.push(m); return m;
});
const makeBuilding = () => variant("building", 9, () => {
  const [w, h, d] = pick([[13, 12, 20], [12, 17, 18], [14, 9, 21]]);
  const block = new THREE.Mesh(boxGeometry(w, h, d), buildingMaterial(Math.floor(Math.random() * 4)));
  block.position.y = h / 2; block.add(new THREE.Mesh(boxGeometry(w + 0.3, h + 0.3, d + 0.3), inkLine));
  const g = group(block, box(w + 1, 0.7, d + 1, 0xfff6e6, 0, h + 0.25, 0, 0.26), box(w + 0.5, 1, d + 0.5, 0xb9a68c, 0, 0.45, 0, 0.2));
  for (const sx of [-1, 1]) {                                  // 모서리 기둥과 현관
    for (const sz of [-1, 1]) g.add(box(0.9, h, 0.9, 0xfff6e6, sx * w / 2, h / 2, sz * d / 2, 0.16));
    g.add(soft(1.6, 0.35, 5, 0.1, C.teal, sx * (w / 2 + 0.7), 3.3, 0, 0.12), box(0.3, 2.9, 3.6, C.ink, sx * (w / 2 + 0.16), 1.5, 0, 0)); const door = new THREE.Mesh(boxGeometry(0.34, 2.5, 1.5), glow(0xffe2a0)); door.position.set(sx * (w / 2 + 0.24), 1.45, 0.85); const twin = door.clone(); twin.position.z = -0.85; g.add(door, twin);
  }
  g.add(...pick([() => [tube(1.3, 1.3, 2, C.blue, -2, h + 1.7, 2, 14), tube(0.2, 1.45, 0.6, C.white, -2, h + 3, 2, 14)], () => [box(2.6, 1.3, 2, 0xdfe7ec, 2, h + 1.2, 3), box(2.2, 1.1, 2, 0xdfe7ec, 1.6, h + 1.1, -3)], () => [box(4, 2.4, 4, 0xfff6e6, 0, h + 1.7, 0), tube(0.06, 0.06, 4, C.ink, 0, h + 4.6, 0, 6, 0), box(1.7, 1, 0.08, C.red, 0.9, h + 6, 0)]])());
  if (Math.random() < 0.75) { const sign = plate(pick(["도서관", "공학관", "학생회관", "인문관", "학생식당"]), 7, 1.7, "#1d2b44", "#ffffff"); sign.position.set(0, h - 1.5, d / 2 + 0.56); g.add(sign); }
  return g;
});
function makeTree(week) {
  const kind = week <= 3 ? "blossom" : themeOf(week) === "dusk" ? "autumn" : "green", [deep, mid, light] = { blossom: [0xf08ba6, 0xffabc0, 0xffd0dc], autumn: [0xd9662f, 0xf08a4b, 0xffb65c], green: [0x4f9f58, 0x6fbf6a, 0x9bdb7e] }[kind];
  return variant("tree" + kind, 5, () => {
    const g = group(tube(0.2, 0.36, 2.4, C.brown, 0, 1.2, 0, 9), ball(1.35, mid, 0, 3.3, 0)); const n = 6;
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + rand(-0.3, 0.3), r = rand(0.75, 1); g.add(ball(Math.round(r * 5) / 5, i % 2 ? deep : mid, Math.cos(a) * 1.15, 2.75 + rand(0, 0.5), Math.sin(a) * 1.15)); }
    g.add(ball(0.8, light, -0.4, 4.2, 0.3, 0.05), ball(0.6, light, 0.6, 3.9, 0.7, 0.05)); return g;
  });
}
// 가로등: 밤에는 바닥에 둥근 불빛이 생긴다
const spot = drawn(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, "#fff"); r.addColorStop(0.45, "#777"); r.addColorStop(1, "#000"); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
const poolLight = new THREE.MeshBasicMaterial({ map: spot, color: 0xffc56b, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), bulbLight = new THREE.SpriteMaterial({ map: spot, color: 0xffd68a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
const makeLamp = () => variant("lamp", 1, () => {
  const bulb = new THREE.Mesh(ballGeometry(0.34), glow(0xffe9a8)); bulb.position.y = 5; const pool = new THREE.Mesh(new THREE.PlaneGeometry(9, 9), poolLight); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.2; const halo = new THREE.Sprite(bulbLight); halo.scale.set(4, 4, 1); halo.position.y = 5;
  return group(tube(0.09, 0.13, 4.6, C.ink, 0, 2.3, 0, 8, 0), tube(0.24, 0.34, 0.5, C.ink, 0, 0.25, 0, 10, 0), tube(0.12, 0.5, 0.3, C.ink, 0, 5.42, 0, 12, 0), bulb, pool, halo);
});
function makeBoard(week) {
  const text = isExam(week) || EVENTS[week] === "시험 D-7" ? pick(["열람실 24시간", "시험 간식 배부", "자리 맡지 마세요"]) : isTeamWeek(week) ? pick(["조원 구함", "조장 구함"]) : EVENTS[week] === "축제" ? pick(["축제 D-DAY", "주점 오픈"]) : pick(["과제 제출 23:59", "교환학생 모집", "동아리 모집", "출석 확인"]);
  return variant("board" + text, 1, () => { const sheet = plate(text, 3.2, 1.3, pick(["#e23b43", "#14997f", "#3f7fd0"]), "#ffffff"); sheet.position.set(0, 2.5, 0.15); return group(soft(3.5, 1.6, 0.22, 0.08, C.ink, 0, 2.5, 0, 0), sheet, box(0.16, 2, 0.16, C.wood, -1.35, 0.9, 0), box(0.16, 2, 0.16, C.wood, 1.35, 0.9, 0), box(4, 0.2, 0.7, C.wood, 0, 3.42, 0)); });
}
const makeVending = () => variant("vending", 1, () => {
  const front = plate("커피", 1.3, 0.5, "#fff4d6", "#7a4a2b"), g = group(soft(1.8, 3, 1.2, 0.14, C.red, 0, 1.5, 0), front, box(1.2, 0.34, 0.1, C.ink, 0, 0.5, 0.6, 0)); front.position.set(0, 2.55, 0.66);
  const panel = new THREE.Mesh(boxGeometry(1.36, 1.2, 0.06), glow(0xd8f4ff)); panel.position.set(0, 1.55, 0.62); g.add(panel); for (let i = 0; i < 6; i++) g.add(tube(0.12, 0.12, 0.36, [C.gold, C.teal, C.blue][i % 3], (i % 3 - 1) * 0.42, 1.3 + Math.floor(i / 3) * 0.55, 0.72, 10, 0.02)); return g;
});
const makeBench = () => variant("bench", 1, () => group(soft(2.6, 0.2, 0.9, 0.06, C.wood, 0, 0.7, 0), soft(2.6, 0.3, 0.16, 0.06, C.wood, 0, 1.1, -0.4), soft(2.6, 0.3, 0.16, 0.06, C.wood, 0, 1.5, -0.45), box(0.16, 0.7, 0.7, C.ink, -1, 0.35, 0, 0), box(0.16, 0.7, 0.7, C.ink, 1, 0.35, 0, 0)));
const makeBush = () => variant("bush", 3, () => group(ball(0.8, C.leaf, 0, 0.5, 0), ball(0.6, 0x4f9f58, 0.8, 0.35, 0.1), ball(0.6, 0x9bdb7e, -0.7, 0.4, 0.2)));
function person(color, hair, phone) {
  const g = group(soft(1.15, 1.25, 0.8, 0.28, color, 0, 1.15, 0), soft(0.95, 0.85, 0.85, 0.3, C.skin, 0, 2.2, 0), soft(1.08, 0.46, 0.96, 0.2, hair, 0, 2.52, -0.04), soft(1.04, 0.6, 0.3, 0.14, hair, 0, 2.28, -0.36), soft(0.36, 0.6, 0.4, 0.12, C.ink, -0.28, 0.3, 0), soft(0.36, 0.6, 0.4, 0.12, C.ink, 0.28, 0.3, 0), soft(0.28, 0.75, 0.34, 0.12, color, -0.68, 1.2, 0.1), soft(0.28, 0.75, 0.34, 0.12, color, 0.68, 1.2, 0.1));
  if (phone) g.add(soft(0.4, 0.62, 0.1, 0.05, C.ink, 0, 1.35, 0.55));
  for (const s of [-1, 1]) { const e = new THREE.Mesh(phone ? boxGeometry(0.2, 0.06, 0.04) : ballGeometry(0.07), glow(C.ink)); e.position.set(s * 0.2, 2.18, 0.44); g.add(e); }
  return g;
}
const HAIR = [C.hair, 0x222831, 0xb5743a], WEAR = [C.blue, 0x9a6bd1, 0xf0803c, 0x5b6b80, C.red, 0x5fae7a];
const makeStudent = () => variant("student", 7, () => { const g = person(pick(WEAR), pick(HAIR), false); if (Math.random() < 0.5) g.add(soft(0.8, 0.95, 0.12, 0.05, pick([C.gold, C.pink]), 0.1, 1.3, 0.5)); return g; });
const makeBooth = () => variant("booth", 3, () => { const color = pick([C.red, C.blue, C.gold]), g = group(box(3.6, 1.1, 1.4, C.wood, 0, 0.55, 0.4)); for (let i = 0; i < 5; i++) g.add(box(0.84, 0.16, 2.6, i % 2 ? C.white : color, (i - 2) * 0.84, 3.1, 0, 0.06)); for (const px of [-1.9, 1.9]) g.add(box(0.14, 3, 0.14, C.ink, px, 1.5, 1.1, 0)); const p = plate(pick(["주점", "떡볶이", "타로"]), 2, 0.7, "#ffffff", "#e23b43"); p.position.set(0, 0.6, 1.16); g.add(p); return g; });
const makeBulbs = () => variant("bulbs", 1, () => { const g = group(tube(0.1, 0.13, 7, C.ink, -5, 3.5, 0, 8, 0), tube(0.1, 0.13, 7, C.ink, 5, 3.5, 0, 8, 0)); for (let i = 0; i <= 14; i++) { const t = i / 7 - 1, m = new THREE.Mesh(ballGeometry(0.2), glow([0xffd75e, 0xff8f8f, 0x8fe3d6][i % 3])); m.position.set(t * 5, 5.4 + t * t * 1.5, 0); g.add(m); } return g; });
function makeProp(week) {
  if (week === 9 && Math.random() < 0.4) return makeBooth();
  const n = Math.random(); return n < 0.36 ? makeTree(week) : n < 0.54 ? makeLamp() : n < 0.66 ? makeBoard(week) : n < 0.74 ? makeBench() : n < 0.81 ? makeVending() : n < 0.9 ? makeBush() : makeStudent();
}

// 흩날리는 것: 개강 때는 꽃잎, 시험기간에는 시험지
const flakes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }), 70);
flakes.frustumCulled = false; scene.add(flakes);
const flake = Array.from({ length: 70 }, () => ({ x: rand(-20, 20), y: rand(0, 16), z: rand(-70, 6), spin: rand(0, 6), fall: rand(1.5, 3.5) }));
const dummy = new THREE.Object3D();
// 속도선
const streakMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, fog: false, depthWrite: false });
const streaks = Array.from({ length: 26 }, () => { const m = new THREE.Mesh(boxGeometry(0.06, 0.06, 9), streakMaterial); const a = rand(0, Math.PI); m.userData = { x: Math.cos(a) * rand(6, 11), y: 1 + Math.sin(a) * rand(5, 9), z: rand(-90, 0) }; scene.add(m); return m; });

// ───── 5. 등장인물 ─────
// 플레이어: 가방 멘 학생
const hero = new THREE.Group(), body = new THREE.Group();
const legs = [-0.21, 0.21].map(x => { const p = group(soft(0.3, 0.62, 0.32, 0.12, C.ink, 0, -0.3, 0), soft(0.36, 0.24, 0.54, 0.1, C.white, 0, -0.62, -0.08)); p.position.set(x, 0.74, 0); return p; });
const arms = [-0.55, 0.55].map(x => { const p = group(soft(0.27, 0.64, 0.3, 0.12, C.teal, 0, -0.24, 0), ball(0.15, C.skin, 0, -0.62, 0)); p.position.set(x, 1.42, 0); return p; });
const head = group(soft(0.86, 0.78, 0.78, 0.28, C.skin), soft(0.98, 0.44, 0.9, 0.2, C.hair, 0, 0.27, 0.03), soft(0.96, 0.62, 0.34, 0.16, C.hair, 0, 0.05, 0.3),
  tube(0.17, 0.17, 0.14, C.red, -0.52, 0, 0, 14), tube(0.17, 0.17, 0.14, C.red, 0.52, 0, 0, 14), soft(1.12, 0.12, 0.2, 0.05, C.red, 0, 0.55, 0));
head.children[3].rotation.z = head.children[4].rotation.z = Math.PI / 2; head.position.y = 2.02;
for (const s of [-1, 1]) { const eye = new THREE.Mesh(ballGeometry(0.07), glow(C.ink)); eye.position.set(s * 0.19, -0.04, -0.39); head.add(eye); }
const bag = group(soft(0.78, 0.86, 0.42, 0.16, C.gold), soft(0.54, 0.36, 0.18, 0.08, C.wood, 0, -0.16, 0.26), soft(0.3, 0.12, 0.12, 0.05, C.ink, 0, 0.47, 0));
bag.position.set(0, 1.2, 0.46);
body.add(...legs, ...arms, head, soft(0.88, 0.88, 0.56, 0.2, C.teal, 0, 1.12, 0), bag); hero.add(body);
const shieldBall = new THREE.Mesh(ballGeometry(1.55), new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.2, depthWrite: false }));
shieldBall.position.y = 1.3; hero.add(shieldBall);
const aura = new THREE.Mesh(tubeGeometry(0.2, 1.5, 5, 14), new THREE.MeshBasicMaterial({ color: 0xffa52b, transparent: true, opacity: 0.55, depthWrite: false }));
aura.rotation.x = -Math.PI / 2; aura.position.set(0, 1.2, 2.2); hero.add(aura);
scene.add(hero);

// 조교봇: 평소에는 지켜보고, 시험기간에는 보스가 된다
const faceCanvas = document.createElement("canvas"); faceCanvas.width = 512; faceCanvas.height = 320;
const faceTexture = new THREE.CanvasTexture(faceCanvas); faceTexture.colorSpace = THREE.SRGBColorSpace;
const robot = new THREE.Group();
const face = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 2.75), new THREE.MeshBasicMaterial({ map: faceTexture })); face.position.z = 1.42;
const antenna = group(tube(0.07, 0.07, 1.1, C.ink, 0, 0.5, 0, 8, 0), ball(0.32, C.red, 0, 1.2, 0)); antenna.position.y = 1.9;
const robotArms = [-1, 1].map(s => { const p = group(ball(0.55, C.white), soft(0.62, 2, 0.7, 0.2, C.blue, 0, -1.1, 0), soft(1.3, 1.1, 1.3, 0.25, C.red, 0, -2.5, 0)); p.position.set(s * 3.3, 0.3, 0); return p; });
const cap = group(box(4.6, 0.22, 4.6, C.ink, 0, 0.55, 0, 0), soft(3, 0.8, 2.4, 0.2, C.ink, 0, 0.1, 0, 0), box(0.12, 1.5, 0.12, C.gold, 2.1, -0.15, 2.1, 0), ball(0.24, C.gold, 2.1, -0.95, 2.1)); cap.position.y = 2.2;
const jet = new THREE.Mesh(tubeGeometry(0.75, 0.1, 2, 12), glow(0xffa52b)); jet.position.y = -3.7;
robot.add(soft(5.6, 3.9, 2.6, 0.5, C.white, 0, 0, 0, 0.18), face, antenna, ...robotArms, soft(2.7, 1, 1.7, 0.3, C.blue, 0, -2.4, 0, 0.14), cap, jet);
scene.add(robot);
let mood = "";
function setMood(next) {
  if (mood === next) return; mood = next;
  const g = faceCanvas.getContext("2d");
  g.fillStyle = "#1d2b44"; g.fillRect(0, 0, 512, 320);
  g.fillStyle = g.strokeStyle = { shock: "#ffd45c", smug: "#ff8f8f", angry: "#ff5a5a", dead: "#9fb0c4" }[next] || "#8fe3d6";
  g.lineWidth = 24; g.lineCap = "round";
  const arc = (x, y, r, a, b) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
  const line = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  if (next === "smug") { arc(150, 150, 46, Math.PI, 0); arc(362, 150, 46, Math.PI, 0); arc(256, 200, 52, 0.15, Math.PI - 0.15); }
  else if (next === "shock") { arc(150, 130, 46, 0, 7); arc(362, 130, 46, 0, 7); arc(256, 250, 24, 0, 7); }
  else if (next === "angry") { line(90, 84, 200, 130); line(422, 84, 312, 130); g.fillRect(130, 140, 56, 50); g.fillRect(326, 140, 56, 50); line(170, 262, 213, 236, 256, 262, 299, 236, 342, 262); }
  else if (next === "dead") { for (const x of [150, 362]) { line(x - 38, 92, x + 38, 168); line(x + 38, 92, x - 38, 168); } line(200, 250, 312, 250); }
  else { g.fillRect(122, 88, 56, 90); g.fillRect(334, 88, 56, 90); g.fillRect(206, 236, 100, 18); }
  faceTexture.needsUpdate = true;
}

// ───── 6. 길 위의 물건 ─────
const makeStamp = () => variant("stamp", 1, () => {
  const front = plate("F", 2, 2.3, "#e23b43", "#ffffff", (g, w, h) => { g.strokeStyle = "#fff"; g.lineWidth = 22; g.strokeRect(36, 36, w - 72, h - 72); });
  front.position.set(0, 1.35, 0.7);
  return group(soft(2.25, 2.6, 1.3, 0.16, C.red, 0, 1.32, 0, 0.14), front, tube(0.34, 0.52, 1.2, C.wood, 0, 3.15, 0), ball(0.68, C.wood, 0, 4, 0));
});
const makeWork = () => variant("work", 8, () => {                                          // 과제 더미: 낮아서 뛰어넘을 수 있다
  const label = plate(pick(["과제", "레포트", "퀴즈", "실습"]), 1.7, 0.62, "#fff3b8", "#1d2b44"); label.position.set(0, 0.5, 0.72);
  const g = group(soft(2.1, 0.44, 1.3, 0.06, C.white, 0, 0.23, 0), soft(2, 0.4, 1.24, 0.06, 0xf3f7fa, 0.05, 0.68, 0), label);
  g.children[1].rotation.y = 0.08; g.add(soft(0.5, 0.14, 0.3, 0.05, C.red, -0.7, 0.92, 0.45, 0.05)); return g;
});
const makeBooks = () => variant("books", 6, () => {                                         // 전공책 탑: 높아서 못 넘는다
  const colors = [C.blue, C.wood, C.teal, C.pink, C.red].sort(() => Math.random() - 0.5);
  const g = group(...LANES.concat(3, 4).map(i => { const b = soft(2.15, 0.56, 1.3, 0.07, colors[i], rand(-0.08, 0.08), 0.3 + i * 0.6, 0, 0.1); b.rotation.y = rand(-0.12, 0.12); return b; }));
  const label = plate("전공책", 1.5, 0.4, "#ffffff", "#1d2b44"); label.position.set(0, 1.5, 0.78); g.add(label); return g;
});
const makeHurdle = () => variant("hurdle", 1, () => {                                        // 과제 마감: 세 칸을 다 막아서 점프해야 한다
  const tape = plate("과제 마감 23:59", 7.5, 0.72, "#ffbf2b", "#1d2b44", (g, w, h) => { g.fillStyle = "#1d2b44"; for (const x of [0, w - 44]) for (let k = 0; k < 2; k++) g.fillRect(x + k * 26, 0, 13, h); });
  tape.position.set(0, 0.58, 0.14);
  return group(tape, box(7.6, 0.8, 0.2, C.gold, 0, 0.58, 0), soft(0.4, 1.2, 0.5, 0.1, C.red, -3.9, 0.6, 0), soft(0.4, 1.2, 0.5, 0.1, C.red, 3.9, 0.6, 0));
});
function makeMate() {                                          // 팀플 조원: 가다가 옆 칸으로 옮겨 간다
  const g = group(variant("mate", 6, () => person(pick(WEAR), pick(HAIR), true))), words = bubble(pick(["읽씹", "그날 안 돼요", "잠수", "조사만 할게요", "ㅋㅋ 넵", "내일 할게요"])); words.position.y = 3.6; g.add(words); g.userData.words = words; return g;
}
function makeWave() {                                          // 시험지 파도: 보스가 날린다. 점프해야 한다
  return group(...Array.from({ length: 7 }, (_, i) => { const s = plate("시험지", 1.15, 0.95, "#ffffff", "#e23b43", (g, w, h) => { g.strokeStyle = "#1d2b44"; g.lineWidth = 16; g.strokeRect(0, 0, w, h); }); s.position.set((i - 3) * 1.12, 0.5 + (i % 2) * 0.12, (i % 2) * 0.2); s.rotation.z = (i % 2 ? 1 : -1) * 0.08; return s; }));
}
function makePanel(o) {                                        // 쪽지시험 O, X 문
  const color = o ? "#3f7fd0" : "#e23b43", sign = plate(o ? "O" : "X", 2.1, 2.5, "#ffffff", color, (g, w, h) => { g.strokeStyle = color; g.lineWidth = 26; g.strokeRect(13, 13, w - 26, h - 26); }); sign.position.set(0, 1.45, 0.14);
  return group(soft(2.3, 2.7, 0.2, 0.08, o ? C.blue : C.red, 0, 1.45, 0), sign);
}
const TOUCH = matchMedia("(pointer: coarse)").matches;
const coinSide = () => once("coinFace", () => new THREE.MeshBasicMaterial({ map: drawn(128, 128, g => { g.fillStyle = "#ffbf2b"; g.fillRect(0, 0, 128, 128); write(g, "A+", 64, 68, 70, "#1d2b44"); }) }));
function makeCoin() {
  const disc = new THREE.Mesh(tubeGeometry(0.55, 0.55, 0.14, 24), [toon(C.gold), coinSide(), coinSide()]);
  disc.add(new THREE.Mesh(tubeGeometry(0.63, 0.63, 0.1, 24), inkLine)); disc.rotation.set(Math.PI / 2, Math.PI / 2, 0); disc.castShadow = true;
  return group(disc);
}
const ITEMS = {
  coffee: { name: "커피", line: "카페인 질주!", color: "#7a4a2b", make: () => group(tube(0.62, 0.46, 1.3, C.white, 0, 0, 0), tube(0.6, 0.53, 0.55, C.brown, 0, 0, 0, 20, 0.02), tube(0.68, 0.66, 0.2, C.ink, 0, 0.74, 0)) },
  notes: { name: "족보", line: "예측이 3번 보인다", color: "#3f7fd0", make: () => { const p = plate("족보", 0.95, 0.6, "#fff3b8", "#1d2b44"); p.position.z = 0.17; return group(soft(1.15, 1.4, 0.28, 0.08, C.blue), p); } },
  excuse: { name: "공결서", line: "한 번은 봐준다", color: "#14997f", make: () => { const p = plate("공결", 0.95, 0.6, "#ffffff", "#14997f"); p.position.z = 0.12; return group(soft(1.2, 1.4, 0.16, 0.06, C.white), p, ball(0.22, C.red, 0.35, -0.45, 0.1, 0.03)); } },
};
function makeItem(kind) {
  const thing = ITEMS[kind].make(), tag = bubble(ITEMS[kind].name, ITEMS[kind].color, "#ffffff", 0.75); thing.scale.setScalar(1.15); tag.position.y = 1.75;
  const ring = new THREE.Mesh(once("ring", () => new THREE.RingGeometry(0.85, 1.12, 28)), glow(0xffffff)); ring.rotation.x = -Math.PI / 2; ring.position.y = -1.3;
  return group(thing, tag, ring);
}
const lineMaterial = new THREE.MeshBasicMaterial({ map: drawn(512, 32, (g, w, h) => { g.fillStyle = "#e23b43"; for (let x = 6; x < w; x += 50) g.fillRect(x, 0, 36, h); }), transparent: true });
function flat(w, h, material, y) { const m = new THREE.Mesh(once("unit", () => new THREE.PlaneGeometry(1, 1)), material); m.rotation.x = -Math.PI / 2; m.scale.set(w, h, 1); m.position.y = y; return m; }
const warnMaterial = new THREE.MeshBasicMaterial({ color: C.red, transparent: true, opacity: 0.36, depthWrite: false });
const peekMaterial = new THREE.MeshBasicMaterial({ color: C.blue, transparent: true, opacity: 0.4, depthWrite: false });
const makeGate = (text, color) => variant("gate" + text, 1, () => {
  const sign = plate(text, 10, 1.9, color, "#ffffff"); sign.position.set(0, 7.6, 0.4);
  const pencil = x => { const g = group(tube(0.36, 0.36, 8.4, C.wood, 0, 4.2, 0, 6), tube(0.03, 0.36, 0.9, 0xf6dcb4, 0, 8.85, 0, 6), tube(0.38, 0.38, 0.3, C.pink, 0, 0.15, 0, 6, 0)); g.position.x = x; return g; };
  return group(soft(10.4, 2.2, 0.6, 0.12, C.ink, 0, 7.6, 0, 0), sign, pencil(-5.1), pencil(5.1));
});

// ───── 7. 게임하는 동안 바뀌는 값 ─────
let state = "menu";                                            // menu, play, pause, falling, finishing, end
let z = 0, x = 0, y = 0, vy = 0, lane = 1, jumpWait = 0;       // 위치, 높이, 향하는 칸
let clock = 0, score = 0, mental = 3, combo = 0, level = 0, week = FIRST_WEEK, cause = "";
let rush = 0, shield = false, peek = 0;                        // 커피, 공결서, 족보
let rows = [], nextRow = 0, plan = { week: FIRST_WEEK, k: 0 }, placedZ = -60, roadDone = false, itemIn = 4;
let boss = null, planes = [], fall = 0;
let coins = [], props = [], bits = [], propZ = 6, buildZ = 10;
let tips = new Set(), quizzes = [];                            // 처음 몇 판만 보여주는 안내, 이번 판 문제
let past = [], lastTraps = [], lastCaught = false, log = [];
let slow = 0, shake = 0, stumble = 0, squash = 0, finishTime = 0, sayTime = 0, moodTime = 0, hurt = 0, dust = 0;
const speedNow = () => speedAt(level) * (rush > 0 ? 1.55 : 1);
const restMood = () => boss ? "angry" : "think";

function startGame() {
  tips = new Set(); quizzes = [...QUIZ].sort(() => Math.random() - 0.5); showQuiz(null);
  for (const r of rows) r.objects.forEach(o => scene.remove(o));
  for (const o of [...coins, ...props, ...bits, ...planes]) scene.remove(o.mesh);
  rows = []; coins = []; props = []; bits = []; planes = []; past = []; log = []; lastTraps = []; lastCaught = false;
  z = x = y = vy = clock = score = combo = nextRow = rush = peek = slow = shake = stumble = squash = finishTime = jumpWait = hurt = fall = 0;
  lane = 1; mental = 3; week = FIRST_WEEK; level = (week - 1) * 5; shield = false; boss = null; cause = ""; roadDone = false; itemIn = 4;
  plan = { week, k: 0 }; placedZ = -speedAt(level) * 2.2; propZ = 6; buildZ = 10; body.rotation.set(0, 0, 0);
  fillRoad(); arrive();
  snap = true; $("startPanel").hidden = $("endPanel").hidden = $("pausePanel").hidden = true;
  $("hud").hidden = $("hudButtons").hidden = false; document.activeElement.blur();
  [...$("bars").children].forEach(b => { b.className = ""; b.children[0].style.height = "33%"; b.children[1].textContent = "?"; });
  $("rate").textContent = saved.games.length ? `${saved.games.length}판 동안 너를 봤다` : "아직 너를 모른다";
  if (!boss) { setMood("think"); say(saved.games.length ? "또 왔네. 네 버릇 기억하고 있어" : "처음 보는 학생이네. 관찰 시작"); }
  showHud(); state = "play";
}

// 앞쪽 길을 미리 만든다
function fillRoad() {
  while (!roadDone && placedZ > z - 165) {
    const w = plan.week, exam = isExam(w);
    if (exam && rows.length >= nextRow + 3) break;             // 보스전은 끝날 때까지 조금씩 만든다
    const k = plan.k++, lv = (w - 1) * 5 + Math.min(4, k), v = speedAt(lv), rage = exam && boss && boss.hp <= boss.max / 2;
    if (exam && k === 0) placedZ -= v * 2;
    const quiz = isQuizWeek(w) && (k === 1 || k === 3); if (quiz) placedZ -= v * 2.4;   // 문제 읽을 시간
    const row = { i: rows.length, week: w, level: lv, z: placedZ, kind: "ai", solid: [], objects: [], stamps: [], tips: [], traps: [], blocked: -1, coin: -1, count: 1, committed: -1, dropped: 0 };
    if (exam) {
      const kind = (w === 8 ? ["1", "2", "wave", "1", "2"] : ["2", "wave", "1", "2", "2", "wave"])[k % (w === 8 ? 5 : 6)];
      if (kind === "wave") row.kind = "wave"; else row.count = +kind;
    } else if (quiz) row.kind = "quiz";
    else if (k === 2 && w !== 9 || isWorkWeek(w) && k === 4) row.kind = "hurdle";
    else if (isTeamWeek(w) ? k === 1 || k === 3 || k === 4 : w > 2 && k === 4 && Math.random() < 0.6) row.kind = "team";
    row.line = row.z + dodgeSeconds(lv) * v;
    build(row, k); rows.push(row);
    if (k === 0) add(row, makeGate(weekTitle(w), exam ? "#e23b43" : isTeamWeek(w) ? "#14997f" : "#1d2b44"), 0, 0, row.line + 7);
    placedZ -= Math.max(gapSeconds(lv) * (rage ? 0.86 : 1), dodgeSeconds(lv) + 0.32) * v;
    if (!exam && plan.k === 5) plan = { week: w + 1, k: 0 };
  }
  const weekAt = rows.length ? rows[rows.length - 1].week : week;   // 멀리 있는 배경은 앞으로 올 주차에 맞춘다
  while (propZ > z - 165) {
    for (const side of [-1, 1]) if (Math.random() < 0.85) prop(makeProp(weekAt), side * rand(6.6, 9.8), propZ + rand(-2, 2), side * -0.25);
    if (weekAt === 9 && Math.round(propZ / 7) % 2 === 0) prop(makeBulbs(), 0, propZ, 0);
    propZ -= 7;
  }
  while (buildZ > z - 190) { for (const side of [-1, 1]) prop(makeBuilding(), side * rand(20, 25), buildZ + rand(-2, 2), 0); buildZ -= 25; }
}
function prop(mesh, px, pz, turn) { mesh.position.set(px, -0.12, pz); mesh.rotation.y = turn; scene.add(mesh); props.push({ mesh }); }
function add(row, mesh, px, py, pz) { mesh.position.set(px, py, pz); scene.add(mesh); row.objects.push(mesh); return mesh; }
function drop(row, kind, l, py, pz) { const mesh = kind === "coin" ? makeCoin() : makeItem(kind); mesh.position.set(laneX(l), py, pz); scene.add(mesh); coins.push({ mesh, lane: l, kind, row: row.i }); }

// 처음 세 판까지는 새로운 게 나올 때 한 번씩 알려준다
function tip(row, key, words, pz) {
  if (BOT || saved.games.length >= 3 || tips.has(key)) return;
  tips.add(key); const b = bubble(words, "#14997f", "#ffffff", 1.35); add(row, b, 0, 3.1, pz); row.tips.push(b);
}
function build(row, k) {
  const exam = isExam(row.week);
  if (row.kind === "quiz") {
    const [question, answer] = quizzes.pop() || pick(QUIZ); row.question = question; row.answer = answer ? 0 : 2;
    [0, 2].forEach(l => { const mesh = add(row, makePanel(l === 0), laneX(l), 0, row.z); if (l !== row.answer) row.solid.push({ lane: l, low: false, why: "쪽지시험을 틀렸다", mesh }); else row.door = mesh; });
    row.solid.push({ lane: 1, low: false, why: "답을 안 골랐다", mesh: add(row, makeBooks(), 0, 0, row.z) }); return;
  }
  if (row.kind === "hurdle") {
    const mesh = add(row, makeHurdle(), 0, 0, row.z);
    LANES.forEach(l => row.solid.push({ lane: l, low: true, why: "과제 마감을 놓쳤다", mesh })); tip(row, "jump", TOUCH ? "위로 밀어 점프!" : "스페이스로 점프!", row.z);
    const l = pick(LANES); for (let i = -2; i <= 2; i++) drop(row, "coin", l, 2.7 - i * i * 0.36, row.z - i * 2.6);
    return;
  }
  if (row.kind === "wave") { add(row, flat(LANE * 3, 0.5, lineMaterial, 0.03), 0, 0.03, row.line); return; }
  if (row.kind === "team") {
    const from = LANES.filter(l => l !== Math.floor(Math.random() * 3)), free = pick(from), to = LANES.filter(l => l !== free);   // 처음에 비어 있던 칸이 막힌다
    row.mates = from.map((l, i) => ({ mesh: add(row, makeMate(), laneX(l), 0, row.z), from: l, to: to[i] }));
    row.mates.forEach(m => row.solid.push({ lane: m.to, low: false, why: "팀플에 붙잡혔다", mesh: m.mesh }));
    add(row, flat(LANE * 3, 0.5, lineMaterial, 0.03), 0, 0.03, row.line); return;
  }
  // 조교봇이 예측하는 줄
  tip(row, "line", "선 밟으면 F 낙하", row.line);
  add(row, flat(LANE * 3, 0.5, lineMaterial, 0.03), 0, 0.03, row.line);
  if (!exam && row.week !== 9 && Math.random() < (isWorkWeek(row.week) ? 0.95 : 0.6)) {
    row.blocked = pick(LANES); const low = isWorkWeek(row.week) || Math.random() < 0.6;
    row.solid.push({ lane: row.blocked, low, why: low ? "과제에 깔렸다" : "전공책에 부딪혔다", mesh: add(row, low ? makeWork() : makeBooks(), laneX(row.blocked), 0, row.z) });
  } else if (!exam && row.week > 8 && Math.random() < 0.5) row.count = 2;
  const open = LANES.filter(l => l !== row.blocked);
  if (--itemIn <= 0 || exam && k === 1) {
    itemIn = Math.floor(rand(6, 9)); row.coin = pick(open);
    drop(row, exam && k === 1 ? pick(["coffee", "notes"]) : pick(["coffee", "coffee", "notes", shield ? "notes" : "excuse"]), row.coin, 1.35, row.line + 2);
  } else if (row.week === 9 || Math.random() < 0.75) { row.coin = pick(open); for (let i = 0; i < 5; i++) drop(row, "coin", row.coin, 1, row.line + 0.8 + i * 1.9); }
}

// 다음 줄이 눈앞에 왔을 때: 주차를 넘기고, 보스를 부르고, 조교봇이 예측한다
function arrive() {
  if (!rows[nextRow]) fillRoad();
  const row = rows[nextRow]; if (!row) return;
  level = row.level;
  if (row.week !== week) { week = row.week; if (state === "play" && EVENTS[week] && !isQuizWeek(week) && !isExam(week)) say({ 4: "팀플 조심해. 갑자기 옆으로 샌다", 6: "과제는 뛰어넘어", 3: "첫 과제부터 밀리면 안 되지", 11: "휴강한 거 다 보강한다", 7: "시험 일주일 남았다", 9: "축제라고 방심하네", 10: "조원들 또 잠수 탔더라", 12: "과제 또 냈다", 14: "발표 자료 다 됐지?", 15: "기말은 봐주는 거 없다" }[week] || EVENTS[week]); }
  if (isExam(week) && !boss) {
    boss = week === 8 ? { name: "중간고사 조교봇", hp: 10, max: 10 } : { name: "기말고사 조교봇", hp: 16, max: 16 };
    setMood("angry"); pop(week === 8 ? "중간고사!" : "기말고사!", "#e23b43"); say("예측을 빗나가게 해야 나를 이긴다"); sound.alarm(); showBoss();
  }
  showQuiz(row.kind === "quiz" ? row.question : null);
  if (row.kind !== "ai") return;
  // 플레이어가 빨간 선을 밟기 전에 예측은 이미 끝난다
  row.input = Brain.encode({ lane, blocked: row.blocked, coin: row.coin, past, lastTraps, lastCaught });
  row.probs = brain.predict(row.input);
  const open = LANES.filter(l => l !== row.blocked);
  row.traps = open.map(l => [row.probs[l] + Math.random() * 0.02, l]).sort((a, b) => b[0] - a[0]).slice(0, row.count).map(e => e[1]);
  row.random = row.count / open.length;                        // 아무 칸이나 찍었을 때 맞힐 확률
  if (peek > 0) {                                              // 족보: 예측을 미리 보여준다
    peek--; row.peeked = true;
    for (const l of row.traps) { const d = row.line - row.z; add(row, flat(LANE - 0.2, d, peekMaterial, 0.025), laneX(l), 0.025, row.z + d / 2); const tag = bubble("F 예정", "#3f7fd0", "#ffffff", 0.8); add(row, tag, laneX(l), 2, row.z); }
  }
}

// 빨간 선을 밟은 순간
function commit(row) {
  row.committed = lane; row.dropped = clock;
  if (row.kind === "team") { sound.whoosh(); return; }
  if (row.kind === "wave") {
    row.wave = add(row, makeWave(), 0, 0, row.z - 26); LANES.forEach(l => row.solid.push({ lane: l, low: true, why: "시험지에 휩쓸렸다", mesh: row.wave })); sound.whoosh(); return;
  }
  row.caught = row.traps.includes(lane); row.fooled = !row.caught && lane !== row.blocked;
  row.fair = !row.peeked && rush <= 0;                         // 족보를 봤거나 질주 중이면 적중률과 학습에서 뺀다
  for (const l of row.traps) {
    const s = add(row, makeStamp(), laneX(l), 13, row.z), d = row.line - row.z; row.stamps.push(s); row.solid.push({ lane: l, low: false, why: "F를 받았다", mesh: s });
    add(row, flat(LANE - 0.2, d, warnMaterial, 0.02), laneX(l), 0.02, row.z + d / 2);
  }
  const comment = row.caught ? taunt(row) : null;
  [...$("bars").children].forEach((b, l) => { b.className = l === lane ? "you" : ""; b.children[0].style.height = b.children[1].textContent = percent(row.probs[l]); });
  if (row.caught) { setMood("smug"); moodTime = 0.7; if (Math.random() < 0.4) say(comment); } else if (row.fooled) { setMood("shock"); moodTime = 0.7; }
  if (row.fair) {
    log.push({ caught: row.caught, random: lane === row.blocked ? 0 : row.random, coin: row.coin, lane, stay: past.length ? past[past.length - 1] === lane : null });
    const recent = log.slice(-10); $("rate").textContent = `최근 ${recent.length}번 중 ${recent.filter(e => e.caught).length}번 맞힘`;
    brain.learn(row.input, lane);
  }
  past.push(lane); lastTraps = row.traps; lastCaught = row.caught; sound.whoosh();
}

// 실제로 이번 선택에서 드러난 습관에 맞춰 말한다
function taunt(row) {
  const n = past.length;
  if (n > 1 && past[n - 1] === lane && past[n - 2] === lane) return "또 그 칸이네";
  if (row.coin === lane) return pick(["좋은 거 보이면 가는구나", "미끼 물었다"]);
  if (n > 1 && past[n - 2] === lane) return "왔다 갔다 하는 거 다 보여";
  if (row.probs[lane] >= 0.6) return `${LANE_NAMES[lane]}, ${percent(row.probs[lane])} 확신했어`;
  return pick(["거기로 올 줄 알았어", "찍었는데 맞았네"]);
}

// 줄을 지나는 순간: 부딪혔는지 판정한다
function pass(row) {
  const at = clamp(Math.round(x / LANE) + 1, 0, 2), crash = row.solid.find(s => s.lane === at && !(s.low && y > CLEAR));
  let damage = row.fooled ? 2 : 1;
  if (crash && rush > 0) {
    score += 50; damage = 2; pop("돌파 +50", "#e07b00"); scene.remove(crash.mesh); burst(x, 1.2, row.z, [C.white, C.gold, C.red], 16); sound.smash(); if (!calm) shake = Math.max(shake, 0.25);
  } else if (crash && shield) {
    shield = false; damage = 0; pop("공결 처리!", "#14997f"); burst(x, 1.5, row.z, [0x7fd8ff, C.white], 18); sound.near();
  } else if (crash) {
    mental--; combo = 0; damage = 0; cause = crash.why; stumble = 0.7; if (!calm) { shake = 0.5; slow = 0.2; }
    pop("멘탈 -1", "#e23b43"); if (!BOT && navigator.vibrate) navigator.vibrate(90); $("flash").style.opacity = 0.4; setTimeout(() => { $("flash").style.opacity = 0; }, 60);
    burst(x, 1.2, row.z, [C.red, C.white, C.ink], 18); sound.hit();
  } else if (row.fooled) {
    combo = Math.min(5, combo + 1); score += 100 * combo; pop(`예측 실패 +${100 * combo}`, "#0d8069"); burst(x, 2, row.z, [C.teal, C.gold, C.white], 6 + combo * 3); sound.win(combo);
  } else if (row.caught) { score += 50; combo = 0; pop("간발의 차 +50", "#1d2b44"); sound.near(); }
  else if (row.kind === "hurdle") { score += 50; pop("과제 제출 +50", "#1d2b44"); sound.near(); }
  else if (row.kind === "team") { score += 50; pop("팀플 탈출 +50", "#0d8069"); sound.near(); }
  else if (row.kind === "quiz") { score += 200; pop("정답 +200", "#0d8069"); scene.remove(row.door); burst(x, 1.5, row.z, [C.white, C.blue, C.gold], 16); sound.win(3); }
  else if (row.kind === "wave") { score += 50; pop("시험지 통과 +50", "#1d2b44"); sound.near(); }
  if (row.kind === "quiz") showQuiz(null);
  nextRow++;
  if (mental <= 0) { state = "falling"; finishTime = 1; sound.over(); return; }
  if (boss && damage) { throwPlane(damage); boss.hp = Math.max(0, boss.hp - damage); showBoss(); if (!boss.hp) return beatBoss(); }
  arrive();
}

// 종이비행기를 날려 보스를 맞힌다
function throwPlane(damage) {
  const mesh = solid(once("plane", () => { const g = new THREE.ConeGeometry(0.75, 2.2, 3); g.scale(1, 1, 0.28); g.rotateX(-Math.PI / 2); return g; }), once("planeInk", () => { const g = new THREE.ConeGeometry(0.95, 2.6, 3); g.scale(1, 1, 0.34); g.rotateX(-Math.PI / 2); return g; }), damage > 1 ? C.gold : C.white, x, 2, z);
  mesh.scale.setScalar(damage > 1 ? 1.25 : 0.8); scene.add(mesh); planes.push({ mesh, t: 0, x, y: y + 2, damage });
}
function beatBoss() {
  const last = week === WEEKS;
  for (const r of rows.splice(nextRow)) { r.objects.forEach(o => scene.remove(o)); coins = coins.filter(c => { if (c.row === r.i) scene.remove(c.mesh); return c.row !== r.i; }); }
  score += last ? 3000 : 1000; fall = 1.9; boss = null; showBoss(); pop(last ? "기말고사 끝!" : "중간고사 끝!", "#0d8069"); sound.clear();
  if (last) {
    roadDone = true; state = "finishing"; finishTime = 2.6; score += mental * 500; say("내년에 또 보자");
    prop(makeGate("종강", "#14997f"), 0, z - speedNow() * 1.5, 0); return;
  }
  if (mental < 3) { mental++; say("멘탈 1칸 회복"); } else say("기말 때 두고 보자");
  plan = { week: week + 1, k: 0 }; placedZ = z - speedAt(level) * 2.8; arrive();
}

// ───── 8. 매 순간 움직이기 ─────
function move(direction) {
  if (state !== "play") return;
  const next = clamp(lane + direction, 0, 2); if (next !== lane) { lane = next; sound.step(); }
}
function jump() { if (state === "play") jumpWait = 0.13; }     // 조금 일찍 눌러도 착지하자마자 뛴다
function dive() { if (state === "play" && y > 0) vy = -22; }

function step(real) {
  if (state !== "play" && state !== "finishing" && state !== "falling") return;
  slow = Math.max(0, slow - real);
  const dt = real * (slow > 0 ? 0.45 : 1) * (state === "falling" ? 0.3 : 1);
  clock += dt; rush = Math.max(0, rush - dt); jumpWait = Math.max(0, jumpWait - dt);
  if (BOT && state === "play") autoPlay();
  z -= speedNow() * dt; score += dt * 10;
  x += clamp(laneX(lane) - x, -34 * dt, 34 * dt);
  if (jumpWait > 0 && y <= 0) { vy = JUMP; jumpWait = 0; y = 0.001; sound.jump(); puff(5); }
  if (y > 0) { vy -= GRAVITY * dt; y += vy * dt; if (y <= 0) { y = vy = 0; squash = 1; puff(6); sound.land(); } }
  for (const c of coins) {
    const p = c.mesh.position, pull = rush > 0 ? 3 : 1.15;     // 질주 중에는 옆 칸 A+도 끌려온다
    if (c.got || p.z < z - 0.5 || p.z > z + 3 || Math.abs(x - p.x) > pull || Math.abs(p.y - 1 - y) > (rush > 0 ? 3 : 1.35)) continue;
    c.got = true; if (c.kind === "coin") { score += 20; sound.coin(); burst(p.x, p.y, p.z, [C.gold], 3); } else take(c.kind, p);
  }
  const row = rows[nextRow];
  if (state === "play" && row) { if (row.kind !== "hurdle" && row.kind !== "quiz" && row.committed < 0 && z <= row.line) commit(row); if (z <= row.z) pass(row); }
  fillRoad();
  for (const r of rows) if (r.objects.length && r.z > z + 16) { r.objects.forEach(o => scene.remove(o)); r.objects = []; r.stamps = []; r.mates = null; }
  coins = coins.filter(c => { const keep = !c.got && c.mesh.position.z < z + 12; if (!keep) scene.remove(c.mesh); return keep; });
  props = props.filter(p => { const keep = p.mesh.position.z < z + 26; if (!keep) scene.remove(p.mesh); return keep; });
  sound.beat(dt, level, !!boss, rush > 0);
  if (state !== "play") { finishTime -= real; if (finishTime <= 0) endGame(state === "finishing"); }
}
function take(kind, p) {
  if (kind === "coffee") rush = RUSH; else if (kind === "notes") peek += 3; else shield = true;
  pop(ITEMS[kind].line, ITEMS[kind].color); burst(p.x, 1.5, p.z, [C.gold, C.white], 14); sound.item();
}

// 테스트용 자동 플레이: 정해진 습관대로 고르고, 도장을 보면 0.25초 뒤에 피한다
let botChoice = {};
function autoPlay() {
  const row = rows[nextRow]; if (!row) return;
  if (BOT === "human") return humanPlay(row);
  const left = (z - row.z) / speedNow(), away = [...LANES].sort((a, b) => Math.abs(a - lane) - Math.abs(b - lane));
  if (botChoice.row !== row) { const open = LANES.filter(l => l !== row.blocked); botChoice = { row, at: clock, lane: BOT === "coin" ? (row.coin >= 0 ? row.coin : open.includes(lane) ? lane : open[0]) : BOT === "stay" ? 1 : pick(open) }; }
  if (row.kind === "ai" && row.committed < 0 && clock - botChoice.at > 0.1) lane = botChoice.lane;
  if (BOT === "noob") return;
  if (row.kind === "quiz") lane = row.answer;
  if ((row.kind === "hurdle" || row.kind === "wave") && left < 0.26) jump();
  if (row.committed >= 0 && row.kind !== "wave" && clock - row.dropped > 0.25 && row.solid.some(s => s.lane === lane)) lane = away.find(l => !row.solid.some(s => s.lane === l));
}

// 난이도 측정용: 사람처럼 0.36초쯤 뒤에 반응하고, 점프 시점이 흔들리고, 가끔 놓친다
const wobble = (mean, spread) => mean + spread * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
function humanPlay(row) {
  if (botChoice.row !== row) {
    const open = LANES.filter(l => l !== row.blocked);
    botChoice = { row, at: clock + 0.12, goal: row.kind === "quiz" ? (Math.random() < 0.85 ? row.answer : 2 - row.answer) : row.kind === "ai" ? (row.coin >= 0 && Math.random() < 0.5 ? row.coin : pick(open)) : lane, react: Math.max(0.22, wobble(0.36, 0.06)), jumpAt: wobble(0.27, 0.05), miss: Math.random() < 0.03, key: 0 };
  }
  const b = botChoice, press = goal => { if (goal !== lane && clock >= b.key) { lane += Math.sign(goal - lane); b.key = clock + 0.1; } };
  if (row.committed < 0) { if (clock > b.at) press(b.goal); }
  else if (!b.miss && row.kind !== "wave" && clock - row.dropped > b.react) {
    if (b.safe === undefined) b.safe = row.solid.some(s => s.lane === lane) ? [...LANES].sort((p, q) => Math.abs(p - lane) - Math.abs(q - lane)).find(l => !row.solid.some(s => s.lane === l)) : lane;
    press(b.safe);
  }
  if ((row.kind === "hurdle" || row.kind === "wave") && !b.miss && (z - row.z) / speedNow() < b.jumpAt) { jump(); b.miss = true; }
}

// ───── 9. 그리기 ─────
const bitGeometry = boxGeometry(0.22, 0.22, 0.05);
function burst(px, py, pz, colors, count, ahead = 1) {
  if (bits.length > 150) return;
  for (let i = 0; i < count; i++) { const mesh = new THREE.Mesh(bitGeometry, toon(pick(colors))); mesh.position.set(px, py, pz); scene.add(mesh); bits.push({ mesh, vx: rand(-6, 6), vy: rand(2, 9), vz: rand(-26, -8) * ahead, life: rand(0.4, 0.9) }); }
}
function puff(n) { for (let i = 0; i < n && bits.length < 150; i++) { const mesh = new THREE.Mesh(ballGeometry(0.16), glow(0xffffff)); mesh.position.set(x + rand(-0.4, 0.4), 0.15, z + 0.4); scene.add(mesh); bits.push({ mesh, vx: rand(-2, 2), vy: rand(1, 3), vz: rand(-10, -2), life: rand(0.2, 0.4), dust: true }); } }

const THEMES = {
  day: { sky: 0xd3edf8, top: 0x4fa9ea, glow: 0xfff3cf, cloud: 0xffffff, shade: 0xc9e0ee, hill: 0xa3cbdc, city: 0x86b5cc, rim: 0xfff2d0, hemi: 1.75, sun: 2.5, light: 0xfff0d0, night: 0, bloom: 0.16 },
  dusk: { sky: 0xffc39a, top: 0x8f7fd0, glow: 0xffb25e, cloud: 0xffe3cf, shade: 0xf0a59c, hill: 0xc88fa8, city: 0x9d6f98, rim: 0xffb070, hemi: 1.4, sun: 2.6, light: 0xffa766, night: 0.5, bloom: 0.34 },
  night: { sky: 0x35457f, top: 0x0f1738, glow: 0x5a6cc0, cloud: 0x4a5c98, shade: 0x35457a, hill: 0x24315f, city: 0x1a244b, rim: 0x86a0ff, hemi: 1.15, sun: 1.25, light: 0x9db4ff, night: 1, bloom: 0.6 },
};
const tint = new THREE.Color();
let snap = true, camX = 0, camY = 0, night = 0, pose = 0;
function draw(dt, now) {
  const moving = state === "play" || state === "finishing", run = clock * (13 + level * 0.05) * (rush > 0 ? 1.4 : 1), ease = k => Math.min(1, dt * k);
  stumble = Math.max(0, stumble - dt); shake = Math.max(0, shake - dt); squash = Math.max(0, squash - dt * 5); hurt = Math.max(0, hurt - dt);
  // 학생
  const air = y > 0, swing = moving && !air ? Math.sin(run) * 1.05 : 0, side = x - laneX(lane);
  legs[0].rotation.x = air ? 0.9 : swing; legs[1].rotation.x = air ? -0.7 : -swing; arms[0].rotation.x = air ? -2.5 : -swing; arms[1].rotation.x = air ? -2.5 : swing;
  hero.position.set(x, y + (moving && !air ? Math.abs(Math.cos(run)) * 0.16 : 0), z);
  body.rotation.set(state === "falling" ? Math.max(-1.5, body.rotation.x - dt * 5) : stumble > 0 ? -Math.sin(stumble / 0.7 * Math.PI) * 0.45 : moving ? -0.12 - (rush > 0 ? 0.2 : 0) : 0, side * 0.2, clamp(side * 0.16, -0.4, 0.4));
  body.scale.set(1 + squash * 0.15, 1 - squash * 0.2 + (air ? 0.05 : 0), 1 + squash * 0.15);
  bag.rotation.x = Math.sin(run * 2) * 0.05; head.rotation.x = air ? -0.15 : 0;
  hero.visible = !(stumble > 0 && state === "play" && !calm && Math.floor(stumble * 16) % 2);
  shieldBall.visible = shield; shieldBall.scale.setScalar(1 + Math.sin(now * 5) * 0.04); aura.visible = rush > 0 && (rush > 0.8 || Math.floor(rush * 12) % 2 === 0); aura.scale.set(1 + Math.sin(now * 40) * 0.1, 1 + Math.sin(now * 31) * 0.15, 1);
  if (moving && !air && (dust -= dt) <= 0) { dust = rush > 0 ? 0.04 : 0.16; puff(1); }
  // 조교봇과 보스
  const row = rows[nextRow], slam = row && row.committed >= 0 && row.kind !== "team";
  pose += ((boss || fall > 0 && state === "finishing" ? 1 : 0) - pose) * ease(3); fall = Math.max(0, fall - dt);
  const drift = boss && slam && row.traps.length ? laneX(row.traps[0]) * 1.3 : Math.sin(now * 0.9) * (1.8 + pose * 2);
  robot.position.x += (drift - robot.position.x) * ease(6);
  robot.position.y = 13.5 - pose * 3.6 + Math.sin(now * 1.9) * 0.4; robot.position.z = z - 40 + pose * 9;
  robot.rotation.set(slam && boss ? 0.22 : 0.05, -robot.position.x * 0.03, Math.sin(now * 1.3) * 0.04 + (hurt > 0 ? Math.sin(now * 60) * 0.12 : 0));
  robot.scale.setScalar(1 + pose * 0.4 + (hurt > 0 ? 0.06 : 0)); cap.visible = pose > 0.3; antenna.visible = !cap.visible;
  jet.scale.set(1, 1 + Math.sin(now * 35) * 0.2, 1);
  if (fall > 0) { const t = 1.9 - fall; robot.position.y += 5 * t - 9 * t * t; robot.rotation.z += t * 5; robot.position.z -= t * 14; if (Math.random() < 0.5) burst(robot.position.x + rand(-3, 3), Math.max(1, robot.position.y), robot.position.z, [C.red, C.gold, C.teal, C.white, C.blue], 3); }
  robotArms.forEach((a, i) => { a.rotation.x += ((slam ? -1.5 : 0.1) - a.rotation.x) * ease(16); a.rotation.z = (i ? 1 : -1) * (0.18 + pose * 0.25); });
  if (moodTime > 0 && (moodTime -= dt) <= 0) setMood(restMood()); else if (fall > 0) setMood("dead"); else if (mood === "dead") setMood(restMood());
  if (sayTime > 0 && (sayTime -= dt) <= 0) $("say").classList.remove("on");
  planes = planes.filter(p => {
    p.t += dt / 0.38; const k = Math.min(1, p.t), m = p.mesh.position, r = robot.position; m.set(p.x + (r.x - p.x) * k, p.y + (r.y - p.y) * k + Math.sin(k * Math.PI) * 2, z - 2 + (r.z + 3 - z + 2) * k); p.mesh.rotation.z += dt * 10;
    if (k < 1) return true;
    scene.remove(p.mesh); hurt = 0.25; burst(m.x, m.y, m.z, [C.gold, C.white, C.red], p.damage * 7, 1.3); sound.boom(); return false;
  });
  // 도장, 조원, 시험지 파도
  for (const r of rows) {
    if (!r.objects.length) continue;
    for (const t of r.tips) t.visible = z - t.position.z > 9;
    for (const s of r.stamps) {
      const t = (clock - r.dropped) / 0.18;
      if (t < 1) { s.position.y = 13 * (1 - t * t); continue; }
      if (!s.userData.landed) { s.userData.landed = true; sound.stamp(); burst(s.position.x, 0.3, s.position.z, [C.red], 6); if (!calm) shake = Math.max(shake, 0.16); }
      const q = Math.max(0, 1 - (t - 1) / 0.9); s.position.y = 0; s.scale.set(1 + q * 0.2, 1 - q * 0.3, 1 + q * 0.2);
    }
    if (r.mates) for (const m of r.mates) { m.mesh.userData.words.visible = z - r.z > 7; const t = r.committed < 0 ? 0 : clamp((clock - r.dropped) / 0.22, 0, 1); m.mesh.position.x = laneX(m.from) + (laneX(m.to) - laneX(m.from)) * t * (2 - t); m.mesh.position.y = Math.abs(Math.sin(now * 7 + m.to)) * 0.18; m.mesh.rotation.z = (m.to - m.from) * -0.25 * Math.sin(t * Math.PI); }
    if (r.wave) { const t = clamp((z - r.z) / (r.line - r.z), 0, 1); r.wave.position.z = z > r.z ? r.z - 26 * t : r.z; r.wave.children.forEach((s, i) => { s.position.y = 0.5 + Math.abs(Math.sin(now * 9 + i)) * 0.18; }); }
  }
  for (const c of coins) { if (c.kind === "coin") c.mesh.rotation.y = Math.sin(now * 3 + c.mesh.position.z * 0.3) * 0.5; else { c.mesh.children[0].rotation.y = Math.sin(now * 2.4) * 0.6; c.mesh.children[0].position.y = Math.sin(now * 4) * 0.12; } }
  bits = bits.filter(b => {
    b.life -= dt; if (!b.dust) b.vy -= 22 * dt; const p = b.mesh.position; p.x += b.vx * dt; p.y += b.vy * dt; p.z += b.vz * dt;
    if (b.dust) b.mesh.scale.setScalar(Math.max(0.01, b.life * 3)); else { b.mesh.rotation.x += dt * 9; b.mesh.rotation.y += dt * 7; }
    if (b.life <= 0) scene.remove(b.mesh); return b.life > 0;
  });
  // 하늘과 빛
  const T = THEMES[themeOf(week)], k = snap ? 1 : ease(1.6); snap = false;
  scene.fog.color.lerp(tint.set(T.sky), k); skyUniforms.low.value.copy(scene.fog.color); skyUniforms.top.value.lerp(tint.set(T.top), k); skyUniforms.glowColor.value.lerp(tint.set(T.glow), k); skyUniforms.night.value = clamp(night * 1.6 - 0.6, 0, 1); skyUniforms.time.value = now;
  farHills.color.lerp(tint.set(T.hill), k); nearCity.color.lerp(tint.set(T.city), k); rim.value.lerp(tint.set(boss ? 0xb79aff : T.rim), k); post.bloom += (T.bloom + (rush > 0 ? 0.15 : 0) - post.bloom) * k; dome.position.set(0, 0, z);
  poolLight.opacity = night * 0.5; bulbLight.opacity = night * 0.8; sun.color.lerp(tint.set(T.light), k);
  hemi.intensity += (T.hemi - hemi.intensity) * k; sun.intensity += (T.sun - sun.intensity) * k; night += (T.night - night) * k;
  lights.forEach(m => { m.emissiveIntensity = night * 1.25; }); moon.material.opacity = clamp(night * 2 - 1, 0, 1); cloudMaterial.color.lerp(tint.set(T.cloud), k); cloudShade.color.lerp(tint.set(T.shade), k);
  sky.position.set(camX * 0.5, 0, z); sun.position.set(-11, 26, z + 9); sun.target.position.set(0, 0, z - 13);
  ground.position.z = Math.round(z / 20) * 20; curbSet.position.z = z - 100; meadow.forEach((m, i) => { m.position.z = -40 * (i + 4 * Math.ceil(((-z - 30) / 40 - i) / 4)); }); road.position.z = Math.round(z / 4) * 4 - 100; sidewalk.position.z = Math.round(z / 2) * 2 - 100;
  // 꽃잎과 시험지
  const petals = week <= 3, papers = isExam(week) || EVENTS[week] === "시험 D-7", party = week === 9, leaves = !papers && themeOf(week) === "dusk"; flakes.visible = petals || papers || party || leaves;
  flakes.material.color.set(petals ? 0xffb7c9 : party ? 0xffbf2b : leaves ? 0xf0803c : 0xffffff);
  if (flakes.visible) {
    flake.forEach((f, i) => {
      f.y -= f.fall * dt; f.x += Math.sin(now + i) * dt; f.spin += dt * 2; if (f.y < 0) f.y = 16; while (f.z > 6) f.z -= 76;
      dummy.position.set(f.x, f.y, z + f.z); dummy.rotation.set(f.spin, f.spin * 0.7, i); const near = f.z > -9 ? 0 : 1; dummy.scale.set((papers ? 0.55 : 0.24) * near, (papers ? 0.75 : 0.24) * near, 1); dummy.updateMatrix(); flakes.setMatrixAt(i, dummy.matrix);
      f.z += (moving ? speedNow() : 0) * dt;
    }); flakes.instanceMatrix.needsUpdate = true;
  }
  const fast = moving && !calm ? (rush > 0 ? 0.75 : clamp((level - 20) / 60, 0, 1) * 0.35) : 0; streakMaterial.opacity += (fast - streakMaterial.opacity) * ease(5);
  for (const s of streaks) { const d = s.userData; s.visible = streakMaterial.opacity > 0.02; d.z += speedNow() * 2.2 * dt; if (d.z > 10) d.z -= 100; s.position.set(d.x, d.y, z + d.z); }
  // 카메라
  camX += (x * 0.55 - camX) * ease(10); camY += (y * 0.3 - camY) * ease(10);
  const jolt = shake > 0 ? shake * 0.7 : 0;
  if (state === "menu") { const s = camera.aspect > 1.1 ? -3.4 : 0; camera.position.set(s, 3.6, z + 7.8); camera.lookAt(s, 4.4, z - 10); }
  else { camera.position.set(camX + rand(-jolt, jolt), 5.2 + camY + rand(-jolt, jolt), z + 8.2); camera.lookAt(camX * 0.8, 2.6 + camY * 0.6, z - 10); }
  const base = 60 + (state === "menu" ? 0 : level * 0.12 + (rush > 0 ? 14 : 0)), wide = 2 * Math.atan(Math.tan(27 * Math.PI / 180) / camera.aspect) * 180 / Math.PI;   // 세로 화면에서도 세 칸이 다 보이게
  const fov = Math.min(rush > 0 ? 92 : 84, Math.max(base, wide));
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * ease(6); camera.updateProjectionMatrix(); }
  if (state !== "menu") showHud();
  renderer.info.reset(); post.render(moving && !calm ? (rush > 0 ? 1 : clamp((level - 30) / 50, 0, 1) * 0.3) : 0);
}
// 마무리 효과: 빛 번짐, 질주할 때 가장자리 흐림, 색 보정
const post = (() => {
  const options = { type: THREE.HalfFloatType }, main = new THREE.WebGLRenderTarget(4, 4, { ...options, samples: 4 }), a = new THREE.WebGLRenderTarget(4, 4, options), b = new THREE.WebGLRenderTarget(4, 4, options);
  const lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), stage = new THREE.Scene(); quad.frustumCulled = false; stage.add(quad);
  const make = (uniforms, code) => new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", fragmentShader: "varying vec2 at; uniform sampler2D map;\n" + code });
  const bright = make({ map: { value: main.texture }, floor: { value: 1 } }, "uniform float floor; void main() { vec3 c = min(texture2D(map, at).rgb, 3.0); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(floor, floor + 0.5, l), 1.0); }".replace(/\bfloor\b/g, "limit"));
  bright.uniforms.limit = bright.uniforms.floor;
  const blur = make({ map: { value: null }, move: { value: new THREE.Vector2() } }, "uniform vec2 move; void main() { vec3 c = texture2D(map, at).rgb * 0.227; c += (texture2D(map, at + move * 1.38).rgb + texture2D(map, at - move * 1.38).rgb) * 0.316; c += (texture2D(map, at + move * 3.23).rgb + texture2D(map, at - move * 3.23).rgb) * 0.0705; gl_FragColor = vec4(c, 1.0); }");
  const finish = make({ map: { value: main.texture }, light: { value: a.texture }, bloom: { value: 0 }, zoom: { value: 0 } }, `uniform sampler2D light; uniform float bloom, zoom;
    void main() {
      vec2 out2 = at - vec2(0.5, 0.55); float far = dot(out2, out2); vec3 c = texture2D(map, at).rgb;
      if (zoom > 0.01) { vec2 s = out2 * far * zoom * 0.09; for (int i = 1; i < 6; i++) c += texture2D(map, at - s * float(i)).rgb; c /= 6.0; }
      c += texture2D(light, at).rgb * bloom;
      c = mix(c, 0.78 + 0.22 * (1.0 - exp(-(c - 0.78) / 0.22)), step(0.78, c));   // 밝은 곳이 하얗게 날아가지 않게
      float grey = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), mix(vec3(grey), c, 1.12)); c *= 1.0 - far * 0.38;
      gl_FragColor = vec4(mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)), 1.0);
    }`);
  const pass = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.render(stage, lens); };
  return {
    bloom: 0.16,
    resize(w, h) { main.setSize(w, h); a.setSize(w >> 2, h >> 2); b.setSize(w >> 2, h >> 2); },
    render(zoom) {
      if (quality > 1) { renderer.setRenderTarget(null); renderer.render(scene, camera); return; }
      renderer.setRenderTarget(main); renderer.render(scene, camera);
      bright.uniforms.floor.value = 1.25 - night * 0.55; pass(bright, a);
      for (const wide of [1, 2.2]) { blur.uniforms.map.value = a.texture; blur.uniforms.move.value.set(wide / a.width, 0); pass(blur, b); blur.uniforms.map.value = b.texture; blur.uniforms.move.value.set(0, wide / a.height); pass(blur, a); }
      finish.uniforms.bloom.value = this.bloom * 1.6; finish.uniforms.zoom.value += (zoom - finish.uniforms.zoom.value) * 0.1; pass(finish, null);
    },
  };
})();
let quality = 0, lag = 0, frames = 0;
function watchSpeed(seconds) {
  if (BOT || state !== "play" || quality > 1 || seconds > 0.25) return;
  lag += seconds; if (++frames < 90) return;
  if (lag / frames > 1 / 42) { quality++; if (quality > 1) sun.castShadow = false; resize(); }
  lag = frames = 0;
}
function resize() { renderer.setPixelRatio(Math.min(devicePixelRatio, [2, 1.3, 1][quality])); renderer.setSize(innerWidth, innerHeight, false); post.resize(renderer.domElement.width, renderer.domElement.height); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

// ───── 10. 글자 표시 ─────
const shown = {};
function text(id, value) { if (shown[id] !== value) { shown[id] = value; $(id).textContent = value; $(id).hidden = !value; } }
function showHud() {
  text("week", weekTitle(week)); text("score", Math.floor(score).toLocaleString() + "점");
  text("combo", combo > 1 ? `연속 ${combo}배` : ""); text("haveCoffee", rush > 0 ? `질주 ${Math.ceil(rush)}초` : ""); text("haveNotes", peek > 0 ? `족보 ${peek}번` : ""); text("haveExcuse", shield ? "공결서" : "");
  if (shown.mental !== mental) { shown.mental = mental; [...$("mental").children].forEach((e, i) => e.classList.toggle("gone", i >= mental)); }
}
function showBoss() { $("hud").classList.toggle("fight", !!boss); if (boss) { $("bossName").textContent = boss.name; $("bossBar").style.width = percent(boss.hp / boss.max); } }
function showQuiz(question) { $("quiz").hidden = !question; if (question) { $("question").textContent = question; $("say").classList.remove("on"); } }
function say(line) { if (!$("quiz").hidden) return; $("say").textContent = line; $("say").classList.add("on"); sayTime = 1.8; }
function pop(line, color) { const p = $("pop"); p.textContent = line; p.style.color = color; p.classList.remove("go"); void p.offsetWidth; p.classList.add("go"); }
function gradeOf(points) { return points >= 20000 ? "A+" : points >= 17000 ? "A0" : points >= 14000 ? "B+" : points >= 11000 ? "B0" : "C+"; }

function endGame(cleared) {
  state = "end";
  const n = log.length, mean = f => n ? log.reduce((s, e) => s + f(e), 0) / n : 0, acc = mean(e => +e.caught), base = mean(e => e.random);
  score = Math.floor(score); saved.games = [...saved.games, { acc, base, score, week, cleared, hard }].slice(-50);
  const mode = hard ? "hard" : "normal", old = saved.best[mode] || 0, record = FIRST_WEEK === 1 && score > old; if (record) saved.best[mode] = score; store();
  $("grade").textContent = cleared ? gradeOf(score) : "휴학"; $("endTitle").textContent = cleared ? "종강했다!" : `${week}주차, ${cause || "여기서 멈췄다"}`;
  $("summary").textContent = score.toLocaleString() + "점" + (record && old ? " 신기록!" : old ? `, 최고 ${Math.max(old, record ? score : 0).toLocaleString()}점` : "");
  drawCurve(base); $("shareButton").textContent = "결과 공유하기"; $("hardAgain").hidden = !(cleared && !hard); showQuiz(null);
  $("accBar").style.width = $("accText").textContent = percent(acc); $("baseBar").style.width = $("baseText").textContent = percent(base);
  const lead = acc - base;
  $("verdict").textContent = n < 15 ? "아직 본 게 적어서 습관이라고 말하기엔 이르다." : lead > 0.12 ? "읽혔다. 막 찍는 것보다 훨씬 잘 맞혔다." : lead > 0.04 ? "조금 읽혔다. 습관이 살짝 보인다." : "못 읽었다. 막 찍은 것과 별 차이가 없다.";
  // 습관은 이번 판 기록을 그대로 센 값이다
  const withCoin = log.filter(e => e.coin >= 0), withPast = log.filter(e => e.stay !== null), habits = [];
  if (withCoin.length) habits.push(`A+나 아이템을 따라간 비율 ${percent(withCoin.filter(e => e.lane === e.coin).length / withCoin.length)}`);
  if (withPast.length) habits.push(`직전과 같은 칸을 고른 비율 ${percent(withPast.filter(e => e.stay).length / withPast.length)}`);
  const counts = LANES.map(l => log.filter(e => e.lane === l).length), most = counts.indexOf(Math.max(...counts));
  if (n) habits.push(`가장 많이 간 칸은 ${LANE_NAMES[most]} (${percent(counts[most] / n)})`);
  $("habits").replaceChildren(...habits.map(h => { const li = document.createElement("li"); li.textContent = h; return li; }));
  $("history").textContent = saved.games.length > 1 ? "판별 적중률: " + saved.games.slice(-5).map(g => percent(g.acc)).join(" → ") : "조교봇은 다음 판에도 너를 기억한다.";
  $("hud").hidden = $("hudButtons").hidden = true; $("hud").classList.remove("fight"); $("endPanel").hidden = false; $("endPanel").scrollTop = 0; $("againButton").focus();
  window.result = { cleared, score, acc, base, picks: n, hard, grade: gradeOf(score), mental, week, cause, seconds: Math.round(clock) };
}
// 최근 10번 적중률이 어떻게 변했는지 그린다. 회색 선은 막 찍었을 때
function drawCurve(base) {
  const box = $("curve"), n = log.length; box.hidden = n < 15; if (box.hidden) return;
  const W = 360, H = 92, points = log.map((_, i) => { const part = log.slice(Math.max(0, i - 9), i + 1); return part.filter(e => e.caught).length / part.length; }).slice(4);
  const px = i => 4 + i / (points.length - 1) * (W - 8), py = v => H - 6 - v * (H - 12);
  $("curveSvg").innerHTML = `<line x1="4" x2="${W - 4}" y1="${py(0)}" y2="${py(0)}" stroke="#c9dae3"/><line x1="4" x2="${W - 4}" y1="${py(base)}" y2="${py(base)}" stroke="#8ba1b2" stroke-width="2"/><polyline fill="none" stroke="#d9363e" stroke-width="2.5" stroke-linejoin="round" points="${points.map((v, i) => px(i).toFixed(1) + "," + py(v).toFixed(1)).join(" ")}"/><line id="cross" y1="0" y2="${H}" stroke="#1d2b44" visibility="hidden"/><circle id="dot" r="4.5" fill="#d9363e" stroke="#fff" stroke-width="2" visibility="hidden"/>`;
  const idle = `최근 10번 적중률: 처음 ${percent(points[0])}, 마지막 ${percent(points[points.length - 1])}`; $("curveText").textContent = idle; $("curveSvg").setAttribute("aria-label", idle);
  const show = on => ["cross", "dot"].forEach(id => $(id).setAttribute("visibility", on ? "visible" : "hidden"));
  $("curveSvg").onpointermove = e => {
    const r = $("curveSvg").getBoundingClientRect(), i = clamp(Math.round(((e.clientX - r.left) / r.width * W - 4) / (W - 8) * (points.length - 1)), 0, points.length - 1);
    $("cross").setAttribute("x1", px(i)); $("cross").setAttribute("x2", px(i)); $("dot").setAttribute("cx", px(i)); $("dot").setAttribute("cy", py(points[i])); show(true); $("curveText").textContent = `${i + 5}번째 선택: 최근 적중률 ${percent(points[i])}`;
  };
  $("curveSvg").onpointerleave = () => { show(false); $("curveText").textContent = idle; };
}
async function share() {
  const r = window.result, url = location.protocol === "file:" ? "https://mwkim04.github.io/jonggang-game/final-app/" : location.origin + location.pathname;
  const line = `종강까지 버텨라 3D${r.hard ? " 대학원" : ""}: ${r.cleared ? "종강 " + r.grade : r.week + "주차 휴학"}, ${r.score.toLocaleString()}점. 조교봇이 내 움직임을 ${percent(r.acc)} 맞혔다.`;
  if (TOUCH && navigator.share) { try { await navigator.share({ text: line, url }); } catch { /* 공유창을 닫음 */ } return; }
  try { await navigator.clipboard.writeText(line + " " + url); $("shareButton").textContent = "복사했다. 붙여넣으면 된다"; } catch { $("shareButton").textContent = "복사가 막힌 브라우저다"; }
}
function showMemory() {
  const n = saved.games.length;
  $("memory").textContent = n ? `조교봇이 너를 ${n}판 봤다. 학습한 내용은 이 브라우저에만 저장된다.` : "조교봇이 배운 내용은 이 브라우저에만 저장된다."; $("forgetButton").hidden = !n; $("hardButton").hidden = !saved.games.some(g => g.cleared) && !saved.best.hard;
}

// ───── 11. 소리 (파일 없이 직접 만든다) ─────
const sound = (() => {
  let ctx = null, out = null, noise = null, muted = false, wait = 0, note = 0;
  const scale = [0, 3, 5, 7, 10, 12, 15], tune = [0, 2, 4, 2, 5, 4, 2, 4, 0, 2, 3, 2, 4, 3, 2, 1], roots = [0, 0, -4, -2];
  const hz = n => 220 * 2 ** (n / 12);
  function tone(from, to, length, type = "square", volume = 0.12, delay = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(to, t + length); g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + length); o.connect(g).connect(out); o.start(t); o.stop(t + length);
  }
  function hiss(length, volume, pitch) {
    if (!ctx || muted) return;
    const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; f.type = "highpass"; f.frequency.value = pitch; g.gain.setValueAtTime(volume, t); g.gain.exponentialRampToValueAtTime(0.0001, t + length); s.connect(f).connect(g).connect(out); s.start(t); s.stop(t + length);
  }
  const chord = (list, length, gap, type = "triangle", volume = 0.15) => list.forEach((n, i) => tone(hz(n), hz(n), length, type, volume, i * gap));
  return {
    start() {
      if (BOT) return;
      try {
        if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); out = ctx.createGain(); out.gain.value = 0.55; const c = ctx.createDynamicsCompressor(); out.connect(c).connect(ctx.destination); noise = ctx.createBuffer(1, ctx.sampleRate / 2, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
        ctx.resume();
      } catch { ctx = null; }
    },
    toggle() { muted = !muted; return muted; },
    step: () => tone(420, 620, 0.07, "triangle", 0.14), jump: () => tone(300, 760, 0.16, "triangle", 0.18), land: () => hiss(0.07, 0.12, 900), coin: () => { tone(988, 988, 0.06, "square", 0.045); tone(1319, 1319, 0.12, "square", 0.045, 0.06); },
    whoosh: () => hiss(0.16, 0.12, 1800), stamp: () => { tone(150, 42, 0.22, "square", 0.22); hiss(0.1, 0.18, 500); }, hit: () => { tone(240, 50, 0.4, "sawtooth", 0.2); hiss(0.25, 0.2, 400); }, smash: () => { tone(320, 70, 0.2, "sawtooth", 0.15); hiss(0.2, 0.25, 700); }, boom: () => { tone(200, 40, 0.3, "square", 0.18); hiss(0.2, 0.2, 600); },
    near: () => tone(520, 780, 0.12, "triangle", 0.14), item: () => chord([12, 16, 19, 24, 28], 0.12, 0.05, "square", 0.07), win: c => chord([12 + c * 2, 16 + c * 2, 19 + c * 2], 0.12, 0.05), alarm: () => [0, 1, 2, 3].forEach(i => tone(i % 2 ? 620 : 830, i % 2 ? 620 : 830, 0.2, "sawtooth", 0.1, i * 0.22)),
    over: () => chord([10, 7, 3, -2], 0.26, 0.17, "square", 0.1), clear: () => chord([12, 16, 19, 24, 19, 24, 28], 0.2, 0.1, "square", 0.1),
    beat(dt, l, fight, fast) {
      if ((wait -= dt) > 0) return;
      wait = Math.max(0, wait + (fast ? 0.085 : 0.118 - l * 0.0003));   // 16분음표 하나
      const s = note % 16, root = roots[Math.floor(note / 16) % 4] + (fight ? -5 : 0);
      if (s % 4 === 0) tone(130, 40, 0.13, "sine", 0.34); if (s % 8 === 4) hiss(0.11, 0.13, 1400); if (s % 2) hiss(0.03, 0.045, 7000);
      if (s % 4 !== 0) tone(hz(root - 24 + (s % 4 === 3 ? 12 : 0)), hz(root - 24 + (s % 4 === 3 ? 12 : 0)), 0.1, "sawtooth", 0.075);
      if (s % 2 === 0) { const n = hz(root + scale[(tune[(note >> 1) % 16] + (fight ? 2 : 0)) % 7]); tone(n, n, 0.13, "square", 0.04); }
      note++;
    },
  };
})();

// ───── 12. 조작 ─────
function pause() { if (state === "play") { state = "pause"; $("pausePanel").hidden = false; $("resumeButton").focus(); } }
function resume() { if (state === "pause") { state = "play"; $("pausePanel").hidden = true; document.activeElement.blur(); last = performance.now(); } }
const KEYS = { ArrowLeft: () => move(-1), KeyA: () => move(-1), ArrowRight: () => move(1), KeyD: () => move(1), ArrowUp: jump, KeyW: jump, Space: jump, ArrowDown: dive, KeyS: dive };
addEventListener("keydown", e => {
  if (e.code === "Escape" || e.code === "KeyP") { if (!e.repeat) state === "pause" ? resume() : pause(); return; }
  if (KEYS[e.code] && state === "play") { e.preventDefault(); if (!e.repeat) KEYS[e.code](); }
});
let touch = null;                                              // 옆으로 밀기: 이동, 위로 밀기: 점프, 누르기: 그쪽으로 이동
$("game").addEventListener("pointerdown", e => { touch = { x: e.clientX, y: e.clientY, moved: false }; });
addEventListener("pointermove", e => {
  if (!touch) return;
  const dx = e.clientX - touch.x, dy = e.clientY - touch.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
  if (Math.abs(dx) > Math.abs(dy)) move(Math.sign(dx)); else if (dy < 0) jump(); else dive();
  touch = { x: e.clientX, y: e.clientY, moved: true };
});
addEventListener("pointerup", e => { if (touch && !touch.moved) move(e.clientX < innerWidth / 2 ? -1 : 1); touch = null; });
addEventListener("pointercancel", () => { touch = null; });
addEventListener("blur", () => { if (!BOT) pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && !BOT) pause(); });
const begin = mode => () => { hard = mode ?? hard; sound.start(); startGame(); };
$("startButton").onclick = begin(false); $("againButton").onclick = begin(); $("hardButton").onclick = $("hardAgain").onclick = begin(true); $("shareButton").onclick = share;
$("pauseButton").onclick = pause; $("resumeButton").onclick = resume;
$("soundButton").onclick = e => { e.target.textContent = sound.toggle() ? "소리 켜기" : "소리 끄기"; e.target.blur(); };
$("forgetButton").onclick = () => { saved = { brain: null, games: [], best: saved.best }; brain = new Brain(); store(); showMemory(); $("startButton").focus(); };

// ───── 13. 시작 ─────
let last = performance.now();
function frame(now) {
  watchSpeed((now - last) / 1000); const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  for (let i = 0; i < FAST; i++) step(dt);
  draw(state === "pause" ? 0 : dt, now / 1000);
  requestAnimationFrame(frame);
}
setMood("smug"); showMemory(); fillRoad();
$("startButton").disabled = false; $("startButton").textContent = "개강하기";
if (BOT) startGame();
requestAnimationFrame(frame);
