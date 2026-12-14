import * as THREE from 'three';
import {
  create24KGoldMaterial,
  createIridescentBaubleMaterial,
  createGlacialCrystalMaterial,
  createCableKnitWoolMaterial,
  createBakedGingerbreadMaterial,
  createSparklingSnowMaterial,
  createMetallicEnamelRedMaterial
} from './materials.js?v=16';

// 高清红白双色糖果釉面斜纹 + 凹凸贴图
function createCandyCaneTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fffaf4';
  ctx.fillRect(0, 0, 512, 512);

  ctx.fillStyle = '#d9263e';
  for (let i = -512; i < 1024; i += 112) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 52, 0);
    ctx.lineTo(i + 564, 512);
    ctx.lineTo(i + 512, 512);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#f5cf82';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

// 彩球鎏金暗纹贴图
function createBaublePatternTexture(hexColor) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d');
  const base = new THREE.Color(hexColor);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 256, 128);

  // 赤道香槟金波浪藤蔓星纹
  ctx.strokeStyle = 'rgba(255, 236, 185, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  for (let x = 0; x <= 256; x += 4) {
    const y = 64 + Math.sin((x / 256) * Math.PI * 6) * 11;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 246, 215, 0.9)';
  for (let x = 20; x < 256; x += 42) {
    ctx.beginPath();
    ctx.arc(x, 34, 2.5, 0, Math.PI * 2);
    ctx.arc(x + 21, 94, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

const candyTexture = createCandyCaneTexture();

// 1. 24K 微锤纹鎏金丝绒蝴蝶结圣诞铃铛
function createBellOrnament() {
  const g = new THREE.Group();
  const goldMat = create24KGoldMaterial(0xfad984, 0x99681b, 0.25);

  const pts = [
    new THREE.Vector2(0.01, 0.28),
    new THREE.Vector2(0.11, 0.26),
    new THREE.Vector2(0.165, 0.14),
    new THREE.Vector2(0.20, -0.05),
    new THREE.Vector2(0.28, -0.21),
    new THREE.Vector2(0.29, -0.24),
    new THREE.Vector2(0.25, -0.245)
  ];
  const bell = new THREE.Mesh(new THREE.LatheGeometry(pts, 36), goldMat);
  g.add(bell);

  const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 16), goldMat);
  clapper.position.y = -0.24;
  g.add(clapper);

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.016, 10, 20), goldMat);
  ring.position.y = 0.32;
  g.add(ring);

  const bowMat = createMetallicEnamelRedMaterial(0xe62945);
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.024, 10, 18), bowMat);
    loop.scale.set(1.15, 0.82, 0.7);
    loop.position.set(side * 0.078, 0.27, 0.05);
    loop.rotation.z = side * -0.35;
    g.add(loop);

    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.16, 0.012), bowMat);
    tail.position.set(side * 0.055, 0.17, 0.065);
    tail.rotation.z = side * 0.32;
    g.add(tail);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), bowMat);
  knot.position.set(0, 0.265, 0.06);
  g.add(knot);

  return g;
}

// 2. 金边釉面拐杖糖（带翠绿小蝴蝶结）
function createCandyCaneOrnament() {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.35, 0),
    new THREE.Vector3(0, 0.16, 0),
    new THREE.Vector3(0.04, 0.30, 0),
    new THREE.Vector3(0.16, 0.34, 0),
    new THREE.Vector3(0.26, 0.26, 0),
    new THREE.Vector3(0.27, 0.13, 0)
  ]);
  const geo = new THREE.TubeGeometry(curve, 36, 0.054, 16, false);
  const mat = new THREE.MeshPhysicalMaterial({
    map: candyTexture,
    emissive: 0x521820,
    emissiveIntensity: 0.4,
    roughness: 0.15,
    metalness: 0.08,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08
  });
  const cane = new THREE.Mesh(geo, mat);
  cane.position.x = -0.09;
  g.add(cane);

  // 糖杆腰部系一只精致鎏金蝴蝶结
  const bowMat = new THREE.MeshPhysicalMaterial({ color: 0xfad682, emissive: 0xc28627, emissiveIntensity: 0.48, metalness: 0.85, roughness: 0.18 });
  const bowL = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 8, 14), bowMat);
  bowL.position.set(-0.14, 0.04, 0.05);
  const bowR = bowL.clone();
  bowR.position.x = -0.04;
  g.add(bowL, bowR);

  return g;
}

// 3. 施华洛世奇虹彩冰裂六瓣雪花
function createSnowflakeOrnament() {
  const g = new THREE.Group();
  const iceMat = createGlacialCrystalMaterial(0xdcf3ff, 0x4db8ff, 0.92);

  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI) / 3;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.66, 6), iceMat);
    arm.rotation.z = angle;
    g.add(arm);

    for (const dir of [-1, 1]) {
      // 顶端小菱晶
      const tip = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), iceMat);
      tip.position.set(-Math.sin(angle) * 0.33 * dir, Math.cos(angle) * 0.33 * dir, 0);
      g.add(tip);

      for (const side of [-1, 1]) {
        const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.17, 5), iceMat);
        const dist = 0.2;
        twig.position.set(-Math.sin(angle) * dist * dir, Math.cos(angle) * dist * dir, 0);
        twig.rotation.z = angle + side * 0.72;
        g.add(twig);
      }
    }
  }

  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.095, 0), iceMat);
  g.add(core);
  return g;
}

// 4. 立体切面鎏金五角圣诞星
function createStarOrnament() {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  const outer = 0.30;
  const inner = 0.125;
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const r = i % 2 === 0 ? outer : inner;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.028,
    bevelSegments: 3
  });
  geo.center();

  const mat = create24KGoldMaterial(0xfff2ba, 0xb87e22, 0.32);
  g.add(new THREE.Mesh(geo, mat));
  return g;
}

// 5. 浮雕金蕾丝虹彩吹制琉璃彩球
function createBaubleOrnament(colorHex = 0xd9435c) {
  const g = new THREE.Group();
  const ballMat = createIridescentBaubleMaterial(colorHex);
  const goldMat = create24KGoldMaterial(0xffe296, 0x99681b, 0.25);

  const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.245, 28, 28), ballMat);
  g.add(sphere);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.085, 0.085, 14), goldMat);
  cap.position.y = 0.255;
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.046, 0.012, 8, 16), goldMat);
  hook.position.y = 0.325;
  g.add(cap, hook);

  return g;
}

// 6. 雾凇香槟红果圣诞花环（高定冰晶鎏金配色）
function createWreathOrnament() {
  const g = new THREE.Group();
  const frostedMat = new THREE.MeshPhysicalMaterial({
    color: 0xdceeff,
    emissive: 0x3b6899,
    emissiveIntensity: 0.48,
    roughness: 0.28,
    metalness: 0.25,
    clearcoat: 0.85
  });
  const berryMat = new THREE.MeshPhysicalMaterial({
    color: 0xf5364c,
    emissive: 0xb81b2e,
    emissiveIntensity: 0.65,
    roughness: 0.15,
    clearcoat: 0.9
  });
  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xffe49c,
    emissive: 0xd99b38,
    emissiveIntensity: 0.55,
    metalness: 0.85,
    roughness: 0.18
  });

  const segs = 14;
  for (let i = 0; i < segs; i++) {
    const a = (i * Math.PI * 2) / segs;
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.082, 0), i % 3 === 0 ? goldMat : frostedMat);
    puff.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, (i % 2) * 0.015);
    puff.rotation.set(a, i, 0);
    g.add(puff);
  }

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + 0.2;
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 12), i % 2 === 0 ? berryMat : goldMat);
    dot.position.set(Math.cos(a) * 0.22, Math.sin(a) * 0.22, 0.075);
    g.add(dot);
  }

  for (const side of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.022, 8, 16), berryMat);
    bow.position.set(side * 0.068, 0.24, 0.06);
    bow.rotation.z = side * -0.35;
    g.add(bow);
  }

  return g;
}

// 7. 烘焙蜂窝微孔糖霜微笑姜饼人
function createGingerbreadOrnament() {
  const g = new THREE.Group();
  const cookieMat = createBakedGingerbreadMaterial();
  const icingMat = new THREE.MeshBasicMaterial({ color: 0xfff8f0 });
  const redCandyMat = new THREE.MeshPhysicalMaterial({ color: 0xf2304a, emissive: 0x991124, emissiveIntensity: 0.5, roughness: 0.15, clearcoat: 0.9 });
  const greenCandyMat = new THREE.MeshPhysicalMaterial({ color: 0x26ad68, emissive: 0x0e5932, emissiveIntensity: 0.5, roughness: 0.15, clearcoat: 0.9 });

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.115, 0.055, 20), cookieMat);
  head.rotation.x = Math.PI / 2;
  head.position.y = 0.18;

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.22, 16), cookieMat);
  torso.scale.set(1, 1, 0.48);
  torso.position.y = -0.01;
  g.add(head, torso);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.14, 6, 12), cookieMat);
    arm.scale.set(1, 1, 0.55);
    arm.position.set(side * 0.16, 0.05, 0);
    arm.rotation.z = side * 1.15;

    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.046, 0.15, 6, 12), cookieMat);
    leg.scale.set(1, 1, 0.55);
    leg.position.set(side * 0.075, -0.19, 0);
    leg.rotation.z = side * 0.28;

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), icingMat);
    eye.position.set(side * 0.04, 0.20, 0.032);

    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.01, 6, 12), icingMat);
    cuff.position.set(side * 0.21, 0.02, 0.01);
    cuff.rotation.y = Math.PI / 2;

    g.add(arm, leg, eye, cuff);
  }

  // 糖霜微笑与红绿糖豆纽扣 + 蝴蝶领结
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 14, Math.PI), icingMat);
  smile.rotation.z = Math.PI;
  smile.position.set(0, 0.165, 0.032);

  const btn1 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), redCandyMat);
  btn1.position.set(0, 0.02, 0.058);
  const btn2 = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 10), greenCandyMat);
  btn2.position.set(0, -0.05, 0.058);

  g.add(smile, btn1, btn2);
  return g;
}

// 8. 立体麻花针织羊毛圣诞红靴袜
function createStockingOrnament() {
  const g = new THREE.Group();
  const velvetRed = createCableKnitWoolMaterial('#d9263e', '#b5182e');
  const fluffyWhite = createSparklingSnowMaterial();
  const goldMat = create24KGoldMaterial(0xfad682, 0x99681b, 0.25);

  const bootCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.18, 0),
    new THREE.Vector3(-0.04, -0.08, 0),
    new THREE.Vector3(-0.01, -0.20, 0),
    new THREE.Vector3(0.14, -0.22, 0)
  ]);
  const boot = new THREE.Mesh(new THREE.TubeGeometry(bootCurve, 20, 0.095, 14, false), velvetRed);
  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.096, 14, 14), velvetRed);
  toe.position.set(0.15, -0.22, 0);

  // 顶部蓬松白毛绒滚边
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.112, 0.11, 18), fluffyWhite);
  cuff.position.set(-0.04, 0.21, 0);

  // 袜口露出的小礼物金球与拐杖角
  const miniGift = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), goldMat);
  miniGift.position.set(-0.03, 0.29, 0);
  miniGift.rotation.z = 0.22;

  g.add(boot, toe, cuff, miniGift);
  return g;
}

// 9. 虹彩水晶罩微缩发光水晶球挂件
function createSnowglobeOrnament() {
  const g = new THREE.Group();
  const baseMat = create24KGoldMaterial(0xd9a145, 0x7a5116, 0.25);
  const glassMat = createGlacialCrystalMaterial(0xdff3ff, 0x3b78a8, 0.48);
  const treeMat = create24KGoldMaterial(0xffe6a0, 0xb87e22, 0.35);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.21, 0.11, 20), baseMat);
  pedestal.position.y = -0.20;

  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.23, 24, 24), glassMat);
  globe.position.y = 0.01;

  // 球内微缩小圣诞树与金星
  const innerTree1 = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.18, 10), treeMat);
  innerTree1.position.y = -0.03;
  const innerTree2 = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.15, 10), treeMat);
  innerTree2.position.y = 0.06;
  const innerStar = new THREE.Mesh(new THREE.OctahedronGeometry(0.035, 0), new THREE.MeshBasicMaterial({ color: 0xfff5c0 }));
  innerStar.position.y = 0.15;

  g.add(pedestal, globe, innerTree1, innerTree2, innerStar);
  return g;
}

export function buildChristmasOrnament(kind, colorHex, glowTex = null) {
  let obj;
  switch (kind) {
    case 'bell': obj = createBellOrnament(); break;
    case 'cane': obj = createCandyCaneOrnament(); break;
    case 'snow': obj = createSnowflakeOrnament(); break;
    case 'star': obj = createStarOrnament(); break;
    case 'wreath': obj = createWreathOrnament(); break;
    case 'ginger': obj = createGingerbreadOrnament(); break;
    case 'stocking': obj = createStockingOrnament(); break;
    case 'globe': obj = createSnowglobeOrnament(); break;
    case 'bauble':
    default: obj = createBaubleOrnament(colorHex); break;
  }

  // 顶部金色细吊线（连接向树枝上方，消除悬空感）
  const cordGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.36, 6);
  const cordMat = new THREE.MeshBasicMaterial({ color: 0xe8c488, transparent: true, opacity: 0.65 });
  const cord = new THREE.Mesh(cordGeo, cordMat);
  cord.position.y = 0.48;
  obj.add(cord);

  // 备份原始饱满色彩，并将初始状态设为「未点亮暗调休眠态」
  const subMaterials = [];
  const processed = new Set([cordMat]);
  obj.traverse((child) => {
    if (child.isMesh && child.material && !processed.has(child.material)) {
      child.material = child.material.clone();
      const mat = child.material;
      processed.add(mat);
      const origColor = mat.color.clone();
      const origEmissive = mat.emissive ? mat.emissive.clone() : new THREE.Color(0x000000);
      const origEmissiveIntensity = mat.emissiveIntensity ?? 0.4;

      // 未点亮状态：清透月光冰晶磨砂态（优雅不灰暗，且与点亮后的璀璨鎏金一眼区分）
      const dimColor = origColor.clone().multiplyScalar(0.46).lerp(new THREE.Color(0x6e94c9), 0.45);
      mat.color.copy(dimColor);
      if (mat.emissive) {
        mat.emissive.setHex(0x1f3a66);
        mat.emissiveIntensity = 0.12;
      }

      subMaterials.push({ mat, origColor, dimColor, origEmissive, origEmissiveIntensity });
    }
  });

  // 1. 未点亮时的冰蓝微弱待唤醒细圈
  const unlitMat = new THREE.MeshBasicMaterial({
    color: 0x8cc8ff,
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const unlitRing = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.01, 8, 32), unlitMat);
  obj.add(unlitRing);

  // 2. 点亮后的璀璨视觉组合
  const litGroup = new THREE.Group();
  litGroup.visible = false;

  const haloMat1 = new THREE.MeshBasicMaterial({
    color: 0xffe48f,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const haloRing1 = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.022, 10, 36), haloMat1);
  haloRing1.rotation.x = Math.PI * 0.35;

  const haloMat2 = new THREE.MeshBasicMaterial({
    color: 0xfff6d6,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const haloRing2 = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.013, 8, 36), haloMat2);
  haloRing2.rotation.y = Math.PI * 0.35;

  const crownBadge = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.095, 0),
    new THREE.MeshBasicMaterial({ color: 0xfff8dc })
  );
  crownBadge.position.set(0, 0.48, 0);

  litGroup.add(haloRing1, haloRing2, crownBadge);

  if (glowTex) {
    const glowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffd875,
        transparent: true,
        opacity: 0.68,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    glowSprite.scale.set(1.4, 1.4, 1);
    litGroup.add(glowSprite);
  }

  obj.add(litGroup);

  obj.userData.subMaterials = subMaterials;
  obj.userData.unlitRing = unlitRing;
  obj.userData.unlitMat = unlitMat;
  obj.userData.litGroup = litGroup;
  obj.userData.haloRing1 = haloRing1;
  obj.userData.haloRing2 = haloRing2;
  obj.userData.crownBadge = crownBadge;
  return obj;
}

export function setOrnamentLitState(obj, isLit) {
  const { subMaterials, unlitRing, litGroup } = obj.userData;
  if (!subMaterials) return;

  for (const item of subMaterials) {
    if (isLit) {
      item.mat.color.copy(item.origColor);
      if (item.mat.emissive) {
        item.mat.emissive.copy(item.origEmissive);
        item.mat.emissiveIntensity = Math.max(0.85, item.origEmissiveIntensity * 1.85);
      }
    } else {
      item.mat.color.copy(item.dimColor);
      if (item.mat.emissive) {
        item.mat.emissive.setHex(0x1f3a66);
        item.mat.emissiveIntensity = 0.12;
      }
    }
  }

  if (unlitRing) unlitRing.visible = !isLit;
  if (litGroup) litGroup.visible = isLit;
}
