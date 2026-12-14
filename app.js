import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ChristmasAudio } from './audio.js?v=22';
import { ParadeFireworks, TextFireworks } from './parade-fireworks.js?v=2';
import { ThreeReindeer } from './reindeer.js?v=16';
import { buildChristmasOrnament, setOrnamentLitState } from './ornaments.js?v=16';
import { ChristmasIsland } from './island.js?v=16';
import { MODE_PRESETS, sample3DSnowflakePoint } from './presets.js?v=16';
import {
  setTextureAnisotropy,
  createLuxuryIBL,
  create24KGoldMaterial,
  createDamaskSilkBoxMaterial
} from './materials.js?v=16';
import {
  renderLuxuryEnvelopeCanvases,
  WaxLacquerSealRenderer
} from './envelope-material.js?v=18';

const COLOR_THEMES = {
  champagne: { name: '午夜香槟金', tint: new THREE.Color(1.0, 1.0, 1.0), fog: 0x050c22, spark: '#ffe29c' },
  rose: { name: '玫瑰粉金梦境', tint: new THREE.Color(1.12, 0.82, 0.92), fog: 0x15081d, spark: '#ffadc9' },
  aurora: { name: '冰雪极光蓝', tint: new THREE.Color(0.76, 1.02, 1.24), fog: 0x041226, spark: '#9be7ff' },
  classic: { name: '经典圣诞暖金', tint: new THREE.Color(1.14, 0.94, 0.72), fog: 0x07131c, spark: '#ffd27a' }
};

const SPARKLER_INKS = {
  gold: { name: '香槟金焰', core: [1.62, 1.44, 0.98], halo: 0xffb84d, spark: '#ffe596' },
  rose: { name: '星野玫粉', core: [1.72, 1.18, 1.46], halo: 0xff52a8, spark: '#ff9ec7' },
  cyan: { name: '极光冰青', core: [1.18, 1.62, 1.76], halo: 0x38e2ff, spark: '#9bf2ff' },
  mint: { name: '翡翠星芒', core: [1.20, 1.68, 1.40], halo: 0x45ffac, spark: '#a6ffd6' }
};

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

// 整包分发：读取包内 card-config.js。配置文件内容一变，签名随之改变，
// 首次打开（或编辑台保存后）会忽略旧的浏览器本地状态，确保随包内容生效。
const OFFLINE_CONFIG = (typeof window !== 'undefined' && window.CHRISTMAS_CARD_CONFIG
  && typeof window.CHRISTMAS_CARD_CONFIG === 'object') ? window.CHRISTMAS_CARD_CONFIG : null;

function offlineConfigSignature(cfg) {
  const text = JSON.stringify(cfg);
  let hash = 5381;
  for (let i = 0; i < text.length; i++) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return String(hash >>> 0);
}
const OFFLINE_CONFIG_SIG = OFFLINE_CONFIG ? offlineConfigSignature(OFFLINE_CONFIG) : '';

// IndexedDB 轻量持久化：用于本地保存用户上传的自定义背景音乐文件（刷新不丢失）
function newCardId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
}

function isPreviewAddress(url) {
  const host = url.hostname.toLowerCase();
  return !['http:', 'https:'].includes(url.protocol) || !/[.:]/.test(host)
    || /^(.*\.localhost|.*\.local|127\..*|10\..*|0\..*|169\.254\..*|192\.168\..*|172\.(1[6-9]|2\d|3[01])\..*)$/.test(host)
    || /^\[(::1|::|f[cd].*|fe[89ab].*)\]$/.test(host);
}

function openBgmDB() {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) { reject(new Error('no idb')); return; }
    const req = indexedDB.open('xmas_wish_media_v1', 2);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('bgm')) {
        req.result.createObjectStore('bgm');
      }
      if (!req.result.objectStoreNames.contains('photos')) {
        req.result.createObjectStore('photos');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveCustomBgmToDB(key, blob, name) {
  try {
    const db = await openBgmDB();
    await new Promise((resolve, reject) => {
      const tx = db.transaction('bgm', 'readwrite');
      tx.objectStore('bgm').put({ blob, name }, key);
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
    });
  } catch { /* ignore */ }
}

async function loadCustomBgmFromDB(key) {
  try {
    const db = await openBgmDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('bgm', 'readonly');
      const req = tx.objectStore('bgm').get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function clearCustomBgmFromDB(key) {
  try {
    const db = await openBgmDB();
    await new Promise((resolve) => {
      const tx = db.transaction('bgm', 'readwrite');
      tx.objectStore('bgm').delete(key);
      tx.oncomplete = resolve;
      tx.onerror = resolve;
    });
  } catch { /* ignore */ }
}

function photoKey(cardId, index) {
  return `${cardId}:${index}`;
}

async function saveCardPhoto(cardId, index, blob) {
  const db = await openBgmDB();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('photos', 'readwrite');
    tx.objectStore('photos').put(blob, photoKey(cardId, index));
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

async function loadCardPhoto(cardId, index) {
  try {
    const db = await openBgmDB();
    return await new Promise((resolve) => {
      const tx = db.transaction('photos', 'readonly');
      const req = tx.objectStore('photos').get(photoKey(cardId, index));
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

function isSafePhotoRef(value) {
  // 兼容随包分发的简单相对路径 photos/0.jpg，也兼容旧版 photos/<32位id>/<n>.jpg
  // 限定在 photos/ 目录内、禁止 .. 与任意 URL，避免路径穿越。
  return typeof value === 'string'
    && /^photos\/(?:[A-Za-z0-9_-]{1,64}\/)?[0-3]\.(?:jpe?g|png|webp)$/i.test(value);
}

async function compressPhoto(file) {
  const bitmap = await createImageBitmap(file);
  const maxEdge = 960;
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
  if (!blob) throw new Error('compress failed');
  return blob;
}

async function publishCardPhoto(cardId, index, blob) {
  const res = await fetch(`/__photo/${cardId}/${index}`, {
    method: 'POST',
    headers: { 'Content-Type': 'image/jpeg' },
    body: blob
  });
  if (!res.ok) throw new Error('publish failed');
  const data = await res.json();
  if (!isSafePhotoRef(data.path)) throw new Error('bad path');
  return data.path;
}

function parseCouponLine(line) {
  const matched = String(line).match(/^(.*?)[｜|](.*)$/);
  if (!matched) {
    return {
      title: String(line).trim() || '专属圣诞兑换券',
      desc: '凭此截图即可随时兑换这份冬日心意。'
    };
  }
  return {
    title: matched[1].trim() || '专属圣诞兑换券',
    desc: matched[2].trim() || '凭此截图即可随时兑换这份冬日心意。'
  };
}

function bytesToB64url(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 4096) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 4096));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function b64urlToBytes(text) {
  const pad = text.length % 4 === 0 ? '' : '='.repeat(4 - (text.length % 4));
  const bin = atob(text.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function packShare(data) {
  const json = JSON.stringify(data);
  if (typeof CompressionStream !== 'undefined') {
    const stream = new Blob([new TextEncoder().encode(json)]).stream()
      .pipeThrough(new CompressionStream('deflate-raw'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    return `z.${bytesToB64url(bytes)}`;
  }
  return `r.${bytesToB64url(new TextEncoder().encode(json))}`;
}

async function unpackShare(token) {
  if (!token || token.length < 3) return null;
  const body = b64urlToBytes(token.slice(2));
  let json;
  if (token.startsWith('z.')) {
    const stream = new Blob([body]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    json = new TextDecoder().decode(await new Response(stream).arrayBuffer());
  } else if (token.startsWith('r.')) {
    json = new TextDecoder().decode(body);
  } else {
    return null;
  }
  const data = JSON.parse(json);
  return data && typeof data === 'object' ? data : null;
}
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function sample3DHeartPoint() {
  const t = Math.random() * Math.PI * 2;
  const u = (Math.random() - 0.5) * 2;
  const shell = Math.pow(Math.random(), 0.25);
  const hx = 16 * Math.pow(Math.sin(t), 3);
  const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
  const depthThickness = (1 - Math.abs(hx) / 17.5) * 5.2;
  const hz = u * depthThickness * Math.sqrt(Math.max(0.05, 1 - u * u * 0.35));
  const sc = 0.28 * shell;
  return [hx * sc, hy * sc + 0.8, hz * sc];
}

function sample3DTextPoints(recipientName) {
  const c = document.createElement('canvas');
  c.width = 680;
  c.height = 240;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'italic 600 66px "Playfair Display", Georgia, serif';
  ctx.fillText('Merry Christmas', c.width / 2, 84);
  ctx.font = '400 44px "Noto Serif SC", serif';
  ctx.fillText(`✦ ${recipientName} ✦`, c.width / 2, 174);

  const data = ctx.getImageData(0, 0, c.width, c.height).data;
  const pts = [];
  for (let y = 0; y < c.height; y += 3) {
    for (let x = 0; x < c.width; x += 3) {
      if (data[(y * c.width + x) * 4 + 3] > 110) {
        pts.push([(x - c.width / 2) * 0.024, -(y - c.height / 2) * 0.024 + 0.6, (Math.random() - 0.5) * 0.55]);
      }
    }
  }
  return pts;
}

function createSharpStarTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const h = size / 2;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.18, 'rgba(255,252,240,0.95)');
  g.addColorStop(0.38, 'rgba(255,235,190,0.42)');
  g.addColorStop(0.68, 'rgba(255,220,160,0.08)');
  g.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

function createSoftSnowTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const h = size / 2;
  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0.0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.45, 'rgba(220,238,255,0.38)');
  g.addColorStop(1.0, 'rgba(200,225,255,0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(c);
}

// 高清六瓣冰晶雪花贴图
function createCrystalSnowflakeTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const h = size / 2;

  const g = ctx.createRadialGradient(h, h, 0, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, 'rgba(215,240,255,0.32)');
  g.addColorStop(1, 'rgba(200,230,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  ctx.save();
  ctx.translate(h, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -44);
    ctx.stroke();

    ctx.lineWidth = 2.2;
    for (const d of [18, 31]) {
      ctx.beginPath();
      ctx.moveTo(-10, -d - 8);
      ctx.lineTo(0, -d);
      ctx.lineTo(10, -d - 8);
      ctx.stroke();
    }
  }
  ctx.restore();
  return new THREE.CanvasTexture(c);
}

class ChristmasWishApp {
  constructor(shared = null) {
    this._shared = shared && typeof shared === 'object' ? shared : null;
    this._openedFromShare = false;
    this._lanOrigin = '';
    this.container = document.getElementById('webgl-container');
    this.audio = new ChristmasAudio();

    this.TREE_BASE_Y = -6.2;
    this.TREE_HEIGHT = 12.8;
    this.TREE_TOP_Y = this.TREE_BASE_Y + this.TREE_HEIGHT;
    this.TREE_BASE_R = 4.6;

    // 加载状态与可定制浪漫数据
    this.state = this._loadState();

    // 序幕漫天飞雪汇聚红漆信封状态
    this.preludeTime = 0;
    this.reducedPreludeMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.envelopeRevealed = false;
    this.envelopeOpening = false;
    this.envelopeOpenProgress = 0;

    // 叙事时间轴状态
    this.started = false;
    this.storyTime = 0;
    this.isInteractive = false;
    this.currentStage = 0;
    this.lastBellTime = 0;
    this.burstTriggered = false;
    this.blessingShown = false;

    // 交互与新玩法状态
    this.isLongPressing = false;
    this.scatterValue = 0;
    this.morphMode = 'tree'; // 'tree' | 'shape' | 'text'
    this.morphShapeVal = 0;
    this.morphTextVal = 0;
    this.currentThemeKey = 'champagne';
    this.targetTint = COLOR_THEMES.champagne.tint.clone();
    this.currentTint = COLOR_THEMES.champagne.tint.clone();

    // 1. 乘鹿第一人称环游状态
    this.paradeActive = false;
    this.povRideActive = false;
    this.paradeTime = 0;

    // 1b. 可重复观看的第三人称「绕树登顶」镜头 + 登顶烟花文字秀
    this.climbReplayActive = false;
    this.climbReplayTime = 0;
    this.climbTextTriggered = false;
    this.finaleTextActive = false;
    this.finaleTextTime = 0;
    this.CLIMB_REPLAY_DUR = 9.0;
    this.CLIMB_SUMMIT_HOLD = 1.4;
    this.climbBellTime = 0;

    // 2. 星光演奏 12 拍状态
    this.melodyMode = false;
    this.melodyStep = 0;

    // 3. 夜空仙女棒涂鸦状态（立体光绘笔迹常亮留存）
    this.sparklerMode = false;
    this.isDrawingSparkler = false;
    this.sparklerInkKey = 'gold';
    this.sparklerStrokes = [];
    this.activeStroke = null;
    this.lastFizzTime = 0;

    // 4. 挂饰点亮与彩蛋收集状态
    this.litOrnaments = new Set();
    this.unlitRadarTimer = 0;
    this.discoveredQuests = new Set();
    this.finaleTriggered = false;

    // 礼盒内部状态
    this.polaroidIdx = 0;
    this.couponIdx = 0;
    this.scratchRevealed = false;
    this.lastHarpTime = 0;
    this.snowBoost = 0;

    this.pointerNDC = new THREE.Vector2(-99, -99);
    this.mouse3D = new THREE.Vector3(0, -100, 0);
    this.mouseActive = 0;
    this.raycaster = new THREE.Raycaster();
    this.rayPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.interactableMeshes = [];
    this.giftBoxes = [];

    this.wishGroup = new THREE.Group();
    this.flyingWishes = [];
    this.burstParticles = [];
    this.meteors = [];
    this.shockRings = [];

    this._initThree();
    this._buildStarfield();
    this._buildWinterHorizon();
    this.paradeFireworks = new ParadeFireworks(this.sharpTex);
    this.scene.add(this.paradeFireworks.group);
    this.finaleTextFireworks = new TextFireworks(this.sharpTex);
    this.scene.add(this.finaleTextFireworks.group);
    this.finaleTextFireworks.onBurst = () => this.audio.playFireworkPop();
    // 文字秀最后一字炸开、全句齐放时补一次收束和弦（不改动原有逐字音爆语义）
    this.finaleTextFireworks.onFinale = () => this.audio.playFinaleFanfare();
    this._buildPreludeSnow();
    this._buildAwakeningStar();
    this._buildParticleTree();
    this._buildTreeArchitectureAndVortex();
    this._buildIslandAndOrnaments();
    this._buildReindeerAndRibbon();
    this._buildTopStarCrown();
    this._buildGiftBoxes();
    this._buildWishStarsGroup();
    this._buildMelodyGuideStar();
    this._buildSnowLayers();
    this._buildDynamicParticleSystems();

    // 开场序幕阶段先隐藏圣诞树主体与树顶星冠，仅展示漫天风雪与星空汇聚信封
    this.awakeningStar.visible = false;
    this.treePoints.visible = false;
    this.crownGroup.visible = false;
    this.camera.position.set(0, 0, 18.0);
    this.camera.lookAt(0, 0, 0);

    this._bindUI();
    this._bindGiftInteractiveWidgets();
    this._bindPointerEvents();
    this._syncTextAndModeUI();
    this._initCustomBgm();
    this._hydratePhotos();

    this.clock = new THREE.Clock();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.clock.stop();
      else {
        const elapsed = this.clock.elapsedTime;
        this.clock.start();
        this.clock.elapsedTime = elapsed;
      }
    });
    this._animate();
  }

  // ==================== 多模式数据加载与本地持久化 ====================
  _loadState() {
    const params = new URLSearchParams(window.location.search);
    const shared = this._shared;
    const urlMode = params.get('mode') === 'general' ? 'general' : (params.get('mode') === 'lover' ? 'lover' : null);
    const sharedMode = shared?.m === 'general' || shared?.m === 'lover' ? shared.m : null;
    const hasLegacyShare = ['to', 'from', 'msg', 'lp', 'cp', 'cl', 'lt', 'anniv', 'bgm'].some((key) => params.has(key));
    this._openedFromShare = Boolean(shared) || hasLegacyShare;
    const hasUrlShare = this._openedFromShare || urlMode !== null;

    const suppliedId = params.get('card');
    params.sort();
    const mapping = hasUrlShare ? 'xmas:legacy-link:' + params.toString() : 'xmas:default-card';
    this.cardId = /^[a-f0-9]{32}$/.test(suppliedId || '') ? suppliedId : null;
    let saved = {};
    let ignoreSaved = false;
    if (OFFLINE_CONFIG_SIG) {
      try {
        if (localStorage.getItem('xmas:offline-config-sig') !== OFFLINE_CONFIG_SIG) {
          localStorage.setItem('xmas:offline-config-sig', OFFLINE_CONFIG_SIG);
          ignoreSaved = true;
        }
      } catch { /* ignore */ }
    }
    try {
      if (!this.cardId) {
        this.cardId = localStorage.getItem(mapping) || newCardId();
        localStorage.setItem(mapping, this.cardId);
      }
      const isDefault = this.cardId === localStorage.getItem('xmas:default-card');
      this.trackKey = isDefault ? 'track' : this.cardId;
      const stored = localStorage.getItem('xmas:card:' + this.cardId);
      saved = JSON.parse(stored || (isDefault && localStorage.getItem('xmas_wish_full_state_v2')) || '{}');
    } catch { /* ignore */ }
    if (ignoreSaved) saved = {};

    this.cardId ||= newCardId();
    this.trackKey ||= this.cardId;
    const configuredMode = OFFLINE_CONFIG?.mode === 'general' ? 'general'
      : (OFFLINE_CONFIG?.mode === 'lover' ? 'lover' : null);
    const mode = sharedMode || urlMode || configuredMode || saved.mode || 'lover';
    const preset = MODE_PRESETS[mode];
    const sameSavedMode = !hasUrlShare && (!saved.mode || saved.mode === mode);

    // 解析 URL 中的段落、刮刮卡与心愿清单参数（支持完整分享定制内容）
    let urlParagraphs = null;
    if (params.get('lp')) {
      const parsed = params.get('lp').split('\n').map((s) => s.trim()).filter(Boolean);
      if (parsed.length > 0) urlParagraphs = parsed;
    }

    let urlCoupons = null;
    if (params.get('cp')) {
      const parsed = params.get('cp').split('\n').map((s) => s.trim()).filter(Boolean).map(parseCouponLine);
      if (parsed.length > 0) urlCoupons = parsed;
    }

    let urlChecklist = null;
    if (params.get('cl')) {
      const parsed = params.get('cl').split('\n').map((s) => s.trim()).filter(Boolean);
      if (parsed.length > 0) urlChecklist = parsed;
    }

    const polaroids = (saved.mode === mode && Array.isArray(saved.polaroids))
      ? saved.polaroids.map((p) => ({ ...p }))
      : preset.polaroids.map((p) => ({ ...p, photoUrl: null, hasPhoto: false }));
    if (Array.isArray(shared?.pn)) {
      shared.pn.forEach((pair, index) => {
        if (!polaroids[index] || !Array.isArray(pair)) return;
        if (pair[0]) polaroids[index].caption = pair[0];
        if (pair[1] != null) polaroids[index].note = pair[1];
      });
    }
    if (Array.isArray(shared?.ph)) {
      shared.ph.forEach((path, index) => {
        if (!polaroids[index] || !isSafePhotoRef(path)) return;
        polaroids[index].sharePath = path;
        polaroids[index].photoUrl = path;
        polaroids[index].hasPhoto = true;
      });
    }
    const fromShared = Boolean(shared);

    return {
      mode,
      to: fromShared ? (shared.t || preset.to) : (params.get('to') || (sameSavedMode ? saved.to : null) || preset.to),
      from: fromShared ? (shared.f || preset.from) : (params.get('from') || (sameSavedMode ? saved.from : null) || preset.from),
      msg: fromShared ? (shared.g || preset.msg) : (params.get('msg') || (sameSavedMode ? saved.msg : null) || preset.msg),
      // 登顶烟花文字只认包内配置，保证「改配置文件 → 刷新即生效」，不被浏览器旧状态覆盖
      finaleText: (OFFLINE_CONFIG && typeof OFFLINE_CONFIG.finaleText === 'string')
        ? OFFLINE_CONFIG.finaleText : (preset.finaleText || '圣诞快乐'),
      anniversary: fromShared
        ? ('a' in shared ? (shared.a || '') : preset.anniversary)
        : (params.has('anniv') ? params.get('anniv') : (sameSavedMode ? (saved.anniversary ?? preset.anniversary) : preset.anniversary)),
      bgmUrl: fromShared
        ? (shared.b || '')
        : (params.has('bgm') ? (params.get('bgm') || '').trim() : (sameSavedMode && saved.bgmUrl ? saved.bgmUrl : (preset.bgmUrl || ''))),
      letterTitle: fromShared
        ? (shared.lt || preset.letterTitle)
        : (params.get('lt') || (sameSavedMode ? saved.letterTitle : null) || preset.letterTitle),
      letterParagraphs: fromShared
        ? (Array.isArray(shared.lp) && shared.lp.length ? shared.lp : [...preset.letterParagraphs])
        : (urlParagraphs || (sameSavedMode ? saved.letterParagraphs : null) || [...preset.letterParagraphs]),
      coupons: fromShared
        ? (Array.isArray(shared.cp) && shared.cp.length
          ? shared.cp.map((pair) => ({
            title: (pair?.[0] || '专属圣诞兑换券').trim(),
            desc: (pair?.[1] || '凭此截图即可随时兑换这份冬日心意。').trim()
          }))
          : preset.coupons.map((c) => ({ ...c })))
        : (urlCoupons || (sameSavedMode ? saved.coupons : null) || preset.coupons.map((c) => ({ ...c }))),
      checklist: fromShared
        ? (Array.isArray(shared.cl) && shared.cl.length ? shared.cl : [...preset.checklist])
        : (urlChecklist || (sameSavedMode ? saved.checklist : null) || [...preset.checklist]),
      polaroids,
      checkedItems: saved.checkedItems || [],
      mails: saved.mails || [],
      wishes: saved.wishes || [
        { id: 'w0', text: '愿今年冬天，和你的每一个明天都温柔明亮，岁岁常相伴。', time: `${upcomingChristmasYear()} 圣诞星愿`, pos: [1.9, 1.2, 2.3] }
      ]
    };
  }

  _saveState() {
    try {
      const snapshot = {
        ...this.state,
        polaroids: (this.state.polaroids || []).map((item) => {
          const copy = {
            ...item,
            hasPhoto: Boolean(item.photoUrl) || Boolean(item.hasPhoto) || isSafePhotoRef(item.sharePath)
          };
          if (!isSafePhotoRef(copy.sharePath)) delete copy.sharePath;
          delete copy.photoUrl;
          return copy;
        })
      };
      localStorage.setItem('xmas:card:' + this.cardId, JSON.stringify(snapshot));
      return true;
    } catch {
      this._showWhisper?.('定制内容没有写入浏览器，请缩短文案后再保存');
      return false;
    }
  }

  _keepEditorUrl() {
    try {
      const next = new URL(location.href);
      next.search = '';
      next.hash = '';
      next.searchParams.set('card', this.cardId);
      const target = `${next.pathname}${next.search}`;
      if (`${location.pathname}${location.search}` !== target) {
        history.replaceState(null, '', target);
      }
    } catch { /* ignore */ }
  }

  async _hydratePhotos() {
    const list = this.state.polaroids || [];
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      try {
        if (isSafePhotoRef(item.sharePath)) {
          item.photoUrl = item.sharePath;
          item.hasPhoto = true;
        } else if (typeof item.photoUrl === 'string' && item.photoUrl.startsWith('data:')) {
          const blob = await (await fetch(item.photoUrl)).blob();
          await saveCardPhoto(this.cardId, i, blob);
          item.sharePath = await publishCardPhoto(this.cardId, i, blob).catch(() => '');
          item.photoUrl = item.sharePath || URL.createObjectURL(blob);
          item.hasPhoto = true;
        } else if (item.hasPhoto) {
          const blob = await loadCardPhoto(this.cardId, i);
          if (blob) {
            item.sharePath = await publishCardPhoto(this.cardId, i, blob).catch(() => '');
            item.photoUrl = item.sharePath || URL.createObjectURL(blob);
          }
        }
      } catch { /* 单张照片失败时保留占位 */ }
    }
    if (this._saveState() && this._openedFromShare) this._keepEditorUrl();
    const memoryPane = document.getElementById('gift-pane-memory');
    if (memoryPane && !memoryPane.classList.contains('hidden')) this._renderPolaroidGallery();
  }

  _buildSharePayload() {
    const preset = MODE_PRESETS[this.state.mode];
    const data = { m: this.state.mode };
    if (this.state.to !== preset.to) data.t = this.state.to;
    if (this.state.from !== preset.from) data.f = this.state.from;
    if (this.state.msg !== preset.msg) data.g = this.state.msg;
    if ((this.state.anniversary || '') !== (preset.anniversary || '')) data.a = this.state.anniversary || '';
    if (this.state.letterTitle !== preset.letterTitle) data.lt = this.state.letterTitle;
    if (this.state.letterParagraphs.join('\n') !== preset.letterParagraphs.join('\n')) {
      data.lp = this.state.letterParagraphs;
    }
    const coupons = this.state.coupons.map((item) => [item.title, item.desc]);
    const presetCoupons = preset.coupons.map((item) => [item.title, item.desc]);
    if (JSON.stringify(coupons) !== JSON.stringify(presetCoupons)) data.cp = coupons;
    if (this.state.checklist.join('\n') !== preset.checklist.join('\n')) data.cl = this.state.checklist;
    if (/^https?:\/\//i.test(this.state.bgmUrl || '')) data.b = this.state.bgmUrl;
    const notes = (this.state.polaroids || []).map((item) => [item.caption || '', item.note || '']);
    const presetNotes = preset.polaroids.map((item) => [item.caption, item.note]);
    if (JSON.stringify(notes) !== JSON.stringify(presetNotes)) data.pn = notes;
    const photoPaths = (this.state.polaroids || []).map((item) => (isSafePhotoRef(item.sharePath) ? item.sharePath : ''));
    if (photoPaths.some(Boolean)) data.ph = photoPaths;
    return data;
  }

  async _detectLanShare() {
    if (!isPreviewAddress(new URL(location.href))) return;
    try {
      const res = await fetch('/__lan.json', { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const ip = Array.isArray(data.ips) ? data.ips.find(Boolean) : '';
      if (!ip) return;
      const port = data.port || location.port;
      this._lanOrigin = `http://${ip}:${port}${location.pathname || '/'}`;
      document.getElementById('btn-copy-lan')?.classList.remove('hidden');
      const hint = document.getElementById('lan-hint');
      if (hint) hint.textContent = `同一 Wi-Fi 的手机可打开 http://${ip}:${port}`;
    } catch { /* 静态网站没有局域网探测 */ }
  }

  _applyPresetMode(newMode, forceResetCopy = true) {
    const preset = MODE_PRESETS[newMode];
    if (!preset) return;
    this.state.mode = newMode;
    this.couponIdx = 0;
    this.polaroidIdx = 0;
    if (forceResetCopy) {
      this.state.to = preset.to;
      this.state.from = preset.from;
      this.state.msg = preset.msg;
      this.state.anniversary = preset.anniversary;
      this.state.letterTitle = preset.letterTitle;
      this.state.letterParagraphs = [...preset.letterParagraphs];
      this.state.coupons = preset.coupons.map((c) => ({ ...c }));
      this.state.checklist = [...preset.checklist];
      this.state.polaroids = preset.polaroids.map((p, i) => ({
        ...p,
        photoUrl: this.state.polaroids?.[i]?.photoUrl || null,
        hasPhoto: Boolean(this.state.polaroids?.[i]?.photoUrl || this.state.polaroids?.[i]?.hasPhoto)
      }));
    }
    this._saveState();
    this._rebuildMorphBuffers();
    this._syncTextAndModeUI();
    this._refreshAllGiftPanes();
  }

  _refreshAllGiftPanes() {
    this._renderLetterPane();
    this._renderPolaroidGallery();
    this._resetScratchCard();
    this._renderChecklist();
  }

  // ==================== Three.js 场景与 UnrealBloomPass ====================
  _initThree() {
    const w = window.innerWidth;
    const h = window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x050c22, 0.013);

    this.camera = new THREE.PerspectiveCamera(44, w / h, 0.1, 240);
    this.camera.position.set(0, 1.2, 22);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    setTextureAnisotropy(this.renderer);
    this.scene.environment = createLuxuryIBL(this.renderer);
    this.container.appendChild(this.renderer.domElement);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.44, 0.35, 0.86);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.enablePan = true;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 8.5;
    this.controls.maxDistance = 36;
    this.controls.minPolarAngle = Math.PI * 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.56;
    this.controls.target.set(0, 0.3, 0);
    this.controls.enabled = false;

    this.scene.add(new THREE.HemisphereLight(0xbcd8ff, 0x3d281a, 0.65));
    const keyLight = new THREE.PointLight(0xffe2a4, 2.5, 48);
    keyLight.position.set(6, 9, 11);
    this.scene.add(keyLight);
    const rimLight = new THREE.PointLight(0x7cc4ff, 1.8, 44);
    rimLight.position.set(-8, 5, -8);
    this.scene.add(rimLight);
    const stageWarmLight = new THREE.PointLight(0xffcf87, 1.35, 18);
    stageWarmLight.position.set(0, this.TREE_BASE_Y + 2.6, 5.2);
    this.scene.add(stageWarmLight);

    this.sharpTex = createSharpStarTexture();
    this.softSnowTex = createSoftSnowTexture();
    this.crystalSnowTex = createCrystalSnowflakeTexture();

    window.addEventListener('resize', () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      this.camera.aspect = nw / nh;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(nw, nh);
      this.composer.setSize(nw, nh);
      if (this.treeMaterial) {
        this.treeMaterial.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
      }
      if (this.preludeSnowMat) {
        this.preludeSnowMat.uniforms.uPixelRatio.value = Math.min(window.devicePixelRatio || 1, 2);
        this._updatePreludeEnvelopeTargets();
      }
      // 宽度变化会改变注记的折行数，重新按内容撑高
      this._autoGrowPolaroidNote();
    });
  }

  _buildWinterHorizon() {
    const canvas = document.createElement('canvas');
    canvas.width = 4096;
    canvas.height = 768;
    const ctx = canvas.getContext('2d');
    const { width, height } = canvas;
    const polygon = (points, color) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fill();
    };
    const tau = Math.PI * 2;
    const ridge = x => {
      const angle = tau * x / width;
      return 386 - 49 * Math.cos(7 * angle) - 35 * Math.cos(13 * angle + 1)
        - 26 * Math.cos(23 * angle) - 7 * Math.cos(67 * angle);
    };
    const glow = ctx.createLinearGradient(0, 130, 0, 530);
    glow.addColorStop(0, 'rgba(63,105,143,0)');
    glow.addColorStop(.58, 'rgba(88,131,163,.26)');
    glow.addColorStop(1, '#263851');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 130, width, height - 130);
    const peaks = [];
    for (let x = 0; x <= width; x += 4) peaks.push([x, ridge(x)]);
    polygon([...peaks, [width, height], [0, height]], '#344862');
    // Snow collects on one face of each ridge.
    const snowline = peaks.map(([x, y]) => [x, y + 3 + Math.max(0, ridge(x + 12) - y) * 1.5]);
    polygon([...peaks, ...snowline.reverse()], '#698097');
    const hill = x => 475 + 19 * Math.cos(tau * 5 * x / width) + 13 * Math.sin(tau * 11 * x / width);
    const valley = [];
    for (let x = 0; x <= width; x += 8) valley.push([x, hill(x)]);
    polygon([...valley, [width, height], [0, height]], '#182e41');
    for (let i = 0; i < 260; i++) {
      const x = (i + .5) * width / 260;
      const y = hill(x) + 8;
      const h = 16 + 10 * (1 + Math.sin(i * 3.17)) + 8 * Math.cos(i * .65);
      polygon([[x, y - h], [x - h * .21, y], [x + h * .21, y]], '#21394a');
    }
    for (let i = 0; i < 40; i++) {
      const x = 34 + Math.floor(i / 4) * width / 10 + (i % 4) * 24;
      const y = hill(x) + 17 + 7 * Math.sin(i * 9);
      ctx.fillStyle = '#28374a';
      ctx.fillRect(x - 8, y - 8, 16, 10);
      polygon([[x - 11, y - 7], [x, y - 17], [x + 11, y - 7]], '#8090a2');
      ctx.fillStyle = '#ffd092';
      ctx.fillRect(x - 5, y - 5, 3, 4);
      ctx.fillRect(x + 2, y - 5, 3, 4);
    }
    // One clock tower gives the orbit a recognizable point on the horizon.
    const towerU = .79;
    const tx = width * towerU, ty = hill(tx) + 19;
    ctx.fillStyle = '#4b5266';
    ctx.fillRect(tx - 13, ty - 78, 26, 78);
    polygon([[tx - 18, ty - 76], [tx, ty - 108], [tx + 18, ty - 76]], '#bbcbd6');
    polygon([[tx, ty - 105], [tx + 15, ty - 77], [tx + 3, ty - 77]], '#708599');
    ctx.fillStyle = '#ffda8f';
    ctx.beginPath();
    ctx.arc(tx, ty - 62, 8, 0, tau);
    ctx.fill();
    ctx.strokeStyle = '#594c4c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(tx - 4, ty - 66);
    ctx.lineTo(tx, ty - 62);
    ctx.lineTo(tx + 4, ty - 65);
    ctx.stroke();
    for (const offset of [-7, 3]) ctx.fillRect(tx + offset, ty - 35, 4, 12);
    ctx.fillStyle = '#435266';
    ctx.fillRect(tx - 48, ty - 19, 34, 19);
    polygon([[tx - 54, ty - 18], [tx - 31, ty - 40], [tx - 10, ty - 18]], '#a3b6c7');
    this.towerFirework = new THREE.Vector3(58 * Math.sin(tau * towerU), 8.8, 58 * Math.cos(tau * towerU));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    const horizon = new THREE.Mesh(new THREE.CylinderGeometry(65, 65, 58, 96, 1, true),
      new THREE.MeshBasicMaterial({map: texture, side: THREE.BackSide, transparent: true, fog: false, depthWrite: true, alphaTest: .003}));
    horizon.renderOrder = -2;
    horizon.position.y = -1;
    this.scene.add(horizon);
  }

  _buildStarfield() {
    const count = 1600;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const c1 = new THREE.Color('#fff4d8');
    const c2 = new THREE.Color('#a8d4ff');
    const c3 = new THREE.Color('#ffffff');

    for (let i = 0; i < count; i++) {
      const r = 44 + Math.random() * 86;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      pos[i * 3 + 1] = r * Math.cos(phi) * 0.75 + 8;
      pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const pick = Math.random();
      const c = pick < 0.45 ? c2 : (pick < 0.8 ? c3 : c1);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
      sizes[i] = 0.25 + Math.random() * 0.65;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.sharpTex },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: `
        attribute float aSize;
        varying vec3 vColor;
        varying float vTwinkle;
        uniform float uTime;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vTwinkle = 0.55 + 0.45 * sin(uTime * 1.4 + position.x * 0.7 + position.y * 0.5);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (220.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.05) discard;
          gl_FragColor = vec4(vColor, tex.a * vTwinkle * 0.85);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true
    });

    this.starfield = new THREE.Points(geo, mat);
    this.scene.add(this.starfield);
  }

  // ==================== 序幕：3,200 朵漫天晶雪飞舞并螺旋汇聚成红漆火漆信封 ====================
  _buildPreludeSnow() {
    const count = 3200;
    this.preludeSnowCount = count;

    const startPos = new Float32Array(count * 3);
    const envPos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const seed = new Float32Array(count * 4); // x: phase, y: fallSpeed, z: size, w: role (0=body, 1=frame, 2=seal, 3=sky)

    const cSnow = new THREE.Color('#f2f7ff');
    const cIvory = new THREE.Color('#fff4de');
    const cGold = new THREE.Color('#f7d486');
    const cSealBright = new THREE.Color('#ff4d63');
    const cSealDeep = new THREE.Color('#c8142b');

    for (let i = 0; i < count; i++) {
      startPos[i * 3] = (Math.random() - 0.5) * 34;
      startPos[i * 3 + 1] = (Math.random() - 0.5) * 24;
      startPos[i * 3 + 2] = (Math.random() - 0.35) * 15;

      let role = 0;
      let c = cSnow;
      if (i < 420) {
        role = 3; // 持续漫天飘舞的背景雪花
        c = Math.random() < 0.75 ? cSnow : cIvory;
      } else if (i < 1350) {
        role = 1; // 信封金色边框与折线骨架
        c = Math.random() < 0.65 ? cGold : cIvory;
      } else if (i < 1900) {
        role = 2; // 信封中央红色烤漆火漆印圆盘
        c = Math.random() < 0.55 ? cSealBright : (Math.random() < 0.85 ? cSealDeep : cGold);
      } else {
        role = 0; // 信封温润宣纸主面
        c = Math.random() < 0.5 ? cIvory : cSnow;
      }

      col[i * 3] = c.r;
      col[i * 3 + 1] = c.g;
      col[i * 3 + 2] = c.b;

      seed[i * 4] = Math.random() * Math.PI * 2;
      seed[i * 4 + 1] = 1.6 + Math.random() * 2.6;
      seed[i * 4 + 2] = role === 3 ? (0.32 + Math.random() * 0.52) : (0.24 + Math.random() * 0.38);
      seed[i * 4 + 3] = role;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(startPos, 3));
    geo.setAttribute('aEnvPos', new THREE.BufferAttribute(envPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));

    this.preludeSnowMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.crystalSnowTex },
        uTime: { value: 0 },
        uConverge: { value: 0 },
        uDissolve: { value: 0 },
        uBurst: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: `
        attribute vec3 aEnvPos;
        attribute vec4 aSeed;
        varying vec3 vColor;
        varying float vAlpha;
        uniform float uTime;
        uniform float uConverge;
        uniform float uDissolve;
        uniform float uBurst;
        uniform float uPixelRatio;

        void main() {
          float phase = aSeed.x;
          float speed = aSeed.y;
          float baseSize = aSeed.z;
          float role = aSeed.w;

          // 1. 漫天飞雪风场（持续飘落 + 横风卷雪涡流）
          float fallY = mod(position.y - uTime * speed + 12.0, 24.0) - 12.0;
          float windX = position.x + sin(uTime * 0.85 + phase + fallY * 0.25) * 2.1 + uTime * 0.55;
          windX = mod(windX + 17.0, 34.0) - 17.0;
          float swirlZ = position.z + cos(uTime * 0.75 + phase) * 1.1;
          vec3 snowPos = vec3(windX, fallY, swirlZ);

          vec3 finalPos = snowPos;
          float alpha = 0.88;
          float sizeMul = 1.0;

          if (role < 2.5) {
            // 按粒子各自相位错峰螺旋飞向信封与红漆印轮廓
            float delay = fract(phase * 0.159) * .14 + (role < .5 ? .13 : (role > 1.5 ? .27 : 0.0));
            float c = clamp((uConverge - delay) / (1.0 - delay), 0.0, 1.0);
            float ease = c * c * (3.0 - 2.0 * c);

            // 螺旋向心旋风弧线
            float spinAngle = (1.0 - ease) * 3.6 + phase;
            float spinR = (1.0 - ease) * (2.8 + fract(phase * 1.7) * 3.2);
            vec3 spiralOffset = vec3(cos(spinAngle) * spinR, sin(spinAngle) * spinR * 0.72, sin(spinAngle * 0.5) * (1.0 - ease) * 3.5);

            finalPos = mix(snowPos, aEnvPos, ease) + spiralOffset * smoothstep(0.0, 0.25, c);

            // 当实体红漆信封浮现后，内部雪粒柔和退居为信封边缘微弱冰晶星晕
            float edgeKeep = (role > 0.5 && role < 1.5) ? 0.14 : 0.03;
            alpha = mix(0.92, edgeKeep, uDissolve);
            sizeMul = mix(1.05, 0.72, ease);
          } else {
            // 背景飘雪持续飞舞，并在拆信瞬间轻盈退场
            alpha = 0.78 * (1.0 - uBurst * 0.85);
          }

          // 点击拆开信封瞬间：星雪向四周璀璨迸散，迎接主场景登场
          if (uBurst > 0.001) {
            vec3 outDir = normalize(aEnvPos + vec3(sin(phase) * 0.4, cos(phase) * 0.4, 0.65));
            finalPos += outDir * pow(uBurst, 0.82) * 14.5;
            alpha *= (1.0 - smoothstep(0.15, 1.0, uBurst));
            sizeMul *= (1.0 + uBurst * 0.8);
          }

          vColor = color;
          vAlpha = alpha * (0.88 + 0.12 * sin(uTime * 1.7 + phase));

          vec4 mv = modelViewMatrix * vec4(finalPos, 1.0);
          gl_PointSize = baseSize * sizeMul * uPixelRatio * (195.0 / max(1.5, -mv.z));
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04 || vAlpha < 0.01) discard;
          gl_FragColor = vec4(vColor, tex.a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true
    });

    this.preludeSnowMesh = new THREE.Points(geo, this.preludeSnowMat);
    this.scene.add(this.preludeSnowMesh);
    this._updatePreludeEnvelopeTargets();
  }

  // 根据当前屏幕尺寸精确计算 HTML 信封在 3D 空间 z=0 平面的投影尺寸，使飞雪严丝合缝汇聚成信封与红漆印
  _updatePreludeEnvelopeTargets() {
    if (!this.preludeSnowMesh) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const visibleH = 2 * 18.0 * Math.tan(THREE.MathUtils.degToRad(22));

    const envEl = document.getElementById('intro-envelope');
    const envPxW = (envEl && envEl.offsetWidth > 0) ? envEl.offsetWidth : Math.min(420, w * 0.84);
    const envPxH = (envEl && envEl.offsetHeight > 0) ? envEl.offsetHeight : (envPxW * (268 / 420));
    const settledCenterPxY = (envEl && envEl.offsetHeight > 0)
      ? (envEl.offsetTop + envPxH * 0.5 - 14)
      : (h * 0.5 - 37);
    const worldH = (envPxH / Math.max(1, h)) * visibleH;
    const worldW = worldH * (envPxW / envPxH);
    const yCenter = ((h * 0.5 - settledCenterPxY) / Math.max(1, h)) * visibleH;

    const envAttr = this.preludeSnowMesh.geometry.attributes.aEnvPos;
    const seedAttr = this.preludeSnowMesh.geometry.attributes.aSeed;
    const count = this.preludeSnowCount;
    const hw = worldW * 0.5;
    const hh = worldH * 0.5;
    const sealY = yCenter - worldH * 0.04;
    const sealR = worldH * 0.175;

    for (let i = 0; i < count; i++) {
      const role = seedAttr.array[i * 4 + 3];
      let tx = 0;
      let ty = yCenter;
      let tz = 0;

      if (role === 1) {
        // 信封矩形四边 + 上盖三角形 V 字折线 + 下袋对角折线
        const seg = i % 6;
        const u = Math.random();
        if (seg === 0) { tx = lerp(-hw, hw, u); ty = yCenter + hh; }
        else if (seg === 1) { tx = lerp(-hw, hw, u); ty = yCenter - hh; }
        else if (seg === 2) { tx = -hw; ty = lerp(yCenter - hh, yCenter + hh, u); }
        else if (seg === 3) { tx = hw; ty = lerp(yCenter - hh, yCenter + hh, u); }
        else if (seg === 4) {
          // 顶部信封封舌 V 形双斜边
          if (u < 0.5) {
            const k = u * 2;
            tx = lerp(-hw, 0, k);
            ty = lerp(yCenter + hh, sealY, k);
          } else {
            const k = (u - 0.5) * 2;
            tx = lerp(0, hw, k);
            ty = lerp(sealY, yCenter + hh, k);
          }
        } else {
          // 底部信封折袋斜边
          if (u < 0.5) {
            const k = u * 2;
            tx = lerp(-hw, 0, k);
            ty = lerp(yCenter - hh, sealY - 0.12, k);
          } else {
            const k = (u - 0.5) * 2;
            tx = lerp(0, hw, k);
            ty = lerp(sealY - 0.12, yCenter - hh, k);
          }
        }
        tx += (Math.random() - 0.5) * 0.06;
        ty += (Math.random() - 0.5) * 0.06;
        tz = 0.03;
      } else if (role === 2) {
        // 中央红色烤漆火漆印圆章
        const r = Math.pow(Math.random(), 0.45) * sealR;
        const a = Math.random() * Math.PI * 2;
        tx = Math.cos(a) * r;
        ty = sealY + Math.sin(a) * r;
        tz = 0.08;
      } else {
        // 信封温润宣纸平面填充
        tx = (Math.random() - 0.5) * worldW * 0.98;
        ty = yCenter + (Math.random() - 0.5) * worldH * 0.98;
        tz = 0.0;
      }

      envAttr.array[i * 3] = tx;
      envAttr.array[i * 3 + 1] = ty;
      envAttr.array[i * 3 + 2] = tz;
    }
    envAttr.needsUpdate = true;
  }

  _buildAwakeningStar() {
    const mat = new THREE.SpriteMaterial({
      map: this.sharpTex,
      color: 0xfff2cf,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.awakeningStar = new THREE.Sprite(mat);
    this.awakeningStar.position.set(0, 0.2, 0);
    this.awakeningStar.scale.set(1.8, 1.8, 1);
    this.scene.add(this.awakeningStar);
  }

  // ==================== 38,000 颗 GPU 流体星芒粒子圣诞树 ====================
  _buildParticleTree() {
    const foliageCount = 34000;
    const ribbonCount = 4000;
    this.totalTreeParticles = foliageCount + ribbonCount;
    const total = this.totalTreeParticles;

    const startPos = new Float32Array(total * 3);
    const treePos = new Float32Array(total * 3);
    const shapePos = new Float32Array(total * 3);
    const textPos = new Float32Array(total * 3);
    const explodeDir = new Float32Array(total * 3);
    const colors = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const heights = new Float32Array(total);
    const phases = new Float32Array(total);
    const isRibbon = new Float32Array(total);

    const cGold1 = new THREE.Color('#f7d894');
    const cGold2 = new THREE.Color('#eba952');
    const cWarmWhite = new THREE.Color('#fff9eb');
    const cIceBlue = new THREE.Color('#a4dcff');
    const cChampagnePink = new THREE.Color('#ffd6e2');

    for (let i = 0; i < total; i++) {
      const sr = 10 + Math.random() * 24;
      const st = Math.random() * Math.PI * 2;
      const sp = Math.acos(2 * Math.random() - 1);
      startPos[i * 3] = sr * Math.sin(sp) * Math.cos(st);
      startPos[i * 3 + 1] = sr * Math.cos(sp) * 0.7;
      startPos[i * 3 + 2] = sr * Math.sin(sp) * Math.sin(st);

      const ex = (Math.random() - 0.5) * 2;
      const ey = (Math.random() - 0.42) * 2;
      const ez = (Math.random() - 0.5) * 2;
      const elen = Math.hypot(ex, ey, ez) || 1;
      const edist = 4.5 + Math.random() * 9.5;
      explodeDir[i * 3] = (ex / elen) * edist;
      explodeDir[i * 3 + 1] = (ey / elen) * edist;
      explodeDir[i * 3 + 2] = (ez / elen) * edist;

      if (i < foliageCount) {
        const h = 1 - Math.sqrt(Math.random());
        const y = this.TREE_BASE_Y + h * this.TREE_HEIGHT;
        const tierWave = 1 + 0.17 * Math.sin(h * Math.PI * 16);
        const maxR = (1 - h) * this.TREE_BASE_R * tierWave;
        const r = maxR * Math.pow(Math.random(), 0.34);
        const a = Math.random() * Math.PI * 2;

        treePos[i * 3] = Math.cos(a) * r;
        treePos[i * 3 + 1] = y;
        treePos[i * 3 + 2] = Math.sin(a) * r;

        const pick = Math.random();
        const col = pick < 0.48 ? cGold1 : (pick < 0.70 ? cGold2 : (pick < 0.85 ? cWarmWhite : (pick < 0.96 ? cIceBlue : cChampagnePink)));
        colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
        sizes[i] = 0.13 + Math.random() * 0.20;
        heights[i] = h;
        phases[i] = Math.random() * Math.PI * 2;
        isRibbon[i] = 0.0;
      } else {
        const idx = i - foliageCount;
        const h = idx / ribbonCount;
        const strand = idx % 2;
        const a = h * Math.PI * 11 + strand * Math.PI;
        const r = (1 - h) * (this.TREE_BASE_R + 0.18) + 0.08;
        const jitter = (Math.random() - 0.5) * 0.16;

        treePos[i * 3] = Math.cos(a) * r + jitter;
        treePos[i * 3 + 1] = this.TREE_BASE_Y + h * this.TREE_HEIGHT + jitter * 0.5;
        treePos[i * 3 + 2] = Math.sin(a) * r + jitter;

        const col = Math.random() < 0.7 ? cWarmWhite : cGold1;
        colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
        sizes[i] = 0.22 + Math.random() * 0.14;
        heights[i] = h;
        phases[i] = h * 18.0;
        isRibbon[i] = 1.0;
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(treePos, 3));
    geo.setAttribute('aStartPos', new THREE.BufferAttribute(startPos, 3));
    geo.setAttribute('aShapePos', new THREE.BufferAttribute(shapePos, 3));
    geo.setAttribute('aTextPos', new THREE.BufferAttribute(textPos, 3));
    geo.setAttribute('aExplodeDir', new THREE.BufferAttribute(explodeDir, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aHeight', new THREE.BufferAttribute(heights, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    geo.setAttribute('aRibbon', new THREE.BufferAttribute(isRibbon, 1));

    this.treeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.sharpTex },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uAwaken: { value: 0.0 },
        uGather: { value: 0.0 },
        uLightHeight: { value: -0.25 },
        uBurstWave: { value: -0.5 },
        uScatter: { value: 0.0 },
        uMorphShape: { value: 0.0 },
        uMorphText: { value: 0.0 },
        uShapeTint: { value: new THREE.Color(1.22, 0.76, 0.88) },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uMouse3D: { value: new THREE.Vector3(0, -100, 0) },
        uMouseActive: { value: 0.0 }
      },
      vertexShader: `
        attribute vec3 aStartPos;
        attribute vec3 aShapePos;
        attribute vec3 aTextPos;
        attribute vec3 aExplodeDir;
        attribute float aSize;
        attribute float aHeight;
        attribute float aPhase;
        attribute float aRibbon;

        varying vec3 vColor;
        varying float vAlpha;
        varying float vFlare;

        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uAwaken;
        uniform float uGather;
        uniform float uLightHeight;
        uniform float uBurstWave;
        uniform float uScatter;
        uniform float uMorphShape;
        uniform float uMorphText;
        uniform vec3 uShapeTint;
        uniform vec3 uTint;
        uniform vec3 uMouse3D;
        uniform float uMouseActive;

        void main() {
          vec3 driftStart = aStartPos * (1.0 - 0.28 * uAwaken);
          float g = smoothstep(0.0, 1.0, clamp(uGather * 1.25 - aHeight * 0.25, 0.0, 1.0));
          vec3 pos = mix(driftStart, position, g);

          float swirl = (1.0 - g) * 3.8 * uGather;
          float cs = cos(swirl);
          float sn = sin(swirl);
          pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;

          if (uMorphShape > 0.001) {
            float beat = 1.0 + 0.05 * sin(uTime * 3.2);
            vec3 sp = aShapePos * beat;
            float ha = uTime * 0.42;
            sp.xz = mat2(cos(ha), -sin(ha), sin(ha), cos(ha)) * sp.xz;
            pos = mix(pos, sp, uMorphShape);
          }
          if (uMorphText > 0.001) {
            pos = mix(pos, aTextPos, uMorphText);
          }

          if (uScatter > 0.001) {
            float sCurve = uScatter * uScatter * (3.0 - 2.0 * uScatter);
            pos += aExplodeDir * sCurve;
            pos.y += sin(uTime * 1.8 + aPhase) * 0.22 * sCurve;
          }

          if (uMouseActive > 0.01 && g > 0.9) {
            vec3 diff = pos - uMouse3D;
            float dist = length(diff);
            float radius = 2.4;
            if (dist < radius && dist > 0.001) {
              float push = pow(1.0 - dist / radius, 2.0) * 1.1 * uMouseActive;
              pos += normalize(diff) * push;
            }
          }

          float lit = smoothstep(uLightHeight + 0.06, uLightHeight - 0.14, aHeight);
          float igniteFlash = exp(-pow((aHeight - uLightHeight) * 14.0, 2.0)) * step(0.0, uLightHeight);
          float topDownWave = exp(-pow((aHeight - (1.0 - uBurstWave)) * 9.0, 2.0)) * step(0.0, uBurstWave) * step(uBurstWave, 1.35);

          float breath = 0.72 + 0.28 * sin(uTime * 2.2 + aPhase);
          float ribbonPulse = aRibbon * exp(-pow(fract(aHeight - uTime * 0.24) - 0.5, 2.0) * 32.0) * lit;

          // 微观流体呼吸漂移，让整棵粒子树充满鲜活流动感
          if (g > 0.85 && uScatter < 0.05) {
            pos.x += sin(uTime * 1.6 + aPhase + pos.y * 1.4) * 0.035;
            pos.z += cos(uTime * 1.5 + aPhase + pos.x * 1.4) * 0.035;
          }

          float apexTaper = mix(1.0, 0.38, smoothstep(0.68, 0.98, aHeight));
          float brightness = (mix(0.24, 1.08, lit) * breath + igniteFlash * 1.05 + topDownWave * 1.35 + ribbonPulse * 0.68) * apexTaper;
          vec3 morphTint = mix(vec3(1.0), uShapeTint, uMorphShape);
          vColor = color * uTint * morphTint * brightness;
          vAlpha = mix(0.18, 0.96, uAwaken) * clamp(mix(0.32, 1.0, lit) + igniteFlash * 0.6, 0.0, 1.0);
          vFlare = step(0.86, fract(aPhase * 3.17)) * lit * smoothstep(0.8, 1.0, breath);

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          float ptScale = 1.0 + igniteFlash * 0.78 + topDownWave * 0.88 + ribbonPulse * 0.48 + vFlare * 0.75;
          gl_PointSize = aSize * ptScale * uPixelRatio * (198.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        varying float vAlpha;
        varying float vFlare;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          vec4 tex = texture2D(uMap, gl_PointCoord);
          // 程序化珠宝级十字星芒衍射（Anamorphic Starburst Flare）
          float crossX = exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 4.5);
          float crossY = exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 4.5);
          float starSpike = (crossX + crossY) * vFlare * 0.95;
          float a = max(tex.a, starSpike);
          if (a < 0.04) discard;
          gl_FragColor = vec4(vColor + vec3(starSpike * 0.85), a * vAlpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true
    });

    this.treePoints = new THREE.Points(geo, this.treeMaterial);
    this.scene.add(this.treePoints);
    this._rebuildMorphBuffers();
  }

  // 根据「恋人模式（3D爱心）」或「通用模式（3D六瓣雪花）」及当前收件人名更新粒子目标缓冲
  _rebuildMorphBuffers() {
    if (!this.treePoints) return;
    const total = this.totalTreeParticles;
    const shapeAttr = this.treePoints.geometry.attributes.aShapePos;
    const textAttr = this.treePoints.geometry.attributes.aTextPos;
    const isLover = this.state.mode === 'lover';
    const sampledText = sample3DTextPoints(this.state.to);

    for (let i = 0; i < total; i++) {
      const sp = isLover ? sample3DHeartPoint() : sample3DSnowflakePoint();
      shapeAttr.array[i * 3] = sp[0];
      shapeAttr.array[i * 3 + 1] = sp[1];
      shapeAttr.array[i * 3 + 2] = sp[2];

      if (sampledText.length > 0) {
        const tp = sampledText[i % sampledText.length];
        textAttr.array[i * 3] = tp[0] + (Math.random() - 0.5) * 0.06;
        textAttr.array[i * 3 + 1] = tp[1] + (Math.random() - 0.5) * 0.06;
        textAttr.array[i * 3 + 2] = tp[2];
      }
    }
    shapeAttr.needsUpdate = true;
    textAttr.needsUpdate = true;

    this.treeMaterial.uniforms.uShapeTint.value.setRGB(
      isLover ? 1.22 : 0.78,
      isLover ? 0.76 : 1.05,
      isLover ? 0.88 : 1.28
    );
  }

  // ==================== 垂弧珍珠暖光灯串 + 树心柔光柱 + 螺旋上升金砂萤火（无任何绿色实体遮挡） ====================
  _buildTreeArchitectureAndVortex() {
    this.treeCoreGroup = new THREE.Group();
    this.treeCoreGroup.scale.setScalar(0.001);
    this.scene.add(this.treeCoreGroup);

    // 1. 自然重力悬链垂弧珍珠灯串（Festooned Fairy Light Garlands）
    const wireMat = new THREE.LineBasicMaterial({
      color: 0xfad889,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending
    });
    const bulbPositions = [];
    const bulbColors = [];
    const cWarm = new THREE.Color('#fff2c2');
    const cGold = new THREE.Color('#ffd075');
    const cIce = new THREE.Color('#b0e2ff');

    for (let ring = 0; ring < 6; ring++) {
      const hBase = 0.08 + ring * 0.145;
      const festoons = 7;
      const wirePts = [];
      for (let f = 0; f <= festoons * 12; f++) {
        const frac = f / (festoons * 12);
        const localU = (f % 12) / 12;
        const sag = Math.sin(localU * Math.PI) * (0.38 - ring * 0.04);
        const h = hBase + frac * 0.09 - sag * 0.06;
        const y = this.TREE_BASE_Y + h * this.TREE_HEIGHT;
        const r = (1 - h) * this.TREE_BASE_R * 1.03 + 0.06;
        const a = frac * Math.PI * 2 + ring * 0.45;
        const pt = new THREE.Vector3(Math.cos(a) * r, y - sag, Math.sin(a) * r);
        wirePts.push(pt);

        if (f % 3 === 0) {
          bulbPositions.push(pt.x, pt.y, pt.z);
          const bc = f % 9 === 0 ? cIce : (f % 6 === 0 ? cGold : cWarm);
          bulbColors.push(bc.r, bc.g, bc.b);
        }
      }
      const wGeo = new THREE.BufferGeometry().setFromPoints(wirePts);
      this.treeCoreGroup.add(new THREE.Line(wGeo, wireMat));
    }

    const bulbGeo = new THREE.BufferGeometry();
    bulbGeo.setAttribute('position', new THREE.Float32BufferAttribute(bulbPositions, 3));
    bulbGeo.setAttribute('color', new THREE.Float32BufferAttribute(bulbColors, 3));
    const bulbMat = new THREE.PointsMaterial({
      size: 0.32,
      map: this.sharpTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    this.garlandBulbs = new THREE.Points(bulbGeo, bulbMat);
    this.treeCoreGroup.add(this.garlandBulbs);

    // 3. 树顶神圣体积光锥（法线视角柔化边缘，绝无生硬圆锥轮廓线）
    const rayGeo = new THREE.ConeGeometry(5.2, 13.8, 40, 1, true);
    this.godRayMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uIntensity: { value: 0.0 }
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vNormalW = normalize(mat3(modelMatrix) * normal);
          vViewDir = normalize(cameraPosition - wp.xyz);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec2 vUv;
        varying vec3 vNormalW;
        varying vec3 vViewDir;
        uniform float uTime;
        uniform float uIntensity;
        void main() {
          float rimFade = pow(abs(dot(normalize(vNormalW), normalize(vViewDir))), 2.6);
          float vert = pow(vUv.y, 2.1) * smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.72, vUv.y);
          float shafts = 0.6 + 0.4 * sin(vUv.x * 37.699 + uTime * 0.6);
          float alpha = rimFade * vert * shafts * 0.10 * uIntensity;
          gl_FragColor = vec4(1.0, 0.91, 0.72, alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending
    });
    const godRayMesh = new THREE.Mesh(rayGeo, this.godRayMat);
    godRayMesh.position.y = this.TREE_TOP_Y - 6.5;
    this.treeCoreGroup.add(godRayMesh);

    // 4. 3,600 颗永动螺旋湍流上升金砂萤火（Rising Vortex Embers）
    const emberCount = 3600;
    const eSeeds = new Float32Array(emberCount * 4);
    const dummyPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i++) {
      eSeeds[i * 4] = Math.random(); // 初始高度相位
      eSeeds[i * 4 + 1] = Math.random() * Math.PI * 2; // 初始角度
      eSeeds[i * 4 + 2] = 0.55 + Math.random() * 0.95; // 半径缩放
      eSeeds[i * 4 + 3] = 0.10 + Math.random() * 0.22; // 粒子尺寸
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    eGeo.setAttribute('aSeed', new THREE.BufferAttribute(eSeeds, 4));

    this.vortexMat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.sharpTex },
        uTime: { value: 0 },
        uOpacity: { value: 0.0 },
        uTint: { value: new THREE.Color(1, 1, 1) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: `
        attribute vec4 aSeed;
        uniform float uTime;
        uniform float uPixelRatio;
        varying float vLife;
        void main() {
          float h = fract(aSeed.x + uTime * 0.055);
          float angle = aSeed.y + h * 10.5 + uTime * 0.28;
          float coneR = mix(5.8, 0.65, pow(h, 0.78)) * aSeed.z;
          // 叠加流体湍流摆动
          float turbX = sin(h * 12.0 + uTime * 1.4 + aSeed.y) * 0.35;
          float turbZ = cos(h * 11.0 - uTime * 1.2 + aSeed.y) * 0.35;
          vec3 p = vec3(
            cos(angle) * coneR + turbX,
            -6.2 + h * 15.2,
            sin(angle) * coneR + turbZ
          );
          vLife = sin(h * 3.1415926);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = aSeed.w * (0.6 + vLife * 0.8) * uPixelRatio * (185.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uOpacity;
        uniform vec3 uTint;
        varying float vLife;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.04) discard;
          vec3 col = vec3(1.0, 0.88, 0.64) * uTint * 1.3;
          gl_FragColor = vec4(col, tex.a * vLife * uOpacity * 0.78);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.vortexPoints = new THREE.Points(eGeo, this.vortexMat);
    this.scene.add(this.vortexPoints);
  }

  // ==================== 微缩圣诞童话岛 + 18 件 9 大品类可点亮收集圣诞挂饰 ====================
  _buildIslandAndOrnaments() {
    this.island = new ChristmasIsland(this.TREE_BASE_Y, this.sharpTex);
    this.island.group.visible = false;
    this.scene.add(this.island.group);
    this.interactableMeshes.push(...this.island.interactables);

    this.ornamentGroup = new THREE.Group();
    this.ornamentGroup.scale.setScalar(0.001);
    this.scene.add(this.ornamentGroup);
    this.ornamentItems = [];

    const specs = [
      { kind: 'bell',     name: '鎏金丝绒圣诞铃铛', icon: '🔔', h: 0.22, a: 0.35, scale: 1.05 },
      { kind: 'bell',     name: '鎏金丝绒圣诞铃铛', icon: '🔔', h: 0.62, a: 3.45, scale: 0.94 },
      { kind: 'cane',     name: '金边红白拐杖糖',   icon: '🍬', h: 0.28, a: 1.95, scale: 1.06 },
      { kind: 'cane',     name: '金边红白拐杖糖',   icon: '🍬', h: 0.54, a: 5.05, scale: 0.96 },
      { kind: 'ginger',   name: '糖霜微笑姜饼人',   icon: '🍪', h: 0.19, a: 5.25, scale: 1.08 },
      { kind: 'ginger',   name: '糖霜微笑姜饼人',   icon: '🍪', h: 0.48, a: 2.15, scale: 0.98 },
      { kind: 'stocking', name: '毛绒白边圣诞红袜', icon: '🧦', h: 0.15, a: 2.65, scale: 1.08 },
      { kind: 'stocking', name: '毛绒白边圣诞红袜', icon: '🧦', h: 0.44, a: 0.15, scale: 0.98 },
      { kind: 'globe',    name: '微缩发光水晶球',   icon: '🔮', h: 0.34, a: 1.25, scale: 1.04 },
      { kind: 'globe',    name: '微缩发光水晶球',   icon: '🔮', h: 0.68, a: 4.35, scale: 0.92 },
      { kind: 'snow',     name: '水晶切割六瓣雪花', icon: '❄',  h: 0.38, a: 2.95, scale: 1.0 },
      { kind: 'snow',     name: '水晶切割六瓣雪花', icon: '❄',  h: 0.72, a: 5.65, scale: 0.90 },
      { kind: 'star',     name: '立体鎏金五角星',   icon: '★',  h: 0.50, a: 0.95, scale: 1.0 },
      { kind: 'star',     name: '立体鎏金五角星',   icon: '★',  h: 0.79, a: 2.55, scale: 0.88 },
      { kind: 'wreath',   name: '丰盈松果圣诞花环', icon: '🎄', h: 0.32, a: 5.95, scale: 1.05 },
      { kind: 'bauble',   name: '藤蔓金纹红彩球',   icon: '✦',  h: 0.13, a: 0.95, color: 0xd93b54, scale: 1.05 },
      { kind: 'bauble',   name: '藤蔓金纹香槟球',   icon: '✦',  h: 0.40, a: 4.55, color: 0xf2c97a, scale: 1.0 },
      { kind: 'bauble',   name: '藤蔓金纹冰蓝球',   icon: '✦',  h: 0.58, a: 1.75, color: 0x56aef5, scale: 0.95 }
    ];

    const hitGeo = new THREE.SphereGeometry(0.46, 10, 10);
    const hitMat = new THREE.MeshBasicMaterial({ visible: false });

    specs.forEach((sp, idx) => {
      const y = this.TREE_BASE_Y + sp.h * this.TREE_HEIGHT;
      const r = (1 - sp.h) * this.TREE_BASE_R * 1.04 + 0.08;
      const x = Math.cos(sp.a) * r;
      const z = Math.sin(sp.a) * r;

      const wrapper = new THREE.Group();
      wrapper.position.set(x, y, z);
      wrapper.rotation.y = Math.atan2(x, z);
      wrapper.scale.setScalar(sp.scale);

      const visual = buildChristmasOrnament(sp.kind, sp.color, this.sharpTex);
      wrapper.add(visual);

      const hitProxy = new THREE.Mesh(hitGeo, hitMat);
      const itemRef = { id: idx, wrapper, visual, kind: sp.kind, name: sp.name, icon: sp.icon, hitProxy, phase: idx * 0.9, impulse: 0, lit: false };
      hitProxy.userData = {
        type: 'ornament',
        kind: sp.kind,
        tip: `${sp.icon} [未点亮] 点击唤醒${sp.name}`,
        whisperIndex: idx,
        itemRef
      };
      wrapper.add(hitProxy);

      this.ornamentGroup.add(wrapper);
      this.interactableMeshes.push(hitProxy);
      this.ornamentItems.push(itemRef);
    });
  }

  _buildReindeerAndRibbon() {
    this.reindeer = new ThreeReindeer(this.sharpTex);
    this.reindeer.group.visible = false;
    this.reindeer.group.scale.setScalar(0.76);
    this.scene.add(this.reindeer.group);

    this.ribbonMax = 160;
    this.ribbonPositions = new Float32Array(this.ribbonMax * 3);
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.BufferAttribute(this.ribbonPositions, 3));
    rGeo.setDrawRange(0, 0);
    this.ribbonLine = new THREE.Line(
      rGeo,
      new THREE.LineBasicMaterial({
        color: 0xffdf99,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    );
    this.scene.add(this.ribbonLine);
    this.ribbonHistory = [];
  }

  _buildTopStarCrown() {
    this.crownGroup = new THREE.Group();
    this.crownGroup.position.set(0, this.TREE_TOP_Y + 0.55, 0);
    this.scene.add(this.crownGroup);

    // 精致立体黄金八芒伯利恒星冠（长短八芒切面造型）
    const starShape = new THREE.Shape();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI) / 8;
      const r = i % 2 === 0 ? (i % 4 === 0 ? 0.56 : 0.38) : 0.11;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) starShape.moveTo(x, y);
      else starShape.lineTo(x, y);
    }
    starShape.closePath();

    const starGeo = new THREE.ExtrudeGeometry(starShape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.03,
      bevelSegments: 3
    });
    starGeo.center();

    this.crownStarMat = create24KGoldMaterial(0xfff1be, 0xffcf66, 0.22);
    this.crownStarMesh = new THREE.Mesh(starGeo, this.crownStarMat);
    this.crownStarMesh.userData = { type: 'crown', tip: '✦ 点击树顶伯利恒星冠 · 变幻极光色彩并绽放流星雨' };
    this.crownGroup.add(this.crownStarMesh);
    this.interactableMeshes.push(this.crownStarMesh);

    const ringGeo1 = new THREE.TorusGeometry(1.15, 0.018, 12, 64);
    const ringGeo2 = new THREE.TorusGeometry(1.62, 0.012, 12, 64);
    this.crownRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending
    });
    this.crownRing1 = new THREE.Mesh(ringGeo1, this.crownRingMat);
    this.crownRing1.rotation.x = Math.PI * 0.46;
    this.crownRing2 = new THREE.Mesh(ringGeo2, this.crownRingMat);
    this.crownRing2.rotation.x = Math.PI * 0.54;
    this.crownGroup.add(this.crownRing1, this.crownRing2);
  }

  _buildGiftBoxes() {
    this.giftsGroup = new THREE.Group();
    this.giftsGroup.visible = false;
    this.scene.add(this.giftsGroup);

    const configs = [
      { id: 'letter',  tip: '🎁 点击拆开 · 火漆手写信与纪念日', pos: [-2.15, this.TREE_BASE_Y + 0.58, 2.25], bg: '#1e4282', accent: '#f7d88b', emissive: 0x10244a, ribbon: 0xfad887, size: 0.94 },
      { id: 'memory',  tip: '🎁 点击拆开 · 拍立得回忆画廊',     pos: [2.15, this.TREE_BASE_Y + 0.60, 2.05],  bg: '#bfa074', accent: '#fff2cc', emissive: 0x4a381e, ribbon: 0xfff3d1, size: 0.98 },
      { id: 'fortune', tip: '🎁 点击拆开 · 刮刮卡与心愿清单',   pos: [0.05, this.TREE_BASE_Y + 0.56, 3.15],  bg: '#b52240', accent: '#ffe094', emissive: 0x5c1020, ribbon: 0xffe296, size: 0.90 }
    ];

    configs.forEach((cfg) => {
      const boxGroup = new THREE.Group();
      boxGroup.position.set(...cfg.pos);

      const boxMat = createDamaskSilkBoxMaterial(cfg.bg, cfg.accent, cfg.emissive);
      const ribMat = create24KGoldMaterial(cfg.ribbon, 0x99681b, 0.24);

      const body = new THREE.Mesh(new THREE.BoxGeometry(cfg.size, cfg.size * 0.78, cfg.size), boxMat);
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(cfg.size * 1.03, cfg.size * 0.8, cfg.size * 0.15), ribMat);
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(cfg.size * 0.15, cfg.size * 0.8, cfg.size * 1.03), ribMat);
      body.userData = { type: 'gift', id: cfg.id, tip: cfg.tip };
      boxGroup.add(body, rib1, rib2);

      // 四角鎏金镶边立柱，赋予珠宝盒般精致感
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const trimCol = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, cfg.size * 0.79, 8), ribMat);
          trimCol.position.set(sx * cfg.size * 0.5, 0, sz * cfg.size * 0.5);
          boxGroup.add(trimCol);
        }
      }

      // 盒底暖金环境光晕垫，柔和融入雪面
      const baseGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: this.sharpTex, color: 0xffd98a, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      baseGlow.scale.set(cfg.size * 2.1, cfg.size * 0.7, 1);
      baseGlow.position.y = -cfg.size * 0.36;
      boxGroup.add(baseGlow);

      const lidPivot = new THREE.Group();
      lidPivot.position.set(0, cfg.size * 0.4, -cfg.size * 0.5);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(cfg.size * 1.08, cfg.size * 0.2, cfg.size * 1.08), boxMat);
      lid.position.set(0, 0.06, cfg.size * 0.5);
      const lidRib1 = new THREE.Mesh(new THREE.BoxGeometry(cfg.size * 1.1, cfg.size * 0.22, cfg.size * 0.16), ribMat);
      lidRib1.position.set(0, 0.06, cfg.size * 0.5);
      const lidRib2 = new THREE.Mesh(new THREE.BoxGeometry(cfg.size * 0.16, cfg.size * 0.22, cfg.size * 1.1), ribMat);
      lidRib2.position.set(0, 0.06, cfg.size * 0.5);

      // 盒顶饱满立体双环金色丝带蝴蝶结
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(cfg.size * 0.16, cfg.size * 0.038, 10, 20), ribMat);
        loop.scale.set(1.2, 0.78, 0.8);
        loop.position.set(side * cfg.size * 0.16, 0.24, cfg.size * 0.5);
        loop.rotation.z = side * -0.32;
        lidPivot.add(loop);
      }
      const knot = new THREE.Mesh(new THREE.SphereGeometry(cfg.size * 0.065, 12, 12), ribMat);
      knot.position.set(0, 0.2, cfg.size * 0.5);
      lidPivot.add(knot);

      lid.userData = { type: 'gift', id: cfg.id, tip: cfg.tip };
      lidPivot.add(lid, lidRib1, lidRib2);
      boxGroup.add(lidPivot);

      this.giftsGroup.add(boxGroup);
      this.interactableMeshes.push(body, lid);
      this.giftBoxes.push({ id: cfg.id, group: boxGroup, lidPivot, openTarget: 0, openCur: 0 });
    });
  }

  _buildWishStarsGroup() {
    this.wishGroup.visible = false;
    this.scene.add(this.wishGroup);
    this.state.wishes.forEach((w) => this._addWishMesh(w));
  }

  _addWishMesh(w) {
    const geo = new THREE.OctahedronGeometry(0.26, 0);
    const mat = create24KGoldMaterial(0xfff5cc, 0xffdf85, 0.85);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(w.pos[0], w.pos[1], w.pos[2]);
    mesh.userData = { type: 'wish', wish: w, tip: '★ 点击重温这颗心愿星' };
    this.wishGroup.add(mesh);
    this.interactableMeshes.push(mesh);
  }

  _launchWishStar(text) {
    const h = 0.24 + Math.random() * 0.56;
    const y = this.TREE_BASE_Y + h * this.TREE_HEIGHT;
    const r = (1 - h) * this.TREE_BASE_R * 1.06;
    const a = Math.random() * Math.PI * 2;
    const end = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const start = new THREE.Vector3(0, -5.5, 9.5);
    const ctrl = new THREE.Vector3(end.x * 1.3, y + 2.5, 7.5);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), new THREE.MeshBasicMaterial({ color: 0xfff4cc }));
    orb.position.copy(start);
    this.scene.add(orb);
    this.audio.playGiftOpen();

    this.flyingWishes.push({ text, orb, start, ctrl, end, p: 0 });
    this._recordQuest('wish');
    this._showWhisper('★ 你的心愿正化作星灯飞向圣诞树');
  }

  // ==================== 【星光八音盒 · 12 拍节奏引导音符星】 ====================
  _buildMelodyGuideStar() {
    this.melodyGuideGroup = new THREE.Group();
    this.melodyGuideGroup.visible = false;

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.38, 0),
      new THREE.MeshBasicMaterial({ color: 0xfff6d6 })
    );
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.68, 0.032, 10, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd269, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending })
    );
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(0.95, 10, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hit.userData = { type: 'melody_star', tip: '♪ 点击奏响这一拍圣诞星光音符！' };

    this.melodyGuideCore = core;
    this.melodyGuideRing = ring;
    this.melodyGuideGroup.add(core, ring, hit);
    this.scene.add(this.melodyGuideGroup);
    this.interactableMeshes.push(hit);
  }

  _placeMelodyStarForStep(step) {
    const h = 0.14 + (step / 11) * 0.74;
    const y = this.TREE_BASE_Y + h * this.TREE_HEIGHT;
    const r = (1 - h) * this.TREE_BASE_R * 1.16 + 0.35;
    // 尽量放置在面向当前相机的扇区内，免去频繁大角度转视角找星星
    const camAngle = Math.atan2(this.camera.position.x, this.camera.position.z);
    const offset = ((step % 5) - 2) * 0.38;
    const a = camAngle + offset;
    this.melodyGuideGroup.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }

  _toggleMelodyMode(forceState) {
    const next = forceState !== undefined ? forceState : !this.melodyMode;
    if (next && this.sparklerMode) this._toggleSparklerMode(false);
    this.melodyMode = next;
    document.getElementById('btn-melody').classList.toggle('active', next);

    if (next) {
      this.melodyStep = 0;
      this.morphMode = 'tree';
      this._placeMelodyStarForStep(0);
      this.melodyGuideGroup.visible = true;
      this._updateModeBanner(`♪ 星光演奏：请依次点击树上闪烁的引导星 (0 / 12)`, false);
      this.audio.playGiftOpen();
    } else {
      this.melodyGuideGroup.visible = false;
      this._hideModeBanner();
    }
  }

  _hitMelodyStar() {
    const curPos = this.melodyGuideGroup.position.clone();
    this.audio.playMelodyStep(this.melodyStep);
    this._spawnSparks(curPos, 65, 3.8, '#ffe58f', 0.9);
    this.melodyStep++;

    if (this.melodyStep >= 12) {
      this._recordQuest('melody');
      this._spawnSparks(new THREE.Vector3(0, this.TREE_TOP_Y + 0.6, 0), 220, 6.8, '#ffe59c', 2.0);
      this._spawnShockRing(this.TREE_TOP_Y + 0.5, 9.5);
      this._spawnMeteor();
      this._showWhisper('♪ 完美合奏《Jingle Bells》！漫天金色音符雨为你绽放 ✦');
      this._toggleMelodyMode(false);
    } else {
      this._placeMelodyStarForStep(this.melodyStep);
      this._updateModeBanner(`♪ 星光演奏：已点亮音符 (${this.melodyStep} / 12)`, false);
    }
  }

  // ==================== 【夜空仙女棒 · 3D 手绘星光轨迹】 ====================
  // ==================== 【夜空仙女棒 · 3D 立体常亮光绘字画】 ====================
  _toggleSparklerMode(forceState) {
    const next = forceState !== undefined ? forceState : !this.sparklerMode;
    if (next && this.melodyMode) this._toggleMelodyMode(false);
    const wasActive = this.sparklerMode;
    this.sparklerMode = next;
    this.isDrawingSparkler = false;
    this.activeStroke = null;
    this.controls.enabled = this.isInteractive && !next && !this.povRideActive;
    this.container.classList.toggle('sparkler-cursor', next);
    document.getElementById('btn-sparkler').classList.toggle('active', next);

    if (next) {
      this._updateModeBanner('✧ 仙女棒光绘：写字或画画将常亮留存在夜空', true);
      this.audio.playMagicSwirl();
    } else {
      this._hideModeBanner();
      if (wasActive && this.sparklerStrokes.length > 0) {
        this._showWhisper('✧ 星光笔迹已常亮留存，可拖动旋转视角欣赏或点击「存海报」留念');
      }
    }
  }

  _createSparklerStroke(startPt) {
    const ink = SPARKLER_INKS[this.sparklerInkKey] || SPARKLER_INKS.gold;
    const group = new THREE.Group();
    group.renderOrder = 14;

    const coreMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(ink.core[0], ink.core[1], ink.core[2])
    });
    const haloMat = new THREE.MeshBasicMaterial({
      color: ink.halo,
      transparent: true,
      opacity: 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const beadMat = new THREE.PointsMaterial({
      size: 0.25,
      map: this.sharpTex,
      color: ink.halo,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const capGeo = new THREE.SphereGeometry(0.048, 10, 10);
    const startCap = new THREE.Mesh(capGeo, coreMat);
    startCap.position.copy(startPt);
    const endCap = new THREE.Mesh(capGeo, coreMat);
    endCap.position.copy(startPt);

    const haloDotGeo = new THREE.SphereGeometry(0.115, 10, 10);
    const startHalo = new THREE.Mesh(haloDotGeo, haloMat);
    startHalo.position.copy(startPt);

    const coreMesh = new THREE.Mesh(new THREE.BufferGeometry(), coreMat);
    const haloMesh = new THREE.Mesh(new THREE.BufferGeometry(), haloMat);
    haloMesh.renderOrder = 13;
    coreMesh.renderOrder = 15;

    const beadsPoints = new THREE.Points(new THREE.BufferGeometry().setFromPoints([startPt]), beadMat);
    beadsPoints.renderOrder = 16;

    group.add(haloMesh, startHalo, coreMesh, startCap, endCap, beadsPoints);
    this.scene.add(group);

    return {
      group,
      points: [startPt.clone()],
      ink,
      coreMat,
      haloMat,
      beadMat,
      capGeo,
      haloDotGeo,
      coreMesh,
      haloMesh,
      endCap,
      beadsPoints
    };
  }

  _updateSparklerStrokeGeometry(st) {
    const pts = st.points;
    st.endCap.position.copy(pts[pts.length - 1]);
    if (pts.length < 2) return;

    const curve = new THREE.CatmullRomCurve3(pts);
    const segs = Math.min(260, Math.max(8, pts.length * 3));

    const newCoreGeo = new THREE.TubeGeometry(curve, segs, 0.046, 7, false);
    const newHaloGeo = new THREE.TubeGeometry(curve, segs, 0.112, 7, false);
    st.coreMesh.geometry.dispose();
    st.haloMesh.geometry.dispose();
    st.coreMesh.geometry = newCoreGeo;
    st.haloMesh.geometry = newHaloGeo;

    const len = curve.getLength();
    const beadCount = Math.min(200, Math.max(4, Math.floor(len / 0.11)));
    const spacedPts = curve.getSpacedPoints(beadCount);
    st.beadsPoints.geometry.dispose();
    st.beadsPoints.geometry = new THREE.BufferGeometry().setFromPoints(spacedPts);
  }

  _disposeSparklerStroke(st) {
    this.scene.remove(st.group);
    st.coreMesh.geometry.dispose();
    st.haloMesh.geometry.dispose();
    st.beadsPoints.geometry.dispose();
    st.capGeo.dispose();
    st.haloDotGeo.dispose();
    st.coreMat.dispose();
    st.haloMat.dispose();
    st.beadMat.dispose();
  }

  _undoSparklerStroke() {
    if (this.sparklerStrokes.length === 0) return;
    const last = this.sparklerStrokes.pop();
    if (this.activeStroke === last) {
      this.activeStroke = null;
      this.isDrawingSparkler = false;
    }
    this._disposeSparklerStroke(last);
  }

  _clearSparklerStrokes() {
    for (const s of this.sparklerStrokes) {
      this._disposeSparklerStroke(s);
    }
    this.sparklerStrokes = [];
    this.activeStroke = null;
    this.isDrawingSparkler = false;
  }

  _updateModeBanner(text, isSparkler) {
    const banner = document.getElementById('mode-banner');
    document.getElementById('mode-banner-text').textContent = text;
    document.getElementById('sparkler-tools').classList.toggle('hidden', !isSparkler);
    document.getElementById('btn-mode-close').textContent = isSparkler ? '完成留存' : '退出模式';
    banner.classList.remove('hidden');
  }

  _hideModeBanner() {
    document.getElementById('mode-banner').classList.add('hidden');
  }

  // ==================== 雪花与动态火花粒子系统 ====================
  _buildSnowLayers() {
    this.farSnow = this._createSnowSystem(1050, 0.18, 0.34, this.crystalSnowTex, 0.82, 36);
    this.scene.add(this.farSnow.mesh);
    this.nearSnow = this._createSnowSystem(140, 0.55, 1.05, this.softSnowTex, 0.34, 24);
    this.scene.add(this.nearSnow.mesh);
  }

  _createSnowSystem(count, minSize, maxSize, texture, opacity, spread) {
    const pos = new Float32Array(count * 3);
    const seeds = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      pos.set([(Math.random() - .5) * spread, Math.random() * 24 - 10,
        (Math.random() - .5) * spread], i * 3);
      seeds.set([Math.random() * Math.PI * 2, .65 + Math.random() * 1.15,
        minSize + Math.random() * (maxSize - minSize), Math.random() - .5], i * 4);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSnow', new THREE.BufferAttribute(seeds, 4));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: texture }, uOpacity: { value: opacity },
        uTime: { value: 0 }, uFall: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() }
      },
      vertexShader: `
        attribute vec4 aSnow;
        uniform float uTime, uFall, uPixelRatio;
        varying float vLight;
        varying vec2 vRotation;
        void main() {
          float phase = aSnow.x;
          vec3 p = position;
          p.y = mod(p.y + 10.0 - uFall * aSnow.y, 24.0) - 10.0;
          p.x += .82 * sin(.37 * uTime + .13 * p.z) + .36 * sin(.95 * uTime + phase);
          p.z += .38 * cos(.48 * uTime + phase);
          float turn = phase + aSnow.w * uTime;
          vRotation = vec2(cos(turn), sin(turn));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float depth = max(.1, -mv.z);
          vLight = smoothstep(.65, 3.8, depth) * (.78 + .22 * cos(turn))
            * smoothstep(-10.0, -8.0, p.y) * (1.0 - smoothstep(12.5, 14.0, p.y));
          gl_PointSize = clamp(aSnow.z * 180.0 / depth, 1.1, 22.0) * uPixelRatio;
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        uniform float uOpacity;
        varying float vLight;
        varying vec2 vRotation;
        void main() {
          vec2 uv = mat2(vRotation.x, vRotation.y, -vRotation.y, vRotation.x)
            * (gl_PointCoord - .5) + .5;
          if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) discard;
          float alpha = texture2D(uMap, uv).a * uOpacity * vLight;
          if (alpha < .012) discard;
          gl_FragColor = vec4(.83, .91, 1.0, alpha);
        }
      `,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending
    });
    const mesh = new THREE.Points(geo, mat);
    mesh.frustumCulled = false;
    return { mesh };
  }

  _buildDynamicParticleSystems() {
    this.maxSparks = 5600;
    this.sparkPos = new Float32Array(this.maxSparks * 3);
    this.sparkCol = new Float32Array(this.maxSparks * 3);
    this.sparkSize = new Float32Array(this.maxSparks);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.sparkPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.sparkCol, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.sparkSize, 1));
    geo.setDrawRange(0, 0);

    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uMap: { value: this.sharpTex },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
      },
      vertexShader: `
        attribute float aSize;
        varying vec3 vColor;
        uniform float uPixelRatio;
        void main() {
          vColor = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aSize * uPixelRatio * (190.0 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: `
        uniform sampler2D uMap;
        varying vec3 vColor;
        void main() {
          vec4 tex = texture2D(uMap, gl_PointCoord);
          if (tex.a < 0.05) discard;
          gl_FragColor = vec4(vColor * 1.35, tex.a);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true
    });

    this.sparkMesh = new THREE.Points(geo, mat);
    this.scene.add(this.sparkMesh);
  }

  _spawnSparks(origin, count, speed = 4.5, colorHex = '#ffe29c', upward = 1.2) {
    const c = new THREE.Color(colorHex);
    const useComet = count >= 35;
    for (let i = 0; i < count; i++) {
      if (this.burstParticles.length >= this.maxSparks) this.burstParticles.shift();
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const sp = (0.35 + Math.random() * 0.65) * speed;
      this.burstParticles.push({
        x: origin.x, y: origin.y, z: origin.z,
        vx: Math.sin(phi) * Math.cos(theta) * sp,
        vy: Math.cos(phi) * sp + upward,
        vz: Math.sin(phi) * Math.sin(theta) * sp,
        life: 1.0,
        decay: 0.42 + Math.random() * 0.42,
        size: 0.18 + Math.random() * 0.25,
        r: c.r, g: c.g, b: c.b,
        comet: useComet && (i % 2 === 0)
      });
    }
  }


  _spawnShockRing(y, maxScale = 7.5) {
    const geo = new THREE.RingGeometry(0.82, 0.96, 64);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffe4a8,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, y, 0);
    mesh.rotation.x = Math.PI / 2;
    this.scene.add(mesh);
    this.shockRings.push({ mesh, life: 1.0, maxScale });
  }

  _spawnMeteor() {
    const start = new THREE.Vector3(-16 + Math.random() * 14, 11 + Math.random() * 5, -14 - Math.random() * 10);
    const dir = new THREE.Vector3(1.15, -0.48, 0.15).normalize();
    const pts = [start.clone(), start.clone().addScaledVector(dir, -3.8)];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: 0xfff5d6, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending });
    const line = new THREE.Line(geo, mat);
    this.scene.add(line);
    this.meteors.push({ line, dir, speed: 26, life: 1.0 });
  }

  // ==================== UI 与全能定制面板事件绑定 ====================
  _bindUI() {
    const envEl = document.getElementById('intro-envelope');
    const capEl = document.getElementById('prelude-caption');

    // 初始化高分辨率 350g 棉麻洒金信封画布与逐像素法线光照 3D 宝石红烤漆火漆印
    renderLuxuryEnvelopeCanvases(
      document.getElementById('env-pocket-canvas'),
      document.getElementById('env-flap-canvas'),
      document.getElementById('env-lining-canvas')
    );
    const sealCanvas = document.getElementById('wax-seal-canvas');
    if (sealCanvas) {
      this.waxSealRenderer = new WaxLacquerSealRenderer(sealCanvas);
    }
    this.envPointer = { x: 0, y: 0, active: false };
    this._lastSealLight = { x: -0.42, y: -0.48 };

    window.addEventListener('pointermove', (e) => {
      if (this.started || !this.envelopeRevealed || this.envelopeOpening) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      this.envPointer.x = nx;
      this.envPointer.y = ny;
      this.envPointer.active = true;
      if (envEl) {
        envEl.style.setProperty('--shimmer-x', `${(50 + nx * 38).toFixed(1)}%`);
        envEl.style.setProperty('--shimmer-y', `${(48 + ny * 38).toFixed(1)}%`);
        envEl.style.transform = `translateY(-15px) rotateX(${(-ny * 4.2).toFixed(2)}deg) rotateY(${(nx * 5.2).toFixed(2)}deg)`;
      }
    });

    const sheet = document.getElementById('play-sheet');
    const options = document.getElementById('play-options');
    const mobile = matchMedia('(max-width: 760px)');
    const dock = document.getElementById('bottom-dock');
    const secondary = [...dock.querySelectorAll('.theme-dots, #btn-melody, #btn-sparkler, #btn-climb, #btn-parade, #btn-morph, #btn-replay')].map(control => {
      const anchor = document.createComment('desktop position');
      control.before(anchor);
      return { control, anchor };
    });
    const layoutDock = () => {
      if (sheet.open) sheet.close();
      for (const { control, anchor } of secondary) {
        if (mobile.matches) options.append(control);
        else anchor.after(control);
      }
    };
    layoutDock();
    mobile.addEventListener('change', layoutDock);
    document.getElementById('more-play').onclick = () => sheet.showModal();
    options.addEventListener('click', event => {
      if (event.target.closest('.dock-pill')) sheet.close();
    }, true);
    const message = document.getElementById('blessing-zh');
    const read = document.getElementById('read-message');
    const syncMessage = () => {
      const expanded = read.getAttribute('aria-expanded') === 'true';
      read.hidden = !expanded && message.scrollHeight <= message.clientHeight + 1;
    };
    new ResizeObserver(syncMessage).observe(message);
    new MutationObserver(syncMessage).observe(message, {childList: true});
    read.onclick = () => {
      const expanded = message.classList.toggle('expanded');
      read.setAttribute('aria-expanded', String(expanded));
      read.textContent = expanded ? '收起祝福' : '展开祝福';
    };
    const openEnvelopeAndEnter = () => {
      if (this.started || this.envelopeOpening) return;
      this.envelopeRevealed = true;
      this.envelopeOpening = true;
      this.envelopeOpenProgress = 0;
      this._gateFading = false;

      if (envEl) envEl.style.transform = '';
      envEl.classList.remove('forming');
      envEl.classList.add('is-opening');
      if (capEl) capEl.textContent = '✦ 火漆已启 · 正在步入为你点亮的圣诞星夜…';

      if (!this.audio.muted) this.audio.startBgm();
      this.audio.playEnvelopeUnseal();
      this._spawnSparks(new THREE.Vector3(0, 0.22, 1.2), 75, 4.2, '#ffe399', 0.85);
      this._spawnSparks(new THREE.Vector3(0, 0.22, 1.2), 36, 3.6, '#ff5c72', 0.65);
    };
    document.getElementById('quiet-open').onclick = () => {
      if (this.envelopeOpening || this.started) return;
      this.audio.muted = true;
      document.getElementById('btn-audio').classList.remove('active');
      document.getElementById('audio-icon').textContent = '✕';
      openEnvelopeAndEnter();
    };
    envEl.addEventListener('click', openEnvelopeAndEnter);
    envEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openEnvelopeAndEnter();
      }
    });

    document.getElementById('btn-audio').addEventListener('click', (e) => {
      const playing = this.audio.toggleBgm();
      e.currentTarget.classList.toggle('active', playing);
      document.getElementById('audio-icon').textContent = playing ? '♪' : '✕';
    });

    document.getElementById('btn-skip').addEventListener('click', () => this._jumpToInteractive());
    document.getElementById('btn-replay').addEventListener('click', () => {
      this.audio.playStarAwaken();
      this._resetStory();
    });

    // 底部主控按钮
    document.getElementById('btn-open-gift').addEventListener('click', () => this._openGiftExperience('letter'));
    document.getElementById('btn-melody').addEventListener('click', () => this._toggleMelodyMode());
    document.getElementById('btn-sparkler').addEventListener('click', () => this._toggleSparklerMode());
    document.getElementById('btn-parade').addEventListener('click', () => this._startReindeerParade(true));
    document.getElementById('btn-climb').addEventListener('click', () => this._startClimbReplay());
    document.getElementById('btn-climb-exit').addEventListener('click', () => this._exitClimbReplay());
    document.getElementById('btn-pov-exit').addEventListener('click', () => this._exitPovRide());
    document.getElementById('btn-morph').addEventListener('click', () => this._cycleMorphMode());

    // 玩法横幅按钮与仙女棒工具栏
    document.querySelectorAll('.ink-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        const inkKey = dot.dataset.ink;
        if (!SPARKLER_INKS[inkKey]) return;
        this.sparklerInkKey = inkKey;
        document.querySelectorAll('.ink-dot').forEach((d) => d.classList.toggle('active', d === dot));
        this.audio.playHarpNote(0.72);
        this._showWhisper(`✧ 仙女棒已切换为「${SPARKLER_INKS[inkKey].name}」`);
      });
    });
    document.getElementById('btn-sparkler-undo').addEventListener('click', () => {
      if (this.sparklerStrokes.length === 0) return;
      this._undoSparklerStroke();
      this._showWhisper('↶ 已撤销上一笔');
    });
    document.getElementById('btn-mode-action').addEventListener('click', () => {
      this._clearSparklerStrokes();
      this._showWhisper('✧ 已清空夜空仙女棒笔迹');
    });
    document.getElementById('btn-mode-close').addEventListener('click', () => {
      if (this.melodyMode) this._toggleMelodyMode(false);
      if (this.sparklerMode) this._toggleSparklerMode(false);
    });

    // 4 套色调切换
    document.querySelectorAll('.theme-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        const key = dot.dataset.theme;
        const theme = COLOR_THEMES[key];
        if (!theme) return;
        this.currentThemeKey = key;
        this.targetTint.copy(theme.tint);
        this.scene.fog.color.setHex(theme.fog);
        document.querySelectorAll('.theme-dot').forEach((d) => d.classList.toggle('active', d === dot));
        this.audio.playMagicSwirl();
        this._spawnSparks(new THREE.Vector3(0, 1.5, 0), 75, 4.5, theme.spark, 1.0);
        this._showWhisper(`✦ 已切换为「${theme.name}」`);
      });
    });

    // 许愿星灯
    document.getElementById('btn-wish').addEventListener('click', () => {
      document.getElementById('wish-modal').classList.remove('hidden');
      document.getElementById('input-wish').focus();
    });
    document.getElementById('btn-launch-wish').addEventListener('click', () => {
      const inp = document.getElementById('input-wish');
      const txt = inp.value.trim();
      if (!txt) { this._showWhisper('先写下一句心愿吧 ✦'); return; }
      inp.value = '';
      document.getElementById('wish-modal').classList.add('hidden');
      this._launchWishStar(txt);
    });

    // 圣诞邮筒纸飞机寄信
    document.getElementById('btn-send-plane').addEventListener('click', () => {
      const inp = document.getElementById('input-mail');
      const txt = inp.value.trim();
      if (!txt) { this._showWhisper('写下一句悄悄话再寄出吧 📮'); return; }
      const now = new Date();
      this.state.mails.unshift({
        text: txt,
        time: `${now.getMonth() + 1}月${now.getDate()}日 ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      });
      this._saveState();
      inp.value = '';
      document.getElementById('mailbox-modal').classList.add('hidden');
      const launchPos = this.island.launchPaperPlane();
      this._spawnSparks(launchPos, 60, 3.4, '#ffe59c', 1.4);
      this.audio.playPaperPlane();
      this._recordQuest('mailbox');
      this._showWhisper('📮 悄悄话已折成金色纸飞机，正盘旋飞向冬夜星空！');
    });

    // 挂饰点亮寻宝指引徽章 + 探索彩蛋徽章
    document.getElementById('ornament-badge').addEventListener('click', () => {
      const totalOrn = this.ornamentItems.length;
      const remaining = totalOrn - this.litOrnaments.size;
      if (remaining <= 0) {
        this._showWhisper(`🔔 ${totalOrn} 件圣诞挂饰已全部点亮，整棵树都在为你闪耀！`);
      } else {
        this.unlitRadarTimer = 3.8;
        this.audio.playHarpNote(0.8);
        this._showWhisper(`🔍 已用冰蓝光环闪烁标出剩余 ${remaining} 件未点亮挂饰（可拖拽旋转树身寻找）`);
      }
    });

    document.getElementById('quest-badge').addEventListener('click', () => {
      if (this.finaleTriggered) this._triggerFinaleShow();
      else this._showWhisper('✦ 探索礼盒、挂饰、星光演奏、仙女棒、乘鹿或邮筒，集齐 5 项解锁终极秀！');
    });

    // 全能定制面板
    this._customizerReturnGiftTab = null;
    document.getElementById('btn-customize').addEventListener('click', () => this._openCustomizer(null, null));
    document.getElementById('btn-edit-from-letter').addEventListener('click', () => {
      document.getElementById('gift-modal').classList.add('hidden');
      this._openCustomizer('anniv-year', 'letter');
    });
    document.getElementById('btn-edit-coupons').addEventListener('click', () => {
      document.getElementById('gift-modal').classList.add('hidden');
      this._openCustomizer('input-coupons', 'fortune');
    });

    // 纪念日年/月/日输入实时预览与一键清空
    ['anniv-year', 'anniv-month', 'anniv-day'].forEach((id) => {
      document.getElementById(id).addEventListener('input', () => this._updateAnnivLivePreview());
    });
    document.getElementById('btn-clear-anniv').addEventListener('click', () => {
      document.getElementById('anniv-year').value = '';
      document.getElementById('anniv-month').value = '';
      document.getElementById('anniv-day').value = '';
      this._updateAnnivLivePreview();
      this._showWhisper('✦ 已清空纪念日（礼盒信笺将不显示纪念日印章）');
    });

    document.querySelectorAll('.mode-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.preset;
        this._applyPresetMode(mode, true);
        this._populateCustomizerInputs();
        document.getElementById('share-link-panel').classList.add('hidden');
        this._showWhisper(`✦ 已切换为「${MODE_PRESETS[mode].modeLabel}」预设文案`);
      });
    });

    document.getElementById('btn-reset-preset').addEventListener('click', () => {
      this._applyPresetMode(this.state.mode, true);
      this._populateCustomizerInputs();
      document.getElementById('share-link-panel').classList.add('hidden');
      this._showWhisper('✦ 已恢复当前模式的默认浪漫文案');
    });

    document.getElementById('btn-preview-custom').addEventListener('click', () => {
      this._saveFromCustomizerInputs();
      document.getElementById('customize-modal').classList.add('hidden');

      // 若仍在开场动画前段，直接跳转至完整交互态以便立即看到定制的主祝福语与礼盒
      if (!this.isInteractive) {
        this._jumpToInteractive();
      }

      // 若从手写信或刮刮卡跳转进入定制，保存后自动回到对应礼盒页签立即预览效果
      if (this._customizerReturnGiftTab) {
        const tab = this._customizerReturnGiftTab;
        this._customizerReturnGiftTab = null;
        document.getElementById('gift-modal').classList.remove('hidden');
        this._switchGiftTab(tab);
      }
      this._showWhisper('✦ 专属定制内容已保存并实时生效！');
    });

    const copyTextRobust = async (text) => {
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch { /* fallback below */ }
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch {
        return false;
      }
    };

    const preview = isPreviewAddress(new URL(location.href));
    const publish = document.getElementById('publish-url');
    document.getElementById('publish-field').classList.toggle('hidden', !preview);
    try {
      publish.value = localStorage.getItem('xmas:publish-base') || '';
    } catch { /* ignore */ }
    publish.oninput = () => publish.setCustomValidity('');
    document.getElementById('new-card').onclick = () => {
      this._saveFromCustomizerInputs();
      const fresh = new URL(location.pathname, location.origin);
      fresh.searchParams.set('card', newCardId());
      location.assign(fresh);
    };
    const presentShareLink = async (shareStr) => {
      const panel = document.getElementById('share-link-panel');
      const outInput = document.getElementById('share-link-output');
      const statusEl = document.getElementById('share-link-status');
      panel.classList.remove('hidden');
      outInput.value = shareStr;
      outInput.focus();
      outInput.select();
      let copied = false;
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      if (!copied) copied = await copyTextRobust(shareStr);
      const longLink = shareStr.length > 1800;
      if (copied) {
        statusEl.textContent = longLink
          ? '✓ 链接已复制。它偏长，发到微信后请让对方在浏览器里打开确认。'
          : '✓ 专属分享链接已复制。对方打开后可以看到文字，以及已经上传到贺卡站点的照片。';
        this._showWhisper(longLink ? '✦ 链接已复制，但偏长，建议先用浏览器打开确认' : '✦ 专属分享链接已复制，快发给 TA 吧！');
      } else {
        statusEl.textContent = '✦ 专属链接已生成并全选，按 Ctrl+C 即可复制：';
        this._showWhisper('✦ 专属链接已在下方框内全选，按 Ctrl+C 即可复制');
      }
    };
    const generateAndCopyShareUrl = async (baseHref, { allowPrivate = false } = {}) => {
      this._saveFromCustomizerInputs();
      let url;
      try {
        url = new URL(baseHref);
        if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) throw new Error();
        if (!allowPrivate && isPreviewAddress(url)) throw new Error();
      } catch {
        publish.setCustomValidity('请填写已经部署、可供收件人访问的 http 或 https 页面地址。');
        publish.reportValidity();
        document.getElementById('publish-field').classList.remove('hidden');
        return;
      }
      url.search = '';
      url.hash = '';
      url.searchParams.set('card', this.cardId);
      url.searchParams.set('d', await packShare(this._buildSharePayload()));
      if (!allowPrivate) {
        try { localStorage.setItem('xmas:publish-base', url.origin + url.pathname); } catch { /* ignore */ }
      }
      await presentShareLink(url.toString());
    };

    document.getElementById('btn-copy-share').addEventListener('click', () => {
      generateAndCopyShareUrl(preview ? publish.value.trim() : location.href);
    });
    document.getElementById('btn-copy-lan').addEventListener('click', () => {
      if (!this._lanOrigin) {
        this._showWhisper('请先用 start.bat 启动贺卡，再发给同一 Wi-Fi 的手机');
        return;
      }
      generateAndCopyShareUrl(this._lanOrigin, { allowPrivate: true });
    });
    document.getElementById('btn-re-copy-url').addEventListener('click', async () => {
      const current = document.getElementById('share-link-output').value.trim();
      if (!current) return;
      await presentShareLink(current);
    });
    this._detectLanShare();

    // 自定义背景音乐上传 / 恢复内置钢琴曲
    document.getElementById('btn-upload-bgm').addEventListener('click', () => {
      document.getElementById('bgm-file-input').click();
    });
    document.getElementById('bgm-file-input').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      await saveCustomBgmToDB(this.trackKey, file, file.name);
      this.state.bgmUrl = '';
      this._saveState();
      document.getElementById('input-bgm-url').value = '';
      const objUrl = URL.createObjectURL(file);
      this.audio.setCustomBgm(objUrl, file.name, true, () => {
        this._syncBgmLabel();
        this._showWhisper('♪ 音频解码失败，已自动切回内置圣诞钢琴曲');
      });
      this._syncBgmLabel();
      this._showWhisper(`♪ 已替换背景音乐：${file.name}`);
      e.target.value = '';
    });
    document.getElementById('btn-reset-bgm').addEventListener('click', async () => {
      await clearCustomBgmFromDB(this.trackKey);
      this.state.bgmUrl = '';
      this._saveState();
      document.getElementById('input-bgm-url').value = '';
      this.audio.clearCustomBgm();
      this._syncBgmLabel();
      this._showWhisper('♪ 已恢复内置圣诞钢琴曲（Silent Night）');
    });

    document.getElementById('btn-snapshot').addEventListener('click', () => this._savePoster());

    document.querySelectorAll('[data-close]').forEach((b) => {
      b.addEventListener('click', () => document.getElementById(b.dataset.close).classList.add('hidden'));
    });
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => { if (e.target === bg) bg.classList.add('hidden'); });
    });

    // ---- 浮层与弹窗的键盘 / 无障碍管理 ----
    // .hidden 只改 opacity 与 pointer-events，元素仍留在 Tab 焦点序列里：
    // 键盘用户会一路 Tab 进看不见的弹窗按钮。这里统一给隐藏容器加 inert，
    // 并在弹窗打开时把焦点送进去、关闭时还原给触发它的按钮。
    const modalOpeners = new WeakMap();
    const watchLayer = (el, isModal) => {
      const apply = () => {
        const hidden = el.classList.contains('hidden');
        if (hidden) {
          el.setAttribute('inert', '');
          if (!isModal) return;
          const opener = modalOpeners.get(el);
          modalOpeners.delete(el);
          // 另一个弹窗已经顶上来时不要把焦点抢回去（例如「礼盒 → 定制面板」的切换）
          if (document.querySelector('.modal-backdrop:not(.hidden)')) return;
          if (opener && document.contains(opener) && typeof opener.focus === 'function') {
            opener.focus({ preventScroll: true });
          }
          return;
        }
        el.removeAttribute('inert');
        if (!isModal) return;
        const active = document.activeElement;
        modalOpeners.set(el, active && active !== document.body ? active : null);
        window.setTimeout(() => {
          if (el.classList.contains('hidden')) return;
          if (el.contains(document.activeElement)) return;   // 调用方已自行指定焦点
          // 优先把焦点交给第一个可见的输入框，其次主按钮，最后才是关闭按钮
          const visible = (node) => node && node.getClientRects().length > 0;
          const first = [
            el.querySelector('.modal-card textarea'),
            el.querySelector('.modal-card input:not([type="hidden"])'),
            el.querySelector('.modal-card .gold-btn'),
            el.querySelector('.modal-card [data-close]')
          ].find(visible);
          if (first) first.focus({ preventScroll: true });
        }, 90);
      };
      apply();
      new MutationObserver(apply).observe(el, { attributes: true, attributeFilter: ['class'] });
    };
    document.querySelectorAll('.modal-backdrop').forEach((bg) => watchLayer(bg, true));
    ['top-hud', 'bottom-dock', 'progress-stack', 'mode-banner', 'explore-tip', 'blessing-layer']
      .map((id) => document.getElementById(id))
      .filter(Boolean)
      .forEach((el) => watchLayer(el, false));

    // Esc 关闭最上层弹窗（原生 <dialog> 的「更多玩法」自带 Esc，无需处理）
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      const open = [...document.querySelectorAll('.modal-backdrop:not(.hidden)')];
      if (!open.length) return;
      e.preventDefault();
      open[open.length - 1].classList.add('hidden');
    });
  }

  _openCustomizer(focusId, returnGiftTab = null) {
    this._customizerReturnGiftTab = returnGiftTab;
    document.getElementById('share-link-panel').classList.add('hidden');
    this._populateCustomizerInputs();
    document.getElementById('customize-modal').classList.remove('hidden');
    if (focusId) {
      const field = document.getElementById(focusId);
      const group = field?.closest('details');
      if (group) group.open = true;
      window.setTimeout(() => field?.focus(), 80);
    }
  }

  _readAnnivFromYMDInputs() {
    const yStr = document.getElementById('anniv-year').value.trim();
    const mStr = document.getElementById('anniv-month').value.trim();
    const dStr = document.getElementById('anniv-day').value.trim();
    if (!yStr && !mStr && !dStr) return '';

    const y = clamp(parseInt(yStr, 10) || new Date().getFullYear(), 1900, 2100);
    const m = clamp(parseInt(mStr, 10) || 1, 1, 12);
    const maxDay = new Date(y, m, 0).getDate();
    const d = clamp(parseInt(dStr, 10) || 1, 1, maxDay);
    return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  _updateAnnivLivePreview() {
    const previewEl = document.getElementById('anniv-live-preview');
    if (!previewEl) return;
    const annivStr = this._readAnnivFromYMDInputs();
    if (!annivStr) {
      previewEl.textContent = '（未填写 · 不显示纪念日印章）';
      return;
    }
    const [y, m, d] = annivStr.split('-').map(Number);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(y, m - 1, d);
    const diffDays = Math.round((today - target) / 86400000);
    if (diffDays >= 0) {
      previewEl.textContent = `（信笺印章：相伴第 ${diffDays + 1} 天 ♥）`;
    } else {
      previewEl.textContent = `（信笺印章：距纪念日还有 ${Math.abs(diffDays)} 天）`;
    }
  }

  _populateCustomizerInputs() {
    document.querySelectorAll('.mode-preset-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.preset === this.state.mode);
    });
    document.getElementById('input-to').value = this.state.to;
    document.getElementById('input-from').value = this.state.from;
    document.getElementById('input-msg').value = this.state.msg;

    if (this.state.anniversary && this.state.anniversary.includes('-')) {
      const [y, m, d] = this.state.anniversary.split('-');
      document.getElementById('anniv-year').value = y || '';
      document.getElementById('anniv-month').value = m ? String(parseInt(m, 10)) : '';
      document.getElementById('anniv-day').value = d ? String(parseInt(d, 10)) : '';
    } else {
      document.getElementById('anniv-year').value = '';
      document.getElementById('anniv-month').value = '';
      document.getElementById('anniv-day').value = '';
    }
    this._updateAnnivLivePreview();

    const preset = MODE_PRESETS[this.state.mode];
    document.getElementById('input-bgm-url').value = this.state.bgmUrl || '';
    this._syncBgmLabel();
    document.getElementById('input-letter-title').value = this.state.letterTitle || preset.letterTitle;
    document.getElementById('input-letter-body').value = this.state.letterParagraphs.join('\n');
    document.getElementById('input-coupons').value = this.state.coupons
      .map((c) => `${c.title}｜${c.desc}`)
      .join('\n');
    document.getElementById('input-checklist').value = (this.state.checklist || preset.checklist).join('\n');
  }

  _saveFromCustomizerInputs() {
    const preset = MODE_PRESETS[this.state.mode];
    this.state.to = document.getElementById('input-to').value.trim() || preset.to;
    this.state.from = document.getElementById('input-from').value.trim() || preset.from;
    this.state.msg = document.getElementById('input-msg').value.trim() || preset.msg;
    this.state.anniversary = this._readAnnivFromYMDInputs();
    const newBgmUrl = document.getElementById('input-bgm-url').value.trim();
    if (newBgmUrl !== (this.state.bgmUrl || '')) {
      this.state.bgmUrl = newBgmUrl;
      if (newBgmUrl) {
        clearCustomBgmFromDB(this.trackKey);
        const shortName = newBgmUrl.split('/').pop()?.split('?')[0] || '自定义外链音乐';
        this.audio.setCustomBgm(newBgmUrl, shortName, false, () => {
          this._syncBgmLabel();
          this._showWhisper('♪ 外链音频加载失败，已自动切回内置圣诞钢琴曲');
        });
      } else if (!this.audio.isObjectUrl) {
        this.audio.clearCustomBgm();
      }
      this._syncBgmLabel();
    }
    this.state.letterTitle = document.getElementById('input-letter-title').value.trim() || preset.letterTitle;

    const rawLetter = document.getElementById('input-letter-body').value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawLetter.length > 0) this.state.letterParagraphs = rawLetter;

    const rawCoupons = document.getElementById('input-coupons').value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .map(parseCouponLine);
    if (rawCoupons.length > 0) {
      this.state.coupons = rawCoupons;
      this.couponIdx = 0;
    }

    const rawChecklist = document.getElementById('input-checklist').value
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    if (rawChecklist.length > 0) {
      this.state.checklist = rawChecklist;
    }

    this._saveState();
    this._rebuildMorphBuffers();
    this._syncTextAndModeUI();
    this._refreshAllGiftPanes();
  }

  async _initCustomBgm() {
    // 1. 优先使用 URL 或已保存的外链 / 同目录音频路径
    if (this.state.bgmUrl) {
      const label = this.state.bgmUrl.split('/').pop()?.split('?')[0] || '自定义音乐';
      this.audio.setCustomBgm(this.state.bgmUrl, label, false, () => this._syncBgmLabel());
      this._syncBgmLabel();
      return;
    }

    // 2. 其次恢复用户通过定制面板上传并保存在本地 IndexedDB 的音乐文件
    const savedTrack = await loadCustomBgmFromDB(this.trackKey);
    if (savedTrack?.blob) {
      const objUrl = URL.createObjectURL(savedTrack.blob);
      this.audio.setCustomBgm(objUrl, savedTrack.name || '本地上传音乐', true, () => this._syncBgmLabel());
      this._syncBgmLabel();
      return;
    }

    // 3. 若同目录下放置了 bgm.mp3，自动识别并优先播放
    try {
      const res = await fetch('./bgm.mp3', { method: 'HEAD' });
      if (res.ok) {
        this.audio.setCustomBgm('./bgm.mp3', 'bgm.mp3（同目录音频）', false, () => this._syncBgmLabel());
      }
    } catch { /* ignore */ }
    this._syncBgmLabel();
  }

  _syncBgmLabel() {
    const el = document.getElementById('bgm-current-name');
    if (!el) return;
    el.textContent = this.audio.customBgmName
      ? `（当前：${this.audio.customBgmName}）`
      : '（当前：内置圣诞钢琴曲）';
  }

  _syncTextAndModeUI() {
    const isLover = this.state.mode === 'lover';
    document.getElementById('gate-to-name').textContent = this.state.to;
    document.getElementById('blessing-to').textContent = this.state.to;
    document.getElementById('blessing-from').textContent = this.state.from;
    document.getElementById('blessing-zh').textContent = this.state.msg;
    document.getElementById('hud-mode-pill').textContent = isLover ? '♥ 恋人挚爱版' : '❄ 通用祝福版';

    const morphBtn = document.getElementById('btn-morph');
    if (this.morphMode === 'tree') {
      morphBtn.textContent = isLover ? '♥ 幻化爱心' : '❄ 幻化雪花';
    }
  }

  // ==================== 三合一深度互动礼盒内部组件（手写信 / 拍立得画廊 / 涂抹刮刮卡 / Checklist） ====================
  _bindGiftInteractiveWidgets() {
    // Tab 切换
    document.querySelectorAll('.gift-tab').forEach((tab) => {
      tab.addEventListener('click', () => this._switchGiftTab(tab.dataset.gift));
    });

    // 拍立得左右翻页 & 上传 & 改写注脚
    document.getElementById('btn-polaroid-prev').addEventListener('click', () => {
      this.polaroidIdx = (this.polaroidIdx - 1 + this.state.polaroids.length) % this.state.polaroids.length;
      this.audio.playHarpNote(0.45);
      this._renderPolaroidGallery();
    });
    document.getElementById('btn-polaroid-next').addEventListener('click', () => {
      this.polaroidIdx = (this.polaroidIdx + 1) % this.state.polaroids.length;
      this.audio.playHarpNote(0.65);
      this._renderPolaroidGallery();
    });
    document.getElementById('polaroid-photo').addEventListener('click', () => {
      document.getElementById('polaroid-file').click();
    });
    document.getElementById('polaroid-file').addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const index = this.polaroidIdx;
      try {
        const blob = await compressPhoto(file);
        await saveCardPhoto(this.cardId, index, blob);
        let sharePath = '';
        try {
          sharePath = await publishCardPhoto(this.cardId, index, blob);
        } catch { /* 服务器未启动时仍保留在本机 */ }
        const previous = this.state.polaroids[index].photoUrl;
        if (typeof previous === 'string' && previous.startsWith('blob:')) URL.revokeObjectURL(previous);
        this.state.polaroids[index].sharePath = sharePath;
        this.state.polaroids[index].photoUrl = sharePath || URL.createObjectURL(blob);
        this.state.polaroids[index].hasPhoto = true;
        this._saveState();
        this._renderPolaroidGallery();
        this.audio.playGiftOpen();
        if (!sharePath) {
          this._showWhisper('照片已留在这台浏览器。请用 start.bat 打开贺卡后重新选一次，对方才能看到');
        }
      } catch {
        this._showWhisper('这张照片没有保存成功，请换一张较小的图片再试');
      }
      e.target.value = '';
    });
    document.getElementById('polaroid-note-input').addEventListener('input', (e) => {
      this.state.polaroids[this.polaroidIdx].note = e.target.value;
      this._saveState();
      this._autoGrowPolaroidNote();
    });

    // 刮刮卡涂层涂抹交互
    const sCanvas = document.getElementById('scratch-canvas');
    const sCtx = sCanvas.getContext('2d', { willReadFrequently: true });
    let scratching = false;

    const scratchAt = (clientX, clientY) => {
      if (this.scratchRevealed) return;
      const rect = sCanvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * sCanvas.width;
      const y = ((clientY - rect.top) / rect.height) * sCanvas.height;

      sCtx.globalCompositeOperation = 'destination-out';
      sCtx.beginPath();
      sCtx.arc(x, y, 22, 0, Math.PI * 2);
      sCtx.fill();

      // 检测刮开面积超过 42% 即自动华丽揭晓
      const pixels = sCtx.getImageData(0, 0, sCanvas.width, sCanvas.height).data;
      let clearCount = 0;
      const sampleStep = 16;
      for (let i = 3; i < pixels.length; i += 4 * sampleStep) {
        if (pixels[i] < 64) clearCount++;
      }
      const ratio = clearCount / (pixels.length / (4 * sampleStep));
      if (ratio > 0.42) {
        this.scratchRevealed = true;
        sCanvas.classList.add('revealed');
        this.audio.playScratchReveal();
        this._recordQuest('scratch');
      }
    };

    sCanvas.addEventListener('pointerdown', (e) => {
      scratching = true;
      scratchAt(e.clientX, e.clientY);
    });
    window.addEventListener('pointermove', (e) => {
      if (scratching) scratchAt(e.clientX, e.clientY);
    });
    window.addEventListener('pointerup', () => { scratching = false; });

    document.getElementById('btn-next-coupon').addEventListener('click', () => {
      this.couponIdx = (this.couponIdx + 1) % this.state.coupons.length;
      this.audio.playHarpNote(0.7);
      this._resetScratchCard();
    });
  }

  _switchGiftTab(tabKey) {
    document.querySelectorAll('.gift-tab').forEach((t) => t.classList.toggle('active', t.dataset.gift === tabKey));
    document.getElementById('gift-pane-letter').classList.toggle('hidden', tabKey !== 'letter');
    document.getElementById('gift-pane-memory').classList.toggle('hidden', tabKey !== 'memory');
    document.getElementById('gift-pane-fortune').classList.toggle('hidden', tabKey !== 'fortune');

    if (tabKey === 'letter') this._renderLetterPane();
    else if (tabKey === 'memory') this._renderPolaroidGallery();
    else if (tabKey === 'fortune') {
      this._resetScratchCard();
      this._renderChecklist();
    }
  }

  _renderLetterPane() {
    const preset = MODE_PRESETS[this.state.mode];
    document.getElementById('letter-title').textContent = this.state.letterTitle || preset.letterTitle;
    const container = document.getElementById('letter-paragraphs');
    container.textContent = '';
    this.state.letterParagraphs.forEach((p, idx) => {
      const pEl = document.createElement('p');
      pEl.style.animationDelay = `${idx * 0.12}s`;
      pEl.textContent = p;
      container.appendChild(pEl);
    });
    document.getElementById('letter-sign').textContent = `—— ${this.state.from}`;

    // 计算纪念日天数 & 圣诞夜倒计时
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const annivStamp = document.getElementById('anniv-stamp');

    if (this.state.anniversary) {
      const parts = this.state.anniversary.split('-').map(Number);
      if (parts.length === 3 && parts[0]) {
        const annivDate = new Date(parts[0], parts[1] - 1, parts[2]);
        const diffDays = Math.round((today - annivDate) / 86400000);
        annivStamp.style.display = 'flex';
        if (diffDays >= 0) {
          document.getElementById('anniv-label').textContent = `自 ${this.state.anniversary} 相伴`;
          document.getElementById('anniv-days').textContent = `第 ${diffDays + 1} 天 ♥`;
        } else {
          document.getElementById('anniv-label').textContent = `距 ${this.state.anniversary} 纪念日`;
          document.getElementById('anniv-days').textContent = `还有 ${Math.abs(diffDays)} 天`;
        }
      } else {
        annivStamp.style.display = 'none';
      }
    } else {
      annivStamp.style.display = 'none';
    }

    let xmas = new Date(today.getFullYear(), 11, 25);
    if (today > xmas) xmas = new Date(today.getFullYear() + 1, 11, 25);
    const xmasDiff = Math.round((xmas - today) / 86400000);
    document.getElementById('xmas-countdown-label').textContent = `${xmas.getFullYear()} 圣诞星夜`;
    document.getElementById('xmas-countdown-val').textContent = xmasDiff === 0 ? '✦ 今夜圣诞快乐 ✦' : `倒计时 ${xmasDiff} 天`;
  }

  _renderPolaroidGallery() {
    const item = this.state.polaroids[this.polaroidIdx % this.state.polaroids.length];
    const photoEl = document.getElementById('polaroid-photo');
    const iconEl = document.getElementById('polaroid-icon');

    if (item.photoUrl) {
      photoEl.style.backgroundImage = `url('${item.photoUrl}')`;
      iconEl.style.display = 'none';
      photoEl.classList.add('has-photo');   // 有照片时收起「点击上传照片」标签，不再遮挡画面
    } else {
      photoEl.style.backgroundImage = item.gradient;
      iconEl.style.display = 'block';
      iconEl.textContent = item.icon;
      photoEl.classList.remove('has-photo');
    }

    document.getElementById('polaroid-caption').textContent = item.caption;
    document.getElementById('polaroid-note-input').value = item.note;
    this._autoGrowPolaroidNote();
    document.getElementById('polaroid-index-text').textContent = `${this.polaroidIdx + 1} / ${this.state.polaroids.length}`;
  }

  // 注记是可换行的 textarea：按内容高度自适应，避免折到第二行后被裁掉
  _autoGrowPolaroidNote() {
    const el = document.getElementById('polaroid-note-input');
    if (!el || el.offsetParent === null) return;   // 面板隐藏时量不到真实高度
    el.style.height = 'auto';
    // scrollHeight 不含边框，而 border-box 下的 height 含边框，差值要补回去（否则末行被裁 2px）
    el.style.height = (el.scrollHeight + (el.offsetHeight - el.clientHeight)) + 'px';
  }

  _resetScratchCard() {
    const coupon = this.state.coupons[this.couponIdx % this.state.coupons.length];
    document.getElementById('coupon-title').textContent = coupon.title;
    document.getElementById('coupon-desc').textContent = coupon.desc;

    this.scratchRevealed = false;
    const sCanvas = document.getElementById('scratch-canvas');
    sCanvas.classList.remove('revealed');
    const ctx = sCanvas.getContext('2d', { willReadFrequently: true });

    ctx.globalCompositeOperation = 'source-over';
    const grad = ctx.createLinearGradient(0, 0, sCanvas.width, sCanvas.height);
    grad.addColorStop(0, '#d8b26e');
    grad.addColorStop(0.5, '#f5deac');
    grad.addColorStop(1, '#c99e57');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, sCanvas.width, sCanvas.height);

    // 细微星砂纹理
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    for (let i = 0; i < 65; i++) {
      ctx.fillRect(Math.random() * sCanvas.width, Math.random() * sCanvas.height, 2, 2);
    }

    ctx.fillStyle = '#2b1e0f';
    ctx.font = '500 14px "Noto Serif SC", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('✦ 用手指或鼠标涂抹刮开你的圣诞福利 ✦', sCanvas.width / 2, sCanvas.height / 2);
  }

  _renderChecklist() {
    const preset = MODE_PRESETS[this.state.mode];
    const items = (this.state.checklist && this.state.checklist.length > 0) ? this.state.checklist : preset.checklist;
    const listEl = document.getElementById('winter-checklist');
    listEl.textContent = '';

    items.forEach((label, idx) => {
      const key = `${this.state.mode}-${idx}`;
      const isDone = this.state.checkedItems.includes(key);
      const li = document.createElement('li');
      li.className = `checklist-item ${isDone ? 'done' : ''}`;
      // Build DOM nodes explicitly: label comes from user config / URL share
      // params and must never be parsed as markup.
      const checkBox = document.createElement('span');
      checkBox.className = 'check-box';
      if (isDone) checkBox.textContent = '✓';
      const labelSpan = document.createElement('span');
      labelSpan.textContent = label;
      li.append(checkBox, labelSpan);
      li.addEventListener('click', () => {
        const pos = this.state.checkedItems.indexOf(key);
        if (pos >= 0) {
          this.state.checkedItems.splice(pos, 1);
        } else {
          this.state.checkedItems.push(key);
          this.audio.playScratchReveal();
        }
        this._saveState();
        this._renderChecklist();
      });
      listEl.appendChild(li);
    });

    const doneCount = items.filter((_, idx) => this.state.checkedItems.includes(`${this.state.mode}-${idx}`)).length;
    document.getElementById('checklist-progress').textContent = `${doneCount}/${items.length}`;
  }

  // ==================== 指针交互：仙女棒手绘、竖琴轻拂、长按粒子魔法、全场景物体点击 ====================
  _bindPointerEvents() {
    const hoverTip = document.getElementById('hover-tip');
    let pressTimer = null;
    const activePointers = new Set();
    const cancelGesture = () => {
      clearTimeout(pressTimer);
      pointerDownOnCanvas = false;
      this.isLongPressing = false;
      this.isDrawingSparkler = false;
      this.activeStroke = null;
    };
    window.addEventListener('pointercancel', e => {
      activePointers.delete(e.pointerId);
      cancelGesture();
    });
    window.addEventListener('blur', () => {
      activePointers.clear();
      cancelGesture();
    });
    window.addEventListener('pointerdown', e => {
      if (activePointers.size && !activePointers.has(e.pointerId)) cancelGesture();
    }, true);
    let downPos = { x: 0, y: 0 };
    let pointerDownOnCanvas = false;

    const updatePointer3D = (clientX, clientY) => {
      this.pointerNDC.x = (clientX / window.innerWidth) * 2 - 1;
      this.pointerNDC.y = -(clientY / window.innerHeight) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);

      const camDir = new THREE.Vector3();
      this.camera.getWorldDirection(camDir);
      const planeNormal = camDir.negate();
      // 仙女棒书写平面置于粒子树前方 5.4 单位处，避免笔迹被树体粒子遮挡吞没
      const planeOrigin = this.sparklerMode
        ? new THREE.Vector3(0, 0.5, 0).addScaledVector(planeNormal, 5.4)
        : new THREE.Vector3(0, 0.5, 0);
      this.rayPlane.setFromNormalAndCoplanarPoint(planeNormal, planeOrigin);
      const hitPt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(this.rayPlane, hitPt)) {
        this.mouse3D.copy(hitPt);
        this.mouseActive = 1.0;

        // 仙女棒手绘立体流光笔迹
        if (this.sparklerMode && this.isDrawingSparkler && this.activeStroke) {
          const pts = this.activeStroke.points;
          if (pts.length === 0 || pts[pts.length - 1].distanceTo(hitPt) > 0.055) {
            pts.push(hitPt.clone());
            this._updateSparklerStrokeGeometry(this.activeStroke);
            this._spawnSparks(hitPt, 3, 1.4, this.activeStroke.ink.spark, 0.18);
            const now = performance.now();
            if (now - this.lastFizzTime > 75) {
              this.lastFizzTime = now;
              this.audio.playSparklerFizz();
            }
          }
          return;
        }

        if (this.started && Math.random() < 0.42) {
          this._spawnSparks(hitPt, 1, 0.65, COLOR_THEMES[this.currentThemeKey].spark, 0.1);
        }

        // 轻拂树身奏响星光竖琴
        if (this.isInteractive && this.morphMode === 'tree' && !this.sparklerMode) {
          const hNorm = (hitPt.y - this.TREE_BASE_Y) / this.TREE_HEIGHT;
          const maxR = (1 - clamp(hNorm, 0, 1)) * this.TREE_BASE_R + 0.55;
          if (hNorm >= 0 && hNorm <= 1 && Math.abs(hitPt.x) <= maxR) {
            const now = performance.now();
            if (now - this.lastHarpTime > 145) {
              this.lastHarpTime = now;
              this.audio.playHarpNote(hNorm);
            }
          }
        }
      }
    };

    const el = this.renderer.domElement;

    el.addEventListener('dblclick', (e) => {
      if (!this.isInteractive || this.sparklerMode) return;
      updatePointer3D(e.clientX, e.clientY);
      const cols = ['#ffe49e', '#ffadc9', '#9be7ff', '#ffffff', '#ffd27a'];
      this._spawnSparks(this.mouse3D, 125, 5.4, cols[Math.floor(Math.random() * cols.length)], 1.2);
      this.audio.playFireworkPop();
      this._recordQuest('firework');
    });

    el.addEventListener('pointermove', (e) => {
      if (pointerDownOnCanvas && !this.isDrawingSparkler && Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 9) cancelGesture();
      updatePointer3D(e.clientX, e.clientY);
      if (!this.isInteractive || this.sparklerMode) {
        hoverTip.classList.add('hidden');
        return;
      }

      const hits = this.raycaster.intersectObjects(this.interactableMeshes, false);
      const validHit = hits.find((h) => this._isMeshVisible(h.object));
      if (validHit?.object.userData?.tip) {
        this.container.classList.add('pointer');
        hoverTip.textContent = validHit.object.userData.tip;
        hoverTip.style.left = `${e.clientX}px`;
        hoverTip.style.top = `${e.clientY}px`;
        hoverTip.classList.remove('hidden');
      } else {
        this.container.classList.remove('pointer');
        hoverTip.classList.add('hidden');
      }
    });

    el.addEventListener('pointerdown', (e) => {
      activePointers.add(e.pointerId);
      if (activePointers.size > 1) { cancelGesture(); return; }
      pointerDownOnCanvas = true;
      downPos = { x: e.clientX, y: e.clientY };
      updatePointer3D(e.clientX, e.clientY);

      if (this.sparklerMode && this.isInteractive) {
        this.isDrawingSparkler = true;
        this.activeStroke = this._createSparklerStroke(this.mouse3D.clone());
        this.sparklerStrokes.push(this.activeStroke);
        this._spawnSparks(this.mouse3D, 5, 1.3, this.activeStroke.ink.spark, 0.16);
        this.audio.playSparklerFizz();
        this._recordQuest('sparkler');
        return;
      }

      if (this.isInteractive && !this.melodyMode) {
        pressTimer = window.setTimeout(() => {
          this.isLongPressing = true;
          this.audio.playMagicSwirl();
          this._showWhisper('✦ 粒子魔法：松开手指，万千星光重新凝聚成树');
        }, 460);
      }
    });

    window.addEventListener('pointerup', (e) => {
      if (!activePointers.delete(e.pointerId)) return;
      clearTimeout(pressTimer);
      if (this.isDrawingSparkler) {
        this.isDrawingSparkler = false;
        this.activeStroke = null;
        pointerDownOnCanvas = false;
        return;
      }

      const wasOnCanvas = pointerDownOnCanvas;
      pointerDownOnCanvas = false;
      const wasLong = this.isLongPressing;
      this.isLongPressing = false;
      if (!wasOnCanvas || !this.isInteractive || wasLong) return;
      // 若任意弹窗处于打开状态，阻止底层 3D 射线点击穿透
      if (document.querySelector('.modal-backdrop:not(.hidden)')) return;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 9) return;

      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const hits = this.raycaster.intersectObjects(this.interactableMeshes, false);
      const validHit = hits.find((h) => this._isMeshVisible(h.object));
      if (!validHit) return;

      const obj = validHit.object;
      const data = obj.userData;
      const worldPos = new THREE.Vector3();
      obj.getWorldPosition(worldPos);

      if (data.type === 'melody_star') {
        this._hitMelodyStar();
      } else if (data.type === 'gift') {
        this._openGiftExperience(data.id);
      } else if (data.type === 'sleigh') {
        const p = this.island.triggerSleighMagic();
        this.audio.playBellOrnament();
        this._spawnSparks(p, 75, 4.0, '#ffe28a', 1.6);
        this._recordQuest('island');
        this._showWhisper('🛷 鎏金圣诞雪橇腾空飞跃 · 满载礼物与好运向你奔来！');
      } else if (data.type === 'snowman') {
        const p = this.island.triggerSnowmanGreeting();
        this.audio.playSnowmanBoing();
        this._spawnSparks(p, 55, 3.2, '#ffffff', 1.4);
        this._recordQuest('island');
        this._showWhisper('⛄ 小雪人向你摘帽致意，并换上了一条新围巾！');
      } else if (data.type === 'mailbox') {
        this._openMailboxModal();
      } else if (data.type === 'cabin') {
        const res = this.island.toggleCabinLights();
        this.audio.playBellOrnament();
        this._spawnSparks(res.pos, 48, 2.8, '#ffd984', 1.0);
        this._recordQuest('island');
        this._showWhisper(res.party ? '🏠 木屋屋檐已点亮缤纷圣诞彩灯！' : '🏠 木屋已切换为静谧壁炉暖光');
      } else if (data.type === 'wish') {
        this.audio.playGiftOpen();
        document.getElementById('wish-view-text').textContent = `“${data.wish.text}”`;
        document.getElementById('wish-view-time').textContent = data.wish.time;
        document.getElementById('wish-view-modal').classList.remove('hidden');
      } else if (data.type === 'crown') {
        this.island.shiftAuroraPalette();
        this.audio.playCrownResonance();
        this._spawnSparks(worldPos, 160, 6.2, '#ffe49e', 1.6);
        this._spawnShockRing(this.TREE_TOP_Y + 0.5, 8.2);
        this._spawnMeteor();
        this._showWhisper('✦ 鹿角与星冠共鸣 · 夜空极光为你变幻新色彩！');
      } else if (data.type === 'ornament') {
        this._handleOrnamentClick(data, worldPos);
      }
    });
  }

  _isMeshVisible(obj) {
    let cur = obj;
    while (cur) {
      if (cur.visible === false && cur !== obj) return false;
      if (cur.scale && cur.scale.x < 0.02) return false;
      cur = cur.parent;
    }
    return true;
  }

  _handleOrnamentClick(data, worldPos) {
    this._recordQuest('ornament');
    if (data.itemRef) {
      const ref = data.itemRef;
      ref.impulse = 1.0;
      if (!this.litOrnaments.has(ref.id)) {
        this.litOrnaments.add(ref.id);
        document.getElementById('explore-tip').textContent = '拖动旋转圣诞树 · 点挂饰计数可寻找下一件';
        ref.lit = true;
        setOrnamentLitState(ref.visual, true);
        ref.hitProxy.userData.tip = `✦ [已点亮 ✓] ${ref.icon} ${ref.name}（点击再次互动）`;
        // 同步刷新当前正悬停显示的气泡文字
        const hoverTip = document.getElementById('hover-tip');
        if (!hoverTip.classList.contains('hidden')) {
          hoverTip.textContent = ref.hitProxy.userData.tip;
        }
        const totalOrn = this.ornamentItems.length;
        document.getElementById('ornament-count-text').textContent = `点亮挂饰 ${this.litOrnaments.size}/${totalOrn}`;
        if (this.litOrnaments.size === totalOrn) {
          document.getElementById('ornament-badge').classList.add('completed');
          this._spawnShockRing(0, 9.5);
          this.audio.playFinaleFanfare();
          this._showWhisper(`🔔 太棒了！${totalOrn} 件圣诞挂饰已全部被你唤醒点亮！`);
          return;
        }
      }
    }

    const whispers = MODE_PRESETS[this.state.mode].whispers;
    if (data.kind === 'bell') {
      this.audio.playBellOrnament();
      this._spawnSparks(worldPos, 50, 2.8, '#ffe08a', 0.4);
      this._showWhisper('🔔 叮当——鎏金圣诞铃铛已点亮，为你捎来冬日好运');
    } else if (data.kind === 'cane') {
      this.audio.playGiftOpen();
      this._spawnSparks(worldPos, 48, 2.7, '#ff7b8a', 0.6);
      this._showWhisper('🍬 金边红白拐杖糖已点亮：愿每一天都甜丝丝的');
    } else if (data.kind === 'ginger') {
      this.audio.playSnowmanBoing();
      this._spawnSparks(worldPos, 48, 2.8, '#ffd285', 0.6);
      this._showWhisper('🍪 糖霜姜饼人向你眨眨眼：圣诞夜也要元气满满呀！');
    } else if (data.kind === 'stocking') {
      this.audio.playGiftOpen();
      this._spawnSparks(worldPos, 52, 3.0, '#ff8aa2', 0.7);
      this._showWhisper('🧦 毛绒圣诞红袜已点亮：明早醒来会有满满的好运塞进袜子里');
    } else if (data.kind === 'globe') {
      this.audio.playMagicSwirl();
      this.snowBoost = 5.0;
      this._spawnSparks(worldPos, 55, 3.1, '#a8e4ff', 0.5);
      this._showWhisper('🔮 微缩发光水晶球已唤醒：把整个冬天的浪漫都装进星光里');
    } else if (data.kind === 'wreath') {
      this.audio.playMagicSwirl();
      this._spawnSparks(worldPos, 52, 3.0, '#72e8a8', 0.5);
      this._showWhisper('🎄 迷你圣诞花环已点亮 · 愿温暖与平安常伴左右');
    } else if (data.kind === 'snow') {
      this.audio.playMagicSwirl();
      this.snowBoost = 6.5;
      this._spawnSparks(worldPos, 48, 2.6, '#a4dcff', -0.2);
      this._showWhisper('❄ 六瓣冰晶雪花已点亮，漫天飞雪为你落下');
    } else if (data.kind === 'star') {
      this.audio.playMeteorChime();
      this._spawnMeteor();
      this._spawnSparks(worldPos, 55, 3.2, '#fff4cc', 0.8);
      this._showWhisper('★ 五角圣诞星已点亮，浪漫流星划过天际');
    } else {
      this.audio.playGiftOpen();
      this._spawnSparks(worldPos, 45, 2.6, '#ffcedc', 0.5);
      this._showWhisper(whispers[data.whisperIndex % whispers.length]);
    }
  }

  _openMailboxModal() {
    const histEl = document.getElementById('mail-history');
    if (this.state.mails.length > 0) {
      // textContent keeps user-written mail bodies as literal text, not markup.
      histEl.textContent = '';
      this.state.mails.slice(0, 5).forEach((m) => {
        const row = document.createElement('div');
        row.className = 'mail-history-item';
        row.textContent = `✦ [${m.time}] “${m.text}”`;
        histEl.appendChild(row);
      });
      histEl.classList.remove('hidden');
    } else {
      histEl.classList.add('hidden');
    }
    document.getElementById('mailbox-modal').classList.remove('hidden');
    document.getElementById('input-mail').focus();
  }

  _openGiftExperience(giftId) {
    this._recordQuest('gift');
    const box = this.giftBoxes.find((b) => b.id === giftId) || this.giftBoxes[0];
    if (box) {
      box.openTarget = -Math.PI * 0.62;
      const origin = box.group.position.clone().add(new THREE.Vector3(0, 0.55, 0));
      this._spawnSparks(origin, 110, 4.4, '#ffe199', 2.8);
    }
    this.audio.playGiftOpen();
    this._switchGiftTab(giftId);
    window.setTimeout(() => {
      document.getElementById('gift-modal').classList.remove('hidden');
    }, 280);
  }

  // ==================== 形态幻化 & 第一人称“乘鹿环游”视角 ====================
  _cycleMorphMode() {
    const btn = document.getElementById('btn-morph');
    const isLover = this.state.mode === 'lover';
    if (this.morphMode === 'tree') {
      this.morphMode = 'shape';
      btn.textContent = '✦ 星光文字';
      btn.classList.add('active');
      this._recordQuest('morph');
      this._showWhisper(isLover ? '♥ 万千星尘为你幻化成跳动的 3D 立体爱心' : '❄ 万千星尘为你幻化成晶莹的 3D 六瓣大雪花');
    } else if (this.morphMode === 'shape') {
      this.morphMode = 'text';
      btn.textContent = '🎄 回归圣诞树';
      btn.classList.add('active');
      this._showWhisper(`✦ 星光在空中拼出 Merry Christmas · ${this.state.to}`);
    } else {
      this.morphMode = 'tree';
      btn.textContent = isLover ? '♥ 幻化爱心' : '❄ 幻化雪花';
      btn.classList.remove('active');
      this._showWhisper('✦ 万千星光重新凝聚为圣诞树');
    }
    this.audio.playMagicSwirl();
  }

  // ==================== 可重复观看的第三人称「绕树登顶」镜头 ====================
  // 独立于 30 秒开场与第一人称乘鹿环游：从观众视角完整重演螺旋登顶，
  // 盘旋全程同步播放开场同款巡游烟花；树顶定格后，再由一连串烟花依次拼出
  // 配置里的自定义文字；可无限次重看。
  _startClimbReplay() {
    if (!this.isInteractive) return;
    if (this.paradeActive) this._exitPovRide();
    if (this.sparklerMode) this._toggleSparklerMode(false);
    this.morphMode = 'tree';
    this.paradeFireworks.reset();
    this.finaleTextFireworks.reset();
    this.finaleTextActive = false;
    this.finaleTextTime = 0;
    this.climbReplayActive = true;
    this.climbReplayTime = 0;
    this.climbBellTime = 0;
    this.climbTextTriggered = false;
    this.ribbonHistory = [];
    this.controls.enabled = false;
    document.getElementById('btn-climb-exit').classList.remove('hidden');
    document.getElementById('btn-pov-exit').classList.add('hidden');
    document.getElementById('blessing-layer').classList.add('hidden');
    this.audio.playSleighBell();
    this._recordQuest('parade');
    this._showWhisper('🎬 环绕镜头 · 麋鹿绕树登顶，登顶后为你绽放专属烟花文字');
  }

  _exitClimbReplay() {
    this.climbReplayActive = false;
    this.climbReplayTime = 0;
    this.climbTextTriggered = false;
    this.finaleTextActive = false;
    this.finaleTextTime = 0;
    this.finaleTextFireworks.reset();
    this.paradeFireworks.reset();
    this.ribbonLine.material.opacity = 0;
    this.ribbonHistory = [];
    this.ribbonLine.geometry.setDrawRange(0, 0);
    this.treeMaterial.uniforms.uLightHeight.value = 1.25;
    this.treeMaterial.uniforms.uBurstWave.value = 1.6;
    this.controls.enabled = this.isInteractive && !this.sparklerMode;
    document.getElementById('btn-climb-exit').classList.add('hidden');
    document.getElementById('blessing-layer').classList.remove('hidden');
    this.camera.position.set(0, 3.1, 33.4);
    this.controls.target.set(0, 1.85, 0);
    this.camera.lookAt(0, 1.85, 0);
  }

  _triggerFinaleTextShow() {
    this.finaleTextFireworks.start(this.state.finaleText || '圣诞快乐');
    this.finaleTextActive = true;
    this.finaleTextTime = 0;
  }

  _startReindeerParade(enablePov = true) {
    if (!this.isInteractive) return;
    if (this.climbReplayActive) this._exitClimbReplay();
    if (this.sparklerMode) this._toggleSparklerMode(false);
    this.morphMode = 'tree';
    this.paradeFireworks.reset();
    this.paradeActive = true;
    this.povRideActive = enablePov;
    this.paradeTime = 0;
    this.ribbonHistory = [];
    this.controls.enabled = !enablePov;
    document.getElementById('btn-pov-exit').classList.toggle('hidden', !enablePov);
    document.getElementById('blessing-layer').classList.toggle('hidden', enablePov);
    this.audio.playSleighBell();
    this._recordQuest('parade');
    this._showWhisper(enablePov ? '🦌 已进入第一人称“乘鹿环游”视角 · 穿梭万千星光树枝！' : '🦌 金色麋鹿跃起绕树巡游');
  }

  _exitPovRide() {
    this.povRideActive = false;
    this.paradeActive = false;
    this.ribbonLine.material.opacity = 0;
    this.controls.enabled = this.isInteractive && !this.sparklerMode;
    document.getElementById('btn-pov-exit').classList.add('hidden');
    document.getElementById('blessing-layer').classList.remove('hidden');
    this.camera.position.set(0, 3.1, 33.4);
    this.controls.target.set(0, 1.85, 0);
  }

  _recordQuest(key) {
    if (this.discoveredQuests.has(key)) return;
    this.discoveredQuests.add(key);
    const count = Math.min(5, this.discoveredQuests.size);
    const badge = document.getElementById('quest-badge');
    const txt = document.getElementById('quest-text');
    if (count < 5) {
      txt.textContent = `探索彩蛋 ${count}/5`;
    } else {
      txt.textContent = '✦ 重温浪漫终极秀';
      badge.classList.add('completed');
      if (!this.finaleTriggered) {
        this.finaleTriggered = true;
        window.setTimeout(() => this._triggerFinaleShow(), 750);
      }
    }
  }

  _triggerFinaleShow() {
    this.morphMode = 'shape';
    const btn = document.getElementById('btn-morph');
    btn.textContent = '✦ 星光文字';
    btn.classList.add('active');
    this.island.shiftAuroraPalette();
    this.audio.playFinaleFanfare();
    this._spawnMeteor();
    this._spawnShockRing(0.8, 10.5);
    this._showWhisper(`✦ 彩蛋全解锁！漫天极光与连环星火为 ${this.state.to} 璀璨绽放 ✦`);

    const spots = [
      new THREE.Vector3(-5.5, 4.2, -1),
      new THREE.Vector3(5.5, 4.6, -1),
      new THREE.Vector3(0, 6.8, 0),
      new THREE.Vector3(-3.8, 1.5, 2.5),
      new THREE.Vector3(4.0, 2.0, 2.0)
    ];
    const cols = ['#ffe49e', '#ff9ec4', '#9be7ff', '#ffffff', '#ffd27a'];
    spots.forEach((pt, idx) => {
      window.setTimeout(() => {
        this._spawnSparks(pt, 130, 5.8, cols[idx], 1.2);
        this.audio.playFireworkPop();
      }, idx * 360);
    });
  }

  _showWhisper(text) {
    const el = document.getElementById('ornament-toast');
    el.textContent = text;
    el.classList.remove('hidden');
    if (this._whisperTimer) clearTimeout(this._whisperTimer);
    this._whisperTimer = window.setTimeout(() => el.classList.add('hidden'), 3200);
  }

  // ==================== 6 幕故事控制与高清海报保存 ====================
  _resetStory() {
    this.paradeFireworks.reset();
    this.finaleTextFireworks.reset();
    this.finaleTextActive = false;
    this.finaleTextTime = 0;
    this.climbReplayActive = false;
    this.climbReplayTime = 0;
    this.climbTextTriggered = false;
    this.storyTime = 0;
    this.isInteractive = false;
    this.currentStage = 0;
    this.lastBellTime = 0;
    this.burstTriggered = false;
    this.blessingShown = false;
    this.isLongPressing = false;
    this.paradeActive = false;
    this.povRideActive = false;
    this._toggleMelodyMode(false);
    this._toggleSparklerMode(false);
    this._clearSparklerStrokes();
    this.morphMode = 'tree';
    this.controls.enabled = false;

    this.ribbonHistory = [];
    this.ribbonLine.geometry.setDrawRange(0, 0);
    if (this.preludeSnowMesh) this.preludeSnowMesh.visible = false;
    this.treePoints.visible = true;
    this.crownGroup.visible = true;
    this.awakeningStar.visible = true;
    this.awakeningStar.material.opacity = 0.9;
    this.reindeer.group.visible = false;
    this.island.group.visible = false;
    this.giftsGroup.visible = false;
    this.wishGroup.visible = false;
    this.ornamentGroup.scale.setScalar(0.001);
    if (this.treeCoreGroup) this.treeCoreGroup.scale.setScalar(0.001);
    if (this.godRayMat) this.godRayMat.uniforms.uIntensity.value = 0;
    if (this.vortexMat) this.vortexMat.uniforms.uOpacity.value = 0;
    this.crownStarMat.emissiveIntensity = 0.15;
    this.crownRingMat.opacity = 0;
    this.giftBoxes.forEach((b) => { b.openTarget = 0; b.openCur = 0; });

    document.getElementById('top-hud').classList.remove('hidden');
    document.getElementById('btn-skip').classList.remove('hidden');
    document.getElementById('btn-pov-exit').classList.add('hidden');
    document.getElementById('btn-climb-exit').classList.add('hidden');
    document.getElementById('blessing-layer').classList.add('hidden');
    document.getElementById('bottom-dock').classList.add('hidden');
    document.getElementById('explore-tip').classList.add('hidden');
    document.getElementById('progress-stack').classList.add('hidden');
    this._syncTextAndModeUI();
    this._setCaption('01 · 星光苏醒');
  }

  _jumpToInteractive() {
    // 开场信封尚未拆完时不允许直接跳转：序幕分支负责在拆封完成时淡出 #intro-gate，
    // 若此时强行进入互动态，信封（z-index 50）会永久盖住所有弹窗（z-index 40）。
    // 这里只记下「拆完就跳过」，由正常收尾路径在 started=true 之后执行。
    if (!this.started) {
      this._skipAfterOpen = true;
      if (!this.envelopeOpening) {
        this.envelopeRevealed = true;
        this.envelopeOpening = true;
        this.envelopeOpenProgress = 0;
      }
      return;
    }
    this.storyTime = 27.2;
    this.burstTriggered = true;
    this.blessingShown = true;
    this.treeMaterial.uniforms.uAwaken.value = 1;
    this.treeMaterial.uniforms.uGather.value = 1;
    this.treeMaterial.uniforms.uLightHeight.value = 1.25;
    this.treeMaterial.uniforms.uBurstWave.value = 1.6;
    this.ornamentGroup.scale.setScalar(1);
    if (this.treeCoreGroup) this.treeCoreGroup.scale.setScalar(1);
    if (this.godRayMat) this.godRayMat.uniforms.uIntensity.value = 1;
    if (this.vortexMat) this.vortexMat.uniforms.uOpacity.value = 1;
    if (this.preludeSnowMesh) this.preludeSnowMesh.visible = false;
    this.treePoints.visible = true;
    this.crownGroup.visible = true;
    this.awakeningStar.visible = false;
    this.island.group.visible = true;
    this.reindeer.group.visible = true;
    this.reindeer.setOpacity(1);
    this.reindeer.group.position.set(0, this.TREE_TOP_Y + 0.9, 0);
    this.reindeer.group.rotation.set(0, Math.PI * 0.25, 0);
    this.crownStarMat.emissiveIntensity = 1.8;
    this.crownRingMat.opacity = 0.65;
    this.camera.position.set(0, 3.1, 33.4);
    this.controls.target.set(0, 1.85, 0);
    this._enterInteractiveMode();
  }

  _enterInteractiveMode() {
    if (this.isInteractive) return;
    this.isInteractive = true;
    this.controls.enabled = true;
    this.island.group.visible = true;
    this.giftsGroup.visible = true;
    this.wishGroup.visible = true;

    document.getElementById('btn-skip').classList.add('hidden');
    document.getElementById('story-caption').classList.add('hidden');
    document.getElementById('blessing-layer').classList.remove('hidden');
    document.getElementById('bottom-dock').classList.remove('hidden');
    document.getElementById('explore-tip').classList.remove('hidden');
    document.getElementById('progress-stack').classList.remove('hidden');
  }

  _setCaption(text) {
    const el = document.getElementById('story-caption');
    if (!text) { el.classList.add('hidden'); return; }
    el.textContent = text;
    el.classList.remove('hidden');
  }

  _savePoster() {
    this.audio.playGiftOpen();
    this.composer.render();
    const src = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    const ctx = out.getContext('2d');
    const unit = Math.min(src.width / 390, src.height / 480);
    const pad = 24 * unit;
    const width = out.width - 2 * pad;
    const wrap = (value, size) => {
      ctx.font = size + 'px Georgia, serif';
      const lines = [];
      let line = '';
      for (const char of value) {
        if (line && ctx.measureText(line + char).width > width) {
          lines.push(line);
          line = '';
        }
        line += char;
      }
      lines.push(line);
      return lines;
    };
    const message = wrap(this.state.msg, 20 * unit);
    const signature = wrap('To ' + this.state.to + '   ·   From ' + this.state.from, 14 * unit);
    out.height = src.height + Math.ceil(2 * pad + (28 + message.length * 30 + signature.length * 22) * unit);
    ctx.fillStyle = '#10182a';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(src, 0, 0);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let y = src.height + pad;
    const draw = (lines, size, step, color) => {
      ctx.fillStyle = color;
      ctx.font = size * unit + 'px Georgia, serif';
      for (const line of lines) {
        ctx.fillText(line, out.width / 2, y);
        y += step * unit;
      }
    };
    draw(['Merry Christmas'], 16, 28, '#e8c488');
    draw(message, 20, 30, '#fff5dc');
    draw(signature, 14, 22, '#e8c488');

    const a = document.createElement('a');
    a.download = `TheChristmasWish_${this.state.to}.png`;
    a.href = out.toDataURL('image/png');
    a.click();
    this._showWhisper('✦ 高清圣诞海报已保存');
  }

  // ==================== 主循环：6 幕电影运镜 + 童话岛 + 乘鹿第一人称视角 ====================
  _animate() {
    requestAnimationFrame(() => this._animate());
    if (document.hidden) return;
    const visibleDelta = this.clock.getDelta();
    const dt = Math.min(visibleDelta, 0.05);
    const elapsed = this.clock.elapsedTime;

    this.starfield.material.uniforms.uTime.value = elapsed;
    this.paradeFireworks.group.visible = false;
    this.starfield.rotation.y += dt * 0.012;
    this.treeMaterial.uniforms.uTime.value = elapsed;

    this.mouseActive = Math.max(0, this.mouseActive - dt * 1.6);
    this.treeMaterial.uniforms.uMouse3D.value.copy(this.mouse3D);
    this.treeMaterial.uniforms.uMouseActive.value = (this.isInteractive && !this.sparklerMode) ? this.mouseActive : 0;

    this.scatterValue = lerp(this.scatterValue, this.isLongPressing ? 1.0 : 0.0, Math.min(1, dt * 2.8));
    this.treeMaterial.uniforms.uScatter.value = this.scatterValue;

    this.morphShapeVal = lerp(this.morphShapeVal, this.morphMode === 'shape' ? 1 : 0, Math.min(1, dt * 2.6));
    this.morphTextVal = lerp(this.morphTextVal, this.morphMode === 'text' ? 1 : 0, Math.min(1, dt * 2.6));
    this.treeMaterial.uniforms.uMorphShape.value = this.morphShapeVal;
    this.treeMaterial.uniforms.uMorphText.value = this.morphTextVal;
    this.currentTint.lerp(this.targetTint, Math.min(1, dt * 3.5));
    this.treeMaterial.uniforms.uTint.value.copy(this.currentTint);
    if (this.vortexMat) {
      this.vortexMat.uniforms.uTime.value = elapsed;
      this.vortexMat.uniforms.uTint.value.copy(this.currentTint);
    }
    if (this.godRayMat) {
      this.godRayMat.uniforms.uTime.value = elapsed;
    }

    if (this.isInteractive) {
      const morphHide = 1 - Math.max(this.morphShapeVal, this.morphTextVal);
      const scatterHide = Math.max(0.001, morphHide * (1 - this.scatterValue));
      this.ornamentGroup.scale.setScalar(scatterHide);
      this.wishGroup.scale.setScalar(scatterHide);
      if (this.treeCoreGroup) this.treeCoreGroup.scale.setScalar(scatterHide);
    }

    // 更新童话岛（雪人、木屋炊烟、旋转星盘、极光帷幕、3D 纸飞机）
    if (this.island.group.visible) {
      this.island.update(dt, elapsed, (smokePos, customCol) => {
        this._spawnSparks(smokePos, 1, 0.35, customCol || '#ffeed6', 0.85);
      });
    }

    // 引导音符星呼吸旋转
    if (this.melodyGuideGroup.visible) {
      this.melodyGuideCore.rotation.y += dt * 2.6;
      const p = 1 + 0.22 * Math.sin(elapsed * 5.2);
      this.melodyGuideRing.scale.setScalar(p);
      this.melodyGuideRing.lookAt(this.camera.position);
    }

    // 仙女棒立体光绘笔迹常亮呼吸闪烁（不再自动消散，直到用户点击撤销/清空/重看）
    for (let i = 0; i < this.sparklerStrokes.length; i++) {
      const st = this.sparklerStrokes[i];
      st.haloMat.opacity = 0.34 + 0.08 * Math.sin(elapsed * 3.6 + i * 1.1);
      st.beadMat.size = 0.22 + 0.05 * Math.sin(elapsed * 4.4 + i * 1.7);
      if (st.points.length > 0 && Math.random() < 0.16) {
        const rp = st.points[Math.floor(Math.random() * st.points.length)];
        this._spawnSparks(rp, 1, 0.45, st.ink.spark, 0.12);
      }
    }

    // ---------- 6 幕 30 秒故事时间轴 ----------
    if (this.started) {
      this.storyTime += visibleDelta;
      const t = this.storyTime;

      if (t < 4.0) {
        const p = smoothstep(0, 4, t);
        this.treeMaterial.uniforms.uAwaken.value = p;
        this.treeMaterial.uniforms.uGather.value = 0;
        this.awakeningStar.visible = true;
        this.awakeningStar.scale.setScalar(1.6 + Math.sin(elapsed * 3.5) * 0.35 + p * 0.8);
        this.camera.position.set(Math.sin(t * 0.2) * 1.4, 1.0, lerp(25, 21.5, p));
        this.camera.lookAt(0, 0.2, 0);
      } else if (t < 9.0) {
        if (this.currentStage < 2) {
          this.currentStage = 2;
          this.island.group.visible = true;
          this._setCaption('02 · 童话雪岛浮现，万千星尘汇聚成树');
          this.audio.playGatherSwell();
        }
        const p = smoothstep(4, 9, t);
        this.treeMaterial.uniforms.uAwaken.value = 1;
        this.treeMaterial.uniforms.uGather.value = p;
        this.awakeningStar.material.opacity = 1 - p;
        if (p > 0.95) this.awakeningStar.visible = false;
        const coreScale = Math.max(0.001, smoothstep(0.55, 1.0, p));
        this.ornamentGroup.scale.setScalar(Math.max(0.001, smoothstep(0.65, 1.0, p)));
        if (this.treeCoreGroup) this.treeCoreGroup.scale.setScalar(coreScale);
        if (this.vortexMat) this.vortexMat.uniforms.uOpacity.value = p * 0.65;

        const camAngle = p * 0.55;
        this.camera.position.set(Math.sin(camAngle) * 21.5, lerp(1.0, 0.4, p), Math.cos(camAngle) * 21.5);
        this.camera.lookAt(0, 0.3, 0);
      } else if (t < 18.0) {
        if (this.currentStage < 3) {
          this.currentStage = 3;
          this._setCaption('03 · 金色麋鹿踏光而来，逐层唤醒圣诞');
          this.reindeer.group.visible = true;
          this.audio.playSleighBell();
        }
        const p = smoothstep(9, 18, t);
        this.treeMaterial.uniforms.uGather.value = 1;
        this.ornamentGroup.scale.setScalar(1);
        if (this.treeCoreGroup) this.treeCoreGroup.scale.setScalar(1);
        if (this.vortexMat) this.vortexMat.uniforms.uOpacity.value = lerp(0.65, 1.0, p);
        if (this.godRayMat) this.godRayMat.uniforms.uIntensity.value = p * 0.45;

        const turns = 3.2;
        const angle = -0.35 + p * Math.PI * 2 * turns;
        const y = lerp(this.TREE_BASE_Y + 0.5, this.TREE_TOP_Y + 0.85, p);
        const radius = lerp(this.TREE_BASE_R + 1.45, 0.0, Math.pow(p, 0.92));
        const rx = Math.cos(angle) * radius;
        const rz = Math.sin(angle) * radius;

        const pNext = clamp(p + 0.005, 0, 1);
        const aNext = -0.35 + pNext * Math.PI * 2 * turns;
        const rNext = lerp(this.TREE_BASE_R + 1.45, 0.0, Math.pow(pNext, 0.92));
        const yaw = Math.atan2(Math.cos(aNext) * rNext - rx, Math.sin(aNext) * rNext - rz);

        this.reindeer.group.position.set(rx, y, rz);
        this.reindeer.group.rotation.set(-0.22 * (1 - p * 0.7), yaw, 0);
        this.reindeer.setOpacity(smoothstep(0, 0.08, p));
        this.reindeer.updatePose(elapsed * 11.2, Math.pow(p, 5));
        this.treeMaterial.uniforms.uLightHeight.value = p * 1.06;

        this.ribbonHistory.push(new THREE.Vector3(rx, y + 0.25, rz));
        if (this.ribbonHistory.length > this.ribbonMax) this.ribbonHistory.shift();
        for (let i = 0; i < this.ribbonHistory.length; i++) {
          this.ribbonPositions[i * 3] = this.ribbonHistory[i].x;
          this.ribbonPositions[i * 3 + 1] = this.ribbonHistory[i].y;
          this.ribbonPositions[i * 3 + 2] = this.ribbonHistory[i].z;
        }
        this.ribbonLine.geometry.attributes.position.needsUpdate = true;
        this.ribbonLine.geometry.setDrawRange(0, this.ribbonHistory.length);
        this.ribbonLine.material.opacity = 0.72;

        if (Math.random() < 0.85) this._spawnSparks(new THREE.Vector3(rx, y, rz), 2, 1.3, '#ffe299', -0.4);
        if (t - this.lastBellTime > 0.65) { this.lastBellTime = t; this.audio.playSleighBell(); }

        const camAngle = 0.55 + p * 1.55;
        const camDist = lerp(21.5, 19.2, Math.sin(p * Math.PI));
        this.camera.position.set(Math.sin(camAngle) * camDist, lerp(0.4, 4.4, p), Math.cos(camAngle) * camDist);
        this.camera.lookAt(0, lerp(0.3, 2.2, p), 0);
        this.paradeFireworks.update(t - 9, this.camera, this.towerFirework, .08);
      } else if (t < 22.0) {
        const p = smoothstep(18, 22, t);
        if (!this.burstTriggered) {
          this.burstTriggered = true;
          this.currentStage = 4;
          this._setCaption('04 · 麋鹿登顶 · 星光与极光共鸣绽放');
          this.audio.playCrownResonance();
          this._spawnSparks(new THREE.Vector3(0, this.TREE_TOP_Y + 0.8, 0), 260, 7.2, '#ffe59c', 1.8);
          this._spawnShockRing(this.TREE_TOP_Y + 0.55, 9.2);
          this._spawnMeteor();
          this.snowBoost = 4.5;
          // 开场登顶瞬间也放一次专属文字烟花，「↺ 重看」整个故事时可再次看到
          this._triggerFinaleTextShow();
        }
        this.treeMaterial.uniforms.uLightHeight.value = 1.25;
        this.treeMaterial.uniforms.uBurstWave.value = p * 1.45;
        this.crownStarMat.emissiveIntensity = lerp(0.2, 2.1, smoothstep(0, 0.35, p));
        this.crownRingMat.opacity = lerp(0, 0.68, smoothstep(0, 0.4, p));
        if (this.godRayMat) this.godRayMat.uniforms.uIntensity.value = lerp(0.45, 1.0, p);
        this.ribbonLine.material.opacity = lerp(0.72, 0, p);

        const hover = Math.sin(elapsed * 2.2) * 0.14;
        this.reindeer.group.position.set(0, this.TREE_TOP_Y + 0.92 + hover, 0);
        this.reindeer.group.rotation.set(0, Math.PI * 0.25, 0);
        this.reindeer.updatePose(elapsed * 2, 1);

        const camAngle = lerp(2.1, 0.32, p);
        this.camera.position.set(Math.sin(camAngle) * lerp(19.8, 23.0, p), lerp(4.4, 2.2, p), Math.cos(camAngle) * lerp(19.8, 23.0, p));
        this.camera.lookAt(0, lerp(2.2, 0.9, p), 0);
      } else if (t < 27.0) {
        const p = smoothstep(22, 27, t);
        if (!this.blessingShown) {
          this.blessingShown = true;
          this.currentStage = 5;
          this._setCaption('');
          document.getElementById('blessing-layer').classList.remove('hidden');
          this._spawnMeteor();
        }
        const hover = Math.sin(elapsed * 2.2) * 0.14;
        this.reindeer.group.position.set(0, this.TREE_TOP_Y + 0.92 + hover, 0);
        this.reindeer.updatePose(elapsed * 2, 1);

        const camAngle = lerp(0.32, 0.0, p);
        this.camera.position.set(Math.sin(camAngle) * lerp(23.0, 33.4, p), lerp(2.2, 3.1, p), Math.cos(camAngle) * lerp(23.0, 33.4, p));
        this.camera.lookAt(0, lerp(0.9, 1.85, p), 0);
        this.controls.target.set(0, 1.85, 0);
      } else {
        if (!this.isInteractive) this._enterInteractiveMode();

        if (this.climbReplayActive) {
          // 第三人称环绕镜头：完整重演「绕树盘旋登顶」，可无限次重复观看
          this.climbReplayTime += visibleDelta;
          const ct = this.climbReplayTime;
          const climbEnd = this.CLIMB_REPLAY_DUR;
          const p = clamp(ct / climbEnd, 0, 1);
          const eased = smoothstep(0, 1, p);
          const turns = 3.2;
          const angle = -0.35 + p * Math.PI * 2 * turns;
          const y = lerp(this.TREE_BASE_Y + 0.5, this.TREE_TOP_Y + 0.85, eased);
          const radius = lerp(this.TREE_BASE_R + 1.45, 0.0, Math.pow(p, 0.92));
          const rx = Math.cos(angle) * radius;
          const rz = Math.sin(angle) * radius;
          const pN = clamp(p + 0.005, 0, 1);
          const aN = -0.35 + pN * Math.PI * 2 * turns;
          const rN = lerp(this.TREE_BASE_R + 1.45, 0.0, Math.pow(pN, 0.92));
          const yaw = Math.atan2(Math.cos(aN) * rN - rx, Math.sin(aN) * rN - rz);

          if (ct < climbEnd) {
            this.reindeer.group.position.set(rx, y, rz);
            this.reindeer.group.rotation.set(-0.22 * (1 - p * 0.7), yaw, 0);
            this.reindeer.setOpacity(smoothstep(0, 0.06, p));
            this.reindeer.updatePose(elapsed * 11.2, Math.pow(p, 5));
            this.treeMaterial.uniforms.uLightHeight.value = p * 1.06;

            this.ribbonHistory.push(new THREE.Vector3(rx, y + 0.25, rz));
            if (this.ribbonHistory.length > this.ribbonMax) this.ribbonHistory.shift();
            for (let i = 0; i < this.ribbonHistory.length; i++) {
              this.ribbonPositions[i * 3] = this.ribbonHistory[i].x;
              this.ribbonPositions[i * 3 + 1] = this.ribbonHistory[i].y;
              this.ribbonPositions[i * 3 + 2] = this.ribbonHistory[i].z;
            }
            this.ribbonLine.geometry.attributes.position.needsUpdate = true;
            this.ribbonLine.geometry.setDrawRange(0, this.ribbonHistory.length);
            this.ribbonLine.material.opacity = 0.72 * (1 - Math.pow(p, 8));

            if (Math.random() < 0.85) this._spawnSparks(new THREE.Vector3(rx, y, rz), 2, 1.3, '#ffe299', -0.4);
            if (ct - this.climbBellTime > 0.65) {
              this.climbBellTime = ct;
              this.audio.playSleighBell();
            }

            // 观众视角：从低处缓缓绕树抬升，始终望向麋鹿与树冠
            const camAngle = 0.35 + eased * 1.75;
            const camDist = lerp(25.5, 19.5, Math.sin(p * Math.PI * 0.85));
            this.camera.position.set(Math.sin(camAngle) * camDist, lerp(1.4, 6.2, eased), Math.cos(camAngle) * camDist);
            this.camera.lookAt(0, lerp(1.6, this.TREE_TOP_Y * 0.72, eased), 0);
            // 与开场「麋鹿绕树登顶」(t∈[9,18)) 同步播放同一套巡游烟花：同一实例、
            // 同一编排谱、同一 leadAngle .08；时间基准 ct 对应开场的 t-9（同为 0~9s）。
            // 树顶定格段 (ct≥climbEnd) 不再驱动，与开场 t≥18 停止 update 完全一致。
            this.paradeFireworks.update(ct, this.camera, this.towerFirework, .08);
          } else {
            // 登顶定格：麋鹿停在树顶，镜头稳定后由烟花依次拼出专属文字
            const hover = Math.sin(elapsed * 2.2) * 0.14;
            this.reindeer.group.position.set(0, this.TREE_TOP_Y + 0.92 + hover, 0);
            this.reindeer.group.rotation.set(0, Math.PI * 0.25, 0);
            this.reindeer.setOpacity(1);
            this.reindeer.updatePose(elapsed * 2, 1);
            this.ribbonLine.material.opacity = 0;
            const camAngle = 2.1;
            this.camera.position.set(Math.sin(camAngle) * 22.5, 5.0, Math.cos(camAngle) * 22.5);
            this.camera.lookAt(0, this.TREE_TOP_Y * 0.62, 0);

            if (!this.climbTextTriggered && ct >= climbEnd + 0.55) {
              this.climbTextTriggered = true;
              this._triggerFinaleTextShow();
              this._showWhisper('✦ 登顶啦 · 看夜空里为你拼出的那句话');
            }
          }

          // 文字烟花「完整播完」后才自动回到自由互动视角：必须已触发过文字秀，
          // 且文字秀自身已 isFinished（finaleTextActive 由 _animate 置回 false）。
          // climbTextTriggered 防止任何时序竞态下，在文字尚未开始呈现时就退出并 reset。
          if (ct >= climbEnd + this.CLIMB_SUMMIT_HOLD && this.climbTextTriggered && !this.finaleTextActive) {
            this._exitClimbReplay();
          }
        } else if (this.paradeActive) {
          // 乘鹿螺旋飞行（支持第一人称骑乘跟随视角穿梭粒子树冠！）
          this.paradeTime += visibleDelta;
          const dur = 8.6;
          const p = clamp(this.paradeTime / dur, 0, 1);
          const turns = 2.4;
          const angle = p * Math.PI * 2 * turns;
          const radius = lerp(this.TREE_BASE_R + 1.85, 0.0, Math.pow(p, 0.9));
          const py = lerp(this.TREE_BASE_Y + 0.8, this.TREE_TOP_Y + 0.92, p);
          const px = Math.cos(angle) * radius;
          const pz = Math.sin(angle) * radius;

          const pN = clamp(p + 0.012, 0, 1);
          const aN = pN * Math.PI * 2 * turns;
          const rN = lerp(this.TREE_BASE_R + 1.85, 0.0, Math.pow(pN, 0.9));
          const yN = lerp(this.TREE_BASE_Y + 0.8, this.TREE_TOP_Y + 0.92, pN);
          const nx = Math.cos(aN) * rN;
          const nz = Math.sin(aN) * rN;
          const yaw = Math.atan2(nx - px, nz - pz);

          this.reindeer.group.position.set(px, py, pz);
          this.reindeer.group.rotation.set(-0.18 * (1 - p), yaw, 0);
          this.reindeer.updatePose(elapsed * 11.5, Math.pow(p, 6));

          if (this.povRideActive) {
            const forward = new THREE.Vector3(Math.sin(yaw), 0.16 * (1 - p), Math.cos(yaw)).normalize();
            const camTargetPos = new THREE.Vector3(px, py + 1.85, pz).addScaledVector(forward, -3.4);
            this.camera.position.lerp(camTargetPos, Math.min(1, dt * 6));
            const lookPt = new THREE.Vector3(nx, yN + 1.0, nz).addScaledVector(forward, 3.2);
            lookPt.lerp(this.towerFirework, smoothstep(.61, .83, p));
            this.camera.lookAt(lookPt);
          }

          this.ribbonHistory.push(new THREE.Vector3(px, py + 0.2, pz));
          this.paradeFireworks.update(this.paradeTime, this.camera, this.towerFirework, this.povRideActive ? -.50 : 0);
          if (this.ribbonHistory.length > this.ribbonMax) this.ribbonHistory.shift();
          for (let i = 0; i < this.ribbonHistory.length; i++) {
            this.ribbonPositions[i * 3] = this.ribbonHistory[i].x;
            this.ribbonPositions[i * 3 + 1] = this.ribbonHistory[i].y;
            this.ribbonPositions[i * 3 + 2] = this.ribbonHistory[i].z;
          }
          this.ribbonLine.geometry.attributes.position.needsUpdate = true;
          this.ribbonLine.geometry.setDrawRange(0, this.ribbonHistory.length);
          this.ribbonLine.material.opacity = 0.78 * (1 - Math.pow(p, 5));

          if (Math.random() < 0.85) {
            this._spawnSparks(new THREE.Vector3(px, py, pz), 2, 1.4, COLOR_THEMES[this.currentThemeKey].spark, -0.2);
          }
          if (p >= 1) {
            this._spawnSparks(new THREE.Vector3(0, this.TREE_TOP_Y + 0.9, 0), 95, 4.8, '#ffe49e', 1.2);
            this.audio.playCrownResonance();
            this._exitPovRide();
          }
        } else {
          const hover = Math.sin(elapsed * 2.2) * 0.14;
          this.reindeer.group.position.set(0, this.TREE_TOP_Y + 0.92 + hover, 0);
          this.reindeer.group.rotation.y += dt * 0.22;
          this.reindeer.updatePose(elapsed * 2, 1);
          if (this.controls.enabled) this.controls.update();
        }
      }
    } else {
      // 序幕阶段：漫天飞雪飘扬 -> 螺旋汇聚成盖着红色烤漆火漆印的信封 -> 点击拆封进入主场景
      this.preludeTime += visibleDelta;
      if (this.preludeSnowMat) {
        this.preludeSnowMat.uniforms.uTime.value = elapsed;
        const conv = this.envelopeOpening || this.reducedPreludeMotion ? 1.0 : smoothstep(0.8, 4.6, this.preludeTime);
        const diss = this.envelopeOpening || this.reducedPreludeMotion ? 1.0 : smoothstep(4.85, 5.8, this.preludeTime);
        this.preludeSnowMat.uniforms.uConverge.value = conv;
        this.preludeSnowMat.uniforms.uDissolve.value = diss;
      }

      if (!this.envelopeRevealed && (this.reducedPreludeMotion || this.preludeTime >= 4.85)) {
        this.envelopeRevealed = true;
        const envEl = document.getElementById('intro-envelope');
        const capEl = document.getElementById('prelude-caption');
        if (envEl) envEl.classList.remove('forming');
        if (capEl) {
          capEl.textContent = '轻触火漆印，打开你的圣诞来信';
          capEl.classList.add('ready-glow');
        }
        this._spawnSparks(new THREE.Vector3(0, 0.25, 0.5), 42, 3.2, '#ffe8aa', 0.45);
      }

      if (this.envelopeOpening) {
        this.envelopeOpenProgress = Math.min(1, this.envelopeOpenProgress + visibleDelta * 0.82);
        if (this.preludeSnowMat) {
          this.preludeSnowMat.uniforms.uBurst.value = smoothstep(0.10, 1.0, this.envelopeOpenProgress);
        }
        const pushP = smoothstep(0.22, 1.0, this.envelopeOpenProgress);
        this.camera.position.set(0, lerp(0, 0.4, pushP), lerp(18.0, 22.5, pushP));
        this.camera.lookAt(0, lerp(0, 0.2, pushP), 0);

        if (!this._gateFading && this.envelopeOpenProgress >= 0.58) {
          this._gateFading = true;
          document.getElementById('intro-gate').classList.add('fade-out');
        }

        if (this.envelopeOpenProgress >= 1.0) {
          this.envelopeOpening = false;
          this.started = true;
          document.getElementById('intro-gate')?.classList.add('gone');
          if (this.preludeSnowMesh) this.preludeSnowMesh.visible = false;
          this._resetStory();
          if (this._skipAfterOpen || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            this._skipAfterOpen = false;
            this._jumpToInteractive();
          }
          this.audio.playStarAwaken();
        }
      } else {
        this.camera.position.set(Math.sin(elapsed * 0.35) * 0.32, Math.cos(elapsed * 0.28) * 0.18, 18.0);
        this.camera.lookAt(0, 0, 0);

        // 实时更新 3D 宝石红烤漆火漆印的物理清漆高光角度（融合呼吸流光与鼠标偏转）
        if (this.envelopeRevealed && this.waxSealRenderer) {
          const px = this.envPointer?.active ? this.envPointer.x * 0.34 : 0;
          const py = this.envPointer?.active ? this.envPointer.y * 0.34 : 0;
          const lx = -0.40 + px + Math.sin(elapsed * 1.15) * 0.11;
          const ly = -0.46 + py + Math.cos(elapsed * 0.92) * 0.09;
          if (Math.hypot(lx - this._lastSealLight.x, ly - this._lastSealLight.y) > 0.014) {
            this._lastSealLight.x = lx;
            this._lastSealLight.y = ly;
            this.waxSealRenderer.render(lx, ly);
          }
        }
      }
    }

    // 许愿星灯飞升与自旋
    this.wishGroup.children.forEach((m, idx) => {
      m.rotation.y += dt * 1.4;
      m.scale.setScalar(1 + 0.14 * Math.sin(elapsed * 3.2 + idx));
    });
    for (let i = this.flyingWishes.length - 1; i >= 0; i--) {
      const fw = this.flyingWishes[i];
      fw.p += dt * 0.72;
      const t = smoothstep(0, 1, fw.p);
      const inv = 1 - t;
      fw.orb.position.set(
        inv * inv * fw.start.x + 2 * inv * t * fw.ctrl.x + t * t * fw.end.x,
        inv * inv * fw.start.y + 2 * inv * t * fw.ctrl.y + t * t * fw.end.y,
        inv * inv * fw.start.z + 2 * inv * t * fw.ctrl.z + t * t * fw.end.z
      );
      this._spawnSparks(fw.orb.position, 1, 0.8, '#fff4cc', 0.1);
      if (fw.p >= 1) {
        this.scene.remove(fw.orb);
        fw.orb.geometry.dispose();
        fw.orb.material.dispose();
        const now = new Date();
        const item = {
          id: `wish-${Date.now()}`,
          text: fw.text,
          time: `${now.getFullYear()}.${now.getMonth() + 1}.${now.getDate()} 星愿已挂树`,
          pos: [fw.end.x, fw.end.y, fw.end.z]
        };
        this.state.wishes.push(item);
        this._saveState();
        this._addWishMesh(item);
        this._spawnSparks(fw.end, 65, 3.4, '#ffe49e', 0.6);
        this.audio.playCrownResonance();
        this.flyingWishes.splice(i, 1);
      }
    }

    this.crownStarMesh.rotation.y += dt * 0.65;
    this.crownRing1.rotation.z += dt * 0.35;
    this.crownRing2.rotation.z -= dt * 0.24;

    if (this.unlitRadarTimer > 0) {
      this.unlitRadarTimer = Math.max(0, this.unlitRadarTimer - dt);
    }

    if (this.ornamentItems) {
      for (const item of this.ornamentItems) {
        if (item.impulse > 0) item.impulse = Math.max(0, item.impulse - dt * 1.15);
        const sway = Math.sin(elapsed * 1.8 + item.phase) * 0.08;
        if (item.kind === 'bell') item.visual.rotation.z = sway + Math.sin(elapsed * 22) * 0.45 * item.impulse;
        else if (item.kind === 'snow' || item.kind === 'star') item.visual.rotation.y += dt * (0.75 + item.impulse * 7.5);
        else {
          item.visual.rotation.z = sway;
          item.visual.rotation.y = Math.sin(elapsed * 1.4 + item.phase) * 0.22 + item.impulse * Math.PI * 2;
        }

        const ud = item.visual.userData;
        if (item.lit) {
          if (ud.haloRing1) ud.haloRing1.rotation.z += dt * 1.6;
          if (ud.haloRing2) ud.haloRing2.rotation.x -= dt * 1.25;
          if (ud.crownBadge) {
            ud.crownBadge.rotation.y += dt * 2.4;
            ud.crownBadge.position.y = 0.46 + Math.sin(elapsed * 3.5 + item.phase) * 0.04;
          }
        } else if (ud.unlitRing && ud.unlitMat) {
          // 未点亮状态：微弱冰蓝呼吸圈；若点击了寻宝徽章则高亮放大脉冲指引位置
          ud.unlitRing.lookAt(this.camera.position);
          if (this.unlitRadarTimer > 0) {
            const pulse = 1.15 + 0.55 * Math.abs(Math.sin(elapsed * 7.5 + item.phase));
            ud.unlitRing.scale.setScalar(pulse);
            ud.unlitMat.opacity = 0.95;
          } else {
            ud.unlitRing.scale.setScalar(1.0);
            ud.unlitMat.opacity = 0.18 + 0.12 * Math.sin(elapsed * 2.5 + item.phase);
          }
        }
        item.visual.scale.setScalar(1 + Math.sin(item.impulse * Math.PI) * 0.28);
      }
    }

    for (const box of this.giftBoxes) {
      box.openCur = lerp(box.openCur, box.openTarget, Math.min(1, dt * 4.5));
      box.lidPivot.rotation.x = box.openCur;
    }

    if (this.snowBoost > 0) this.snowBoost = Math.max(0, this.snowBoost - dt);
    const preludeWind = this.started ? 1 : 1.5 - .5 * smoothstep(.8, 4.6, this.preludeTime);
    const snowMul = this.snowBoost > 0 ? 2.6 : preludeWind;
    this._updateSnow(this.farSnow, visibleDelta, snowMul, elapsed);
    this._updateSnow(this.nearSnow, visibleDelta, snowMul * 1.15, elapsed);
    this._updateSparks(dt);

    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.life -= dt * 0.72;
      r.mesh.scale.setScalar(lerp(r.maxScale, 0.5, Math.max(0, r.life)));
      r.mesh.material.opacity = Math.max(0, r.life * 0.75);
      if (r.life <= 0) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        r.mesh.material.dispose();
        this.shockRings.splice(i, 1);
      }
    }

    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i];
      m.line.position.addScaledVector(m.dir, m.speed * dt);
      m.life -= dt * 0.95;
      m.line.material.opacity = Math.max(0, m.life);
      if (m.life <= 0) {
        this.scene.remove(m.line);
        m.line.geometry.dispose();
        m.line.material.dispose();
        this.meteors.splice(i, 1);
      }
    }

    // 登顶烟花文字秀：跟随相机的字幕式粒子，开场登顶与「重看登顶」都会触发
    if (this.finaleTextActive) {
      this.finaleTextTime += dt;
      this.finaleTextFireworks.update(this.finaleTextTime, this.camera);
      if (this.finaleTextFireworks.isFinished(this.finaleTextTime)) {
        this.finaleTextActive = false;
        this.finaleTextTime = 0;
        this.finaleTextFireworks.reset();
      }
    }

    this.composer.render();
  }

  _updateSnow(sys, dt, mul, elapsed) {
    const uniforms = sys.mesh.material.uniforms;
    uniforms.uTime.value = elapsed;
    uniforms.uFall.value += dt * mul;
  }

  _updateSparks(dt) {
    const newTrails = [];
    const drag = Math.pow(.968, dt * 60);
    const trailChance = 1 - Math.pow(.45, dt * 60);
    for (let i = this.burstParticles.length - 1; i >= 0; i--) {
      const p = this.burstParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= drag;
      p.vy = p.vy * drag - 2.35 * dt;
      p.vz *= drag;
      p.life -= p.decay * dt;

      // 彗星柳叶长拖尾：主礼花飞散过程中持续播撒细密渐隐的垂柳金砂尾迹
      if (p.comet && p.life > 0.25 && Math.random() < trailChance && this.burstParticles.length + newTrails.length < this.maxSparks) {
        newTrails.push({
          x: p.x, y: p.y, z: p.z,
          vx: p.vx * 0.12, vy: -0.45, vz: p.vz * 0.12,
          life: p.life * 0.62,
          decay: 1.45,
          size: p.size * 0.58,
          r: p.r, g: p.g, b: p.b,
          comet: false
        });
      }

      if (p.life <= 0) this.burstParticles.splice(i, 1);
    }
    for (let k = 0; k < newTrails.length; k++) {
      this.burstParticles.push(newTrails[k]);
    }

    const n = this.burstParticles.length;
    for (let i = 0; i < n; i++) {
      const p = this.burstParticles[i];
      this.sparkPos[i * 3] = p.x;
      this.sparkPos[i * 3 + 1] = p.y;
      this.sparkPos[i * 3 + 2] = p.z;
      this.sparkCol[i * 3] = p.r * p.life;
      this.sparkCol[i * 3 + 1] = p.g * p.life;
      this.sparkCol[i * 3 + 2] = p.b * p.life;
      this.sparkSize[i] = p.size * (0.5 + p.life * 0.65);
    }
    this.sparkMesh.geometry.attributes.position.needsUpdate = true;
    this.sparkMesh.geometry.attributes.color.needsUpdate = true;
    this.sparkMesh.geometry.attributes.aSize.needsUpdate = true;
    this.sparkMesh.geometry.setDrawRange(0, n);
  }
}

// 页面上的年份不写死：统一取「即将到来的圣诞节」所在年份，
// 与礼盒里的圣诞倒计时保持一致（12 月 26 日之后自动指向下一年）。
function upcomingChristmasYear() {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const xmas = new Date(now.getFullYear(), 11, 25);
  return today > xmas ? now.getFullYear() + 1 : now.getFullYear();
}

window.addEventListener('DOMContentLoaded', async () => {
  // 先填充年份，即使 3D 初始化失败，静态文案也是正确的
  const yearText = String(upcomingChristmasYear());
  document.querySelectorAll('[data-year]').forEach((el) => { el.textContent = yearText; });

  const token = new URLSearchParams(location.search).get('d');
  let shared = null;
  if (token) {
    try { shared = await unpackShare(token); } catch { shared = null; }
  }
  try {
    new ChristmasWishApp(shared);
    document.documentElement.classList.add('app-ready');
  } catch (err) {
    // WebGL 不可用 / 初始化失败时给出可读说明，而不是留下一片空白
    console.error(err);
    document.documentElement.classList.add('app-ready', 'app-failed');
    const veil = document.getElementById('boot-veil');
    if (veil) {
      const note = document.createElement('p');
      note.className = 'boot-veil-error';
      note.textContent = '这台设备的浏览器没能启动 3D 画面（需要 WebGL）。请换用新版 Chrome / Edge / Safari 打开，或在浏览器设置里开启「硬件加速」后重试。';
      veil.appendChild(note);
    }
  }
});
