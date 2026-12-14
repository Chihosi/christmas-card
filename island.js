import * as THREE from 'three';
import {
  create24KGoldMaterial,
  createSparklingSnowMaterial,
  createGlacialCrystalMaterial,
  createCarvedLogWoodMaterial,
  createFrostedStainedWindowMaterial,
  createCableKnitWoolMaterial,
  createMetallicEnamelRedMaterial
} from './materials.js?v=16';

const SCARF_PALETTES = [
  ['#d92b42', '#fff5e6'],
  ['#3b9eff', '#e8f6ff'],
  ['#e8b34b', '#fff8e2'],
  ['#e06393', '#ffeaf2']
];

// 原木横纹墙体贴图
function createLogWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5c3822';
  ctx.fillRect(0, 0, 256, 256);

  const logs = 7;
  const lh = 256 / logs;
  for (let i = 0; i < logs; i++) {
    const y = i * lh;
    const g = ctx.createLinearGradient(0, y, 0, y + lh);
    g.addColorStop(0, '#381f11');
    g.addColorStop(0.25, '#6e442b');
    g.addColorStop(0.55, '#7a4d32');
    g.addColorStop(0.88, '#4f2f1c');
    g.addColorStop(1, '#2b160b');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, 256, lh);

    // 细腻木纹丝线
    ctx.strokeStyle = 'rgba(40, 20, 8, 0.28)';
    ctx.lineWidth = 1;
    for (let k = 0; k < 3; k++) {
      ctx.beginPath();
      ctx.moveTo(0, y + 8 + k * 9);
      ctx.bezierCurveTo(85, y + 5 + k * 9, 170, y + 12 + k * 9, 256, y + 8 + k * 9);
      ctx.stroke();
    }
  }
  return new THREE.CanvasTexture(c);
}

// 十字木格暖光童话窗贴图
function createWarmWindowTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');

  // 室内温暖炉火径向渐变
  const g = ctx.createRadialGradient(64, 72, 6, 64, 64, 72);
  g.addColorStop(0, '#fff9de');
  g.addColorStop(0.45, '#ffd478');
  g.addColorStop(0.85, '#e89538');
  g.addColorStop(1, '#9e5218');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // 窗户四角微霜柔光
  ctx.fillStyle = 'rgba(255, 250, 240, 0.32)';
  ctx.beginPath();
  ctx.arc(14, 14, 16, 0, Math.PI * 2);
  ctx.arc(114, 14, 16, 0, Math.PI * 2);
  ctx.fill();

  // 深胡桃木外框与十字窗棂
  ctx.strokeStyle = '#361d10';
  ctx.lineWidth = 12;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(64, 0); ctx.lineTo(64, 128);
  ctx.moveTo(0, 64); ctx.lineTo(128, 64);
  ctx.stroke();

  return new THREE.CanvasTexture(c);
}

// 针织条纹围巾贴图
function createKnitScarfTexture(c1, c2) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d');
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = (x / 16) % 2 === 0 ? c1 : c2;
    ctx.fillRect(x, 0, 16, 64);
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.14)';
  ctx.lineWidth = 1.5;
  for (let y = 8; y < 64; y += 10) {
    ctx.beginPath();
    ctx.moveTo(0, y); ctx.lineTo(128, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

// 邮筒烫金铭牌贴图
function createPostPlaqueTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#8c1828';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = '#f5d284';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 240, 112);

  ctx.fillStyle = '#fff1c2';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('✦ NORTH POLE ✦', 128, 54);
  ctx.font = '18px Georgia, serif';
  ctx.fillStyle = '#f5d284';
  ctx.fillText('STARLIGHT POST', 128, 88);
  return new THREE.CanvasTexture(c);
}

export class ChristmasIsland {
  constructor(baseY, sharpTex) {
    this.baseY = baseY;
    this.sharpTex = sharpTex;
    this.group = new THREE.Group();
    this.interactables = [];

    this.snowmanJump = 0;
    this.sleighFlight = 0;
    this.scarfIdx = 0;
    this.cabinPartyMode = false;
    this.cabinEaveBulbs = [];
    this.paperPlanes = [];

    this._buildNebulaDome();
    this._buildSnowTerrainAndAstrolabe();
    this._buildFrozenCreekAndBridge();
    this._buildTreeTrunkAndBackgroundPines();
    this._buildSnowman();
    this._buildGoldenSantaSleigh();
    this._buildSantaMailbox();
    this._buildCozyCabinAndLamp();
    this._buildAuroraCurtain();
  }

  // ==================== 0. 深空瑰丽银河星云穹顶（Procedural FBM Nebula） ====================
  _buildNebulaDome() {
    const geo = new THREE.SphereGeometry(95, 40, 32);
    this.nebulaMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 }
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        varying vec3 vDir;
        uniform float uTime;

        float hash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float noise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
                mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }

        void main() {
          vec3 d = vDir * 3.2;
          float n1 = noise(d + vec3(uTime * 0.015, 0.0, 0.0));
          float n2 = noise(d * 2.1 - vec3(0.0, uTime * 0.01, 0.0));
          float fbm = n1 * 0.65 + n2 * 0.35;

          // 斜贯夜空的柔和银河带
          float band = exp(-pow((vDir.y * 0.85 + vDir.x * 0.42 - 0.18) * 3.2, 2.0));
          vec3 deepBlue = vec3(0.03, 0.08, 0.22);
          vec3 violetGlow = vec3(0.16, 0.09, 0.30);
          vec3 warmDust = vec3(0.28, 0.20, 0.12);

          vec3 col = mix(deepBlue, violetGlow, smoothstep(0.35, 0.78, fbm));
          col += warmDust * pow(fbm, 3.0) * band * 1.4;
          float alpha = clamp(band * fbm * 0.65 + 0.12, 0.0, 0.58) * smoothstep(-0.25, 0.2, vDir.y);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.BackSide,
      blending: THREE.AdditiveBlending
    });
    this.sceneNebula = new THREE.Mesh(geo, this.nebulaMat);
    this.group.add(this.sceneNebula);
  }

  // ==================== 1. 丝绒微光雪坡岛屿 + 金色星盘法阵底座 ====================
  _buildSnowTerrainAndAstrolabe() {
    const moundGeo = new THREE.CylinderGeometry(7.5, 8.6, 1.4, 72, 6);
    const pos = moundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (y > 0) {
        const dist = Math.hypot(x, z);
        const undulate = Math.sin(x * 0.65) * Math.cos(z * 0.65) * 0.22;
        const dome = Math.max(0, 1 - Math.pow(dist / 8.0, 2)) * 0.48;
        pos.setY(i, y + dome + undulate);
      }
    }
    moundGeo.computeVertexNormals();

    const snowMat = createSparklingSnowMaterial();
    const mound = new THREE.Mesh(moundGeo, snowMat);
    mound.position.y = this.baseY - 0.88;
    this.group.add(mound);

    // 雪面冰晶闪粉（800 颗）
    const dustCount = 800;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = Math.sqrt(Math.random()) * 7.2;
      const a = Math.random() * Math.PI * 2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const dome = Math.max(0, 1 - Math.pow(r / 8.0, 2)) * 0.48 + Math.sin(x * 0.65) * Math.cos(z * 0.65) * 0.22;
      dustPos[i * 3] = x;
      dustPos[i * 3 + 1] = this.baseY - 0.14 + dome;
      dustPos[i * 3 + 2] = z;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.14,
      map: this.sharpTex,
      color: 0xfff5db,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.group.add(new THREE.Points(dustGeo, dustMat));

    // 双层精细金色星盘法阵环
    this.astrolabeGroup = new THREE.Group();
    this.astrolabeGroup.position.y = this.baseY + 0.12;

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf4cf86,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const r1 = new THREE.Mesh(new THREE.RingGeometry(5.15, 5.21, 96), ringMat);
    r1.rotation.x = -Math.PI / 2;
    const r2 = new THREE.Mesh(new THREE.RingGeometry(6.42, 6.47, 96), ringMat);
    r2.rotation.x = -Math.PI / 2;
    this.astrolabeGroup.add(r1, r2);

    const tickVerts = [];
    for (let i = 0; i < 36; i++) {
      const a = (i * Math.PI) / 18;
      const inner = i % 3 === 0 ? 5.24 : 5.75;
      const outer = 6.38;
      tickVerts.push(Math.cos(a) * inner, 0, Math.sin(a) * inner, Math.cos(a) * outer, 0, Math.sin(a) * outer);
    }
    const tickGeo = new THREE.BufferGeometry();
    tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickVerts, 3));
    this.astrolabeGroup.add(new THREE.LineSegments(
      tickGeo,
      new THREE.LineBasicMaterial({ color: 0xffe4a8, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending })
    ));

    // 外围 3D 立体鎏金星象仪双倾角旋转金环 + 轨道星珠
    const gyroGoldMat = create24KGoldMaterial(0xfad785, 0xa8711c, 0.25);
    this.gyroRing1 = new THREE.Mesh(new THREE.TorusGeometry(8.95, 0.042, 12, 96), gyroGoldMat);
    this.gyroRing1.rotation.x = Math.PI * 0.44;
    this.gyroRing1.rotation.y = 0.16;

    this.gyroRing2 = new THREE.Mesh(new THREE.TorusGeometry(9.45, 0.026, 10, 96), gyroGoldMat);
    this.gyroRing2.rotation.x = Math.PI * 0.56;
    this.gyroRing2.rotation.y = -0.18;

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const bead = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), new THREE.MeshBasicMaterial({ color: 0xfff5cc }));
      bead.position.set(Math.cos(a) * 8.95, Math.sin(a) * 8.95, 0);
      this.gyroRing1.add(bead);
    }
    this.astrolabeGroup.add(this.gyroRing1, this.gyroRing2);
    this.group.add(this.astrolabeGroup);

    // 浮空岛底部多切面深蓝冰晶岩锥 + 32 根晶莹垂挂冰凌柱（Icicles）
    const crystalUnderMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d3b6e,
      emissive: 0x0b1d40,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.25,
      flatShading: true
    });
    const underCone = new THREE.Mesh(new THREE.ConeGeometry(8.2, 4.2, 14), crystalUnderMat);
    underCone.rotation.x = Math.PI;
    underCone.position.y = this.baseY - 3.45;
    this.group.add(underCone);

    const icicleMat = createGlacialCrystalMaterial(0xc8ecff, 0x2f74b8, 0.82);
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI * 2) / 32 + (Math.random() - 0.5) * 0.08;
      const rad = 7.75 + (i % 3) * 0.22;
      const len = 0.65 + (i % 4) * 0.34;
      const icicle = new THREE.Mesh(new THREE.ConeGeometry(0.08 + (i % 2) * 0.03, len, 6), icicleMat);
      icicle.rotation.x = Math.PI;
      icicle.position.set(Math.cos(a) * rad, this.baseY - 1.45 - len * 0.42, Math.sin(a) * rad);
      this.group.add(icicle);
    }
  }

  // ==================== 1.2 镜面结冰小溪与迷你覆雪石拱桥 ====================
  _buildFrozenCreekAndBridge() {
    const creekCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-6.2, this.baseY + 0.14, -0.4),
      new THREE.Vector3(-3.6, this.baseY + 0.24, 0.35),
      new THREE.Vector3(-2.8, this.baseY + 0.22, 2.8),
      new THREE.Vector3(-1.4, this.baseY + 0.12, 5.8)
    ]);
    const creekGeo = new THREE.TubeGeometry(creekCurve, 36, 0.48, 10, false);
    creekGeo.scale(1, 0.08, 1);
    const iceMat = createGlacialCrystalMaterial(0xa4e2ff, 0x205d94, 0.94);
    const creek = new THREE.Mesh(creekGeo, iceMat);
    creek.position.y = this.baseY + 0.15;
    this.group.add(creek);

    // 跨越冰溪的迷你圆拱石桥
    const bridgeGroup = new THREE.Group();
    bridgeGroup.position.set(-3.15, this.baseY + 0.26, 1.32);
    bridgeGroup.rotation.y = 0.42;

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8d9bb5, emissive: 0x293347, emissiveIntensity: 0.35, roughness: 0.65 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf4f9ff, emissive: 0x2c4268, emissiveIntensity: 0.38, roughness: 0.45 });

    const deck = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.72, 18, 1, false, 0, Math.PI), stoneMat);
    deck.rotation.z = Math.PI / 2;
    deck.rotation.y = Math.PI / 2;
    deck.scale.set(1.2, 0.42, 1.0);

    const snowDeck = new THREE.Mesh(new THREE.CylinderGeometry(0.70, 0.70, 0.68, 18, 1, false, 0.15, Math.PI - 0.3), snowMat);
    snowDeck.rotation.z = Math.PI / 2;
    snowDeck.rotation.y = Math.PI / 2;
    snowDeck.scale.set(1.2, 0.45, 1.0);

    for (const side of [-1, 1]) {
      for (const xOff of [-0.48, 0, 0.48]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.26, 8), stoneMat);
        post.position.set(xOff, 0.28 - Math.abs(xOff) * 0.12, side * 0.32);
        bridgeGroup.add(post);
      }
    }
    bridgeGroup.add(deck, snowDeck);
    this.group.add(bridgeGroup);
  }

  // ==================== 1.5 星光鎏金水晶主树基座 + 边缘发光冰晶棱柱簇 ====================
  _buildTreeTrunkAndBackgroundPines() {
    const goldMat = create24KGoldMaterial(0xfad684, 0x9e6a1b, 0.26);
    const crystalMat = createGlacialCrystalMaterial(0xdcf0ff, 0x2c5e9e, 0.86);
    const snowRingMat = createSparklingSnowMaterial();

    // 承接纯粒子星光树的高定鎏金冰晶星盘基座
    const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.25, 0.32, 32), goldMat);
    pedBase.position.y = this.baseY + 0.22;
    const pedCore = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.82, 0.55, 24), crystalMat);
    pedCore.position.y = this.baseY + 0.52;
    const pedRing = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.045, 12, 36), goldMat);
    pedRing.rotation.x = Math.PI / 2;
    pedRing.position.y = this.baseY + 0.36;
    const rootSnow = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.18, 12, 32), snowRingMat);
    rootSnow.rotation.x = Math.PI / 2;
    rootSnow.position.y = this.baseY + 0.14;
    this.group.add(pedBase, pedCore, pedRing, rootSnow);

    // 岛屿后缘点缀 5 簇晶莹冰蓝与暖金水晶棱柱簇（彻底去除生硬绿色圆锥小树）
    const goldCrystalMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff0c2,
      emissive: 0xc98b2c,
      emissiveIntensity: 0.55,
      roughness: 0.1,
      transparent: true,
      opacity: 0.82,
      clearcoat: 1.0
    });
    const clusterSpots = [
      [-6.0, -1.3, 0.9],
      [-2.7, -5.5, 1.05],
      [2.8, -5.4, 1.0],
      [5.9, -1.7, 0.88],
      [5.3, -4.0, 0.8]
    ];
    for (const [cx, cz, sc] of clusterSpots) {
      const cg = new THREE.Group();
      cg.position.set(cx, this.baseY + 0.1, cz);
      cg.scale.setScalar(sc);

      const shards = [
        { r: 0.18, h: 1.25, x: 0, z: 0, rx: 0.06, rz: -0.05, gold: false },
        { r: 0.14, h: 0.88, x: -0.22, z: 0.12, rx: -0.18, rz: 0.24, gold: true },
        { r: 0.13, h: 0.76, x: 0.20, z: -0.10, rx: 0.16, rz: -0.26, gold: false }
      ];
      for (const sh of shards) {
        const prism = new THREE.Mesh(
          new THREE.ConeGeometry(sh.r, sh.h, 6),
          sh.gold ? goldCrystalMat : crystalMat
        );
        prism.position.set(sh.x, sh.h * 0.45, sh.z);
        prism.rotation.set(sh.rx, 0.4, sh.rz);
        cg.add(prism);
      }
      this.group.add(cg);
    }
  }

  // ==================== 2. 针织围巾腮红微笑 3D 小雪人（手持发光小星杖） ====================
  _buildSnowman() {
    this.snowmanRoot = new THREE.Group();
    this.snowmanRoot.position.set(-4.25, this.baseY + 0.16, 2.35);
    this.snowmanRoot.rotation.y = 0.52;

    this.snowmanBody = new THREE.Group();
    this.snowmanRoot.add(this.snowmanBody);

    const whiteMat = createSparklingSnowMaterial();
    const darkMat = new THREE.MeshPhysicalMaterial({ color: 0x1a1e29, roughness: 0.2, metalness: 0.2, clearcoat: 0.9 });
    const carrotMat = new THREE.MeshPhysicalMaterial({
      color: 0xff7b29,
      emissive: 0x993800,
      emissiveIntensity: 0.35,
      roughness: 0.24,
      clearcoat: 0.65
    });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff8da6, transparent: true, opacity: 0.55 });

    this.scarfMat = createCableKnitWoolMaterial(...SCARF_PALETTES[0]);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.58, 28, 28), whiteMat);
    belly.scale.set(1.04, 0.96, 1.04);
    belly.position.y = 0.52;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 28, 28), whiteMat);
    head.position.y = 1.34;
    this.snowmanBody.add(belly, head);

    // 亮晶晶眼睛 + 脸颊粉红腮红 + 5 颗微笑小煤粒
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 12), darkMat);
      eye.position.set(side * 0.145, 1.43, 0.375);
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 10), blushMat);
      cheek.scale.set(1.2, 0.75, 0.4);
      cheek.position.set(side * 0.23, 1.33, 0.34);
      this.snowmanBody.add(eye, cheek);
    }

    for (let i = -2; i <= 2; i++) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), darkMat);
      const a = i * 0.14;
      dot.position.set(Math.sin(a) * 0.36, 1.21 + Math.abs(i) * 0.018, 0.38);
      this.snowmanBody.add(dot);
    }

    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.34, 14), carrotMat);
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, 1.34, 0.52);
    this.snowmanBody.add(nose);

    for (let i = 0; i < 3; i++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.046, 12, 12), darkMat);
      btn.position.set(0, 0.76 - i * 0.2, 0.56 - Math.abs(i - 1) * 0.04);
      this.snowmanBody.add(btn);
    }

    // 针织条纹围巾
    const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.088, 14, 28), this.scarfMat);
    scarfRing.rotation.x = Math.PI / 2;
    scarfRing.position.y = 1.02;
    const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.44, 0.065), this.scarfMat);
    scarfTail.position.set(0.22, 0.83, 0.35);
    scarfTail.rotation.z = -0.18;
    this.snowmanBody.add(scarfRing, scarfTail);

    // 树枝手臂 + 右手握一根发光小金星手杖
    const twigMat = new THREE.MeshStandardMaterial({ color: 0x5c3d28, roughness: 0.75 });
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.032, 0.64, 8), twigMat);
      arm.position.set(side * 0.68, 0.84, 0.05);
      arm.rotation.z = -side * 0.82;
      this.snowmanBody.add(arm);
    }
    const wandStick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.85, 8), twigMat);
    wandStick.position.set(0.92, 0.95, 0.18);
    wandStick.rotation.z = -0.18;
    const wandStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff4c2 })
    );
    wandStar.position.set(0.99, 1.38, 0.18);
    const wandGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.sharpTex, color: 0xffe08a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    wandGlow.scale.set(0.65, 0.65, 1);
    wandGlow.position.copy(wandStar.position);
    this.snowmanBody.add(wandStick, wandStar, wandGlow);

    // 丝绒高礼帽
    this.snowmanHat = new THREE.Group();
    this.snowmanHat.position.set(0, 1.69, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.39, 0.39, 0.05, 24), darkMat);
    const topCyl = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.235, 0.38, 24), darkMat);
    topCyl.position.y = 0.2;
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.246, 0.242, 0.075, 24), this.scarfMat);
    hatBand.position.y = 0.065;
    this.snowmanHat.add(brim, topCyl, hatBand);
    this.snowmanBody.add(this.snowmanHat);

    // 脚边两颗迷你小雪球装饰
    const mini1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 14), whiteMat);
    mini1.position.set(0.58, 0.14, 0.35);
    const mini2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), whiteMat);
    mini2.position.set(0.76, 0.1, 0.2);
    this.snowmanRoot.add(mini1, mini2);

    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 2.25, 12), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.05;
    hit.userData = { type: 'snowman', tip: '⛄ 点击小雪人 · 摘帽鞠躬并换一条针织围巾' };
    this.snowmanRoot.add(hit);
    this.interactables.push(hit);
    this.group.add(this.snowmanRoot);
  }

  triggerSnowmanGreeting() {
    this.snowmanJump = 1.0;
    this.scarfIdx = (this.scarfIdx + 1) % SCARF_PALETTES.length;
    const nextMat = createCableKnitWoolMaterial(...SCARF_PALETTES[this.scarfIdx]);
    if (this.scarfMat.map) this.scarfMat.map.dispose();
    if (this.scarfMat.bumpMap) this.scarfMat.bumpMap.dispose();
    this.scarfMat.map = nextMat.map;
    this.scarfMat.bumpMap = nextMat.bumpMap;
    this.scarfMat.emissive.copy(nextMat.emissive);
    this.scarfMat.needsUpdate = true;
    return this.snowmanRoot.position.clone().add(new THREE.Vector3(0, 1.4, 0));
  }

  // ==================== 2.5 复古鎏金涡卷圣诞雪橇（珠光红镜面烤漆 + 24K 鎏金滑撬） ====================
  _buildGoldenSantaSleigh() {
    this.sleighRoot = new THREE.Group();
    this.sleighBasePos = new THREE.Vector3(5.05, this.baseY + 0.16, 1.15);
    this.sleighRoot.position.copy(this.sleighBasePos);
    this.sleighRoot.rotation.y = -0.78;

    this.sleighCarriage = new THREE.Group();
    this.sleighRoot.add(this.sleighCarriage);

    const velvetRed = createMetallicEnamelRedMaterial(0xc91e3a);
    const goldMat = create24KGoldMaterial(0xfad682, 0x99681b, 0.25);

    // 左右双侧流线前卷鎏金滑橇脚
    for (const side of [-1, 1]) {
      const runnerCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.46, 0.04, -0.82),
        new THREE.Vector3(side * 0.46, 0.02, 0.45),
        new THREE.Vector3(side * 0.46, 0.26, 0.92),
        new THREE.Vector3(side * 0.46, 0.56, 0.86),
        new THREE.Vector3(side * 0.46, 0.48, 0.68)
      ]);
      const runner = new THREE.Mesh(new THREE.TubeGeometry(runnerCurve, 30, 0.032, 10, false), goldMat);
      this.sleighCarriage.add(runner);

      for (const zLeg of [-0.45, 0.28]) {
        const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.32, 8), goldMat);
        strut.position.set(side * 0.46, 0.18, zLeg);
        this.sleighCarriage.add(strut);
      }

      // 车厢流线弧形侧板与金色滚边
      const trimCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.48, 0.95, -0.78),
        new THREE.Vector3(side * 0.48, 0.62, -0.15),
        new THREE.Vector3(side * 0.48, 0.72, 0.68)
      ]);
      const trim = new THREE.Mesh(new THREE.TubeGeometry(trimCurve, 20, 0.03, 8, false), goldMat);
      this.sleighCarriage.add(trim);
    }

    // 天鹅颈流线弧形雕花车厢（ExtrudeGeometry 一体成型，告别直板拼凑）
    const sideShape = new THREE.Shape();
    sideShape.moveTo(-0.72, 0.34);
    sideShape.quadraticCurveTo(-0.85, 0.88, -0.58, 1.05);
    sideShape.quadraticCurveTo(-0.18, 0.64, 0.25, 0.58);
    sideShape.quadraticCurveTo(0.68, 0.58, 0.72, 0.86);
    sideShape.quadraticCurveTo(0.84, 0.52, 0.52, 0.34);
    sideShape.closePath();

    const hullGeo = new THREE.ExtrudeGeometry(sideShape, {
      depth: 0.86,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 3
    });
    hullGeo.center();
    const hull = new THREE.Mesh(hullGeo, velvetRed);
    hull.rotation.y = Math.PI / 2;
    hull.position.set(0, 0.66, -0.02);

    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.1, 0.42), goldMat);
    seat.position.set(0, 0.54, -0.28);

    // 车尾暖光小提灯
    const tailLamp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.sharpTex, color: 0xffe294, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    tailLamp.scale.set(0.62, 0.62, 1);
    tailLamp.position.set(0, 0.98, -0.78);

    this.sleighCarriage.add(hull, seat, tailLamp);

    // 雪橇内堆放的高定金色与星蓝礼盒
    const sack = new THREE.Mesh(
      new THREE.SphereGeometry(0.28, 18, 18),
      new THREE.MeshStandardMaterial({ color: 0xc99255, emissive: 0x4d3015, emissiveIntensity: 0.38, roughness: 0.6 })
    );
    sack.scale.set(1.05, 1.2, 0.95);
    sack.position.set(-0.14, 0.82, -0.28);
    const miniBox1 = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.26, 0.26), goldMat);
    miniBox1.position.set(0.18, 0.68, -0.08);
    miniBox1.rotation.y = 0.35;
    const miniBox2 = new THREE.Mesh(
      new THREE.BoxGeometry(0.23, 0.23, 0.23),
      new THREE.MeshPhysicalMaterial({ color: 0x3b68b8, emissive: 0x1a3366, emissiveIntensity: 0.48, clearcoat: 0.8 })
    );
    miniBox2.position.set(0.06, 0.64, 0.24);
    this.sleighCarriage.add(sack, miniBox1, miniBox2);

    const hit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.3, 1.9), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 0.58;
    hit.userData = { type: 'sleigh', tip: '🛷 点击鎏金圣诞雪橇 · 召唤星尘飞跃赐福' };
    this.sleighRoot.add(hit);
    this.interactables.push(hit);
    this.group.add(this.sleighRoot);
  }

  triggerSleighMagic() {
    this.sleighFlight = 1.0;
    return this.sleighRoot.position.clone().add(new THREE.Vector3(0, 0.85, 0));
  }

  // ==================== 3. 皇家红金铭牌圣诞邮筒（含微露火漆信封） ====================
  _buildSantaMailbox() {
    this.mailboxGroup = new THREE.Group();
    this.mailboxGroup.position.set(3.55, this.baseY + 0.22, 3.05);
    this.mailboxGroup.rotation.y = -0.42;

    const redMat = createMetallicEnamelRedMaterial(0xd1243c);
    const goldMat = create24KGoldMaterial(0xf7d582, 0x99681b, 0.25);
    const snowCapMat = createSparklingSnowMaterial();

    // 英伦皇家圆筒立柱邮筒（圆润优雅流线造型）
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 0.22, 28), goldMat);
    base.position.y = 0.11;
    const snowFoot = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.1, 10, 24), snowCapMat);
    snowFoot.rotation.x = Math.PI / 2;
    snowFoot.position.y = 0.08;

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.32, 1.38, 28), redMat);
    pillar.position.y = 0.88;
    const waistBand1 = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 10, 28), goldMat);
    waistBand1.rotation.x = Math.PI / 2;
    waistBand1.position.y = 0.96;
    const waistBand2 = waistBand1.clone();
    waistBand2.position.y = 1.52;

    const domeCap = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), redMat);
    domeCap.position.y = 1.56;
    const snowTop = new THREE.Mesh(new THREE.SphereGeometry(0.355, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.48), snowCapMat);
    snowTop.position.y = 1.60;
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.065, 14, 14), goldMat);
    finial.position.y = 1.98;

    // 弧面烫金铭牌与投信口微露火漆信笺
    const plaque = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.20),
      new THREE.MeshBasicMaterial({ map: createPostPlaqueTexture() })
    );
    plaque.position.set(0, 1.18, 0.322);

    const slotRim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.085, 0.06), goldMat);
    slotRim.position.set(0, 1.40, 0.31);
    const peekLetter = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.16, 0.02),
      new THREE.MeshBasicMaterial({ color: 0xfff8e8 })
    );
    peekLetter.position.set(0.02, 1.44, 0.35);
    peekLetter.rotation.x = 0.35;
    peekLetter.rotation.z = -0.08;

    this.mailFlag = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.26, 0.11), goldMat);
    this.mailFlag.position.set(0.34, 1.38, 0.05);

    this.mailboxGroup.add(base, snowFoot, pillar, waistBand1, waistBand2, domeCap, snowTop, finial, plaque, slotRim, peekLetter, this.mailFlag);

    const hit = new THREE.Mesh(new THREE.BoxGeometry(0.98, 2.25, 0.98), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.08;
    hit.userData = { type: 'mailbox', tip: '📮 点击圣诞邮筒 · 寄出一封飞向星空的纸飞机回信' };
    this.mailboxGroup.add(hit);
    this.interactables.push(hit);
    this.group.add(this.mailboxGroup);
  }

  launchPaperPlane() {
    const planeGroup = new THREE.Group();
    const verts = new Float32Array([
      0, 0, 0.48,  -0.36, 0.08, -0.32,  0, 0.02, -0.24,
      0, 0, 0.48,   0, 0.02, -0.24,     0.36, 0.08, -0.32,
      0, 0, 0.48,   0, -0.11, -0.26,    0, 0.02, -0.24
    ]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      color: 0xfff3cc,
      emissive: 0xffd275,
      emissiveIntensity: 1.4,
      side: THREE.DoubleSide,
      metalness: 0.45,
      roughness: 0.2
    });
    planeGroup.add(new THREE.Mesh(geo, mat));

    const start = this.mailboxGroup.position.clone().add(new THREE.Vector3(0, 1.8, 0));
    planeGroup.position.copy(start);
    this.group.add(planeGroup);

    this.paperPlanes.push({
      mesh: planeGroup,
      time: 0,
      duration: 6.8,
      startAngle: Math.atan2(start.z, start.x)
    });
    return start;
  }

  // ==================== 4. 原木横纹暖窗童话木屋 & 天鹅颈铁艺街灯 ====================
  _buildCozyCabinAndLamp() {
    this.cabinGroup = new THREE.Group();
    this.cabinGroup.position.set(-5.15, this.baseY + 0.12, -0.75);
    this.cabinGroup.rotation.y = 0.58;

    const woodMat = createCarvedLogWoodMaterial();
    const snowRoofMat = createSparklingSnowMaterial();
    const windowMat = createFrostedStainedWindowMaterial();

    const walls = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.12, 1.32), woodMat);
    walls.position.y = 0.56;

    // 饱满圆角双坡厚积雪人字屋顶（ExtrudeGeometry 柔和倒角，告别生硬四棱锥）
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-0.98, 0);
    gableShape.quadraticCurveTo(-0.48, 0.48, 0, 0.88);
    gableShape.quadraticCurveTo(0.48, 0.48, 0.98, 0);
    gableShape.lineTo(0.86, -0.08);
    gableShape.lineTo(0, 0.68);
    gableShape.lineTo(-0.86, -0.08);
    gableShape.closePath();

    const roofGeo = new THREE.ExtrudeGeometry(gableShape, {
      depth: 1.48,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.05,
      bevelSegments: 3
    });
    roofGeo.center();
    const roof = new THREE.Mesh(roofGeo, snowRoofMat);
    roof.position.y = 1.42;

    // 三角木质山墙填充
    const wallGableShape = new THREE.Shape();
    wallGableShape.moveTo(-0.78, 0);
    wallGableShape.lineTo(0, 0.72);
    wallGableShape.lineTo(0.78, 0);
    wallGableShape.closePath();
    const wallGableGeo = new THREE.ExtrudeGeometry(wallGableShape, { depth: 1.30, bevelEnabled: false });
    wallGableGeo.center();
    const wallGable = new THREE.Mesh(wallGableGeo, woodMat);
    wallGable.position.y = 1.38;
    this.cabinGroup.add(wallGable);

    // 十字木格暖光窗 + 积雪小窗台
    const winFront = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.38), windowMat);
    winFront.position.set(-0.32, 0.62, 0.668);
    const sillFront = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.06, 0.08), snowRoofMat);
    sillFront.position.set(-0.32, 0.41, 0.69);

    const winSide = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.36), windowMat);
    winSide.rotation.y = Math.PI / 2;
    winSide.position.set(0.782, 0.62, 0);

    // 拱顶木门 + 门上鎏金花环
    const door = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.64, 0.06),
      new THREE.MeshStandardMaterial({ color: 0x3b2114, roughness: 0.75 })
    );
    door.position.set(0.32, 0.32, 0.66);
    const doorWreath = new THREE.Mesh(
      new THREE.TorusGeometry(0.09, 0.028, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xfad682, emissive: 0xc28627, emissiveIntensity: 0.55, metalness: 0.8 })
    );
    doorWreath.position.set(0.32, 0.46, 0.7);

    // 红砖烟囱 + 顶部积雪圈
    const chimney = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.62, 0.26),
      new THREE.MeshStandardMaterial({ color: 0x7a332e, roughness: 0.68 })
    );
    chimney.position.set(-0.38, 1.62, -0.22);
    const chimneySnow = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.3), snowRoofMat);
    chimneySnow.position.set(-0.38, 1.94, -0.22);

    this.cabinGroup.add(walls, roof, winFront, sillFront, winSide, door, doorWreath, chimney, chimneySnow);

    // 二楼积雪童话老虎窗（Dormer Window）+ 院落木栅栏
    const dormerBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.42), woodMat);
    dormerBody.position.set(0, 1.38, 0.45);
    const dormerRoof = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.28, 4), snowRoofMat);
    dormerRoof.rotation.y = Math.PI / 4;
    dormerRoof.position.set(0, 1.66, 0.45);
    const dormerWin = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.22), windowMat);
    dormerWin.position.set(0, 1.38, 0.67);
    this.cabinGroup.add(dormerBody, dormerRoof, dormerWin);

    for (let f = 0; f < 4; f++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.06), woodMat);
      post.position.set(-0.92, 0.17, 0.78 + f * 0.26);
      this.cabinGroup.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 0.92), woodMat);
    rail.position.set(-0.92, 0.24, 1.16);
    this.cabinGroup.add(rail);

    // 门前石板微光小径
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9aa8bf, emissive: 0x33415c, emissiveIntensity: 0.35, roughness: 0.6 });
    for (let i = 0; i < 4; i++) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.05, 8), stoneMat);
      stone.position.set(0.35 + i * 0.22, 0.04, 0.95 + i * 0.36);
      this.cabinGroup.add(stone);
    }

    // 屋檐 12 颗精致暖光小灯泡
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI * 2) / 12;
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe299 });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), bulbMat);
      bulb.position.set(Math.cos(a) * 0.94, 1.07, Math.sin(a) * 0.94);
      this.cabinGroup.add(bulb);
      this.cabinEaveBulbs.push(bulbMat);
    }

    // 欧式天鹅颈铁艺街灯
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x1c2333, metalness: 0.78, roughness: 0.28 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.75, 12), ironMat);
    pole.position.set(1.25, 0.88, 0.92);
    const armCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(1.25, 1.72, 0.92),
      new THREE.Vector3(1.25, 1.98, 1.12),
      new THREE.Vector3(1.25, 1.82, 1.28)
    );
    const armMesh = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 14, 0.022, 8, false), ironMat);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.1, 6), ironMat);
    lanternCap.position.set(1.25, 1.82, 1.28);
    const lanternGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.065, 0.2, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe59e })
    );
    lanternGlass.position.set(1.25, 1.69, 1.28);

    const cabinLight = new THREE.PointLight(0xffc470, 1.65, 7.5);
    cabinLight.position.set(1.0, 1.55, 1.15);
    this.cabinGroup.add(pole, armMesh, lanternCap, lanternGlass, cabinLight);

    const hit = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.3, 2.0), new THREE.MeshBasicMaterial({ visible: false }));
    hit.position.y = 1.05;
    hit.userData = { type: 'cabin', tip: '🏠 点击童话木屋 · 点亮缤纷圣诞屋檐彩灯' };
    this.cabinGroup.add(hit);
    this.interactables.push(hit);
    this.group.add(this.cabinGroup);
  }

  toggleCabinLights() {
    this.cabinPartyMode = !this.cabinPartyMode;
    if (!this.cabinPartyMode) {
      this.cabinEaveBulbs.forEach((m) => m.color.setHex(0xffe299));
    }
    return {
      party: this.cabinPartyMode,
      pos: this.cabinGroup.position.clone().add(new THREE.Vector3(0, 1.6, 0))
    };
  }

  // ==================== 5. 丝绸感流动极光帷幕 ====================
  _buildAuroraCurtain() {
    const geo = new THREE.CylinderGeometry(38, 42, 20, 72, 16, true, Math.PI * 0.62, Math.PI * 0.76);
    this.auroraMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uColorA: { value: new THREE.Color('#39d1b4') },
        uColorB: { value: new THREE.Color('#7a68ff') },
        uIntensity: { value: 0.42 }
      },
      vertexShader: `
        varying vec2 vUv;
        uniform float uTime;
        void main() {
          vUv = uv;
          vec3 p = position;
          float wave = sin(p.x * 0.14 + uTime * 0.45) * 1.6 + cos(p.z * 0.12 - uTime * 0.32) * 1.1;
          p.z += wave;
          p.x += wave * 0.35;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        uniform float uTime;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        uniform float uIntensity;

        void main() {
          float edgeFade = pow(sin(vUv.x * 3.1415926), 1.4);
          float vertFade = pow(sin(vUv.y * 3.1415926), 1.85);
          float streak1 = 0.5 + 0.5 * sin(vUv.x * 26.0 + uTime * 0.7 + sin(vUv.y * 5.0 + uTime * 0.4) * 2.0);
          float streak2 = 0.5 + 0.5 * sin(vUv.x * 43.0 - uTime * 0.55);
          float bands = pow(streak1 * 0.65 + streak2 * 0.35, 2.2);

          vec3 col = mix(uColorA, uColorB, vUv.y * 0.75 + 0.25 * sin(uTime * 0.3 + vUv.x * 4.0));
          float alpha = edgeFade * vertFade * (0.28 + bands * 0.72) * uIntensity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });

    this.auroraMesh = new THREE.Mesh(geo, this.auroraMat);
    this.auroraMesh.position.set(0, 9.5, -8);
    this.group.add(this.auroraMesh);

    this.auroraPalettes = [
      ['#39d1b4', '#7a68ff'],
      ['#ff85b3', '#f5c26b'],
      ['#56ccf2', '#b06ab3'],
      ['#6ee7b7', '#fcd34d']
    ];
    this.auroraIdx = 0;
  }

  shiftAuroraPalette() {
    this.auroraIdx = (this.auroraIdx + 1) % this.auroraPalettes.length;
    const [cA, cB] = this.auroraPalettes[this.auroraIdx];
    this.auroraMat.uniforms.uColorA.value.set(cA);
    this.auroraMat.uniforms.uColorB.value.set(cB);
  }

  update(dt, elapsed, spawnSmokeCallback) {
    this.astrolabeGroup.rotation.y += dt * 0.08;
    if (this.gyroRing1) this.gyroRing1.rotation.z += dt * 0.14;
    if (this.gyroRing2) this.gyroRing2.rotation.z -= dt * 0.11;
    if (this.nebulaMat) this.nebulaMat.uniforms.uTime.value = elapsed;
    this.auroraMat.uniforms.uTime.value = elapsed;

    if (this.sleighFlight > 0) {
      this.sleighFlight = Math.max(0, this.sleighFlight - dt * 0.65);
      const arc = Math.sin(this.sleighFlight * Math.PI);
      this.sleighCarriage.position.y = arc * 1.45;
      this.sleighCarriage.rotation.x = -Math.sin(this.sleighFlight * Math.PI * 2) * 0.22;
      this.sleighCarriage.rotation.y = (1 - this.sleighFlight) * Math.PI * 2;
      if (spawnSmokeCallback && Math.random() < 0.7) {
        const sp = this.sleighRoot.position.clone().add(new THREE.Vector3(0, 0.5 + arc * 1.4, 0));
        spawnSmokeCallback(sp, '#ffe08a');
      }
    } else if (this.sleighCarriage) {
      this.sleighCarriage.position.y = 0;
      this.sleighCarriage.rotation.set(0, 0, 0);
    }

    if (this.snowmanJump > 0) {
      this.snowmanJump = Math.max(0, this.snowmanJump - dt * 1.15);
    }
    const jumpArc = Math.sin(this.snowmanJump * Math.PI);
    this.snowmanBody.position.y = jumpArc * 0.65;
    this.snowmanBody.rotation.z = Math.sin(elapsed * 1.9) * 0.05 + Math.sin(this.snowmanJump * Math.PI * 2) * 0.14;
    this.snowmanHat.position.y = 1.69 + jumpArc * 0.42;
    this.snowmanHat.rotation.z = -jumpArc * 0.48;

    this.mailFlag.rotation.x = Math.sin(elapsed * 2.2) * 0.12;

    if (this.cabinPartyMode) {
      const partyCols = [0xff5e78, 0xffd166, 0x6ee7b7, 0x7ac5ff];
      this.cabinEaveBulbs.forEach((m, i) => {
        const idx = (i + Math.floor(elapsed * 3.5)) % partyCols.length;
        m.color.setHex(partyCols[idx]);
      });
    }
    if (spawnSmokeCallback && Math.random() < 0.22) {
      const chimneyWorld = this.cabinGroup.localToWorld(new THREE.Vector3(-0.38, 1.98, -0.22));
      spawnSmokeCallback(chimneyWorld);
    }

    for (let i = this.paperPlanes.length - 1; i >= 0; i--) {
      const pp = this.paperPlanes[i];
      pp.time += dt;
      const t = Math.min(1, pp.time / pp.duration);
      const angle = pp.startAngle + t * Math.PI * 3.6;
      const radius = 4.8 * (1 - t * 0.45) + Math.sin(t * 9) * 0.25;
      const y = this.baseY + 1.8 + Math.pow(t, 0.88) * 14.5;
      const nx = Math.cos(angle) * radius;
      const nz = Math.sin(angle) * radius;

      const nextT = Math.min(1, t + 0.015);
      const nextA = pp.startAngle + nextT * Math.PI * 3.6;
      const nextR = 4.8 * (1 - nextT * 0.45);
      const nextY = this.baseY + 1.8 + Math.pow(nextT, 0.88) * 14.5;
      const lookTarget = new THREE.Vector3(Math.cos(nextA) * nextR, nextY, Math.sin(nextA) * nextR);

      pp.mesh.position.set(nx, y, nz);
      pp.mesh.lookAt(lookTarget);
      pp.mesh.rotateZ(0.32);

      if (spawnSmokeCallback && Math.random() < 0.75) {
        spawnSmokeCallback(pp.mesh.position, '#ffe59c');
      }

      if (t >= 1) {
        this.group.remove(pp.mesh);
        pp.mesh.traverse((c) => {
          if (c.geometry) c.geometry.dispose();
          if (c.material) c.material.dispose();
        });
        this.paperPlanes.splice(i, 1);
      }
    }
  }
}
