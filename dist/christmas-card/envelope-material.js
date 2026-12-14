// 高定信封特种棉麻纸张纹理 & 真实法线光照 3D 宝石红烤漆火漆印渲染器

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function smoothstep(e0, e1, x) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

// 生成可复用的高分辨率 350g 棉麻洒金特种纸底纹 Canvas
function createCottonRagPaperTile(width = 840, height = 536) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');

  // 1. 温润象牙棉浆底色（中心微亮、四周自然温润暗角）
  const baseGrad = ctx.createRadialGradient(
    width * 0.46, height * 0.42, width * 0.06,
    width * 0.5, height * 0.5, width * 0.72
  );
  baseGrad.addColorStop(0.0, '#fcf7ec');
  baseGrad.addColorStop(0.58, '#f5ebd8');
  baseGrad.addColorStop(1.0, '#ead9be');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. 棉浆云母柔和浓淡肌理
  for (let i = 0; i < 220; i++) {
    const x = Math.random() * width;
    const y = Math.random() * height;
    const r = 18 + Math.random() * 55;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const warm = i % 2 === 0;
    g.addColorStop(0, warm ? 'rgba(255, 252, 244, 0.16)' : 'rgba(214, 188, 146, 0.09)');
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. 欧式古典横纹水印纸丝（Laid Paper Watermark Lines）与经纬亚麻微纤维
  ctx.lineWidth = 1;
  for (let y = 0; y < height; y += 5) {
    ctx.strokeStyle = y % 10 === 0 ? 'rgba(255, 253, 248, 0.34)' : 'rgba(182, 150, 102, 0.085)';
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
    ctx.stroke();
  }
  for (let x = 0; x < width; x += 38) {
    ctx.strokeStyle = 'rgba(190, 158, 110, 0.055)';
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
    ctx.stroke();
  }

  // 4. 像素级棉麻凹凸颗粒噪点 + 微量手工宣纸洒金云母碎屑
  const img = ctx.getImageData(0, 0, width, height);
  const d = img.data;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < d.length; i += 4) {
    const grain = (rand() - 0.5) * 11;
    d[i] = Math.min(255, Math.max(0, d[i] + grain));
    d[i + 1] = Math.min(255, Math.max(0, d[i + 1] + grain * 0.96));
    d[i + 2] = Math.min(255, Math.max(0, d[i + 2] + grain * 0.88));
  }
  ctx.putImageData(img, 0, 0);

  // 洒金微粒（极克制的香槟金箔纤维点）
  for (let i = 0; i < 95; i++) {
    const gx = rand() * width;
    const gy = rand() * height;
    const gr = 0.6 + rand() * 1.3;
    ctx.fillStyle = rand() > 0.4 ? 'rgba(218, 178, 98, 0.42)' : 'rgba(255, 240, 195, 0.65)';
    ctx.beginPath();
    ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    ctx.fill();
  }

  return c;
}

// 绘制烫金四角古典花饰
function drawBaroqueCorner(ctx, x, y, sx, sy) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  ctx.strokeStyle = 'rgba(198, 154, 72, 0.72)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.quadraticCurveTo(0, 0, 26, 0);
  ctx.stroke();

  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(5, 18);
  ctx.quadraticCurveTo(5, 5, 18, 5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(214, 170, 86, 0.85)';
  ctx.beginPath();
  ctx.arc(6.5, 6.5, 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

// 渲染完整立体折袋、压凹盲印边线、纸张切边高光与烫金边框
export function renderLuxuryEnvelopeCanvases(pocketCanvas, flapFrontCanvas, liningCanvas) {
  const W = 840;
  const H = 536;
  const paperSource = createCottonRagPaperTile(W, H);

  // ==================== 1. 信封折袋主画布 (840 x 536) ====================
  if (pocketCanvas) {
    pocketCanvas.width = W;
    pocketCanvas.height = H;
    const ctx = pocketCanvas.getContext('2d');
    ctx.clearRect(0, 0, W, H);

    const drawPaperPolygon = (pts, shadeAlpha, shadowCfg, goldStroke = true) => {
      ctx.save();
      if (shadowCfg) {
        ctx.shadowColor = shadowCfg.color;
        ctx.shadowBlur = shadowCfg.blur;
        ctx.shadowOffsetX = shadowCfg.ox || 0;
        ctx.shadowOffsetY = shadowCfg.oy || 0;
      }
      ctx.beginPath();
      pts.forEach(([px, py], idx) => {
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.fillStyle = '#f4ead6';
      ctx.fill();
      ctx.restore();

      // 裁切贴入棉麻特种纸纹理
      ctx.save();
      ctx.beginPath();
      pts.forEach(([px, py], idx) => {
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(paperSource, 0, 0);

      if (shadeAlpha !== 0) {
        ctx.fillStyle = shadeAlpha > 0
          ? `rgba(255, 252, 245, ${shadeAlpha})`
          : `rgba(148, 112, 62, ${-shadeAlpha})`;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.restore();

      // 真实重磅卡纸切边厚度高光 + 24K 烫金细边
      ctx.save();
      ctx.beginPath();
      pts.forEach(([px, py], idx) => {
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 253, 248, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      if (goldStroke) {
        ctx.strokeStyle = 'rgba(204, 160, 82, 0.68)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    };

    // 左折翼与右折翼（带立体叠压阴影）
    drawPaperPolygon(
      [[0, 0], [438, 286], [0, H]],
      -0.025,
      { color: 'rgba(52, 32, 10, 0.22)', blur: 14, ox: 4, oy: 0 }
    );
    drawPaperPolygon(
      [[W, 0], [402, 286], [W, H]],
      -0.042,
      { color: 'rgba(52, 32, 10, 0.24)', blur: 16, ox: -4, oy: 0 }
    );

    // 底部梯形主折袋（叠压在左右翼之上，投射自然上缘阴影）
    drawPaperPolygon(
      [[0, H], [348, 266], [492, 266], [W, H]],
      0.03,
      { color: 'rgba(56, 34, 10, 0.26)', blur: 18, ox: 0, oy: -5 }
    );

    // 四周压凹盲印槽线（Blind Deboss Groove）+ 24K 鎏金双线内框
    const pad = 18;
    ctx.save();
    ctx.strokeStyle = 'rgba(145, 108, 52, 0.28)';
    ctx.lineWidth = 2.0;
    ctx.strokeRect(pad, pad, W - pad * 2, H - pad * 2);
    ctx.strokeStyle = 'rgba(255, 253, 248, 0.82)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pad + 1.5, pad + 1.5, W - (pad + 1.5) * 2, H - (pad + 1.5) * 2);

    const goldGrad = ctx.createLinearGradient(0, 0, W, H);
    goldGrad.addColorStop(0.0, '#d8af62');
    goldGrad.addColorStop(0.32, '#f7df9c');
    goldGrad.addColorStop(0.55, '#bd8e3e');
    goldGrad.addColorStop(0.82, '#f5da92');
    goldGrad.addColorStop(1.0, '#c89a4b');
    ctx.strokeStyle = goldGrad;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(pad + 6, pad + 6, W - (pad + 6) * 2, H - (pad + 6) * 2);

    // 四角古典烫金卷草花饰
    drawBaroqueCorner(ctx, pad + 11, pad + 11, 1, 1);
    drawBaroqueCorner(ctx, W - pad - 11, pad + 11, -1, 1);
    drawBaroqueCorner(ctx, pad + 11, H - pad - 11, 1, -1);
    drawBaroqueCorner(ctx, W - pad - 11, H - pad - 11, -1, -1);
    ctx.restore();
  }

  // ==================== 2. 顶部圆弧尖角 3D 封舌正面 (840 x 324) ====================
  if (flapFrontCanvas) {
    const FH = 324;
    flapFrontCanvas.width = W;
    flapFrontCanvas.height = FH;
    const ctx = flapFrontCanvas.getContext('2d');
    ctx.clearRect(0, 0, W, FH);

    const buildFlapPath = (inset = 0) => {
      ctx.beginPath();
      ctx.moveTo(inset, inset * 0.6);
      ctx.lineTo(W - inset, inset * 0.6);
      ctx.lineTo(W * 0.5 + 34, FH - 34 - inset * 0.85);
      ctx.quadraticCurveTo(W * 0.5, FH - 8 - inset * 0.85, W * 0.5 - 34, FH - 34 - inset * 0.85);
      ctx.closePath();
    };

    // 封舌投射在下层信袋上的立体柔和阴影
    ctx.save();
    ctx.shadowColor = 'rgba(42, 24, 6, 0.34)';
    ctx.shadowBlur = 16;
    ctx.shadowOffsetY = 8;
    buildFlapPath(0);
    ctx.fillStyle = '#f6ecda';
    ctx.fill();
    ctx.restore();

    // 裁切贴入高定棉麻纸纹 + 顶部微亮曲率渐变
    ctx.save();
    buildFlapPath(0);
    ctx.clip();
    ctx.drawImage(paperSource, 0, 0);
    const sheen = ctx.createLinearGradient(0, 0, 0, FH);
    sheen.addColorStop(0, 'rgba(255, 253, 248, 0.32)');
    sheen.addColorStop(0.65, 'rgba(255, 250, 240, 0.04)');
    sheen.addColorStop(1, 'rgba(165, 126, 70, 0.12)');
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, W, FH);
    ctx.restore();

    // 封舌边缘卡纸白芯厚度高光 + 烫金压线与古典双缝线
    ctx.save();
    buildFlapPath(0.8);
    ctx.strokeStyle = 'rgba(255, 254, 250, 0.92)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    const flapGold = ctx.createLinearGradient(0, 0, W, FH);
    flapGold.addColorStop(0.0, '#cfa356');
    flapGold.addColorStop(0.45, '#f9e3a4');
    flapGold.addColorStop(0.6, '#b88738');
    flapGold.addColorStop(1.0, '#e5be73');
    ctx.strokeStyle = flapGold;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 内侧压凹烫金精细虚线滚边
    buildFlapPath(15);
    ctx.strokeStyle = 'rgba(196, 150, 68, 0.65)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([7, 5]);
    ctx.stroke();
    ctx.restore();
  }

  // ==================== 3. 皇家绯红织金星芒丝绸内衬 (拆信翻盖可见) ====================
  if (liningCanvas) {
    const LW = 420;
    const LH = 268;
    liningCanvas.width = LW;
    liningCanvas.height = LH;
    const ctx = liningCanvas.getContext('2d');

    const bg = ctx.createRadialGradient(LW * 0.5, LH * 0.35, 12, LW * 0.5, LH * 0.5, LW * 0.65);
    bg.addColorStop(0, '#7d1224');
    bg.addColorStop(0.55, '#540916');
    bg.addColorStop(1, '#33040c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, LW, LH);

    // 丝绸斜纹暗格与织金八芒星花纹
    ctx.strokeStyle = 'rgba(245, 206, 130, 0.16)';
    ctx.lineWidth = 1;
    const step = 34;
    for (let i = -LH; i < LW + LH; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + LH, LH);
      ctx.moveTo(i + LH, 0);
      ctx.lineTo(i, LH);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(252, 218, 146, 0.36)';
    for (let y = step / 2; y < LH; y += step) {
      for (let x = step / 2; x < LW; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

// ==================== 4. 真实 3D 高度场与法线光照：高光宝石红烤漆火漆印 ====================
export class WaxLacquerSealRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.size = 300;
    this.canvas.width = this.size;
    this.canvas.height = this.size;
    this.ctx = this.canvas.getContext('2d');

    this._buildHeightAndNormals();
    this.render(-0.42, -0.48);
  }

  _buildHeightAndNormals() {
    const S = this.size;
    const total = S * S;
    const rawH = new Float32Array(total);
    const alphaMask = new Float32Array(total);
    const goldMask = new Float32Array(total);

    // 1. 先在离屏 Canvas 绘制高精度中央浮雕纹章（八芒伯利恒星 + 冬青枝叶环 + 珠点）
    const motifC = document.createElement('canvas');
    motifC.width = S;
    motifC.height = S;
    const mCtx = motifC.getContext('2d');
    mCtx.fillStyle = '#000000';
    mCtx.fillRect(0, 0, S, S);

    mCtx.save();
    mCtx.translate(S / 2, S / 2);
    const unit = S * 0.5;

    // 复古内圈双浮雕线与 36 颗微珠边
    mCtx.strokeStyle = '#b8b8b8';
    mCtx.lineWidth = S * 0.011;
    mCtx.beginPath();
    mCtx.arc(0, 0, unit * 0.50, 0, Math.PI * 2);
    mCtx.stroke();

    mCtx.fillStyle = '#d8d8d8';
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const bx = Math.cos(a) * unit * 0.452;
      const by = Math.sin(a) * unit * 0.452;
      mCtx.beginPath();
      mCtx.arc(bx, by, S * 0.0075, 0, Math.PI * 2);
      mCtx.fill();
    }

    // 左右对称古典冬青橄榄枝托底浮雕
    mCtx.strokeStyle = '#cccccc';
    mCtx.lineWidth = S * 0.009;
    mCtx.lineCap = 'round';
    for (const side of [-1, 1]) {
      mCtx.save();
      mCtx.scale(side, 1);
      mCtx.beginPath();
      mCtx.arc(0, 0, unit * 0.355, Math.PI * 0.56, Math.PI * 1.18);
      mCtx.stroke();

      for (let k = 0; k < 4; k++) {
        const la = Math.PI * (0.64 + k * 0.15);
        const lx = Math.cos(la) * unit * 0.355;
        const ly = Math.sin(la) * unit * 0.355;
        mCtx.save();
        mCtx.translate(lx, ly);
        mCtx.rotate(la + 0.55);
        mCtx.fillStyle = '#d0d0d0';
        mCtx.beginPath();
        mCtx.ellipse(0, 0, S * 0.021, S * 0.0085, 0, 0, Math.PI * 2);
        mCtx.fill();
        mCtx.restore();
      }
      mCtx.restore();
    }

    // 中央高浮雕棱面八芒伯利恒主星
    mCtx.fillStyle = '#ffffff';
    mCtx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8 - Math.PI / 2;
      const rad = i % 2 === 0
        ? (i % 4 === 0 ? unit * 0.31 : unit * 0.215)
        : unit * 0.068;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) mCtx.moveTo(px, py);
      else mCtx.lineTo(px, py);
    }
    mCtx.closePath();
    mCtx.fill();

    // 中央星核圆拱宝石与四角微星点
    mCtx.fillStyle = '#ffffff';
    mCtx.beginPath();
    mCtx.arc(0, -unit * 0.34, S * 0.011, 0, Math.PI * 2);
    mCtx.arc(0, unit * 0.35, S * 0.010, 0, Math.PI * 2);
    mCtx.fill();
    mCtx.restore();

    // 对纹章做 2 次可分离高斯柔化，赋予浮雕真实的金属斜面坡度（Bevel）
    const motifData = mCtx.getImageData(0, 0, S, S).data;
    let motifBuf = new Float32Array(total);
    for (let i = 0; i < total; i++) motifBuf[i] = motifData[i * 4] / 255;

    const blurPass = (src) => {
      const tmp = new Float32Array(total);
      const dst = new Float32Array(total);
      const k = [1, 4, 6, 4, 1];
      for (let y = 0; y < S; y++) {
        for (let x = 2; x < S - 2; x++) {
          const idx = y * S + x;
          tmp[idx] = (src[idx - 2] * k[0] + src[idx - 1] * k[1] + src[idx] * k[2] + src[idx + 1] * k[3] + src[idx + 2] * k[4]) / 16;
        }
      }
      for (let y = 2; y < S - 2; y++) {
        for (let x = 0; x < S; x++) {
          const idx = y * S + x;
          dst[idx] = (tmp[idx - 2 * S] * k[0] + tmp[idx - S] * k[1] + tmp[idx] * k[2] + tmp[idx + S] * k[3] + tmp[idx + 2 * S] * k[4]) / 16;
        }
      }
      return dst;
    };
    const sharpMotif = motifBuf;
    motifBuf = blurPass(blurPass(motifBuf));

    // 2. 合成完整 3D 熔融挤压火漆高度场 H(x, y)
    for (let y = 0; y < S; y++) {
      const ny = (y / (S - 1)) * 2 - 1;
      for (let x = 0; x < S; x++) {
        const nx = (x / (S - 1)) * 2 - 1;
        const idx = y * S + x;
        const r = Math.hypot(nx, ny);
        const theta = Math.atan2(ny, nx);

        // 自然手工倾倒挤压的不规则圆润肥厚外沿
        const rEdge = 0.865
          + 0.045 * Math.sin(3 * theta + 0.55)
          + 0.030 * Math.cos(4 * theta - 0.95)
          + 0.022 * Math.sin(6 * theta + 1.80)
          + 0.014 * Math.cos(9 * theta - 2.15)
          + 0.006 * Math.sin(13 * theta + 0.35);

        const aa = clamp01((rEdge - r) * (S * 0.36));
        alphaMask[idx] = aa;
        if (aa <= 0) continue;

        const rBasin = 0.545 + 0.008 * Math.sin(4 * theta + 0.6);
        let h = 0;

        if (r >= rBasin) {
          // 铜章下压时向外挤出的饱满圆润熔蜡凸环（Pillow Torus Lip）
          const u = clamp01((r - rBasin) / Math.max(0.001, rEdge - rBasin));
          const lobe = 1.0 + 0.09 * Math.sin(3 * theta - 0.8) + 0.05 * Math.cos(5 * theta + 1.4);
          const profile = Math.pow(Math.sin(Math.PI * Math.pow(u, 0.68)), 0.58);
          h = 0.24 * (1.0 - smoothstep(0.0, 0.35, u)) + profile * 0.82 * lobe;
        } else {
          // 印章压凹内槽底面 + 内壁挤蜡微凸环 + 中央高浮雕纹章
          const dish = 0.24 + 0.035 * (1.0 - (r / rBasin) * (r / rBasin));
          const innerWall = 0.14 * Math.exp(-Math.pow((r - (rBasin - 0.022)) / 0.024, 2));
          const emboss = motifBuf[idx] * 0.36 + sharpMotif[idx] * 0.08;
          h = dish + innerWall + emboss;

          // 纹章高浮雕脊线赋予细腻香槟描金火漆质感
          goldMask[idx] = smoothstep(0.18, 0.44, motifBuf[idx] * 0.8 + sharpMotif[idx] * 0.35) * smoothstep(0.53, 0.49, r);
        }

        // 极细微流体釉面波纹，让清漆反光更富手工生命力
        h += 0.006 * Math.sin(nx * 15 + ny * 11) * Math.cos(nx * 9 - ny * 14);
        rawH[idx] = h * smoothstep(0, 0.14, (rEdge - r) / 0.14);
      }
    }

    // 3. 由高度场求导计算逐像素单位法线向量 N(x, y, z)
    this.normals = new Float32Array(total * 3);
    this.heights = rawH;
    this.alphas = alphaMask;
    this.golds = goldMask;

    const normalStrength = S * 0.052;
    for (let y = 1; y < S - 1; y++) {
      for (let x = 1; x < S - 1; x++) {
        const idx = y * S + x;
        if (alphaMask[idx] <= 0) continue;
        const dhdx = (rawH[idx + 1] - rawH[idx - 1]) * 0.5 * normalStrength;
        const dhdy = (rawH[idx + S] - rawH[idx - S]) * 0.5 * normalStrength;
        let nx = -dhdx;
        let ny = -dhdy;
        let nz = 1.0;
        const invLen = 1.0 / Math.hypot(nx, ny, nz);
        this.normals[idx * 3] = nx * invLen;
        this.normals[idx * 3 + 1] = ny * invLen;
        this.normals[idx * 3 + 2] = nz * invLen;
      }
    }
    this.imgData = this.ctx.createImageData(S, S);
  }

  // 根据主光源方向实时着色的双层清漆宝石红烤漆 + 描金星章物理材质
  render(lightX = -0.42, lightY = -0.48) {
    const S = this.size;
    const total = S * S;
    const out = this.imgData.data;
    const N = this.normals;
    const H = this.heights;
    const A = this.alphas;
    const G = this.golds;

    // 主摄影棚柔光箱方向 L1 与半角向量 H1 (视线 V = (0, 0, 1))
    let l1x = lightX;
    let l1y = lightY;
    let l1z = 0.78;
    const l1Len = Math.hypot(l1x, l1y, l1z);
    l1x /= l1Len; l1y /= l1Len; l1z /= l1Len;

    let h1x = l1x;
    let h1y = l1y;
    let h1z = l1z + 1.0;
    const h1Len = Math.hypot(h1x, h1y, h1z);
    h1x /= h1Len; h1y /= h1Len; h1z /= h1Len;

    // 右下角暖金环境反光方向 L2 与半角向量 H2
    let l2x = 0.52, l2y = 0.56, l2z = 0.64;
    const l2Len = Math.hypot(l2x, l2y, l2z);
    l2x /= l2Len; l2y /= l2Len; l2z /= l2Len;

    let h2x = l2x, h2y = l2y, h2z = l2z + 1.0;
    const h2Len = Math.hypot(h2x, h2y, h2z);
    h2x /= h2Len; h2y /= h2Len; h2z /= h2Len;

    for (let i = 0; i < total; i++) {
      const alpha = A[i];
      const p = i * 4;
      if (alpha <= 0) {
        out[p + 3] = 0;
        continue;
      }

      const nx = N[i * 3];
      const ny = N[i * 3 + 1];
      const nz = N[i * 3 + 2] || 1.0;
      const hVal = H[i];
      const gold = G[i];

      const ndl1 = Math.max(0, nx * l1x + ny * l1y + nz * l1z);
      const ndl2 = Math.max(0, nx * l2x + ny * l2y + nz * l2z);
      const ndh1 = Math.max(0, nx * h1x + ny * h1y + nz * h1z);
      const ndh2 = Math.max(0, nx * h2x + ny * h2y + nz * h2z);
      const fresnel = Math.pow(1.0 - clamp01(nz), 3.0);

      // 1. 宝石红烤漆基底色 + 次表面红宝石透射感（Subsurface Ruby Scattering）
      const sss = clamp01(ndl1 * 0.65 + (1.0 - clamp01(hVal * 0.85)) * 0.35);
      const ao = 0.52 + 0.48 * clamp01(hVal * 1.45);

      let baseR = (76 + 132 * ndl1 + 42 * sss + 22 * ndl2) * ao;
      let baseG = (4 + 16 * ndl1 + 8 * Math.pow(sss, 2) + 5 * ndl2) * ao;
      let baseB = (12 + 26 * ndl1 + 10 * sss + 9 * ndl2) * ao;

      // 2. 浮雕星章古法香槟金粉描峰（与红烤漆自然过渡）
      if (gold > 0.005) {
        const goldDiff = 0.32 + 0.82 * ndl1 + 0.28 * ndl2;
        const goldSpec = Math.pow(ndh1, 34) * 145 + Math.pow(ndh2, 20) * 55;
        const gr = 216 * goldDiff + goldSpec;
        const gg = 172 * goldDiff + goldSpec * 0.92;
        const gb = 92 * goldDiff + goldSpec * 0.68;
        baseR = baseR * (1 - gold) + gr * gold;
        baseG = baseG * (1 - gold) + gg * gold;
        baseB = baseB * (1 - gold) + gb * gold;
      }

      // 3. 汽车/珠宝级双层清漆镜面高光（宽柔光箱釉光 + 锐利清漆镜面反光 + 边缘菲涅尔釉彩）
      const softCoat = Math.pow(ndh1, 20) * 68;
      const sharpClearcoat = Math.pow(ndh1, 128) * 235;
      const bounceSpec = Math.pow(ndh2, 28) * 38;
      const rimGlaze = fresnel * 46;

      const r = Math.min(255, baseR + softCoat * 1.05 + sharpClearcoat + bounceSpec + rimGlaze);
      const g = Math.min(255, baseG + softCoat * 0.62 + sharpClearcoat * 0.96 + bounceSpec * 0.68 + rimGlaze * 0.32);
      const b = Math.min(255, baseB + softCoat * 0.66 + sharpClearcoat * 0.94 + bounceSpec * 0.52 + rimGlaze * 0.42);

      out[p] = r;
      out[p + 1] = g;
      out[p + 2] = b;
      out[p + 3] = Math.round(alpha * 255);
    }

    this.ctx.putImageData(this.imgData, 0, 0);
  }
}
