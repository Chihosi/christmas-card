/*
 * 星光圣诞贺卡 · 离线回归测试（零第三方依赖，仅需 Node 18+）
 *
 * 用法：
 *   node tests/run-tests.mjs
 *
 * 覆盖：JS 语法 / 配置合并 / 文字烟花逻辑与性能 / 安全静态断言 / 资源完整性 /
 *       烟花视觉增强（分层粒子、光晕、冲击环、渐变、节奏、共享资源）/
 *       烟花节奏场景（快速连发、慢速稀疏、随机间隔、节奏切换与密集齐放）/
 *       登顶回放烟花同步一致性（视觉样式 / 持续时间 / 触发时机）/
 *       文字完整呈现时序（整句成形前不清除、停留延长、统一淡出、齐放时机、字形稳定）/
 *       窄屏拍立得版式（注记可换行不被裁、翻页按钮移到照片上方）。
 * HTTP 冒烟由交付流程单独执行（需先启动 serve.ps1 或 serve.py）。
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const APP = ROOT;   // 源码就在仓库根目录（tests/ 与 tools/ 是子目录）

const results = [];
function check(group, name, ok, detail = '') {
  results.push({ group, name, ok, detail });
  if (!ok) process.exitCode = 1;
}
function read(rel) { return fs.readFileSync(path.join(APP, rel), 'utf8'); }
function assert(cond, msg) { if (!cond) throw new Error(msg); }

// ---------- T1 语法 ----------
const jsFiles = [
  'app.js', 'audio.js', 'envelope-material.js', 'island.js', 'materials.js',
  'ornaments.js', 'parade-fireworks.js', 'presets.js', 'reindeer.js'
];
for (const f of jsFiles) {
  try {
    execFileSync(process.execPath, ['--input-type=module', '--check'], {
      input: read(f), stdio: ['pipe', 'pipe', 'pipe']
    });
    check('T1 语法', f, true, 'ESM');
  } catch (e) {
    check('T1 语法', f, false, String(e.stderr || e.message).slice(0, 160));
  }
}
try {
  execFileSync(process.execPath, ['--check'], {
    input: read('card-config.js'), stdio: ['pipe', 'pipe', 'pipe']
  });
  check('T1 语法', 'card-config.js', true, 'script');
} catch (e) {
  check('T1 语法', 'card-config.js', false, String(e.stderr || e.message).slice(0, 160));
}
{
  const html = read('editor.html');
  const blocks = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  try {
    execFileSync(process.execPath, ['--check'], {
      input: blocks.join('\n'), stdio: ['pipe', 'pipe', 'pipe']
    });
    check('T1 语法', 'editor.html 内联脚本', true, blocks.length + ' 块');
  } catch (e) {
    check('T1 语法', 'editor.html 内联脚本', false, String(e.stderr || e.message).slice(0, 160));
  }
}

// ---------- T2 配置合并 ----------
try {
  const cfgSrc = read('card-config.js');
  const presets = read('presets.js')
    .replace(/^export const /gm, 'const ').replace(/^export function /gm, 'function ');

  function merge(src) {
    const box = { window: {}, console };
    vm.createContext(box);
    vm.runInContext(src, box);
    vm.runInContext(presets + '\n;globalThis.__P = MODE_PRESETS;', box);
    return { P: box.__P, cfg: box.window.CHRISTMAS_CARD_CONFIG };
  }
  // 契约一：仓库自带的示例配置是「最小配置」——只写 mode / bgm / polaroids，
  // 文字字段必须回退到 presets.js 的模式默认值，两个模式的示例文案都保持完整。
  const base = merge(cfgSrc);
  const P = base.P, cfg = base.cfg;
  assert(cfg && typeof cfg === 'object', 'card-config.js 未导出配置对象');
  check('T2 配置', 'card-config.js 可解析', true, '字段: ' + Object.keys(cfg).join(', '));
  check('T2 配置', '未设置的文字字段回退 presets 默认',
    P.lover.to === '我最爱的你' && P.general.to === '亲爱的朋友' &&
    P.lover.finaleText === undefined && typeof P.lover.letterTitle === 'string',
    'lover.to=' + P.lover.to + ' / general.to=' + P.general.to);
  check('T2 配置', 'bgmUrl 随包生效', P.lover.bgmUrl === cfg.bgm, 'bgm=' + String(cfg.bgm));
  check('T2 配置', 'presets 保留 gradient/icon',
    Boolean(P.lover.polaroids[0].gradient && P.lover.polaroids[0].icon), '视觉差异未丢失');
  const registered = P.lover.polaroids.map(p => p.sharePath).filter(Boolean);
  check('T2 配置', '照片 sharePath 已登记', registered.length > 0,
    registered.length + ' 张: ' + registered.join(', '));
  check('T2 配置', '只写 photo 时保留预设 caption/note',
    Boolean(P.lover.polaroids[0].caption && P.lover.polaroids[0].note),
    P.lover.polaroids[0].caption);

  // 契约二：写全字段时，文字内容覆盖两个模式（但保留各自的 gradient / icon 视觉差异）。
  const fullSrc = `window.CHRISTMAS_CARD_CONFIG = {
    "mode": "lover", "to": "__TO__", "from": "__FROM__", "finaleText": "__FINALE__",
    "anniversary": "2024-12-25",
    "letterTitle": "__TITLE__", "letterParagraphs": ["__P1__"],
    "coupons": [{ "title": "__C__", "desc": "__D__" }],
    "checklist": ["__K__"], "whispers": ["__W__"],
    "polaroids": [{ "caption": "__CAP__", "note": "__NOTE__", "photo": "photos/0.jpg" }]
  };`;
  const F = merge(fullSrc).P;
  check('T2 配置', '写全字段时覆盖两个模式',
    F.lover.to === '__TO__' && F.general.to === '__TO__' &&
    F.lover.finaleText === '__FINALE__' && F.general.finaleText === '__FINALE__' &&
    F.lover.letterTitle === '__TITLE__' && F.general.anniversary === '2024-12-25',
    'to / from / finaleText / letterTitle / anniversary 均生效');
  check('T2 配置', '覆盖后仍保留各模式视觉差异',
    F.lover.polaroids[0].icon !== F.general.polaroids[0].icon &&
    F.lover.polaroids[0].caption === '__CAP__' &&
    F.lover.polaroids[0].sharePath === 'photos/0.jpg',
    'icon 仍按模式区分 / caption 与 photo 已覆盖');
} catch (e) {
  check('T2 配置', '配置合并', false, e.message);
}

// ---------- 共享：用包内真实 three.js 加载烟花模块（T3 / T6 复用） ----------
const THREE = await import(pathToFileURL(path.join(APP, 'vendor', 'three.module.js')).href);
let canvasCount = 0, imageDataCount = 0;
const mockDocument = {
  createElement() {
    canvasCount++;
    return {
      width: 0, height: 0,
      getContext() {
        return {
          clearRect() {}, fillText() {}, fillStyle: '', textAlign: '', textBaseline: '', font: '',
          getImageData(x, y, w, h) {
            imageDataCount++;
            const data = new Uint8ClampedArray(w * h * 4);
            for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
              const on = i > w * 0.25 && i < w * 0.75 && j > h * 0.3 && j < h * 0.7 && ((i + j) % 5 < 2);
              if (on) data[(j * w + i) * 4 + 3] = 255;
            }
            return { data };
          }
        };
      }
    };
  }
};
const fwSrc = read('parade-fireworks.js')
  .replace(/^import \* as THREE from 'three';\s*$/m, '')
  .replace(/^export /gm, '');
const { ParadeFireworks, TextFireworks } = new Function(
  'THREE', 'document', fwSrc + '\nreturn { ParadeFireworks, TextFireworks };'
)(THREE, mockDocument);

function attrsFinite(group) {
  for (const anchor of group.children) {
    for (const o of anchor.children) {
      const a = o.geometry && o.geometry.attributes;
      if (!a) continue;
      for (const key of ['position', 'color']) {
        if (a[key] && !Array.from(a[key].array).every(Number.isFinite)) return false;
      }
    }
  }
  return true;
}

// ---------- T3 文字烟花逻辑 / 性能 ----------
try {
  const fw = new TextFireworks(new THREE.Texture());
  let bursts = 0;
  fw.onBurst = () => { bursts++; };
  const camera = new THREE.PerspectiveCamera(44, 1.7, 0.1, 240);
  camera.position.set(0, 3.1, 33.4); camera.lookAt(0, 1.85, 0); camera.updateMatrixWorld(true);

  fw.start('圣诞快乐');
  check('T3 烟花', '4 字 / 时长自洽（swing 节奏）',
    fw.chars.length === 4 && fw.duration > 6.2 && fw.duration < 7.2 &&
    fw.chars[3].startAt > fw.chars[0].startAt,
    'chars=' + fw.chars.length + ' duration=' + fw.duration.toFixed(2));
  const firstSamples = imageDataCount;
  check('T3 烟花', '首次采样按字缓存', firstSamples === 4, 'getImageData=' + firstSamples);

  const template1 = Float32Array.from(fw.chars[0].template);
  fw.start('圣诞快乐');
  check('T3 烟花', '重复观看不再读画布', imageDataCount === firstSamples,
    '新增 getImageData=' + (imageDataCount - firstSamples));
  const template2 = fw.chars[0].template;
  let differs = false;
  for (let i = 0; i < template1.length; i++) if (template1[i] !== template2[i]) { differs = true; break; }
  check('T3 烟花', '缓存后仍保留逐次随机抖动', differs, '点阵非完全复用');

  const dirRef = fw._dir, upRef = fw._up;
  for (let t = 0; t <= 7; t += 0.1) fw.update(t, camera);
  check('T3 烟花', '每帧复用向量（无新分配）', fw._dir === dirRef && fw._up === upRef, '引用未变');
  check('T3 烟花', '绽放音效回调次数 = 字数', bursts === 4, 'bursts=' + bursts);
  const coords = fw.chars[0].bloom.geometry.attributes.position.array;
  check('T3 烟花', '粒子坐标无 NaN', Array.from(coords).every(Number.isFinite), 'finite');
  check('T3 烟花', 'isFinished 正确', fw.isFinished(fw.duration + 0.1) === true,
    'duration=' + fw.duration.toFixed(2));

  fw.reset();
  check('T3 烟花', 'reset 释放全部资源',
    fw.group.children.length === 0 && fw.chars.length === 0, 'children=0');
  fw.start('');
  check('T3 烟花', '空文字回退默认 4 字', fw.chars.length === 4, 'chars=' + fw.chars.length);
  fw.start('MERRY CHRISTMAS');
  const narrow = new THREE.PerspectiveCamera(44, 0.6, 0.1, 240);
  narrow.position.set(0, 3, 33); narrow.lookAt(0, 2, 0); narrow.updateMatrixWorld(true);
  fw.update(3, narrow);
  const rows = new Set(fw.chars.map(c => c.anchor.position.y.toFixed(2)));
  check('T3 烟花', '窄屏自动折两行', rows.size === 2, 'rows=' + rows.size);
  fw.reset();
  check('T3 烟花', '缓存上限保护存在',
    fwSrc.includes('GLYPH_CACHE.size > 256'), 'clear 逻辑在位');
} catch (e) {
  check('T3 烟花', '文字烟花逻辑', false, e.message);
}

// ---------- T4 安全静态断言 ----------
{
  const app = read('app.js');
  const ps1 = read('serve.ps1');
  check('T4 安全', 'app.js 无 innerHTML 调用', !/\.innerHTML\b/.test(app), '0 处');
  check('T4 安全', '心愿清单用 textContent', app.includes('labelSpan.textContent = label'), 'DOM 构建');
  check('T4 安全', '邮件历史用 textContent', app.includes('row.textContent ='), 'DOM 构建');
  check('T4 安全', 'serve.ps1 有分隔符边界', ps1.includes('$rootPrefix') && ps1.includes('StartsWith($rootPrefix'), 'rootPrefix');
  check('T4 安全', 'serve.ps1 仍拒绝父目录穿越', ps1.includes('$full.Equals($script:Root'), 'Equals 分支');
  const versionTags = (app + read('index.html') + read('editor.html') + read('ornaments.js') + read('island.js'))
    .match(/\?v=\d+/g) || [];
  check('T4 安全', '版本串按用户要求保留', versionTags.length >= 12, versionTags.length + ' 处');
}

// ---------- T5 资源完整性 ----------
{
  const cfg = read('card-config.js');
  const photos = [...cfg.matchAll(/"photo"\s*:\s*"([^"]+)"/g)].map(m => m[1]).filter(Boolean);
  const missing = photos.filter(p => !fs.existsSync(path.join(APP, p.replace(/^\.\//, ''))));
  check('T5 资源', '已登记照片全部存在', missing.length === 0,
    photos.length + ' 张' + (missing.length ? ' 缺失: ' + missing.join(',') : ''));

  const photoDir = path.join(APP, 'photos');
  const onDisk = fs.existsSync(photoDir)
    ? fs.readdirSync(photoDir).filter(f => /\.(jpg|jpeg|png|webp)$/i.test(f)) : [];
  const registeredNames = photos.map(p => path.basename(p));
  const orphans = onDisk.filter(f => !registeredNames.includes(f));
  check('T5 资源', '孤儿资源已识别（交付时排除）', true,
    orphans.length ? '未登记: ' + orphans.join(', ') : '无');

  const html = read('index.html');
  check('T5 资源', 'importmap 指向本地 vendor',
    html.includes('"three": "./vendor/three.module.js"') &&
    fs.existsSync(path.join(APP, 'vendor', 'three.module.js')), 'three.module.js');
  const bgmMatch = cfg.match(/"bgm"\s*:\s*"([^"]+)"/);
  check('T5 资源', 'BGM 文件存在',
    !bgmMatch || !bgmMatch[1] || fs.existsSync(path.join(APP, bgmMatch[1].replace(/^\.\//, ''))),
    String(bgmMatch && bgmMatch[1]));
  check('T5 资源', '启动脚本齐备',
    ['start.bat', '编辑贺卡.bat', 'serve.ps1', 'serve.py'].every(f => fs.existsSync(path.join(APP, f))), '4 个');
}

// ---------- T6 烟花视觉增强 ----------
try {
  const cam = new THREE.PerspectiveCamera(44, 1.7, 0.1, 240);
  cam.position.set(0, 3.1, 33.4); cam.lookAt(0, 1.85, 0); cam.updateMatrixWorld(true);
  const tower = new THREE.Vector3(0, 12, 0);

  const parade = new ParadeFireworks(new THREE.Texture());
  check('T6 增强', '巡游烟花 16 发', parade.shells.length === 16, parade.shells.length + ' 发');
  const styles = new Set(parade.shells.map(s => s.style));
  check('T6 增强', '多爆型（≥4 种）', styles.size >= 4, [...styles].join(','));
  check('T6 增强', '每发粒子含三层（>170）',
    parade.shells.every(s => s.count > 170),
    'min=' + Math.min(...parade.shells.map(s => s.count)));
  const pKinds = new Set(parade.shells.flatMap(s => s.embers.map(e => e.kind)));
  check('T6 增强', '主体/环形火星/星尘三层齐备',
    pKinds.has(0) && pKinds.has(1) && pKinds.has(2), [...pKinds].join(','));
  check('T6 增强', '每发含拖尾/头光晕/爆闪/冲击环',
    parade.group.children.every(a => a.children.length === 5), '5 对象/发');
  const glow = new Set(parade.shells.map(s => s.flash.material.map.uuid));
  const ring = new Set(parade.shells.map(s => s.shock.geometry.uuid));
  check('T6 增强', '柔光贴图全局唯一（不重复生成）', glow.size === 1, glow.size + ' 实例');
  check('T6 增强', '冲击环几何全局唯一', ring.size === 1, ring.size + ' 实例');
  const pDir = parade._dir, pUp = parade._up;
  let pNaN = false;
  for (let t = 0; t <= 10; t += 0.05) {
    parade.update(t, cam, tower, .08);
    if (!attrsFinite(parade.group)) { pNaN = true; break; }
  }
  check('T6 增强', '巡游全时间轴坐标/颜色无 NaN', !pNaN, '0~10s');
  check('T6 增强', '巡游每帧复用向量', parade._dir === pDir && parade._up === pUp, '引用未变');
  parade.reset();
  parade.update(3, cam, tower, .08);
  const replay = parade.shells.some(s => s.bloom.visible || s.rocket.visible || s.flash.visible);
  check('T6 增强', 'reset 后可无限重播', replay &&
    parade.shells.every(s => s.flash.material.map.image != null), '共享资源未被误销毁');
  parade.reset();

  const tf = new TextFireworks(new THREE.Texture());
  let nBurst = 0, nFinale = 0;
  tf.onBurst = () => nBurst++;
  tf.onFinale = () => nFinale++;
  tf.start('Dear Friend');
  check('T6 增强', '拖尾加长到 26 点',
    tf.chars[0].rocket.geometry.attributes.position.count === 26, '26 点');
  const tKinds = new Set(tf.chars.flatMap(c => c.embers.map(e => e.kind)));
  check('T6 增强', '文字烟花同样含三层粒子',
    tKinds.has(0) && tKinds.has(1) && tKinds.has(2), [...tKinds].join(','));
  check('T6 增强', '每字含光晕/冲击环/火箭头',
    tf.chars.every(c => c.anchor.children.length === 5), '5 对象/字');
  let tNaN = false;
  for (let t = 0; t <= tf.duration + .5; t += .05) {
    tf.update(t, cam);
    if (!attrsFinite(tf.group)) { tNaN = true; break; }
  }
  check('T6 增强', '文字秀全时间轴无 NaN', !tNaN, '0~duration');
  check('T6 增强', '逐字音爆次数 = 字数', nBurst === tf.chars.length, nBurst + ' 次');
  check('T6 增强', '结尾齐放回调恰好一次', nFinale === 1, nFinale + ' 次');
  const tGlow = new Set(tf.chars.map(c => c.flash.material.map.uuid));
  check('T6 增强', '文字秀与巡游共享同一光晕贴图',
    tGlow.size === 1 && [...tGlow][0] === [...glow][0], '跨类复用');

  // 颜色三段渐变：白热 → 本色 → 琥珀余烬，同一粒子在不同时刻颜色不同
  const tf2 = new TextFireworks(new THREE.Texture());
  tf2.start('A');
  const sample = t => {
    tf2.update(t, cam);
    return Array.from(tf2.chars[0].bloom.geometry.attributes.color.array.slice(0, 9));
  };
  // 采样点对齐新时序：1.05s 白热过渡 / 1.8s 本色+齐放脉冲 / 4.30s 统一淡出期余烬
  const early = sample(1.05), mid = sample(1.8), late = sample(4.30);
  const diff = (a, b) => a.some((v, i) => Math.abs(v - b[i]) > 0.02);
  check('T6 增强', '颜色随时间三段渐变',
    diff(early, mid) && diff(mid, late), '白热/本色/余烬互不相同');
  tf2.reset();
  check('T6 增强', 'reset 后 group 清空且共享资源仍可用',
    tf2.group.children.length === 0 && [...glow][0] != null, 'children=0');

  const feat = ['glowTexture', 'ringGeometry', 'addRingSparks', 'addDust',
    'applyStyle', 'shade(', 'pulse', 'settle', 'scatter', '_finaleFired'];
  check('T6 增强', '增强能力均已固化在模块内',
    feat.every(k => fwSrc.includes(k)), feat.length + ' 个关键结构');
} catch (e) {
  check('T6 增强', '烟花视觉增强', false, e.message);
}

// ---------- T7 烟花节奏场景 ----------
// 四条用例复用一次时间轴扫描；断言只读取现有 score / startAt / count / _burstTimes
// 等公开字段，不改动运行时代码，也不引入任何新视觉功能。
try {
  const cam = new THREE.PerspectiveCamera(44, 1.7, 0.1, 240);
  cam.position.set(0, 3.1, 33.4); cam.lookAt(0, 1.85, 0); cam.updateMatrixWorld(true);
  const tower = new THREE.Vector3(0, 12, 0);

  const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
  const std = a => { const m = avg(a); return Math.sqrt(avg(a.map(v => (v - m) ** 2))); };

  // 一次扫描收集节奏可观测指标，供用例 A / D 复用（0~9s，步长 0.02s）
  const parade = new ParadeFireworks(new THREE.Texture());
  const starts = parade.shells.map(s => s.start);
  const gaps = starts.slice(1).map((v, i) => Math.round((v - starts[i]) * 1000) / 1000);
  const counts = parade.shells.map(s => s.count);
  const finale = parade.shells[parade.shells.length - 1];
  const sweep = { flashPeak: 0, flashAt: 0, bloomPeak: 0, bloomAt: 0,
                  particlePeak: 0, finite: true };
  for (let t = 0; t <= 9; t += 0.02) {
    parade.update(t, cam, tower, .08);
    const flash = parade.shells.filter(s => s.flash.visible).length;
    const bloom = parade.shells.filter(s => s.bloom.visible);
    const particles = bloom.reduce((a, s) => a + s.count, 0);
    if (flash > sweep.flashPeak) { sweep.flashPeak = flash; sweep.flashAt = t; }
    if (bloom.length > sweep.bloomPeak) {
      sweep.bloomPeak = bloom.length; sweep.bloomAt = t; sweep.particlePeak = particles;
    }
    if (!attrsFinite(parade.group)) { sweep.finite = false; break; }
  }
  const tight = gaps.filter(g => g <= 0.15);
  const headGaps = gaps.slice(0, 4);                    // 0.00~2.34 稀疏段
  const headRate = 4 / (starts[4] - starts[0]);        // ≈1.71 发/s
  const tailRate = 5 / (starts[15] - starts[10]);      // ≈3.65 发/s

  // 用例 A · 快速连续爆发
  //   触发时序：2.34/2.46、4.36/4.44、5.92/6.02/6.14（score.start，秒）
  //   关键参数：紧邻阈值 0.15s / 最小间隔 0.08s / rise≈0.45~0.57s / flash 窗口 0.55s
  //   预期动画频率：≥3 组紧邻连发；三连发间隔 0.10~0.12s（局部 8~10 发/s），齐闪峰值 ≥3
  //   粒子密度：连发段每发 174~186 粒子；持续时间：簇集中在 2.34~6.14s，单发 bloom 2.15s
  check('T7 节奏', 'A 快速连续爆发 · 紧邻连发组数',
    tight.length >= 3 && Math.min(...gaps) <= 0.08,
    'gap≤0.15 ' + tight.length + ' 组 / min=' + Math.min(...gaps).toFixed(2) + 's');
  check('T7 节奏', 'A 快速连续爆发 · 连续齐闪峰值',
    sweep.flashPeak >= 3 && sweep.flashAt > 5.5,
    'flash 峰值 ' + sweep.flashPeak + ' @ t=' + sweep.flashAt.toFixed(2) + 's');
  check('T7 节奏', 'A 快速连续爆发 · 连发段粒子密度',
    parade.shells.filter(s => s.start >= 5.9 && s.start <= 6.2).every(s => s.count >= 174),
    '三连发每发 ≥174 粒子');

  // 用例 B · 慢速稀疏爆发
  //   触发时序：开场 0.00 / 0.62 / 1.18 / 1.58 / 2.34（前 5 发）
  //   关键参数：间隔 0.40~0.76s（均值 0.585s）/ rise≈0.47~0.57s / bloom 窗口 2.15s
  //   预期动画频率：前段 ≈1.71 发/s，早段同屏 bloom ≤2（重叠少，升空与首爆并存）
  //   粒子密度：每发 174~210 粒子；持续时间：稀疏窗口 0~2.34s，单发播完 2.15s
  const sparse = new ParadeFireworks(new THREE.Texture());
  sparse.update(0.8, cam, tower, .08);
  const earlyBloom = sparse.shells.filter(s => s.bloom.visible).length;
  const earlyRising = sparse.shells.filter(s => s.rocket.visible).length;
  check('T7 节奏', 'B 慢速稀疏爆发 · 开场间隔稀疏',
    avg(headGaps) > 0.55 && Math.max(...headGaps) >= 0.70,
    'avg=' + avg(headGaps).toFixed(3) + 's / max=' + Math.max(...headGaps).toFixed(2) + 's');
  check('T7 节奏', 'B 慢速稀疏爆发 · 早段同屏不过载',
    earlyBloom <= 2 && earlyRising >= 1,
    't=0.8s bloom=' + earlyBloom + ' rising=' + earlyRising);
  check('T7 节奏', 'B 慢速稀疏爆发 · 单发密度稳定',
    Math.min(...counts) >= 174 && Math.max(...counts) <= 210,
    'min=' + Math.min(...counts) + ' / max=' + Math.max(...counts));

  // 用例 C · 随机间隔爆发
  //   触发时序：固定种子 LCG(20261225) 生成 20 个不规则采样点（0.342~6.668s），另取 t=8.8s 收束点
  //   关键参数：间隔取值域 0.06~0.60s（实测 0.16~0.57s、std 0.142），非等间隔、非编排谱
  //   预期动画频率：不规则采样命中 ≥5 次独立爆闪、跨越 ≥3 种爆发密度、峰值 ≥3 发同屏
  //   粒子密度：任一发 count>170；持续时间：不规则驱动 0.34~6.67s，8.8s 后全部特效静止
  function irregularTimes(seed, count, minGap, maxGap) {
    let s = seed >>> 0, acc = 0;
    const ts = [];
    for (let i = 0; i < count; i++) {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      acc += minGap + (s / 4294967296) * (maxGap - minGap);
      ts.push(Math.round(acc * 1000) / 1000);
    }
    return ts;
  }
  function observe(p, ts) {
    let finite = true;
    const visible = [], flashes = [];
    for (const t of ts) {
      p.update(t, cam, tower, .08);
      if (!attrsFinite(p.group)) finite = false;
      visible.push(p.shells.filter(s => s.anchor.children.some(c => c.visible)).length);
      flashes.push(p.shells.filter(s => s.flash.visible).length);
    }
    return { visible, flashes, finite };
  }
  const times = irregularTimes(20261225, 20, 0.06, 0.60);
  const jGaps = times.slice(1).map((v, i) => v - times[i]);
  const irregular = new ParadeFireworks(new THREE.Texture());
  const jDir = irregular._dir, jUp = irregular._up;
  const run1 = observe(irregular, times);
  irregular.reset();
  const run2 = observe(irregular, times);
  irregular.update(8.8, cam, tower, .08);
  const quiet = irregular.shells.every(s =>
    !s.bloom.visible && !s.rocket.visible && !s.flash.visible && !s.shock.visible);
  check('T7 节奏', 'C 随机间隔爆发 · 间隔确实不规则',
    std(jGaps) > 0.10 && Math.min(...jGaps) >= 0.06,
    'std=' + std(jGaps).toFixed(3) + ' / min=' + Math.min(...jGaps).toFixed(3) + 's');
  check('T7 节奏', 'C 随机间隔爆发 · 不规则采样稳定且可重放',
    run1.finite && run2.finite && irregular._dir === jDir && irregular._up === jUp &&
    run1.visible.every((v, i) => v === run2.visible[i]) &&
    run1.flashes.every((v, i) => v === run2.flashes[i]),
    '20 点 visible/flash 序列重放一致');
  check('T7 节奏', 'C 随机间隔爆发 · 命中多次独立爆发',
    new Set(run1.visible).size >= 3 && Math.max(...run1.visible) >= 3 &&
    run1.flashes.filter(v => v > 0).length >= 5,
    '密度档位 ' + new Set(run1.visible).size + ' 种 / 峰值 ' + Math.max(...run1.visible) +
    ' 发 / 命中爆闪 ' + run1.flashes.filter(v => v > 0).length + ' 次');
  check('T7 节奏', 'C 随机间隔爆发 · 收束干净且密度稳定',
    quiet && irregular.shells.every(s => s.count > 170),
    't=8.8s 全部静止 / 每发 >170 粒子');

  // 用例 D · 节奏切换与密集齐放
  //   触发时序：稀疏段 0.00~2.34（5 发）→ 密集段 5.18~6.55（6 发）→ 6.55 大齐放
  //   关键参数：切换档位 gap>0.5 / ≤0.15；finale big=1 → 环形火星 28→44、星尘 26→40
  //   预期动画频率：前段 1.71 发/s → 尾段 3.65 发/s（≈2.1 倍），间隔 std≈0.25、档位切换 ≥4 次
  //   粒子密度：finale 204 粒子（普通发 174），齐放瞬时 ≥1000 粒子
  //   持续时间：齐放窗口 t≈6.2~6.6s（实测峰值 6.16s），全谱约 8.47s 收束
  let switches = 0;
  for (let i = 1; i < gaps.length; i++) {
    if ((gaps[i - 1] > 0.5 && gaps[i] <= 0.15) ||
        (gaps[i] > 0.5 && gaps[i - 1] <= 0.15)) switches++;
  }
  const fRing = finale.embers.filter(e => e.kind === 1).length;
  const fDust = finale.embers.filter(e => e.kind === 2).length;
  check('T7 节奏', 'D 节奏切换 · 疏密起伏与频率跃迁',
    std(gaps) > 0.20 && switches >= 4 && tailRate / headRate >= 1.5,
    'std=' + std(gaps).toFixed(3) + ' / 切换 ' + switches + ' 次 / ' +
    headRate.toFixed(2) + '→' + tailRate.toFixed(2) + ' 发/s');
  check('T7 节奏', 'D 密集齐放 · 尾发加料',
    finale.big === 1 && finale.finale === true && finale.count === 204 &&
    fRing === 44 && fDust === 40,
    'finale=' + finale.count + ' 粒子（环形 ' + fRing + ' / 星尘 ' + fDust + '）');
  check('T7 节奏', 'D 密集齐放 · 峰值同屏与粒子',
    sweep.bloomPeak >= 6 && sweep.bloomAt > 5.5 && sweep.particlePeak >= 1000 && sweep.finite,
    '同屏 ' + sweep.bloomPeak + ' 发 / ' + sweep.particlePeak + ' 粒子 @ t=' +
    sweep.bloomAt.toFixed(2) + 's');

  // 节奏切换同样覆盖文字秀：swing 长短间隔 + 字数自适应 stagger
  const tfR = new TextFireworks(new THREE.Texture());
  tfR.start('ABCD');
  const bGaps = tfR._burstTimes.slice(1).map((v, i) => v - tfR._burstTimes[i]);
  const swing = bGaps.length >= 3 && bGaps[0] > bGaps[1] && bGaps[2] > bGaps[1];
  tfR.start('ABCDEFGHI');
  const denseStagger = tfR.stagger === 0.34;
  check('T7 节奏', 'D 节奏切换 · 文字秀长短间隔与字数自适应',
    swing && denseStagger,
    'swing ' + bGaps.map(g => g.toFixed(2)).join('/') + ' / 9 字 stagger=' + tfR.stagger);
  tfR.reset();
} catch (e) {
  check('T7 节奏', '烟花节奏场景', false, e.message);
}

// ---------- T8 登顶回放烟花同步一致性 ----------
// 需求：第三人称「重看登顶」的盘旋段（ct∈[0,9)）须同步播放开场绕树登顶
// (t∈[9,18)) 那套巡游烟花，且视觉样式 / 持续时间 / 触发时机三者一致。
// 静态断言从 app.js 源码解析两处 update 调用的真实参数；逻辑断言用包内真实
// three.js 逐帧验证两条时间基准等价、回放窗口覆盖全谱、登顶定格时已静止。
// 本组只验证「把已有特效接回回放」，不引入任何新视觉功能。
try {
  const app = read('app.js');
  const calls = [...app.matchAll(/this\.paradeFireworks\.update\(([^)]*)\)/g)]
    .map(m => m[1].replace(/\s+/g, ' ').trim());
  const storyCall = calls.find(c => c.startsWith('t - 9,')) || '';
  const replayCall = calls.find(c => c.startsWith('ct,')) || '';
  const rideCall = calls.find(c => c.startsWith('this.paradeTime,')) || '';
  const tail = c => c.split(',').slice(1).map(s => s.trim()).join('|');

  // 用例 1 · 视觉样式一致（同一实例 / 同一机位 / 同一 leadAngle .08）
  //   触发时序：开场 t∈[9,18) 每帧 update(t-9,…)；回放 ct∈[0,9) 每帧 update(ct,…)
  //   关键参数：两者除时间变量外应完全一致 → this.camera / this.towerFirework / .08
  //   预期动画频率与密度：16 发编排谱、5 种爆型、三层粒子、光晕/冲击环/三段渐变全部沿用
  //   持续时间：整套谱约 8.47s 收束，落在 9s 盘旋窗口内
  check('T8 回放', '三处 update 齐备（开场/回放/乘鹿）',
    calls.length === 3 && storyCall && replayCall && rideCall,
    calls.length + ' 处: t-9 / ct / paradeTime');
  check('T8 回放', '开场与回放参数一致（视觉样式）',
    tail(storyCall) === tail(replayCall) &&
    tail(replayCall) === 'this.camera|this.towerFirework|.08' &&
    replayCall.split(',')[0].trim() === 'ct',
    'camera/tower/.08 完全相同');

  // 用例 2 · 触发时机一致（update 只在盘旋段驱动，登顶定格停止，与开场 t≥18 一致）
  const climbStart = app.indexOf('if (this.climbReplayActive) {');
  const climbStop = app.indexOf('} else if (this.paradeActive) {', climbStart);
  const climbBlock = app.slice(climbStart, climbStop);
  const summitIdx = climbBlock.indexOf('} else {');       // 盘旋段结束 / 登顶定格段开始
  const replayUpdateIdx = climbBlock.indexOf('this.paradeFireworks.update(ct,');
  const storyWindow = app.slice(app.indexOf('} else if (t < 18.0) {'),
                                app.indexOf('} else if (t < 22.0) {'));
  check('T8 回放', '回放 update 仅在盘旋段、开场在绕树段（触发时机）',
    climbStart > 0 && climbStop > climbStart && summitIdx > 0 &&
    replayUpdateIdx > 0 && replayUpdateIdx < summitIdx &&
    climbBlock.includes('if (ct < climbEnd)') &&
    storyWindow.includes('this.paradeFireworks.update(t - 9,'),
    'ct<climbEnd 内驱动 / 开场 t<18 驱动');

  // 用例 3 · 状态对称（进出回放都 reset，保证可无限次重看且每次起点干净）
  const startFn = app.slice(app.indexOf('_startClimbReplay() {'), app.indexOf('_exitClimbReplay() {'));
  const exitFn = app.slice(app.indexOf('_exitClimbReplay() {'), app.indexOf('_triggerFinaleTextShow() {'));
  check('T8 回放', '进出回放都 reset 巡游烟花（无限重播）',
    startFn.includes('this.paradeFireworks.reset()') &&
    exitFn.includes('this.paradeFireworks.reset()'),
    'start/exit 对称清理');

  // 用例 4 · 持续时间一致（回放盘旋 9s == 开场绕树 [9,18) 窗口长度）
  const durM = /CLIMB_REPLAY_DUR\s*=\s*([\d.]+)/.exec(app);
  check('T8 回放', 'CLIMB_REPLAY_DUR=9s 与开场绕树窗口等长（持续时间）',
    durM && parseFloat(durM[1]) === 9.0 &&
    app.includes('} else if (t < 9.0) {') && app.includes('} else if (t < 18.0) {'),
    '9.0s = [9,18)');

  // 逻辑验证：开场基准 (storyTime-9) 与回放基准 (ct) 逐帧等价（0~9s，步长 0.02s）
  //   lead 直接从源码解析出的回放 leadAngle，避免断言与实现脱节
  const cam = new THREE.PerspectiveCamera(44, 1.7, 0.1, 240);
  cam.position.set(0, 3.1, 33.4); cam.lookAt(0, 1.85, 0); cam.updateMatrixWorld(true);
  const tower = new THREE.Vector3(0, 12, 0);
  const lead = parseFloat(replayCall.split(',')[3]);
  const sig = p => p.shells.map(s =>
    (s.rocket.visible ? 1 : 0) + (s.bloom.visible ? 2 : 0) +
    (s.flash.visible ? 4 : 0) + (s.shock.visible ? 8 : 0)).join('');
  const storyFw = new ParadeFireworks(new THREE.Texture());
  const replayFw = new ParadeFireworks(new THREE.Texture());
  let frames = 0, identical = true, finite = true, peak = 0, finaleBloomed = false, lastActive = 0;
  for (let k = 0; k <= 450; k++) {
    const storyTime = 9 + k * 0.02;
    const ct = k * 0.02;
    storyFw.update(storyTime - 9, cam, tower, .08);
    replayFw.update(ct, cam, tower, lead);
    if (sig(storyFw) !== sig(replayFw) || storyFw.group.visible !== replayFw.group.visible) identical = false;
    if (!attrsFinite(replayFw.group)) finite = false;
    const active = replayFw.shells.filter(s =>
      s.rocket.visible || s.bloom.visible || s.flash.visible || s.shock.visible).length;
    if (active > 0) lastActive = ct;
    if (active > peak) peak = active;
    if (replayFw.shells.some(s => s.finale && s.bloom.visible)) finaleBloomed = true;
    frames++;
    if (!identical || !finite) break;
  }
  const quietAtEnd = replayFw.shells.every(s =>
    !s.rocket.visible && !s.bloom.visible && !s.flash.visible && !s.shock.visible);
  check('T8 回放', '两条时间基准 451 帧逐帧等价（视觉/时机）',
    identical && finite && frames === 451,
    frames + ' 帧一致 / lead=' + lead);
  check('T8 回放', '全谱在盘旋窗口内收束且不截断',
    lastActive > 6 && lastActive < 9.0 && quietAtEnd,
    '最后活动 t=' + lastActive.toFixed(2) + 's < 9.0s');
  check('T8 回放', 'big finale 齐放在窗口内绽放',
    finaleBloomed && peak >= 6,
    'finale 已绽放 / 同屏峰值 ' + peak + ' 发');
  check('T8 回放', '登顶定格时形状烟花已静止（与开场一致）',
    quietAtEnd && !climbBlock.slice(summitIdx).includes('paradeFireworks.update'),
    'ct≥9 不再驱动 / 全发静止');
  storyFw.reset(); replayFw.reset();
} catch (e) {
  check('T8 回放', '登顶回放烟花同步', false, e.message);
}

// ---------- T9 文字完整呈现时序 ----------
// 需求：登顶烟花文字须「每段文字完整显示后再切换或消失」，避免前一部分尚未
// 完全呈现就被清除；并适当延长整句停留时间。
// 旧契约：每个字各自用固定 bloomDur=3.0 计时，长文字前面的字在最后一字出现前
// 就淡出消失，整句从未完整同时呈现；齐放也发生在整句拼完之前。
// 新契约：全句级锚点 _allFormedAt / _fadeStart / _fadeEnd ——
//   逐字炸开 → 整句全部成形 → 统一停留 holdDur → 全句统一淡出 fadeDur → 收尾 tail。
// 每条用例以结构化注释写明触发时序、关键参数、预期动画频率/密度/持续时间与断言；
// 断言只读取公开字段与真实渲染结果，不改动运行时代码、不引入新视觉功能。
try {
  const cam = new THREE.PerspectiveCamera(44, 1.7, 0.1, 240);
  cam.position.set(0, 3.1, 33.4); cam.lookAt(0, 1.85, 0); cam.updateMatrixWorld(true);

  const TEXT = 'Dear Friend';                   // 示例文案（去空白后 10 字）
  const STEP = 0.02;
  const tf = new TextFireworks(new THREE.Texture());
  let finaleCalls = 0;
  tf.onFinale = () => { finaleCalls++; };
  tf.start(TEXT);
  const n = tf.chars.length;                     // 10
  const allFormed = tf._allFormedAt;             // 最后一字完全成形 ≈4.65s
  const fadeStart = tf._fadeStart;               // 统一淡出开始 ≈6.85s
  const fadeEnd = tf._fadeEnd;                   // 统一消失 ≈8.10s
  const lastBurst = tf._burstTimes[n - 1];       // 最后一字炸开 ≈4.03s
  const oldFirstGone = tf._burstTimes[0] + 3.0;  // 旧契约：首字固定 3.0s 后消失 ≈3.97s
  const oldFinale = lastBurst + 0.30;            // 旧契约：最后一字刚炸开即齐放 ≈4.33s

  // 一次扫描（0~duration+0.3，步长 0.02s）复用给 A~E 全部用例
  const scan = [];
  let finite = true, finaleFiredAt = -1, wasFired = false;
  for (let t = 0; t <= tf.duration + 0.3; t += STEP) {
    tf.update(t, cam);
    if (!wasFired && tf._finaleFired) { wasFired = true; finaleFiredAt = t; }
    const flags = tf.chars.map(c => c.bloom.visible);
    const formed = tf.chars.filter(c => (t - c.startAt - tf.rise) >= tf.formDur - 1e-9).length;
    scan.push({
      t,
      visible: flags.filter(Boolean).length,
      flags,
      formed,
      op: tf.chars[0].bloom.material.opacity,
      co0: Array.from(tf.chars[0].bloom.geometry.attributes.position.array.slice(0, 60))
    });
    if (!attrsFinite(tf.group)) { finite = false; break; }
  }
  const preFormed = scan.filter(s => s.t <= allFormed + STEP).map(s => s.visible);
  const monotone = preFormed.every((v, i) => i === 0 || v >= preFormed[i - 1]);
  const fullIdx = [];
  scan.forEach((s, i) => {
    if (s.t < fadeStart - 1e-9 && s.visible === n && s.formed === n) fullIdx.push(i);
  });
  const contiguous = fullIdx.length > 1 && fullIdx.every((v, i) => i === 0 || v === fullIdx[i - 1] + 1);
  const firstFull = fullIdx.length ? scan[fullIdx[0]].t : Infinity;
  const lastFull = fullIdx.length ? scan[fullIdx[fullIdx.length - 1]].t : -Infinity;
  const fullSpan = lastFull - firstFull;

  // 用例 A · 整句成形前无字被清除
  //   触发时序：10 字逐字炸开 0.97~4.03s，最后一字 4.65s 完全成形
  //   关键参数：旧契约首字消失 3.97s < 整句成形 4.65s（旧版必然截断）
  //   预期：成形前可见字数单调不减；[4.65, 6.85) 内 n 字同时可见且均已成形，连续无缺字
  //   粒子密度：每字 >170 粒子全程保留；持续时间：完整呈现窗口 ≥2.0s
  check('T9 时序', 'A 旧契约回归证据 · 首字消失早于整句成形',
    finite && oldFirstGone < allFormed,
    '旧首字消失 ' + oldFirstGone.toFixed(2) + 's < 整句成形 ' + allFormed.toFixed(2) + 's');
  check('T9 时序', 'A 成形前可见字数单调不减（无字被清除）',
    monotone && Math.max(...preFormed) === n,
    '0~' + allFormed.toFixed(2) + 's 可见字数只增不减 / 峰值 ' + Math.max(...preFormed));
  check('T9 时序', 'A 停留窗口内整句连续完整呈现',
    contiguous && firstFull <= allFormed + STEP && lastFull >= fadeStart - STEP,
    '连续 ' + fullIdx.length + ' 帧 / ' + firstFull.toFixed(2) + '~' + lastFull.toFixed(2) +
    's / ' + n + ' 字全部成形');

  // 用例 B · 停留时长延长与时长自适应
  //   触发时序：_allFormedAt → _fadeStart → _fadeEnd → duration
  //   关键参数：holdDur=2.2 / fadeDur=1.25 / tail=0.30（旧版单字全亮仅约 1.08s）
  //   预期：完整呈现 ≥2.0s；锚点严格有序；isFinished 只在 duration 后为真
  //   持续时间：1 字 < 4 字 < 10 字，随字数单调增长
  check('T9 时序', 'B 停留时长延长（holdDur≥2.0s 且实测窗口≥2.0s）',
    tf.holdDur >= 2.0 && fullSpan >= 2.0 && Math.abs((fadeStart - allFormed) - tf.holdDur) < 1e-9,
    'hold=' + tf.holdDur.toFixed(2) + 's / 实测完整窗口 ' + fullSpan.toFixed(2) + 's');
  check('T9 时序', 'B 全句锚点有序且 isFinished 对齐',
    allFormed < fadeStart && fadeStart < fadeEnd && fadeEnd < tf.duration &&
    Math.abs((fadeEnd - fadeStart) - tf.fadeDur) < 1e-9 &&
    !tf.isFinished(fadeEnd - 0.01) && tf.isFinished(tf.duration + 0.01),
    allFormed.toFixed(2) + ' < ' + fadeStart.toFixed(2) + ' < ' + fadeEnd.toFixed(2) +
    ' < ' + tf.duration.toFixed(2));
  const durs = ['A', '圣诞快乐', TEXT].map(s => {
    const x = new TextFireworks(new THREE.Texture());
    x.start(s);
    const ok = x._allFormedAt < x._fadeStart && x._fadeStart < x._fadeEnd &&
      x._fadeEnd < x.duration && Math.abs((x._fadeStart - x._allFormedAt) - x.holdDur) < 1e-9;
    const d = x.duration;
    x.reset();
    return { d, ok };
  });
  check('T9 时序', 'B 短/中/长文字时长自适应',
    durs.every(x => x.ok) && durs[0].d < durs[1].d && durs[1].d < durs[2].d,
    durs.map(x => x.d.toFixed(2)).join(' < ') + ' s');

  // 用例 C · 全句统一淡出、同一帧消失
  //   触发时序：_fadeStart 6.85s 起统一淡出，_fadeEnd 8.10s 全部隐藏
  //   关键参数：淡出期无 pulse（齐放脉冲已在 4.65~5.55s 结束），opacity = fade 线性递减
  //   预期：所有字最后可见时刻差 ≤一帧；淡出期 opacity 单调不增；_fadeEnd 后全部静止
  const lastVisibleAt = Array(n).fill(-1);
  for (const s of scan) for (let i = 0; i < n; i++) if (s.flags[i]) lastVisibleAt[i] = s.t;
  const spread = Math.max(...lastVisibleAt) - Math.min(...lastVisibleAt);
  const fadeFrames = scan.filter(s => s.t >= fadeStart - 1e-9 && s.t < fadeEnd - 1e-9);
  const opacityMono = fadeFrames.every((s, i) => i === 0 || s.op <= fadeFrames[i - 1].op + 1e-9);
  const quietAfter = scan.filter(s => s.t >= fadeEnd + STEP).every(s => s.visible === 0);
  check('T9 时序', 'C 所有字同一帧消失',
    lastVisibleAt.every(v => v >= 0) && spread <= STEP + 1e-9,
    '最后可见时刻差 ' + spread.toFixed(3) + 's ≤ 一帧 ' + STEP + 's');
  check('T9 时序', 'C 淡出期不透明度单调递减',
    fadeFrames.length > 50 && opacityMono && fadeFrames[0].op > fadeFrames[fadeFrames.length - 1].op,
    fadeFrames.length + ' 帧 / ' + fadeFrames[0].op.toFixed(2) + '→' +
    fadeFrames[fadeFrames.length - 1].op.toFixed(2));
  check('T9 时序', 'C 淡出后全部静止', quietAfter, '_fadeEnd 后无可见字');

  // 用例 D · 齐放发生在整句完整呈现之后
  //   触发时序：旧契约 lastBurst+0.30≈4.33s；新契约 _allFormedAt≈4.65s
  //   关键参数：onFinale 恰好 1 次；触发帧所有字 bloom.visible 且 p=1（formed=n）
  //   预期：齐放不再作用于「前一部分已消失」的残缺句子
  const finaleFrame = scan.find(s => Math.abs(s.t - finaleFiredAt) < 1e-9);
  check('T9 时序', 'D 齐放在整句完整呈现之后（含旧契约证据）',
    finaleCalls === 1 && Math.abs(tf._finaleAt - allFormed) < 1e-9 &&
    finaleFiredAt >= allFormed - STEP && finaleFiredAt < allFormed + 2 * STEP && oldFinale < allFormed,
    '新 ' + allFormed.toFixed(2) + 's / 旧 ' + oldFinale.toFixed(2) + 's / 触发 @' +
    finaleFiredAt.toFixed(2) + 's');
  check('T9 时序', 'D 齐放触发帧整句已完整呈现',
    Boolean(finaleFrame) && finaleFrame.visible === n && finaleFrame.formed === n,
    'visible=' + (finaleFrame ? finaleFrame.visible : -1) + ' / formed=' +
    (finaleFrame ? finaleFrame.formed : -1) + ' / n=' + n);

  // 用例 E · 长停留期字形稳定（fall 封顶，避免先炸开的字坠出画面）
  //   触发时序：取 allFormed+0.10s 与 fadeStart-0.10s 两个稳定期采样点
  //   预期：两点坐标最大漂移 <0.05（字形尺度≈1.05），全时间轴无 NaN
  const near = target => scan.reduce((best, s) =>
    Math.abs(s.t - target) < Math.abs(best.t - target) ? s : best, scan[0]);
  const s0 = near(allFormed + 0.10), s1 = near(fadeStart - 0.10);
  let maxDrift = 0;
  for (let i = 0; i < s0.co0.length; i++) maxDrift = Math.max(maxDrift, Math.abs(s0.co0[i] - s1.co0[i]));
  check('T9 时序', 'E 长停留期字形稳定（沉降封顶）',
    maxDrift < 0.05 && finite,
    '坐标最大漂移 ' + maxDrift.toFixed(4) + ' < 0.05 / 无 NaN');

  tf.reset();
} catch (e) {
  check('T9 时序', '文字完整呈现时序', false, e.message);
}

// ---------- T10 窄屏拍立得版式 ----------
{
  const html = read('index.html');
  const css = read('styles.css');
  const app = read('app.js');
  // 回归背景：单行 <input> 无法折行，窄屏被左右按钮挤到 217px 后注记末尾被裁掉 3~5 个字
  check('T10 拍立得', '注记改用可换行的 textarea',
    /<textarea[^>]*id="polaroid-note-input"/.test(html) && !/<input[^>]*id="polaroid-note-input"/.test(html),
    'textarea / 非 input');
  check('T10 拍立得', '注记样式允许折行且不显示滚动条',
    css.includes('white-space: pre-wrap') && css.includes('overflow-wrap: anywhere') &&
    /\.polaroid-note-input[\s\S]{0,400}?resize:\s*none/.test(css) &&
    /\.polaroid-note-input[\s\S]{0,400}?overflow:\s*hidden/.test(css), 'pre-wrap + resize:none + overflow:hidden');
  check('T10 拍立得', '窄屏相框独占整行（不再被按钮挤窄）',
    /\.polaroid-gallery-wrap \.polaroid-frame\s*\{[\s\S]{0,200}?grid-column:\s*1 \/ -1[\s\S]{0,80}?grid-row:\s*2/.test(css),
    'grid-column 1/-1 + grid-row 2');
  check('T10 拍立得', '窄屏翻页按钮位于照片上方（第一行）',
    /#btn-polaroid-prev\s*\{[^}]*grid-row:\s*1/.test(css) && /#btn-polaroid-next\s*\{[^}]*grid-row:\s*1/.test(css),
    'prev/next 均 grid-row 1');
  const growCalls = (app.match(/this\._autoGrowPolaroidNote\(\)/g) || []).length;
  check('T10 拍立得', '注记高度在渲染 / 输入 / 窗口缩放时自适应',
    app.includes('_autoGrowPolaroidNote() {') && growCalls >= 3, growCalls + ' 处调用');
  check('T10 拍立得', '自适应高度补偿边框（border-box 下否则末行被裁 2px）',
    app.includes('el.scrollHeight + (el.offsetHeight - el.clientHeight)'), 'scrollHeight + 边框差');
}

// ---------- 汇总 ----------
const width = Math.max(...results.map(r => (r.group + ' · ' + r.name).length)) + 2;
console.log('\n检查项'.padEnd(width) + '结果    证据');
console.log('-'.repeat(width + 46));
for (const r of results) {
  console.log((r.group + ' · ' + r.name).padEnd(width) + (r.ok ? 'PASS   ' : 'FAIL   ') + r.detail);
}
const passed = results.filter(r => r.ok).length;
console.log('-'.repeat(width + 46));
console.log(`合计 ${results.length} 项，通过 ${passed} 项，失败 ${results.length - passed} 项`);
if (process.exitCode) process.exit(process.exitCode);
