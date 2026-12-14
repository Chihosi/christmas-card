import * as THREE from 'three';

/* =========================================================================
 * 星光圣诞贺卡 · 烟花特效
 *
 * 两个共享同一套视觉语言的系统：
 *   ParadeFireworks —— 麋鹿巡游时的形状烟花（节奏谱 + 多种爆型）
 *   TextFireworks   —— 登顶后依次炸开、最终拼出自定义文字的烟花秀
 *
 * 视觉层次（对应「效果过于简约」的改进）：
 *   1. 主体轮廓粒子  —— 星 / 心 / 雪花 / 花朵 / 圆环 / 柳枝 / 螺旋 / 双环
 *   2. 环形飞散火星  —— 主爆瞬间沿圆周高速外抛，带独立重力与闪烁
 *   3. 星尘          —— 慢速游离、高频明灭的碎光
 *   4. 拖尾 + 火箭头光晕  —— 升空阶段，头亮尾暗、带轻微摆动
 *   5. 中心爆闪光晕  —— 柔和径向光斑，炸开瞬间涨大并熄灭
 *   6. 冲击波细环    —— 快速扩张的细光环，给出「砰」的反馈感
 *   7. 颜色三段渐变  —— 白热 → 本色（内外色相渐变）→ 琥珀余烬
 *   8. 节奏          —— 疏密起伏、交替长短间隔、结尾连发 + 齐放收束
 *   9. 形态变化      —— 文字由光球散射「凝聚」成字形（带过冲回弹），
 *                        而非线性放大
 *  10. 文字时序      —— 整句全部成形后再统一停留、统一淡出；先炸开的字
 *                        不会在最后一字出现前消失，齐放发生在完整呈现之后
 *
 * 性能与结构约束：
 *   - 每发爆炸的全部火星并入「一个」Points，靠 per-particle kind 区分行为，
 *     特效层次增加但 draw call 不增加。
 *   - 柔光贴图（纯数据生成，不依赖 canvas）与冲击环几何是模块级单例，
 *     所有实例共享，reset() 只销毁各自的 material，不误销毁共享资源。
 *   - 目标坐标、三段颜色、运动参数在构造期算好；每帧只做标量插值，
 *     不 new 任何对象（相机向量亦复用），避免 60fps 下的 GC 抖动。
 *   - 对外接口与旧版完全一致：app.js 无需改动即可获得增强效果。
 * ========================================================================= */

// ---------- 调色板 ----------
const PALETTE = [
  '#ff4167', '#ffdc70', '#62edab', '#91dcff',
  '#dc90ff', '#ff9874', '#fff4cf', '#7ad7ff'
];
const TEXT_PALETTE = [
  '#ffd875', '#ff86ae', '#8fe6ff', '#b7ffd9',
  '#ddaaff', '#fff3cf', '#ff9d72', '#9fd0ff'
];
// 颜色渐变的两个端点：白热（炸开瞬间）与余烬（冷却末期）
const HOT = [1.0, 0.96, 0.86];
const COOL = [1.0, 0.42, 0.08];
const WHITE = new THREE.Color('#fff6df');

// ---------- 共享资源（模块级单例） ----------
// 柔和光晕贴图：64×64 径向衰减，纯数据生成，不依赖 canvas 2D，
// 因此在离线包、Node 测试环境里都能稳定构造。
let _glow = null;
function glowTexture() {
  if (_glow) return _glow;
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (x + 0.5 - size / 2) / (size / 2);
      const dy = (y + 0.5 - size / 2) / (size / 2);
      const r = Math.min(1, Math.sqrt(dx * dx + dy * dy));
      const a = Math.pow(Math.max(0, 1 - r), 2.3);
      const o = (y * size + x) * 4;
      data[o] = 255; data[o + 1] = 249; data[o + 2] = 235;
      data[o + 3] = Math.round(255 * a);
    }
  }
  _glow = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  _glow.magFilter = THREE.LinearFilter;
  _glow.minFilter = THREE.LinearFilter;
  _glow.needsUpdate = true;
  return _glow;
}

// 冲击波细环几何：所有实例共享
let _ring = null;
function ringGeometry(segments = 48) {
  if (_ring) return _ring;
  const pos = new Float32Array(segments * 3);
  for (let i = 0; i < segments; i++) {
    const a = i / segments * Math.PI * 2;
    pos.set([Math.cos(a), Math.sin(a), 0], i * 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  _ring = g;
  return _ring;
}

function makeGlowSprite(color, depthTest) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(), color, transparent: true, opacity: 0,
    depthWrite: false, depthTest, blending: THREE.AdditiveBlending, fog: false
  }));
  s.visible = false;
  return s;
}

function makeShockRing(color, depthTest) {
  const l = new THREE.LineLoop(ringGeometry(), new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0,
    depthWrite: false, depthTest, blending: THREE.AdditiveBlending, fog: false
  }));
  l.visible = false;
  return l;
}

// 确定性伪随机：形态与参数在构造期可复现，避免每次刷新都不同
function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// 三段颜色插值，写入复用的 _rgb（每帧零分配）；t: 0 白热 → 1 本色 → 2 余烬
const _rgb = [0, 0, 0];
function shade(br, bg, bb, t, light) {
  let r, g, b;
  if (t < 1) {
    const k = t < 0 ? 0 : t;
    r = HOT[0] + (br - HOT[0]) * k;
    g = HOT[1] + (bg - HOT[1]) * k;
    b = HOT[2] + (bb - HOT[2]) * k;
  } else {
    const k = t > 2 ? 1 : t - 1;
    r = br + (COOL[0] - br) * k;
    g = bg + (COOL[1] - bg) * k;
    b = bb + (COOL[2] - bb) * k;
  }
  _rgb[0] = r * light; _rgb[1] = g * light; _rgb[2] = b * light;
  return _rgb;
}

// ---------- 轮廓与爆型变换 ----------
function outline(shape, i, count) {
  const t = i / count;
  const angle = t * Math.PI * 2;
  if (shape === 'heart') {
    return [Math.sin(angle) ** 3,
      (13 * Math.cos(angle) - 5 * Math.cos(2 * angle) - 2 * Math.cos(3 * angle) - Math.cos(4 * angle) + 2) / 16];
  }
  if (shape === 'star') {
    const edge = Math.floor(t * 10);
    const mix = t * 10 - edge;
    const vertex = n => {
      const a = Math.PI / 2 + n * Math.PI / 5;
      const r = n % 2 ? .44 : 1;
      return [r * Math.cos(a), r * Math.sin(a)];
    };
    const [x, y] = vertex(edge);
    const [u, v] = vertex(edge + 1);
    return [x + (u - x) * mix, y + (v - y) * mix];
  }
  if (shape === 'snow') {
    const arm = Math.floor(t * 6);
    const local = i % (count / 6);
    const a = arm * Math.PI / 3 + Math.PI / 2;
    let r = local / 9, side = 0;
    if (local >= 10) {
      const branch = Math.floor((local - 10) / 4);
      const f = ((local - 10) % 4 + 1) / 4;
      r = .38 + Math.floor(branch / 2) * .29 + .18 * f;
      side = (branch % 2 ? -1 : 1) * .19 * f;
    }
    return [Math.cos(a) * r - Math.sin(a) * side, Math.sin(a) * r + Math.cos(a) * side];
  }
  if (shape === 'ring') {
    const rr = .84 + .16 * Math.sin(t * Math.PI * 14 + .6);
    return [Math.cos(angle) * rr, Math.sin(angle) * rr];
  }
  if (shape === 'willow') {
    const arm = Math.floor(t * 10);
    const local = t * 10 - arm;
    const a = arm * Math.PI * 2 / 10;
    const r = .16 + .94 * local;
    return [Math.cos(a) * r, Math.sin(a) * r - .58 * local * local];
  }
  const ray = Math.floor(i / 6);
  const a = ray * 2.39996;
  const r = (.42 + .58 * ((i % 6) / 5)) * (.8 + .2 * Math.sin(ray * 19));
  return [r * Math.cos(a), r * Math.sin(a)];
}

// 构造期把基础轮廓变换成不同爆型，update 期无需再分支
function applyStyle(ox, oy, style, i, count) {
  const a = Math.atan2(oy, ox);
  if (style === 'ring') {
    const r = .70 + .32 * hash(i * 1.7 + 3.1);
    return [Math.cos(a) * r, Math.sin(a) * r];
  }
  if (style === 'double') {
    const r = (i % 2 ? 1.02 : .56) * (.86 + .16 * hash(i * 3.3 + 7.7));
    return [Math.cos(a) * r, Math.sin(a) * r];
  }
  if (style === 'spiral') {
    const u = i / count;
    const ang = u * Math.PI * 5 + a * .22;
    const r = .14 + .96 * u;
    return [Math.cos(ang) * r, Math.sin(ang) * r];
  }
  if (style === 'willow') return [ox * 1.04, oy * .94 - .12];
  return [ox, oy];
}

// ---------- 粒子批次：一批粒子 = 一个 Points ----------
function createBatch(capacity) {
  const positions = new Float32Array(capacity * 3);
  const colors = new Float32Array(capacity * 3);
  const embers = new Array(capacity);
  return {
    positions, colors, embers, capacity, n: 0,
    get count() { return this.n; },
    add(tx, ty, col, p) {
      const o = this.n * 3;
      positions[o] = tx; positions[o + 1] = ty; positions[o + 2] = 0;
      colors[o] = col.r; colors[o + 1] = col.g; colors[o + 2] = col.b;
      embers[this.n] = {
        kind: p.kind, tx, ty,
        angle: Math.atan2(ty, tx), radius: Math.sqrt(tx * tx + ty * ty),
        seed: p.seed === undefined ? hash(this.n * 2.7) : p.seed,
        drift: p.drift, gravity: p.gravity, lifetime: p.lifetime,
        flick: p.flick, speed: p.speed,
        scatterX: p.scatterX || 0, scatterY: p.scatterY || 0
      };
      this.n++;
    }
  };
}

function addRingSparks(batch, cA, cB, seedBase, count) {
  const tmp = new THREE.Color();
  for (let k = 0; k < count; k++) {
    const a = k / count * Math.PI * 2 + hash(seedBase + 1.3) * .35;
    const r = 1.12 + .26 * hash(k * 5.1 + seedBase);
    tmp.copy(cA).lerp(cB, hash(k * 2.2 + seedBase)).lerp(WHITE, .48);
    batch.add(Math.cos(a) * r, Math.sin(a) * r, tmp, {
      kind: 1, seed: hash(k * 3.9 + seedBase),
      drift: .34 * Math.cos(k * 2.1 + seedBase), gravity: 1.25,
      lifetime: .78 + .22 * hash(k + seedBase), flick: 18 + 9 * hash(k * 7.3),
      speed: 1.75
    });
  }
}

function addDust(batch, cA, cB, seedBase, count) {
  const tmp = new THREE.Color();
  for (let k = 0; k < count; k++) {
    const a = hash(k * 3.7 + seedBase) * Math.PI * 2;
    const r = .18 + 1.12 * hash(k * 8.9 + seedBase);
    tmp.copy(cA).lerp(cB, hash(k * 4.4 + seedBase)).lerp(WHITE, .30);
    batch.add(Math.cos(a) * r, Math.sin(a) * r, tmp, {
      kind: 2, seed: hash(k * 6.1 + seedBase),
      drift: .22 * Math.cos(k * 1.7 + seedBase), gravity: .48,
      lifetime: .62 + .28 * hash(k * 2.8 + seedBase), flick: 26 + 12 * hash(k),
      speed: .68
    });
  }
}

function makeBloom(batch, sprite, size, depthTest) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(batch.positions.slice(), 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(batch.colors.slice(), 3).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    map: sprite, size, vertexColors: true, transparent: true, opacity: 1,
    depthWrite: false, depthTest, blending: THREE.AdditiveBlending, fog: false
  }));
  points.frustumCulled = false;
  points.visible = false;
  return points;
}

const TRAIL_N = 26;
function makeRocket(headColor, tailColor, sprite, size, depthTest) {
  const trail = new Float32Array(TRAIL_N * 3);
  const trailColors = new Float32Array(TRAIL_N * 3);
  const tmp = new THREE.Color();
  for (let k = 0; k < TRAIL_N; k++) {
    const f = 1 - k / TRAIL_N;                 // f=1 头部，f=0 尾部
    tmp.copy(headColor).lerp(tailColor, 1 - f);
    const dim = .18 + .82 * f;
    trailColors.set([tmp.r * dim, tmp.g * dim, tmp.b * dim], k * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(trail, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));
  const rocket = new THREE.Points(geo, new THREE.PointsMaterial({
    map: sprite, size, vertexColors: true, transparent: true,
    depthWrite: false, depthTest, blending: THREE.AdditiveBlending, fog: false
  }));
  rocket.frustumCulled = false;
  rocket.visible = false;
  return rocket;
}

// ==================== 麋鹿巡游 · 形状烟花 ====================
// score: [start, x, y, shape, hue, style, speed, big]
// 节奏由均匀改为「疏 → 密 → 三连发 → 大齐放」；speed 影响升空时长，big 影响规模。
const score = [
  [0.00, -.48, .36, 'star',   1, 'sphere', 1.00, 0],
  [0.62,  .50, .48, 'bloom',  0, 'ring',   0.92, 0],
  [1.18, -.67, .51, 'snow',   3, 'spiral', 1.08, 0],
  [1.58,  .36, .32, 'heart',  0, 'double', 0.86, 0],
  [2.34, -.40, .42, 'ring',   2, 'sphere', 1.05, 0],
  [2.46,  .69, .56, 'star',   4, 'spiral', 0.90, 0],
  [3.14, -.64, .53, 'willow', 5, 'willow', 1.12, 0],
  [3.66,  .45, .36, 'snow',   3, 'sphere', 0.95, 0],
  [4.36, -.34, .32, 'star',   2, 'double', 1.02, 0],
  [4.44,  .66, .52, 'bloom',  4, 'ring',   0.88, 0],
  [5.18, -.65, .54, 'snow',   6, 'spiral', 1.10, 0],
  [5.30,  .32, .34, 'heart',  0, 'sphere', 0.90, 0],
  [5.92, -.54, .44, 'ring',   1, 'double', 1.00, 0],
  [6.02,  .57, .53, 'star',   2, 'spiral', 0.90, 0],
  [6.14, -.18, .60, 'bloom',  5, 'sphere', 1.00, 0],
  [6.55,  .06, .68, 'star',   1, 'double', 1.14, 1]
];

export class ParadeFireworks {
  constructor(sprite) {
    this.group = new THREE.Group();
    this.group.visible = false;
    this._dir = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this.shells = score.map(([start, x, y, shape, hue, style, speed, big], index) => {
      const shapeCount = shape === 'snow' ? 156 : (shape === 'ring' ? 132 : (shape === 'willow' ? 126 : 120));
      const ringN = big ? 44 : 28;
      const dustN = big ? 40 : 26;
      const batch = createBatch(shapeCount + ringN + dustN);
      const cA = new THREE.Color(PALETTE[hue % PALETTE.length]);
      const cB = new THREE.Color(PALETTE[(hue + 2) % PALETTE.length]);
      const cC = new THREE.Color(PALETTE[(hue + 5) % PALETTE.length]);
      const tmp = new THREE.Color();

      for (let i = 0; i < shapeCount; i++) {
        const [ox, oy] = outline(shape, i, shapeCount);
        const [tx, ty] = applyStyle(ox, oy, style, i, shapeCount);
        const u = Math.min(1, Math.sqrt(tx * tx + ty * ty) / 1.2);
        tmp.copy(cA).lerp(cB, u);                       // 内 → 外色相渐变
        if (i % 17 === 0) tmp.lerp(WHITE, .6);          // 零星高亮
        const seed = hash(i * 2.4 + hue * 7.1);
        batch.add(tx, ty, tmp, {
          kind: 0, seed,
          drift: .23 * Math.cos(seed * 9.3),
          gravity: (style === 'willow' ? 1.35 : .85) + .32 * Math.cos(seed * 5.7),
          lifetime: (style === 'willow' ? 1.35 : .96) + .2 * Math.sin(seed * 4.1),
          flick: 11 + 7 * seed, speed: 1
        });
      }
      addRingSparks(batch, cA, cC, index * 13.7 + hue, ringN);
      addDust(batch, cB, cA, index * 21.3 + hue, dustN);

      const bloom = makeBloom(batch, sprite, .23, true);
      const rocket = makeRocket(WHITE, cA, sprite, .30, true);
      const flash = makeGlowSprite(cA, true);
      const shock = makeShockRing(cA, true);
      const head = makeGlowSprite(WHITE, true);
      const anchor = new THREE.Group();
      anchor.add(rocket, head, bloom, flash, shock);
      this.group.add(anchor);

      return {
        anchor, anchored: false, finale: index === score.length - 1,
        start, x, y, style, big,
        rise: .40 / speed + .10,
        spin: style === 'spiral' ? 2.1 : 0,
        bloom, rocket, flash, shock, head,
        positions: batch.positions, colors: batch.colors, embers: batch.embers,
        count: batch.count, width: 1, height: 1
      };
    });
  }

  reset() {
    for (const shell of this.shells) {
      shell.anchored = false;
      for (const o of [shell.bloom, shell.rocket, shell.flash, shell.shock, shell.head]) o.visible = false;
    }
    this.group.visible = false;
  }

  update(time, camera, tower, leadAngle) {
    this.group.visible = true;
    const depth = 37;
    const h = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const w = h * camera.aspect;
    const dir = camera.getWorldDirection(this._dir);
    const up = this._up.set(0, 1, 0).applyQuaternion(camera.quaternion);

    for (const shell of this.shells) {
      const {anchor, start, x, y, rise, bloom, rocket, flash, shock, head} = shell;
      const age = time * 1.08 - start;
      const burst = age - rise;
      rocket.visible = age >= 0 && burst < 0;
      bloom.visible = burst >= 0 && burst < 2.15;
      flash.visible = burst >= 0 && burst < .55;
      shock.visible = burst >= 0 && burst < .50;
      head.visible = rocket.visible;
      if (!rocket.visible && !bloom.visible && !flash.visible && !shock.visible) continue;

      if (!shell.anchored) {
        const yaw = Math.atan2(dir.x, dir.z) + leadAngle - Math.atan2(w * x, depth);
        anchor.position.set(camera.position.x + depth * Math.sin(yaw),
          camera.position.y + depth * dir.y + h * y,
          camera.position.z + depth * Math.cos(yaw));
        if (shell.finale) anchor.position.copy(tower);
        anchor.rotation.y = Math.atan2(camera.position.x - anchor.position.x, camera.position.z - anchor.position.z);
        shell.width = w;
        shell.height = h;
        shell.anchored = true;
      }

      const baseR = Math.min(shell.height * .205, shell.width * .27) * (shell.big ? 1.34 : 1);

      if (rocket.visible) {
        const attr = rocket.geometry.attributes.position;
        for (let i = 0; i < TRAIL_N; i++) {
          const p = Math.max(0, (age - i * .006) / rise);
          const remaining = (1 - p) ** 1.55;
          attr.setXYZ(i,
            -shell.width * x * .20 * remaining + Math.sin(age * 24 + i * .7) * .012 * remaining,
            -shell.height * (y + .17) * remaining, 0);
        }
        attr.needsUpdate = true;
        head.position.set(attr.getX(0), attr.getY(0), 0);
        head.scale.setScalar(baseR * .30);
        head.material.opacity = .55 + .35 * Math.sin(age * 19) ** 2;
      }

      if (flash.visible) {
        const q = burst / .55;
        flash.scale.setScalar(baseR * (.35 + 2.5 * (1 - (1 - q) ** 3)));
        flash.material.opacity = .95 * (1 - q) ** 2;
        shock.scale.setScalar(baseR * (.25 + 2.9 * (1 - (1 - q) ** 2)));
        shock.material.opacity = .70 * (1 - q) ** 2;
      }

      if (bloom.visible) {
        const p = Math.min(1, burst / 1.25);
        const radius = baseR;
        bloom.position.set(0, -.85 * p * p, 0);
        bloom.scale.setScalar(radius * (.035 + .965 * (1 - (1 - p) ** 4)));
        const fall = Math.max(0, burst - .62);
        const fade = Math.max(0, 1 - Math.max(0, burst - 1.02) / 1.13);
        const colorT = burst < .30 ? burst / .30 : 1 + Math.min(1, Math.max(0, (burst - .90) / 1.25));
        const spinA = shell.spin * p;
        const ca = Math.cos(spinA), sa = Math.sin(spinA);
        const coords = bloom.geometry.attributes.position;
        const tints = bloom.geometry.attributes.color;

        for (let i = 0; i < shell.count; i++) {
          const e = shell.embers[i];
          const k = e.kind === 0 ? 1 : (e.kind === 1 ? 1.7 : .68);
          const ex = 1 - (1 - Math.min(1, burst * k / 1.25)) ** 3;
          let px = e.tx * ex, py = e.ty * ex;
          if (shell.spin && e.kind === 0) {
            const x0 = px, y0 = py;
            px = x0 * ca - y0 * sa; py = x0 * sa + y0 * ca;
          }
          px += e.drift * fall;
          py -= e.gravity * fall * fall * (e.kind === 1 ? 1.35 : 1);
          coords.setXYZ(i, px, py, 0);
          const flick = .76 + .24 * Math.sin(e.flick + burst * 15 + e.seed * 6);
          const localFade = Math.max(0, 1 - Math.max(0, fall - e.lifetime * .35) / e.lifetime);
          const light = fade * flick * (e.kind === 2 ? localFade : 1);
          const o = i * 3;
          const c = shade(shell.colors[o], shell.colors[o + 1], shell.colors[o + 2], colorT, light);
          tints.setXYZ(i, c[0], c[1], c[2]);
        }
        coords.needsUpdate = true;
        tints.needsUpdate = true;
        bloom.material.size = Math.min(.31, radius * .115) * (1 - .30 * p);
      }
    }
  }
}

// ==================== 登顶烟花文字秀 ====================
// 一连串烟花依次升空，各自炸开成自定义文字中的一个字，最终在夜空拼出整段话。
// 采用「跟随相机的字幕式」布局；每次 start() 先释放上一次的 GPU 资源，可无限重播。
//
// 时序契约（本次优化）：
//   逐字炸开 → 最后一字完全成形(_allFormedAt) → 整句完整停留(holdDur)
//   → 全句统一淡出(fadeDur) → 收尾(tail)。所有字共用同一组绝对时间锚点，
//   先炸开的字会一直留到整句拼完，不会「前一部分尚未呈现就被清除」。
//   齐放反馈与 onFinale 也移到 _allFormedAt，作用于完整呈现的整句话。

// 字形点阵缓存：canvas 绘制 + getImageData 是重播时最贵的一步。
// 按字符缓存「未抖动的基准点阵」，每次 start() 只重新加轻微随机抖动。
const GLYPH_CACHE = new Map();

function glyphBasePoints(char) {
  if (GLYPH_CACHE.has(char)) return GLYPH_CACHE.get(char);
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // 离线包可能拿不到 Google Fonts，字体栈覆盖常见中英文字体
  ctx.font = '600 92px "Noto Serif SC", "Microsoft YaHei", "PingFang SC", "Heiti SC", Georgia, serif';
  ctx.fillText(char, size / 2, size / 2 + 3);
  const data = ctx.getImageData(0, 0, size, size).data;
  const pts = [];
  for (let y = 0; y < size; y += 3) {
    for (let x = 0; x < size; x += 3) {
      if (data[(y * size + x) * 4 + 3] > 120) {
        pts.push([(x - size / 2) / size, -(y - size / 2) / size]);
      }
    }
  }
  // 笔画过密时随机抽样，避免单字粒子过多
  if (pts.length > 360) {
    for (let i = pts.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = pts[i]; pts[i] = pts[j]; pts[j] = tmp;
    }
    pts.length = 360;
  }
  if (GLYPH_CACHE.size > 256) GLYPH_CACHE.clear();
  GLYPH_CACHE.set(char, pts);
  return pts;
}

function sampleGlyphPoints(char) {
  const base = glyphBasePoints(char);
  const pts = new Array(base.length);
  for (let k = 0; k < base.length; k++) {
    pts[k] = [
      base[k][0] + (Math.random() - 0.5) * 0.014,
      base[k][1] + (Math.random() - 0.5) * 0.014
    ];
  }
  return pts;
}

export class TextFireworks {
  constructor(sprite) {
    this.sprite = sprite;
    this.group = new THREE.Group();
    this.group.visible = false;
    this.chars = [];
    this.duration = 0;
    this.rise = 0.62;        // 火箭升空时长
    this.stagger = 0.5;      // 字间基准间隔（按字数自适应 + swing 长短交替）
    this.formDur = 0.62;     // 光球散射 → 凝聚成字（完全成形）所需时长
    // 时序契约：整句「全部成形」后统一停留，再统一淡出。
    // 旧版每个字各自用固定 bloomDur=3.0 计时，长文字前面的字会在最后一字
    // 出现前就淡出消失，导致整句话从未完整同时呈现；此处改为全句级时间锚点。
    this.holdDur = 2.2;      // 整句完整停留（旧版单字全亮仅约 1.08s）
    this.fadeDur = 1.25;     // 所有字同时淡出
    this.tail = 0.30;        // 淡出后的收尾余量
    this.onBurst = null;
    this.onFinale = null;
    this._nextBurst = 0;
    this._finaleFired = false;
    this._finaleAt = 0;
    this._allFormedAt = 0;   // 最后一字完全成形的绝对时刻
    this._fadeStart = 0;     // 全句统一开始淡出
    this._fadeEnd = 0;       // 全句统一隐藏（所有字同时消失）
    // 每帧复用，避免 60fps 下持续分配临时向量触发 GC 抖动
    this._dir = new THREE.Vector3();
    this._up = new THREE.Vector3();
  }

  isFinished(time) { return time >= this.duration; }

  reset() {
    this.group.visible = false;
    for (const ch of this.chars) {
      this.group.remove(ch.anchor);
      ch.bloom.geometry.dispose();
      ch.bloom.material.dispose();
      ch.rocket.geometry.dispose();
      ch.rocket.material.dispose();
      // flash / shock / head 的 geometry 是模块级共享资源，只销毁各自的 material
      ch.flash.material.dispose();
      ch.shock.material.dispose();
      ch.head.material.dispose();
    }
    this.chars.length = 0;
    this.duration = 0;
    this._nextBurst = 0;
    this._finaleFired = false;
    this._finaleAt = 0;
    this._allFormedAt = 0;
    this._fadeStart = 0;
    this._fadeEnd = 0;
  }

  start(text) {
    this.reset();
    // 去掉空白、最多 12 个字符；留空时回退到中性默认祝福
    const raw = Array.from(String(text == null ? '' : text).replace(/\s+/g, '')).slice(0, 12);
    const chars = raw.length ? raw : ['圣', '诞', '快', '乐'];
    const n = chars.length;
    this.stagger = n > 8 ? 0.34 : (n > 5 ? 0.44 : 0.5);

    // 节奏：交替长短间隔（swing），最后一字后留一段齐放收束
    const starts = [];
    let acc = 0.35;
    for (let i = 0; i < n; i++) {
      starts.push(acc);
      acc += this.stagger * (i % 2 ? 0.80 : 1.16);
    }
    const lastStart = starts[n - 1];
    // 全句级时间锚点：最后一字完全成形 → 整句完整停留 → 统一淡出 → 收尾。
    // 每个字的 bloom 至少存活到 _fadeEnd，因此先炸开的字不会在整句拼完前被清除。
    this._allFormedAt = lastStart + this.rise + this.formDur;
    this._fadeStart = this._allFormedAt + this.holdDur;
    this._fadeEnd = this._fadeStart + this.fadeDur;
    this.duration = this._fadeEnd + this.tail;
    // 齐放改为「整句完整拼出」的瞬间，确保反馈作用于全部已呈现的字
    // （旧版在最后一字刚炸开时触发，此时前面的字已消失）。
    this._finaleAt = this._allFormedAt;
    this._burstTimes = starts.map(s => s + this.rise);

    for (let i = 0; i < n; i++) {
      const pts = sampleGlyphPoints(chars[i]);
      const dustN = 24, ringN = 18;
      const batch = createBatch(pts.length + dustN + ringN);
      const base = new THREE.Color(TEXT_PALETTE[i % TEXT_PALETTE.length]);
      const alt = new THREE.Color(TEXT_PALETTE[(i + 3) % TEXT_PALETTE.length]);
      const tmp = new THREE.Color();
      const seedBase = i * 17.3;

      for (let k = 0; k < pts.length; k++) {
        const tx = pts[k][0], ty = pts[k][1];
        const u = Math.min(1, Math.max(0, (ty + .55) / 1.1));   // 上冷下暖的字内渐变
        tmp.copy(base).lerp(alt, u);
        if (k % 13 === 0) tmp.lerp(WHITE, .6);
        batch.add(tx, ty, tmp, {
          kind: 0, seed: hash(k * 2.4 + seedBase),
          drift: Math.sin(seedBase + k * 1.7) * .16,
          gravity: .55 + .28 * Math.cos(seedBase + k * .9),
          lifetime: 1.25, flick: 9 + 7 * hash(k),
          speed: 1,
          scatterX: (hash(k * 3.1 + seedBase) - .5) * 1.05,
          scatterY: (hash(k * 5.7 + seedBase) - .5) * 1.05
        });
      }
      addRingSparks(batch, base, alt, seedBase, ringN);
      addDust(batch, alt, base, seedBase + 5.1, dustN);

      const count = batch.count;
      const template = new Float32Array(count * 2);
      for (let k = 0; k < count; k++) {
        template[k * 2] = batch.positions[k * 3];
        template[k * 2 + 1] = batch.positions[k * 3 + 1];
      }
      const bloom = makeBloom(batch, this.sprite, 0.22, false);
      const rocket = makeRocket(WHITE, base, this.sprite, 0.27, false);
      const flash = makeGlowSprite(base, false);
      const shock = makeShockRing(base, false);
      const head = makeGlowSprite(WHITE, false);
      const anchor = new THREE.Group();
      anchor.add(rocket, head, bloom, flash, shock);
      this.group.add(anchor);
      this.chars.push({
        anchor, bloom, rocket, flash, shock, head,
        template, colors: batch.colors, embers: batch.embers, count,
        index: i, seed: i * 2.39996, startAt: starts[i]
      });
    }
    this.group.visible = true;
  }

  update(time, camera) {
    if (!this.chars.length) return;
    this.group.visible = true;
    const depth = 20;
    const h = depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const w = h * camera.aspect;
    const dir = camera.getWorldDirection(this._dir);
    const up = this._up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    this.group.position.copy(camera.position).addScaledVector(dir, depth).addScaledVector(up, h * 0.28);
    this.group.quaternion.copy(camera.quaternion);    // 始终正对观众

    const n = this.chars.length;
    // 全句统一淡出进度：停留期为 0（fade=1 全亮），淡出期线性到 1。
    // 逐字按各自 burst 淡出会让前面的字在整句拼完前就变暗，故改用同一绝对时间基准。
    const fadeOut = Math.max(0, Math.min(1, (time - this._fadeStart) / this.fadeDur));
    const fade = 1 - fadeOut;
    const rows = (camera.aspect < 1.05 && n > 5) ? 2 : 1;  // 窄屏自动折成两行
    const perRow = Math.ceil(n / rows);
    const spanW = Math.min(w * 0.82, perRow * h * 0.34);
    const charW = spanW / perRow;
    const glyph = Math.min(charW * 0.94, h * 0.30);

    // 每个字炸开的瞬间回调一次，用于播放烟花音效
    while (this._nextBurst < n) {
      if (time < this._burstTimes[this._nextBurst]) break;
      if (this.onBurst) this.onBurst(this._nextBurst, n);
      this._nextBurst++;
    }
    // 结尾齐放：所有字同时再亮一次，并给出一次收束反馈
    if (!this._finaleFired && time >= this._finaleAt) {
      this._finaleFired = true;
      if (this.onFinale) this.onFinale();
    }
    const pulse = (time >= this._finaleAt && time < this._finaleAt + 0.9)
      ? 1 + 0.5 * Math.sin((time - this._finaleAt) / 0.9 * Math.PI) : 1;

    for (const ch of this.chars) {
      const i = ch.index;
      const age = time - ch.startAt;
      const burst = age - this.rise;
      const col = i % perRow;
      const row = Math.floor(i / perRow);
      const cx = (col - (perRow - 1) / 2) * charW;
      const cy = rows === 1 ? 0 : (0.5 - row) * charW * 1.12;
      ch.anchor.position.set(cx, cy, 0);
      ch.rocket.visible = age >= 0 && burst < 0;
      ch.bloom.visible = burst >= 0 && time < this._fadeEnd;
      ch.flash.visible = burst >= 0 && burst < .50;
      ch.shock.visible = burst >= 0 && burst < .45;
      ch.head.visible = ch.rocket.visible;
      if (!ch.rocket.visible && !ch.bloom.visible && !ch.flash.visible && !ch.shock.visible) continue;

      if (ch.rocket.visible) {
        const attr = ch.rocket.geometry.attributes.position;
        const fromY = -h * 0.55 - cy;
        for (let k = 0; k < TRAIL_N; k++) {
          const f = Math.min(1, Math.max(0, (age - k * 0.012) / this.rise));
          const y = fromY * Math.pow(1 - f, 1.7);
          attr.setXYZ(k, Math.sin(k * 0.9 + ch.seed) * 0.035 * (1 - f), y, 0);
        }
        attr.needsUpdate = true;
        ch.head.position.set(attr.getX(0), attr.getY(0), 0);
        ch.head.scale.setScalar(glyph * 0.7);
        ch.head.material.opacity = 0.6 + 0.3 * Math.sin(age * 21) ** 2;
      }

      if (ch.flash.visible) {
        const q = burst / .50;
        ch.flash.scale.setScalar(glyph * (0.45 + 2.6 * (1 - (1 - q) ** 3)));
        ch.flash.material.opacity = .95 * (1 - q) ** 2;
        ch.shock.scale.setScalar(glyph * (0.30 + 3.0 * (1 - (1 - q) ** 2)));
        ch.shock.material.opacity = .72 * (1 - q) ** 2;
      }

      if (ch.bloom.visible) {
        const p = Math.min(1, burst / this.formDur);
        const expand = 1 - Math.pow(1 - p, 4);                 // 光球快速炸开
        const settle = 1 + 0.11 * Math.sin(p * Math.PI * 3) * Math.exp(-p * 3.5); // 过冲回弹
        const scatter = (1 - p) ** 2;                          // 初期散射 → 凝聚成字
        // 沉降封顶：停留期被拉长后，若让 fall 随 burst 无限增长，先炸开的字会
        // 持续下坠直至散出画面。封顶后字形在整个停留期保持稳定清晰。
        const fall = Math.min(1.1, Math.max(0, burst - 0.85));
        // 停留期保持本色（清晰可读），仅在统一淡出期冷却为琥珀余烬。
        const colorT = burst < .26 ? burst / .26 : 1 + 0.85 * fadeOut;
        const coords = ch.bloom.geometry.attributes.position;
        const tints = ch.bloom.geometry.attributes.color;
        for (let k = 0; k < ch.count; k++) {
          const e = ch.embers[k];
          const k2 = e.kind === 0 ? 1 : (e.kind === 1 ? 1.6 : .7);
          const ek = 1 - Math.pow(1 - Math.min(1, burst * k2 / this.formDur), 3);
          const px = (e.tx * ek + e.scatterX * scatter + e.drift * fall) * glyph * expand * settle;
          const py = (e.ty * ek + e.scatterY * scatter - e.gravity * fall * fall * 0.10) * glyph * expand * settle
            + Math.sin(burst * 3 + k * 0.7) * glyph * 0.006;
          coords.setXYZ(k, px, py, 0);
          const flick = .78 + .22 * Math.sin(burst * 12 + e.seed * 8 + k * .5);
          const sparkFade = e.kind === 2 ? Math.max(0, 1 - fall / e.lifetime) : 1;
          const light = fade * flick * pulse * sparkFade;
          const o = k * 3;
          const c = shade(ch.colors[o], ch.colors[o + 1], ch.colors[o + 2], colorT, light);
          tints.setXYZ(k, c[0], c[1], c[2]);
        }
        coords.needsUpdate = true;
        tints.needsUpdate = true;
        ch.bloom.material.size = Math.min(0.30, glyph * 0.16) * (1 - 0.25 * p);
        ch.bloom.material.opacity = Math.min(1, fade * pulse);
      }
    }
  }
}
