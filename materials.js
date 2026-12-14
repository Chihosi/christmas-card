import * as THREE from 'three';

let maxAnisotropy = 4;
export function setTextureAnisotropy(renderer) {
  maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
}

function finalizeTex(canvas, repeatX = 1, repeatY = 1, isSRGB = true) {
  const tex = new THREE.CanvasTexture(canvas);
  if (isSRGB) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX > 1 || repeatY > 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

// ==================== 1. PMREM 实时 IBL 星穹暖金摄影棚环境贴图 ====================
// 为全场所有鎏金、吹制玻璃、冰晶、珠光烤漆提供真实的物理镜面反射与金属高光层次
export function createLuxuryIBL(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // 渐变天穹球体（顶部深邃极光冰蓝 -> 赤道香槟柔光 -> 底部雪地漫反射）
  const skyGeo = new THREE.SphereGeometry(50, 32, 24);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vWorldPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      void main() {
        float y = vWorldPos.y;
        vec3 zenith = vec3(0.03, 0.08, 0.20);
        vec3 horizon = vec3(0.11, 0.13, 0.21);
        vec3 ground = vec3(0.04, 0.07, 0.14);
        vec3 col = y >= 0.0
          ? mix(horizon, zenith, pow(y, 0.65))
          : mix(horizon, ground, pow(-y, 0.7));
        gl_FragColor = vec4(col, 1.0);
      }
    `
  });
  envScene.add(new THREE.Mesh(skyGeo, skyMat));

  // 摄影棚虚拟柔光箱面板（赋予金属与清漆球体迷人的暖金主高光带与冰蓝冷轮廓反光）
  const addLightPanel = (colorHex, intensity, pos, scale) => {
    const c = new THREE.Color(colorHex).multiplyScalar(intensity);
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(scale[0], scale[1]),
      new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide })
    );
    panel.position.set(...pos);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
  };

  addLightPanel(0xfff0cc, 3.4, [16, 18, 18], [16, 10]);   // 右前上方：主暖金柔光箱
  addLightPanel(0x9ad8ff, 2.5, [-20, 12, -12], [18, 12]); // 左后上方：极光冰蓝冷反光板
  addLightPanel(0xffb8d2, 1.8, [-16, 6, 16], [11, 9]);    // 左前侧：柔和玫瑰金补光条
  addLightPanel(0xffe29a, 2.1, [0, 26, 0], [12, 12]);     // 顶光星冕

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  skyGeo.dispose();
  skyMat.dispose();
  return rt.texture;
}

// ==================== 2. 24K 微锤纹拉丝鎏金材质 ====================
let cachedGoldMaps = null;
function getGoldMaps() {
  if (cachedGoldMaps) return cachedGoldMaps;
  const size = 256;
  const bumpC = document.createElement('canvas');
  bumpC.width = size; bumpC.height = size;
  const ctx = bumpC.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // 细腻金属拉丝与星砂微粒凹凸
  for (let y = 0; y < size; y += 2) {
    const v = 115 + Math.floor(Math.random() * 26);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 600; i++) {
    const v = 100 + Math.floor(Math.random() * 56);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, 1.5 + Math.random() * 3, 0, Math.PI * 2);
    ctx.fill();
  }

  const bumpMap = finalizeTex(bumpC, 2, 2, false);
  cachedGoldMaps = { bumpMap };
  return cachedGoldMaps;
}

export function create24KGoldMaterial(colorHex = 0xfad982, emissiveHex = 0x8c5e18, emissiveIntensity = 0.22) {
  const { bumpMap } = getGoldMaps();
  return new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity,
    metalness: 0.92,
    roughness: 0.18,
    bumpMap,
    bumpScale: 0.012,
    clearcoat: 0.85,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.45
  });
}

// ==================== 3. 微晶闪烁天鹅绒积雪 PBR 材质 ====================
let cachedSnowMaps = null;
export function createSparklingSnowMaterial() {
  if (!cachedSnowMaps) {
    const size = 512;
    const colC = document.createElement('canvas');
    colC.width = size; colC.height = size;
    const cCtx = colC.getContext('2d');
    cCtx.fillStyle = '#dceaff';
    cCtx.fillRect(0, 0, size, size);

    const bumpC = document.createElement('canvas');
    bumpC.width = size; bumpC.height = size;
    const bCtx = bumpC.getContext('2d');
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    const roughC = document.createElement('canvas');
    roughC.width = size; roughC.height = size;
    const rCtx = roughC.getContext('2d');
    rCtx.fillStyle = '#c8c8c8';
    rCtx.fillRect(0, 0, size, size);

    // 柔和风吹雪垄暗影波纹 + 细密雪绒颗粒凹凸
    for (let i = 0; i < 180; i++) {
      const y = Math.random() * size;
      const g = cCtx.createLinearGradient(0, y - 14, 0, y + 14);
      g.addColorStop(0, 'rgba(165, 195, 238, 0)');
      g.addColorStop(0.5, 'rgba(150, 182, 232, 0.14)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0.10)');
      cCtx.fillStyle = g;
      cCtx.fillRect(0, y - 14, size, 28);
    }

    for (let i = 0; i < 2800; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 1 + Math.random() * 5.0;
      const v = 90 + Math.floor(Math.random() * 76);
      bCtx.fillStyle = `rgba(${v},${v},${v},0.42)`;
      bCtx.beginPath();
      bCtx.arc(x, y, r, 0, Math.PI * 2);
      bCtx.fill();
    }
    // 低粗糙度冰晶微镜面点（让雪面在灯光下泛出细腻真实的细钻闪光而不死白）
    rCtx.fillStyle = '#141414';
    for (let i = 0; i < 1100; i++) {
      rCtx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }

    cachedSnowMaps = {
      map: finalizeTex(colC, 4, 4, true),
      bumpMap: finalizeTex(bumpC, 5, 5, false),
      roughnessMap: finalizeTex(roughC, 5, 5, false)
    };
  }

  return new THREE.MeshPhysicalMaterial({
    map: cachedSnowMaps.map,
    color: 0xcfe0f7,
    emissive: 0x0b1933,
    emissiveIntensity: 0.08,
    roughness: 0.68,
    roughnessMap: cachedSnowMaps.roughnessMap,
    bumpMap: cachedSnowMaps.bumpMap,
    bumpScale: 0.055,
    metalness: 0.02,
    sheen: 0.75,
    sheenRoughness: 0.48,
    sheenColor: new THREE.Color(0xbad8ff),
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
    envMapIntensity: 0.55
  });
}

// ==================== 4. 巴洛克金星提花丝缎礼盒 PBR 材质 ====================
export function createDamaskSilkBoxMaterial(bgHex, accentHex = '#f7d88b', emissiveHex = 0x11182c) {
  const size = 512;
  const colC = document.createElement('canvas');
  colC.width = size; colC.height = size;
  const ctx = colC.getContext('2d');

  const roughC = document.createElement('canvas');
  roughC.width = size; roughC.height = size;
  const rCtx = roughC.getContext('2d');

  // 丝绒底色 + 细腻经纬织物微纹理
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#969696'; // 底布哑光丝绒高粗糙度
  rCtx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255,255,255,0.04)';
  ctx.lineWidth = 1;
  for (let i = 0; i < size; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i, size);
    ctx.moveTo(0, i); ctx.lineTo(size, i);
    ctx.stroke();
  }

  // 烫金菱格暗纹 + 精致八芒雪花星章（对应粗糙度图设为极光滑高反光金箔！）
  const step = 128;
  ctx.strokeStyle = accentHex + '55';
  ctx.lineWidth = 2;
  rCtx.strokeStyle = '#303030';
  rCtx.lineWidth = 3;

  for (let i = -size; i < size * 2; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i + size, size);
    ctx.moveTo(i + size, 0); ctx.lineTo(i, size);
    ctx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(i, 0); rCtx.lineTo(i + size, size);
    rCtx.moveTo(i + size, 0); rCtx.lineTo(i, size);
    rCtx.stroke();
  }

  const drawMedallion = (targetCtx, x, y, r, color) => {
    targetCtx.save();
    targetCtx.translate(x, y);
    targetCtx.fillStyle = color;
    for (let k = 0; k < 8; k++) {
      targetCtx.rotate(Math.PI / 4);
      targetCtx.beginPath();
      targetCtx.moveTo(0, 0);
      targetCtx.quadraticCurveTo(3, -r * 0.5, 0, -r);
      targetCtx.quadraticCurveTo(-3, -r * 0.5, 0, 0);
      targetCtx.fill();
    }
    targetCtx.restore();
  };

  for (let y = step / 2; y < size; y += step) {
    for (let x = step / 2; x < size; x += step) {
      drawMedallion(ctx, x, y, 18, accentHex);
      drawMedallion(rCtx, x, y, 19, '#1c1c1c');
    }
  }

  const map = finalizeTex(colC, 1, 1, true);
  const roughnessMap = finalizeTex(roughC, 1, 1, false);

  return new THREE.MeshPhysicalMaterial({
    map,
    roughnessMap,
    bumpMap: roughnessMap,
    bumpScale: -0.015,
    emissive: emissiveHex,
    emissiveIntensity: 0.25,
    metalness: 0.18,
    roughness: 0.65,
    sheen: 1.0,
    sheenRoughness: 0.35,
    sheenColor: new THREE.Color(accentHex),
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
    envMapIntensity: 1.3
  });
}

// ==================== 5. 吹制虹彩琉璃彩球材质 & 天然冰裂水晶材质 ====================
export function createIridescentBaubleMaterial(hexColor) {
  const w = 512, h = 256;
  const colC = document.createElement('canvas');
  colC.width = w; colC.height = h;
  const ctx = colC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = w; bumpC.height = h;
  const bCtx = bumpC.getContext('2d');

  const base = new THREE.Color(hexColor);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#' + base.clone().multiplyScalar(1.2).getHexString());
  grad.addColorStop(0.5, '#' + base.getHexString());
  grad.addColorStop(1, '#' + base.clone().multiplyScalar(0.75).getHexString());
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#707070';
  bCtx.fillRect(0, 0, w, h);

  // 浮雕鎏金卷草蕾丝赤道纹与珍珠点
  const drawFiligree = (target, strokeCol, fillCol, lw) => {
    target.strokeStyle = strokeCol;
    target.lineWidth = lw;
    target.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const y1 = 128 + Math.sin((x / w) * Math.PI * 8) * 22;
      if (x === 0) target.moveTo(x, y1);
      else target.lineTo(x, y1);
    }
    target.stroke();

    target.beginPath();
    for (let x = 0; x <= w; x += 4) {
      const y2 = 128 - Math.sin((x / w) * Math.PI * 8) * 22;
      if (x === 0) target.moveTo(x, y2);
      else target.lineTo(x, y2);
    }
    target.stroke();

    target.fillStyle = fillCol;
    for (let x = 32; x < w; x += 64) {
      target.beginPath();
      target.arc(x, 128, 6, 0, Math.PI * 2);
      target.arc(x + 32, 82, 3.5, 0, Math.PI * 2);
      target.arc(x + 32, 174, 3.5, 0, Math.PI * 2);
      target.fill();
    }
  };

  drawFiligree(ctx, '#fff0be', '#fff8e0', 4.5);
  drawFiligree(bCtx, '#ffffff', '#ffffff', 5.5);

  const map = finalizeTex(colC, 1, 1, true);
  const bumpMap = finalizeTex(bumpC, 1, 1, false);

  return new THREE.MeshPhysicalMaterial({
    map,
    bumpMap,
    bumpScale: 0.025,
    emissive: hexColor,
    emissiveIntensity: 0.24,
    metalness: 0.42,
    roughness: 0.09,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.58,
    iridescenceIOR: 1.35,
    envMapIntensity: 1.5
  });
}

let cachedIceBump = null;
export function createGlacialCrystalMaterial(colorHex = 0xccebff, emissiveHex = 0x2665a6, opacity = 0.84) {
  if (!cachedIceBump) {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    // 晶莹冰裂棱面纹理
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 48; i++) {
      ctx.beginPath();
      const x = Math.random() * size;
      const y = Math.random() * size;
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 70, y + (Math.random() - 0.5) * 70);
      ctx.stroke();
    }
    cachedIceBump = finalizeTex(c, 2, 2, false);
  }

  return new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: emissiveHex,
    emissiveIntensity: 0.35,
    bumpMap: cachedIceBump,
    bumpScale: 0.022,
    roughness: 0.06,
    metalness: 0.12,
    transparent: opacity < 1.0,
    opacity,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    iridescence: 0.68,
    iridescenceIOR: 1.31,
    envMapIntensity: 1.55
  });
}

// ==================== 6. 立体原木年轮凹凸材质 & 冰霜彩绘暖光窗材质 ====================
export function createCarvedLogWoodMaterial() {
  const size = 512;
  const colC = document.createElement('canvas');
  colC.width = size; colC.height = size;
  const ctx = colC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = size; bumpC.height = size;
  const bCtx = bumpC.getContext('2d');

  const logs = 8;
  const lh = size / logs;
  for (let i = 0; i < logs; i++) {
    const y = i * lh;
    const g = ctx.createLinearGradient(0, y, 0, y + lh);
    g.addColorStop(0.0, '#2e180c');
    g.addColorStop(0.22, '#6b4128');
    g.addColorStop(0.5, '#825235');
    g.addColorStop(0.82, '#54321d');
    g.addColorStop(1.0, '#261208');
    ctx.fillStyle = g;
    ctx.fillRect(0, y, size, lh);

    // 高度图：圆木中心凸起（白），接缝凹陷（黑）
    const bg = bCtx.createLinearGradient(0, y, 0, y + lh);
    bg.addColorStop(0.0, '#141414');
    bg.addColorStop(0.5, '#ebebeb');
    bg.addColorStop(1.0, '#141414');
    bCtx.fillStyle = bg;
    bCtx.fillRect(0, y, size, lh);

    // 木纹纤维与树节
    ctx.strokeStyle = 'rgba(32, 14, 5, 0.35)';
    bCtx.strokeStyle = 'rgba(90, 90, 90, 0.45)';
    ctx.lineWidth = 1.5;
    bCtx.lineWidth = 1.5;
    for (let k = 0; k < 5; k++) {
      const py = y + 8 + k * 10;
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.bezierCurveTo(160, py - 4, 340, py + 5, size, py);
      ctx.stroke();

      bCtx.beginPath();
      bCtx.moveTo(0, py);
      bCtx.bezierCurveTo(160, py - 4, 340, py + 5, size, py);
      bCtx.stroke();
    }
  }

  return new THREE.MeshStandardMaterial({
    map: finalizeTex(colC, 1, 1, true),
    bumpMap: finalizeTex(bumpC, 1, 1, false),
    bumpScale: 0.055,
    emissive: 0x211006,
    emissiveIntensity: 0.25,
    roughness: 0.68,
    metalness: 0.05
  });
}

export function createFrostedStainedWindowMaterial() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');

  // 温暖壁炉烛光渐变
  const g = ctx.createRadialGradient(128, 150, 12, 128, 128, 155);
  g.addColorStop(0.0, '#fffdf0');
  g.addColorStop(0.38, '#ffe08c');
  g.addColorStop(0.75, '#eb983b');
  g.addColorStop(1.0, '#8f4614');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  // 玻璃边缘冰霜结晶柔雾
  const frost = ctx.createRadialGradient(128, 128, 70, 128, 128, 165);
  frost.addColorStop(0, 'rgba(255,255,255,0)');
  frost.addColorStop(1, 'rgba(220,242,255,0.52)');
  ctx.fillStyle = frost;
  ctx.fillRect(0, 0, size, size);

  // 欧式菱格细铅条暗纹
  ctx.strokeStyle = 'rgba(75, 38, 18, 0.35)';
  ctx.lineWidth = 2;
  for (let i = -size; i < size * 2; i += 48) {
    ctx.beginPath();
    ctx.moveTo(i, 0); ctx.lineTo(i + size, size);
    ctx.moveTo(i + size, 0); ctx.lineTo(i, size);
    ctx.stroke();
  }

  // 胡桃木外窗框与十字主窗棂
  ctx.strokeStyle = '#331a0d';
  ctx.lineWidth = 20;
  ctx.strokeRect(0, 0, size, size);
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(128, 0); ctx.lineTo(128, size);
  ctx.moveTo(0, 128); ctx.lineTo(size, 128);
  ctx.stroke();

  return new THREE.MeshBasicMaterial({ map: finalizeTex(c, 1, 1, true) });
}

// ==================== 7. 立体麻花针织羊毛材质 & 珠光烤漆红材质 ====================
export function createCableKnitWoolMaterial(c1, c2) {
  const w = 256, h = 128;
  const colC = document.createElement('canvas');
  colC.width = w; colC.height = h;
  const ctx = colC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = w; bumpC.height = h;
  const bCtx = bumpC.getContext('2d');
  bCtx.fillStyle = '#505050';
  bCtx.fillRect(0, 0, w, h);

  // 双色条纹基底 + 真实 V 字毛线编织针脚
  for (let x = 0; x < w; x += 32) {
    ctx.fillStyle = (x / 32) % 2 === 0 ? c1 : c2;
    ctx.fillRect(x, 0, 32, h);
  }

  for (let y = 6; y < h; y += 12) {
    for (let x = 6; x < w; x += 10) {
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 3, y - 3); ctx.lineTo(x, y + 3); ctx.lineTo(x + 3, y - 3);
      ctx.stroke();

      bCtx.strokeStyle = '#e8e8e8';
      bCtx.lineWidth = 2.6;
      bCtx.beginPath();
      bCtx.moveTo(x - 3, y - 3); bCtx.lineTo(x, y + 3); bCtx.lineTo(x + 3, y - 3);
      bCtx.stroke();
    }
  }

  return new THREE.MeshPhysicalMaterial({
    map: finalizeTex(colC, 3, 1, true),
    bumpMap: finalizeTex(bumpC, 3, 1, false),
    bumpScale: 0.032,
    emissive: c1,
    emissiveIntensity: 0.16,
    roughness: 0.78,
    sheen: 1.0,
    sheenRoughness: 0.55,
    sheenColor: new THREE.Color(0xffffff)
  });
}

export function createMetallicEnamelRedMaterial(colorHex = 0xc91e3a) {
  const { bumpMap } = getGoldMaps();
  return new THREE.MeshPhysicalMaterial({
    color: colorHex,
    emissive: 0x4d0916,
    emissiveIntensity: 0.25,
    metalness: 0.38,
    roughness: 0.18,
    bumpMap,
    bumpScale: 0.005,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.5
  });
}

// ==================== 8. 烘焙蜂窝微孔姜饼材质 ====================
export function createBakedGingerbreadMaterial() {
  const size = 256;
  const colC = document.createElement('canvas');
  colC.width = size; colC.height = size;
  const ctx = colC.getContext('2d');

  const bumpC = document.createElement('canvas');
  bumpC.width = size; bumpC.height = size;
  const bCtx = bumpC.getContext('2d');

  const g = ctx.createRadialGradient(128, 128, 20, 128, 128, 150);
  g.addColorStop(0, '#c7773c');
  g.addColorStop(0.75, '#a85a26');
  g.addColorStop(1, '#7d3d14');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  // 焦糖饼干烘焙气孔与细糖霜颗粒
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 0.8 + Math.random() * 2.2;
    const isSugar = Math.random() < 0.25;
    ctx.fillStyle = isSugar ? 'rgba(255,244,225,0.22)' : 'rgba(65,28,8,0.25)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();

    bCtx.fillStyle = isSugar ? '#e0e0e0' : '#353535';
    bCtx.beginPath(); bCtx.arc(x, y, r, 0, Math.PI * 2); bCtx.fill();
  }

  return new THREE.MeshPhysicalMaterial({
    map: finalizeTex(colC, 1, 1, true),
    bumpMap: finalizeTex(bumpC, 1, 1, false),
    bumpScale: 0.025,
    emissive: 0x3b1b08,
    emissiveIntensity: 0.25,
    roughness: 0.72,
    sheen: 0.35,
    sheenColor: new THREE.Color(0xffd2a6)
  });
}
