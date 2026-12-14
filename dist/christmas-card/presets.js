// 贺卡多模式预设与可定制数据管理（支持「恋人挚爱版」与「挚友/通用祝福版」一键切换及随时自定义）

export const MODE_PRESETS = {
  lover: {
    modeLabel: '恋人挚爱版',
    to: '我最爱的你',
    from: '永远爱你的我',
    msg: '愿这个冬天，所有美好都如约而至',
    anniversary: '2024-12-25',
    letterTitle: '致挚爱的冬日手写信',
    letterParagraphs: [
      '展信佳，我最偏爱的你：',
      '当第一片雪花落进深蓝色的夜空，金色麋鹿踏着微光奔向树顶，我最想做的事，就是把这一整片亮起来的星河捧到你面前。',
      '遇见你之后，寒冷的季节有了具象的温度——是并肩散步时揣进同一个口袋的双手，是街头热气腾腾的甜香，也是每次回头都能看见你眉眼弯弯的心安。',
      '谢谢你出现在我的生命里。未来的每一个圣诞夜与四季更迭，我都想牵着你的手，慢慢走、深深爱。'
    ],
    polaroids: [
      {
        caption: 'First Snow · 与你共看的第一场冬雪',
        note: '雪落满肩头，算不算一起白了头',
        gradient: 'linear-gradient(180deg, #0d1b3e 0%, #243b6b 55%, #5c4b7d 100%)',
        icon: '❄  ✦  ♥  ✦  ❄'
      },
      {
        caption: 'Warm Cocoa · 掌心捧着的热可可与你',
        note: '热气氤氲了玻璃窗，你的笑比糖更甜',
        gradient: 'linear-gradient(180deg, #2b1829 0%, #562b44 55%, #8c4f5e 100%)',
        icon: '☕  ✦  ♥  ✦  ✦'
      },
      {
        caption: 'Starlight Walk · 冬夜路灯下的并肩倒影',
        note: '影子被拉得很长，连沉默都觉得浪漫',
        gradient: 'linear-gradient(180deg, #0f2027 0%, #203a43 55%, #2c5364 100%)',
        icon: '✧  🕯  ♥  🕯  ✧'
      },
      {
        caption: 'Christmas Wish · 许下关于我们的每一个明年',
        note: '岁岁常欢愉，年年皆胜意，身边永远是你',
        gradient: 'linear-gradient(180deg, #1a1438 0%, #37255c 55%, #734b6d 100%)',
        icon: '★  🎄  ♥  🦌  ★'
      }
    ],
    coupons: [
      { title: '冬日热红酒微醺券', desc: '凭此券可随时召唤我陪你喝一杯热红酒或热奶茶，管接管送。' },
      { title: '无条件抱抱充电券', desc: '无论何时何地，只要亮出此券，立即获得长达 60 秒的温暖拥抱。' },
      { title: '小情绪一键清零券', desc: '发生任何小拌嘴时使用，我将无条件先低头哄你开心，绝不讲道理。' },
      { title: '初雪夜晚散步兑换券', desc: '下雪或降温的夜晚，牵手去街头慢悠悠散步，顺便买刚出炉的烤红薯。' },
      { title: '周末大餐钦点权', desc: '本周末菜单由你全权做主，想吃什么我都陪你去打卡（或亲手做给你）。' },
      { title: '圣诞愿望保底实现券', desc: '说出一个你藏在心里的小愿望，今年之内我一定帮你想办法实现。' }
    ],
    checklist: [
      '一起在圣诞树下拍一张冬日合照',
      '窝在温暖的毯子里看一部圣诞老电影',
      '手牵手去吃一顿热气腾腾的冬日火锅',
      '互相为对方挑一件神秘的小礼物',
      '在起雾的玻璃窗上画下我们的名字缩写',
      '一起倒数迎接新年的第一声钟响'
    ],
    whispers: [
      '✦ 偷偷告诉你：遇见你，是我今年最幸运的事。',
      '✦ 这一颗星光，专门用来照亮你的每一个梦。',
      '✦ 圣诞快乐，愿你永远被温柔与偏爱包围。',
      '✦ 漫天星尘落下来，每一颗都在说：我很想你。',
      '✦ 愿我们一起跨过这个冬天，奔向无数个春夏秋冬。'
    ]
  },

  general: {
    modeLabel: '挚友 / 通用祝福版',
    to: '亲爱的朋友',
    from: '挂念你的老友',
    msg: '愿这个冬天，温暖与好运都如约而至',
    anniversary: '',
    letterTitle: '一封来自冬夜星空的圣诞贺信',
    letterParagraphs: [
      '见字如面，亲爱的朋友：',
      '又是一年岁末冬深，当街角的圣诞灯火亮起，第一个想把这份星光分享给你。',
      '感谢这一年里每一次温暖的问候、并肩的努力与开怀的畅谈。哪怕平日各自忙碌，想起远方有你这样的同行者，心里便觉得格外踏实。',
      '愿这棵为你点亮的圣诞树扫去一年的疲惫，祝你圣诞快乐，新的一年万事顺遂、光芒万丈！'
    ],
    polaroids: [
      {
        caption: 'Peace & Joy · 岁末长安，喜乐常伴',
        note: '愿每一个平凡的日子都泛着微光',
        gradient: 'linear-gradient(180deg, #0b1d3a 0%, #1d3c6a 55%, #3d6cb9 100%)',
        icon: '❄  ✦  🎄  ✦  ❄'
      },
      {
        caption: 'Warm Winter · 三餐四季，温暖顺遂',
        note: '天冷记得添衣，照顾好闪闪发光的自己',
        gradient: 'linear-gradient(180deg, #1f2937 0%, #374151 55%, #6b5b4d 100%)',
        icon: '☕  ✦  ★  ✦  🕯'
      },
      {
        caption: 'Shining Future · 奔赴山海，皆得所愿',
        note: '所有的努力都会在来年开花结果',
        gradient: 'linear-gradient(180deg, #0f2027 0%, #203a43 55%, #2c5364 100%)',
        icon: '✧  ☄  ✦  ☄  ✧'
      },
      {
        caption: 'Merry Christmas · 友谊长存，岁岁欢愉',
        note: '有空常聚，干杯庆祝每一个好消息',
        gradient: 'linear-gradient(180deg, #1d1b38 0%, #332d63 55%, #5c528a 100%)',
        icon: '★  🔔  🎁  🦌  ★'
      }
    ],
    coupons: [
      { title: '好运爆棚上上签', desc: '刮开此卡者，接下来一整年大事小事皆逢凶化吉、顺风顺水！' },
      { title: '随时约饭畅聊兑换券', desc: '凭此截图随时约我吃顿好的，不聊KPI，只聊开心事！' },
      { title: '烦恼一键清零护身符', desc: '所有焦虑、内耗与疲惫到此为止，明天醒来又是满血好心情。' },
      { title: '灵感与财运双丰收卡', desc: '新的一年才思泉涌、钱包鼓鼓，心心念念的目标全部拿下！' },
      { title: '深度好眠一夜无梦券', desc: '愿你今夜卸下所有压力，在冬夜星光里睡一个香甜踏实的好觉。' },
      { title: '心想事成万能祝福卡', desc: '默默在心里许下一个新年愿望吧，圣诞星光已经收到并为你加急派送！' }
    ],
    checklist: [
      '在忙碌之余奖励自己一顿热腾腾的美食',
      '早睡一晚，睡个不被闹钟吵醒的好觉',
      '拍下今年冬天看到的第一抹好看夜景',
      '和许久未见的好朋友约一次冬日聚餐',
      '整理这一年的高光时刻，夸夸努力的自己',
      '满怀期待地写下新年的第一个小目标'
    ],
    whispers: [
      '✦ 祝你圣诞快乐，新的一年闪闪发光、万事胜意！',
      '✦ 愿所有好运都在这个冬天向你奔赴而来。',
      '✦ 岁末将至，敬颂冬绥，平安喜乐常伴左右。',
      '✦ 愿你眼里有星辰，心中有山海，脚下有清风。',
      '✦ 天冷记得添衣，愿你每天都有值得开心的小确幸。'
    ]
  }
};

// 生成 3D 立体六瓣大雪花表面点云（供通用模式下替代 3D 爱心幻化）
export function sample3DSnowflakePoint() {
  const arm = Math.floor(Math.random() * 6);
  const baseAngle = (arm * Math.PI) / 3;
  const rMain = Math.random() * 4.6;
  let lx = 0;
  let ly = rMain;

  // 55% 概率落在侧边 V 形对称冰晶分叉上
  if (Math.random() < 0.55 && rMain > 0.8) {
    const branchNodes = [1.4, 2.6, 3.6];
    const node = branchNodes[Math.floor(Math.random() * branchNodes.length)];
    const bLen = (4.8 - node) * 0.42 * Math.random();
    const side = Math.random() < 0.5 ? -1 : 1;
    const bAngle = side * (Math.PI / 3);
    lx = Math.sin(bAngle) * bLen;
    ly = node + Math.cos(bAngle) * bLen;
  } else {
    lx = (Math.random() - 0.5) * 0.16;
  }

  const ca = Math.cos(baseAngle);
  const sa = Math.sin(baseAngle);
  const x = lx * ca - ly * sa;
  const y = lx * sa + ly * ca + 0.6;
  const z = (Math.random() - 0.5) * 0.45;
  return [x, y, z];
}

// ==================== 整包分发：把包内单一配置文件合并进预设 ====================
// card-config.js 是普通 script，在本模块被 import 之前已同步执行完毕，
// 因此这里可以直接读取 window.CHRISTMAS_CARD_CONFIG。
// 两个模式都合并文字内容，仅保留各自的视觉差异（gradient / icon / modeLabel），
// 这样在贺卡里切换「恋人版 / 通用版」也不会丢失定制文案。
(function applyOfflineCardConfig() {
  const cfg = (typeof window !== 'undefined') ? window.CHRISTMAS_CARD_CONFIG : null;
  if (!cfg || typeof cfg !== 'object') return;

  const textKeys = [
    'to', 'from', 'msg', 'finaleText', 'anniversary', 'letterTitle',
    'letterParagraphs', 'coupons', 'checklist', 'whispers'
  ];

  Object.keys(MODE_PRESETS).forEach((mode) => {
    const preset = MODE_PRESETS[mode];

    textKeys.forEach((key) => {
      if (cfg[key] !== undefined && cfg[key] !== null) preset[key] = cfg[key];
    });

    if (Array.isArray(cfg.polaroids)) {
      preset.polaroids = preset.polaroids.map((base, index) => {
        const custom = cfg.polaroids[index] || {};
        const merged = { ...base };
        if (custom.caption !== undefined) merged.caption = custom.caption;
        if (custom.note !== undefined) merged.note = custom.note;
        if (custom.gradient) merged.gradient = custom.gradient;
        if (custom.icon) merged.icon = custom.icon;
        // photo 会作为 sharePath 被 _hydratePhotos() 直接当作图片 URL 加载
        if (custom.photo) merged.sharePath = custom.photo;
        return merged;
      });
    }

    // bgmUrl 由 app.js 的 _loadState() 读取，作为随包生效的默认背景音乐
    if (cfg.bgm !== undefined) preset.bgmUrl = cfg.bgm || '';
  });
})();
