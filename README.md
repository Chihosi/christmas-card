# 星光圣诞贺卡 · The Christmas Wish

**简体中文** · [English](README.en.md)

> 一张会动的 3D 圣诞贺卡：拆开信封 → 麋鹿踏着烟花绕树登顶 → 烟花在夜空拼出你想说的话 → 拆开礼盒，读手写信、翻拍立得、刮兑换券、勾心愿清单。

纯静态、零构建依赖。克隆下来改一个配置文件，就是一张只属于你们的贺卡。

![license](https://img.shields.io/badge/license-MIT-blue.svg)
![three.js](https://img.shields.io/badge/three.js-r170-2b2b2b.svg)
![build](https://img.shields.io/badge/build-none-brightgreen.svg)
![offline](https://img.shields.io/badge/offline-ready-brightgreen.svg)

> 📌 **仓库里的所有文案与照片都是示例数据**，用来展示效果。请替换成你自己的内容后再使用或公开部署。

---

## 目录

- [效果一览](#效果一览)
- [快速开始](#快速开始)
- [换成你自己的内容](#换成你自己的内容)
- [部署上线](#部署上线)
- [打包成离线文件发送](#打包成离线文件发送)
- [目录结构](#目录结构)
- [测试](#测试)
- [常见问题](#常见问题)
- [许可](#许可)

---

## 效果一览

整个流程约两分钟，全程可以交互：

1. **拆信** — 火漆信封在雪夜里亮起，点击拆开
2. **巡游** — 麋鹿绕着圣诞树奔跑，一路有烟花升起、炸开
3. **登顶拼字** — 麋鹿登上树顶，烟花依次炸开，在夜空里拼出 `finaleText`；整句完整成形后一起停留、一起淡出，可以无限次重播
4. **拆礼盒** — 里面是手写信、拍立得相册、刮刮卡兑换券、冬日心愿清单
5. **自由互动** — 点亮挂饰、仙女棒、幻化爱心、许愿星、纸飞机信箱、星灯心愿

| | |
|---|---|
| **3D 场景** | 圣诞树、麋鹿、飘雪、星夜，全部由 three.js 实时渲染 |
| **烟花** | 分层粒子（升空拖尾 / 爆闪光晕 / 冲击波环 / 主体 + 火星 + 星尘），五种爆型，疏密起伏的节奏编排 |
| **双模式** | 恋人挚爱版 / 挚友通用祝福版，一键切换 |
| **可视化编辑台** | 在浏览器里填表就能改文案、换照片、配音乐，不用碰 JSON |
| **完全离线** | three.js 已随仓库放在 `vendor/`，断网也能运行；所有光晕贴图由程序生成 |
| **移动端适配** | 窄屏自动换版式，触控目标不小于 44px |
| **无障碍** | 弹窗支持 Esc 关闭与焦点管理，隐藏层使用 `inert`，开启「减少动态效果」时直接呈现终态 |

---

## 快速开始

**需要**：任意现代浏览器（Chrome / Edge / Safari / Firefox）。
**不需要**：Node、Python 或任何构建工具（Windows 启动脚本用的是系统自带的 PowerShell）。

> ⚠️ **不能直接双击 `index.html`**。页面使用 ES module，浏览器在 `file://` 协议下会拦截脚本，结果就是一片空白。必须用下面任意一种方式起一个本地服务。

### Windows

双击 **`start.bat`**，浏览器会自动打开 <http://127.0.0.1:8766/>。

想改内容就双击 **`编辑贺卡.bat`**（打开可视化编辑台）。看完双击 `停止服务.bat`，或直接关掉黑色命令行窗口。

### macOS / Linux

```bash
python3 serve.py
```

然后打开终端里打印的地址（默认 <http://127.0.0.1:8766/>）。

### 任意系统（最省事）

在项目根目录执行：

```bash
python3 -m http.server 8766
```

然后访问 <http://127.0.0.1:8766/>。这个方式不依赖仓库里的任何脚本。

### 用手机预览

`serve.py` 会监听局域网并打印 `same Wi-Fi: http://<你的内网 IP>:8766`。手机和电脑连同一个 Wi-Fi，打开这个地址即可。

---

## 换成你自己的内容

**只需要改一个文件：`card-config.js`。** 改完保存、刷新页面就生效。

| 想改什么 | 怎么改 |
|---|---|
| 称呼、落款、祝福语、纪念日 | `to` / `from` / `msg` / `anniversary` |
| 登顶时烟花拼出的文字 | `finaleText`（建议 2~8 字，中英文都行） |
| 手写信正文 | `letterTitle` / `letterParagraphs` |
| 兑换券、心愿清单、悄悄话 | `coupons` / `checklist` / `whispers` |
| 4 张拍立得 | 替换 `photos/0.jpg` ~ `photos/3.jpg`，文字改 `polaroids[].caption` / `note` |
| 背景音乐 | 放一个 `bgm.mp3` 到根目录，再把 `bgm` 改成 `"./bgm.mp3"` |
| 恋人版 / 通用版 | `mode`：`"lover"` 或 `"general"` |

删掉某个字段，它会回退到 `presets.js` 里对应模式的默认示例文案；留空字符串则是故意留白（比如隐藏纪念日印章）。

不想手写 JSON？双击 **`编辑贺卡.bat`** 用可视化编辑台填表保存。

📖 完整字段说明：[docs/定制指南.md](docs/定制指南.md)
🖼 哪些是示例、怎么替换：[docs/示例内容说明.md](docs/示例内容说明.md)

---

## 部署上线

这是一个纯静态站点，可以直接托管到任何静态托管服务：GitHub Pages、Netlify、Vercel、对象存储、自己的 Nginx。

> ⚠️ **部署时不要上传编辑台和本地服务脚本**：`editor.html`、`serve.ps1`、`serve.py`、`stop-server.ps1`、`*.bat`。它们只在本地改内容时用得到，公开部署既没意义，也会把编辑入口暴露给所有人。

分步步骤（含 GitHub Pages）见 **[docs/部署指南.md](docs/部署指南.md)**。

---

## 打包成离线文件发送

想把整张贺卡直接发给对方，不走网站？

```bash
python tools/build.py
```

产出 `dist/christmas-card/` 和 `dist/christmas-card.zip`：只包含运行必需文件，ZIP 时间戳固定，可复现。对方解压后起一个本地服务就能看。

---

## 目录结构

```
.
├── index.html              贺卡主页面
├── editor.html             可视化编辑台（本地改内容用）
├── card-config.js          ★ 唯一需要编辑的配置文件
├── app.js                  主逻辑（场景、互动、礼盒、无障碍）
├── audio.js                音效与背景音乐
├── parade-fireworks.js     巡游烟花与登顶文字烟花
├── presets.js              双模式默认示例文案
├── island.js / materials.js / ornaments.js / reindeer.js / envelope-material.js
│                           3D 场景各模块
├── styles.css              全部样式（含移动端与无障碍）
├── photos/                 4 张占位照片（由 tools/make-placeholders.py 生成）
├── vendor/                 three.js r170 及其 addons（离线可用）+ LICENSE
├── docs/
│   ├── 定制指南.md          card-config.js 字段详解与编辑台用法
│   ├── 示例内容说明.md       哪些是示例数据、怎么替换
│   └── 部署指南.md          GitHub Pages 与其他静态托管
├── tests/run-tests.mjs     离线回归测试（零依赖，仅需 Node 18+）
├── tools/
│   ├── build.py            打包离线分发包
│   └── make-placeholders.py 生成占位照片
├── serve.py / serve.ps1 / stop-server.ps1   本地服务
├── start.bat / 编辑贺卡.bat / 停止服务.bat   Windows 双击入口
├── README.md / README.en.md 中英文说明（本文件 / English）
├── LICENSE                 MIT
└── .gitignore
```

---

## 测试

```bash
node tests/run-tests.mjs
```

零第三方依赖，只需 Node 18+。共 10 组 103 项断言，覆盖：

- JS 语法与配置合并
- 烟花逻辑与性能
- 安全相关的静态断言
- 资源完整性
- 烟花视觉增强与节奏场景
- 登顶回放与正式流程的同步一致性
- 文字完整呈现的时序
- 窄屏拍立得版式

测试会加载仓库里真实的 `vendor/three.module.js` 渲染烟花，断言基于真实编排参数，而不是纸面检查。

---

## 常见问题

**双击 `index.html` 打开是空白？**
ES module 在 `file://` 下会被浏览器拦截。请用「快速开始」里的任意一种方式起本地服务。

**换照片没反应 / 报错？**
在编辑台里点相框换照片会写入 `photos/` 目录，这需要本地服务在运行。纯静态部署（如 GitHub Pages）时只能通过替换文件来换照片。

**控制台有一条 `bgm.mp3` 的 404？**
正常现象。仓库不含音频，页面会自动探测一次 `bgm.mp3` 是否存在，不存在就改用内置的程序化钢琴曲，不影响播放。

**断网能用吗？**
能。three.js 在 `vendor/` 里，贴图全部程序生成。只有字体走 Google Fonts 外链（非阻塞），断网时自动降级为系统字体，动画和功能不受影响。需要严格零外网，可以删掉 `index.html` 头部那 3 行 `<link>`。

**换设备后进度和心愿不见了？**
点亮进度、收藏、许下的心愿存在浏览器的 localStorage / IndexedDB 里，只在本机本浏览器有效，不会同步到其他设备。

**想换端口？**
默认端口 8766 写在几个脚本里，修改方法见 [docs/定制指南.md](docs/定制指南.md)。

---

## 许可

本项目代码以 **[MIT](LICENSE)** 授权。

### 第三方组件

| 组件 | 用途 | 许可 |
|---|---|---|
| [three.js](https://github.com/mrdoob/three.js) r170 | 3D 渲染（`vendor/`，含 addons） | MIT，见 `vendor/LICENSE` |
| Google Fonts：Cinzel、Great Vibes、Ma Shan Zheng、Noto Serif SC、Playfair Display | 页面字体（外链加载） | SIL Open Font License 1.1 |

`photos/` 下的占位图由 `tools/make-placeholders.py` 生成，不含任何真人、真实地点或第三方素材，随仓库以 MIT 授权分发。

**关于音乐**：仓库不含任何音频。请只使用你自己录制、已获授权或明确可自由使用的音乐；不要把商业录音放进公开仓库或公开部署。
