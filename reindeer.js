import * as THREE from 'three';

// 沿 3D 样条曲线生成自定义变径圆润雕塑几何体（彻底告别生硬直线与简单方球！）
function createLoftedTube(controlPoints, radiusFn, tubularSegments = 36, radialSegments = 16) {
  const curve = new THREE.CatmullRomCurve3(controlPoints.map((p) => new THREE.Vector3(...p)));
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const vertices = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const P = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, P);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const [rx, ry] = Array.isArray(radiusFn(u)) ? radiusFn(u) : [radiusFn(u), radiusFn(u)];

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);

      normal.x = cos * N.x * ry + sin * B.x * rx;
      normal.y = cos * N.y * ry + sin * B.y * rx;
      normal.z = cos * N.z * ry + sin * B.z * rx;
      normal.normalize();
      normals.push(normal.x, normal.y, normal.z);

      vertex.x = P.x + rx * cos * N.x + ry * sin * B.x;
      vertex.y = P.y + rx * cos * N.y + ry * sin * B.y;
      vertex.z = P.z + rx * cos * N.z + ry * sin * B.z;
      vertices.push(vertex.x, vertex.y, vertex.z);

      uvs.push(u, j / radialSegments);
    }
  }

  for (let j = 1; j <= tubularSegments; j++) {
    for (let i = 1; i <= radialSegments; i++) {
      const a = (radialSegments + 1) * (j - 1) + (i - 1);
      const b = (radialSegments + 1) * j + (i - 1);
      const c = (radialSegments + 1) * j + i;
      const d = (radialSegments + 1) * (j - 1) + i;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return geo;
}

// 菲涅尔边缘鎏金流光材质（中心半透明琥珀灵体，边缘耀眼纯金圣光！）
function createFresnelSpiritMaterial(coreHex = '#d9963b', rimHex = '#fff8dc', rimPower = 2.1, baseAlpha = 0.72) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCoreColor: { value: new THREE.Color(coreHex) },
      uRimColor: { value: new THREE.Color(rimHex) },
      uRimPower: { value: rimPower },
      uBaseAlpha: { value: baseAlpha },
      uOpacity: { value: 1.0 },
      uTime: { value: 0.0 }
    },
    vertexShader: `
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormalW = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uCoreColor;
      uniform vec3 uRimColor;
      uniform float uRimPower;
      uniform float uBaseAlpha;
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormalW;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDir)));
        float fresnel = pow(1.0 - clamp(ndv, 0.0, 1.0), uRimPower);
        float shimmer = 0.90 + 0.10 * sin(vLocalPos.z * 3.5 - uTime * 4.0 + vLocalPos.y * 2.5);
        vec3 col = mix(uCoreColor * 0.58, uRimColor * 1.18, fresnel) * shimmer;
        float alpha = clamp(uBaseAlpha * 0.28 + fresnel * 0.88, 0.14, 0.96) * uOpacity;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });
}

export class ThreeReindeer {
  constructor(particleTexture) {
    this.group = new THREE.Group();
    this.bodyGroup = new THREE.Group();
    this.headGroup = new THREE.Group();
    this.group.add(this.bodyGroup);
    this.bodyGroup.add(this.headGroup);

    this.particleTexture = particleTexture;
    this.spiritMat = createFresnelSpiritMaterial('#e39c3d', '#fff6d6', 1.85, 0.68);
    this.antlerMat = createFresnelSpiritMaterial('#ffdf94', '#ffffff', 1.35, 0.92);

    this.legJoints = [];
    this._buildSculptedBody();
    this._buildSculptedHeadAndCrownAntlers();
    this._buildArticulatedLegs();
    this._buildAuraStarDust();
  }

  _buildSculptedBody() {
    // 1. 极具肌肉流线美感的躯干（臀部圆润 -> 收腰 -> 饱满胸腔 -> 天鹅颈）
    const spinePts = [
      [0, 0.36, -1.55],
      [0, 0.48, -1.05],
      [0, 0.42, -0.25],
      [0, 0.46, 0.65],
      [0, 0.72, 1.18],
      [0, 1.32, 1.48],
      [0, 1.88, 1.62]
    ];
    const torsoGeo = createLoftedTube(spinePts, (u) => {
      if (u < 0.22) {
        const s = Math.sin((u / 0.22) * Math.PI * 0.5);
        return [0.44 * s + 0.06, 0.50 * s + 0.06];
      }
      if (u < 0.58) {
        // 胸腔比腰腹更饱满立体
        const chest = smoothstepLocal(0.35, 0.58, u);
        return [0.39 + chest * 0.11, 0.44 + chest * 0.14];
      }
      // 向上渐细的优雅修长颈部
      const neckT = (u - 0.58) / 0.42;
      return [0.46 * (1 - neckT * 0.52), 0.52 * (1 - neckT * 0.54)];
    }, 44, 20);

    this.bodyGroup.add(new THREE.Mesh(torsoGeo, this.spiritMat));

    // 2. 灵动上扬的羽毛状流光鹿尾
    const tailGeo = createLoftedTube(
      [[0, 0.42, -1.48], [0, 0.68, -1.78], [0, 1.02, -1.96], [0, 1.18, -2.08]],
      (u) => Math.sin(u * Math.PI) * 0.16 + 0.02,
      18, 12
    );
    this.bodyGroup.add(new THREE.Mesh(tailGeo, this.antlerMat));

    // 3. 胸前华丽圣光项圈与金色小铃铛
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.032, 10, 28),
      this.antlerMat
    );
    collar.position.set(0, 1.02, 1.35);
    collar.rotation.x = Math.PI * 0.34;
    const bell = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc })
    );
    bell.position.set(0, 0.72, 1.56);
    this.bodyGroup.add(collar, bell);
  }

  _buildSculptedHeadAndCrownAntlers() {
    this.headGroup.position.set(0, 1.88, 1.62);

    // 精致流线鹿首与微翘吻部
    const headGeo = createLoftedTube(
      [[0, 0.06, -0.14], [0, 0.04, 0.22], [0, -0.09, 0.58], [0, -0.18, 0.92]],
      (u) => {
        const w = (1 - u * 0.68) * 0.28 + 0.04;
        const h = (1 - u * 0.62) * 0.31 + 0.04;
        return [w, h];
      },
      22, 16
    );
    this.headGroup.add(new THREE.Mesh(headGeo, this.spiritMat));

    // 璀璨发光星芒鹿鼻 + 灵动宝石眼
    const nose = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 14, 14),
      new THREE.MeshBasicMaterial({ color: 0xffe4a8 })
    );
    nose.position.set(0, -0.18, 0.95);
    this.headGroup.add(nose);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(
        new THREE.SphereGeometry(0.042, 10, 10),
        new THREE.MeshBasicMaterial({ color: 0xffffff })
      );
      eye.position.set(side * 0.19, 0.08, 0.28);
      this.headGroup.add(eye);

      // 叶片形修长灵鹿双耳
      const earGeo = createLoftedTube(
        [[side * 0.16, 0.14, -0.02], [side * 0.38, 0.34, -0.16], [side * 0.56, 0.50, -0.28]],
        (u) => [Math.sin(u * Math.PI) * 0.09 + 0.015, 0.035],
        12, 10
      );
      this.headGroup.add(new THREE.Mesh(earGeo, this.spiritMat));

      // 皇冠级立体多叉弯曲神鹿角（主干 + 4 道优雅弯弧分枝 + 枝尖悬浮星珠）
      const mainBeam = createLoftedTube(
        [
          [side * 0.14, 0.18, 0.02],
          [side * 0.46, 0.68, -0.18],
          [side * 0.86, 1.24, -0.45],
          [side * 1.05, 1.85, -0.52],
          [side * 0.88, 2.38, -0.28]
        ],
        (u) => (1 - u * 0.72) * 0.068 + 0.014,
        28, 10
      );
      this.headGroup.add(new THREE.Mesh(mainBeam, this.antlerMat));

      const tines = [
        // 向前优雅挑出的眉枝
        [[side * 0.36, 0.52, -0.10], [side * 0.42, 0.88, 0.28], [side * 0.32, 1.18, 0.48]],
        // 中段外展华丽皇冠枝
        [[side * 0.72, 1.02, -0.36], [side * 1.18, 1.48, -0.15], [side * 1.32, 1.88, 0.08]],
        // 上段内拱星辰枝
        [[side * 0.98, 1.56, -0.50], [side * 1.22, 2.04, -0.58], [side * 1.12, 2.42, -0.42]],
        // 后挑小分叉
        [[side * 0.82, 1.18, -0.42], [side * 0.68, 1.58, -0.82]]
      ];

      for (const pts of tines) {
        const tGeo = createLoftedTube(pts, (u) => (1 - u * 0.75) * 0.046 + 0.01, 14, 8);
        this.headGroup.add(new THREE.Mesh(tGeo, this.antlerMat));
        const last = pts[pts.length - 1];
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.055, 0),
          new THREE.MeshBasicMaterial({ color: 0xfff9e6 })
        );
        orb.position.set(last[0], last[1], last[2]);
        this.headGroup.add(orb);
      }
    }
  }

  // 三段式真实关节雕塑四肢（肩/胯 -> 膝/踝 -> 修长小腿与发光鹿蹄）
  _buildArticulatedLegs() {
    const configs = [
      { hip: [0.32, 0.16, 0.82], phase: 0, front: true },
      { hip: [-0.32, 0.16, 0.82], phase: 0.58, front: true },
      { hip: [0.34, 0.22, -1.06], phase: Math.PI, front: false },
      { hip: [-0.34, 0.22, -1.06], phase: Math.PI + 0.58, front: false }
    ];

    const upperGeo = createLoftedTube(
      [[0, 0, 0], [0, -0.48, 0.04], [0, -0.96, 0]],
      (u) => (1 - u * 0.48) * 0.155 + 0.035,
      14, 12
    );
    const lowerGeo = createLoftedTube(
      [[0, 0, 0], [0, -0.52, -0.03], [0, -0.98, 0.04]],
      (u) => (1 - u * 0.35) * 0.082 + 0.028,
      14, 10
    );
    const hoofGeo = new THREE.CylinderGeometry(0.052, 0.075, 0.12, 10);

    for (const cfg of configs) {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(...cfg.hip);
      const upperMesh = new THREE.Mesh(upperGeo, this.spiritMat);
      hipPivot.add(upperMesh);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.94, 0);
      const lowerMesh = new THREE.Mesh(lowerGeo, this.spiritMat);
      const hoof = new THREE.Mesh(hoofGeo, this.antlerMat);
      hoof.position.set(0, -1.0, 0.05);
      kneePivot.add(lowerMesh, hoof);

      hipPivot.add(kneePivot);
      this.bodyGroup.add(hipPivot);
      this.legJoints.push({ ...cfg, hipPivot, kneePivot });
    }
  }

  // 环绕神鹿周身游走的 420 颗璀璨星火灵尘
  _buildAuraStarDust() {
    const count = 420;
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.random() * 0.85;
      pos[i * 3] = Math.cos(a) * r * 0.85;
      pos[i * 3 + 1] = (Math.random() - 0.2) * 2.6;
      pos[i * 3 + 2] = (Math.random() - 0.45) * 3.4;
      sizes[i] = 0.12 + Math.random() * 0.22;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    this.auraMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.particleTexture },
        uTime: { value: 0 },
        uOpacity: { value: 1.0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: `
        attribute float aSize;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vTwinkle;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 2.8 + p.z * 2.0) * 0.12;
          p.x += cos(uTime * 2.2 + p.y * 2.0) * 0.08;
          vTwinkle = 0.45 + 0.55 * sin(uTime * 4.5 + p.x * 5.0 + p.z * 3.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSize * uPixelRatio * (185.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vTwinkle;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.05) discard;
          gl_FragColor = vec4(vec3(1.0, 0.92, 0.72) * 1.4, tex.a * vTwinkle * uOpacity);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });

    this.bodyGroup.add(new THREE.Points(geo, this.auraMat));
  }

  updatePose(gallopPhase, settledBlend = 0) {
    const t = gallopPhase * 0.25;
    this.spiritMat.uniforms.uTime.value = t;
    this.antlerMat.uniforms.uTime.value = t;
    this.auraMat.uniforms.uTime.value = t;

    // 奔跑腾跃曲线与昂首轻摆
    this.bodyGroup.position.y = Math.sin(gallopPhase * 2) * 0.16 * (1 - settledBlend);
    this.bodyGroup.rotation.x = Math.cos(gallopPhase * 2) * 0.08 * (1 - settledBlend);
    this.headGroup.rotation.z = Math.sin(gallopPhase) * 0.07 * (1 - settledBlend);
    this.headGroup.rotation.x = Math.cos(gallopPhase * 2) * 0.06 * (1 - settledBlend) - 0.08 * settledBlend;

    for (const leg of this.legJoints) {
      const s = Math.sin(gallopPhase + leg.phase);
      const c = Math.cos(gallopPhase + leg.phase);
      const runHip = s * (leg.front ? 0.76 : 0.70);
      const runKnee = leg.front
        ? Math.max(0, -c) * -0.95 - 0.12
        : Math.max(0, c) * 0.85 + 0.15;

      // 树顶定格：优雅的一只前蹄微抬望星姿态
      const setHip = leg.front ? (leg.hip[0] > 0 ? -0.58 : 0.08) : 0.14;
      const setKnee = leg.front ? (leg.hip[0] > 0 ? 0.92 : -0.05) : -0.14;

      leg.hipPivot.rotation.x = -(runHip * (1 - settledBlend) + setHip * settledBlend);
      leg.kneePivot.rotation.x = runKnee * (1 - settledBlend) + setKnee * settledBlend;
    }
  }

  setOpacity(alpha) {
    this.spiritMat.uniforms.uOpacity.value = alpha;
    this.antlerMat.uniforms.uOpacity.value = alpha;
    this.auraMat.uniforms.uOpacity.value = alpha;
  }
}

function smoothstepLocal(e0, e1, x) {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}
