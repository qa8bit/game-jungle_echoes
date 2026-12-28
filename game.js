/* ============================================================
 * 雨林残响 JUNGLE ECHO
 * 俯视角 2D 像素风 · 越战丛林 · 双人本地合作
 *   P1「阿岩」：腿伤眼伤的老兵，WASD 八向移动，J 射击，K 拉起队友
 *   P2「小镜」：场上实体，方向键移动（镜头始终居中），Enter 操作机关 / 救援
 * 纯 Canvas 手绘像素，无外部素材
 * ============================================================ */
(function () {
  'use strict';

  /* ---------------- 画布 ---------------- */
  const VIEW_W = 400, VIEW_H = 225, TILE = 16;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let dpr = 1, cssW = 0, cssH = 0, scale = 3, offX = 0, offY = 0;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    cssW = window.innerWidth;
    cssH = window.innerHeight;
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';
    scale = Math.max(1, Math.min(6, Math.min(Math.floor(cssW / VIEW_W), Math.floor(cssH / VIEW_H))));
    offX = Math.floor((cssW - VIEW_W * scale) / 2);
    offY = Math.floor((cssH - VIEW_H * scale) / 2);
  }

  /* ---------------- 小工具 ---------------- */
  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function len2(x, y) { return Math.sqrt(x * x + y * y); }
  function hash2(x, y) {
    let h = (x * 374761393 + y * 668265263) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = (h ^ (h >>> 16)) >>> 0;
    return h / 4294967295;
  }
  function overlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }
  const DIRS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];
  function dirFromVec(x, y) {
    let i = Math.round(Math.atan2(y, x) / (Math.PI / 4));
    i = ((i + 2) % 8 + 8) % 8;
    return i;
  }
  function r(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }

  /* ---------------- 配色 ---------------- */
﻿﻿﻿﻿﻿  const C = {
    black: '#050806',
    floor: '#38452a',
    floor2: '#3e4c2e',
    floorDot: '#55663a',
    wall: '#0c1308',
    wallTop: '#405426',
    wallDark: '#070d05',
    cyan: '#b8e37a',
    cyanDim: '#6f8f43',
    magenta: '#ffcf6b',
    magentaDim: '#8a6a2d',
    amber: '#ffb454',
    red: '#ff6b4a',
    green: '#8fdc8a',
    white: '#eef3e2',
    grey: '#8f9c82',
    dark: '#0b110a',
    mud: '#3a3122',
    water: '#1b2f2e'
  };


  /* ---------------- 输入 ---------------- */
  const input = { keys: Object.create(null), pressed: Object.create(null) };
  const GAME_KEYS = {
    KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, KeyJ: 1, KeyK: 1,
    ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1,
    Enter: 1, Space: 1, Escape: 1
  };
  window.addEventListener('keydown', function (e) {
    if (GAME_KEYS[e.code]) e.preventDefault();
    if (!e.repeat) input.pressed[e.code] = true;
    input.keys[e.code] = true;
    initAudio();
    if (actx && actx.state === 'suspended') { actx.resume(); }
  });
  window.addEventListener('keyup', function (e) {
    delete input.keys[e.code];
  });
  window.addEventListener('blur', function () { input.keys = Object.create(null); });
  function down(c) { return !!input.keys[c]; }
  function hit(c) { return !!input.pressed[c]; }

  /* ---------------- 音效（WebAudio 合成，无素材） ---------------- */
  let actx = null;
  function initAudio() {
    if (actx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) actx = new AC();
    } catch (e) { actx = null; }
  }
  const SFX = {
    shoot: [190, 0.09, 'sawtooth', 0.06],
    hit: [300, 0.05, 'sawtooth', 0.05],
    hurt: [140, 0.16, 'square', 0.10],
    boom: [70, 0.35, 'sawtooth', 0.16],
    toggle: [880, 0.10, 'sine', 0.07],
    pickup: [1040, 0.12, 'triangle', 0.07],
    down: [90, 0.5, 'triangle', 0.16],
    shield: [420, 0.2, 'sine', 0.08]
  };
  function sfx(name) {
    if (!actx || actx.state === 'suspended') return;
    const cfg = SFX[name];
    if (!cfg) return;
    try {
      const t = actx.currentTime;
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = cfg[2];
      o.frequency.setValueAtTime(cfg[0], t);
      o.frequency.exponentialRampToValueAtTime(Math.max(40, cfg[0] * 0.45), t + cfg[1]);
      g.gain.setValueAtTime(cfg[3], t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + cfg[1]);
      o.connect(g);
      g.connect(actx.destination);
      o.start(t);
      o.stop(t + cfg[1] + 0.02);
    } catch (e) { /* 忽略 */ }
  }

  /* ---------------- 关卡数据 ---------------- */
  // rooms: 挖空的房间矩形；blocks: 房间内的墙柱
  const LEVELS = [
    {
      name: '01 · 林线',
      seed: 11, clutter: 40,
      cols: 76, rows: 52,
      rooms: [
        { x: 4, y: 28, w: 26, h: 18 },
        { x: 30, y: 33, w: 10, h: 5 },
        { x: 40, y: 18, w: 28, h: 22 },
        { x: 68, y: 22, w: 6, h: 7 },
        { x: 50, y: 40, w: 6, h: 8 },
        { x: 36, y: 47, w: 30, h: 5 }
      ],
      p1: { x: 7, y: 32 }, p2: { x: 12, y: 32 },
      mechs: [
        { t: 'lever', x: 26, y: 34, target: 'g1' },
        { t: 'gate', x: 30, y: 33, w: 1, h: 5, id: 'g1', open: false }
      ],
      enemies: [
        { t: 'crawler', x: 8, y: 38 },
        { t: 'crawler', x: 14, y: 42 },
        { t: 'drone', x: 22, y: 35 },
        { t: 'crawler', x: 44, y: 24 },
        { t: 'drone', x: 56, y: 22 },
        { t: 'crawler', x: 62, y: 34 },
        { t: 'turret', x: 50, y: 30 },
        { t: 'crawler', x: 70, y: 25 },
        { t: 'crawler', x: 42, y: 49 },
        { t: 'turret', x: 60, y: 49 }
      ],
      pickups: [
        { t: 'health', x: 71, y: 24 },
        { t: 'health', x: 48, y: 49 }
      ],
      triggers: [
        {
          x: 31, y: 32, w: 8, h: 7,
          lines: [
            ['镜', '竹闸锁着。左边的绞盘我去放。'],
            ['岩', '快点，雨里有人。']
          ]
        },
        {
          x: 40, y: 47, w: 22, h: 5,
          lines: [
            ['镜', '这条横廊通到河边，尽头有光。'],
            ['岩', '我的右眼……看东西有重影。']
          ]
        }
      ],
      intro: [
        ['系统', '雨林第三天。炮击后的第七个小时。'],
        ['岩', '腿还能走。右眼……看不见了。'],
        ['镜', '电台在我背上。你只管走和开枪。'],
        ['岩', '前面是断桥。'],
        ['镜', '竹闸锁着，我去找绞盘。']
      ],
      outro: [
        ['镜', '林线过了。前面是雷区。'],
        ['岩', '我听见探照灯的声音。']
      ]
    },
    {
      name: '02 · 雷区',
      seed: 23, clutter: 42,
      cols: 80, rows: 58,
      rooms: [
        { x: 4, y: 36, w: 24, h: 16 },
        { x: 28, y: 40, w: 10, h: 5 },
        { x: 38, y: 26, w: 30, h: 22 },
        { x: 52, y: 14, w: 6, h: 12 },
        { x: 44, y: 2, w: 26, h: 12 },
        { x: 68, y: 30, w: 6, h: 8 }
      ],
      p1: { x: 7, y: 42 }, p2: { x: 12, y: 42 },
      mechs: [
        { t: 'lever', x: 24, y: 42, target: 'g1' },
        { t: 'gate', x: 28, y: 40, w: 1, h: 5, id: 'g1', open: false },
        { t: 'laser', x: 38, y: 35, w: 30, h: 1, id: 'l1', on: true },
        { t: 'console', x: 63, y: 44, target: 'l1' },
        { t: 'crusher', x: 52, y: 16, w: 6, h: 2 }
      ],
      enemies: [
        { t: 'crawler', x: 8, y: 42 },
        { t: 'crawler', x: 14, y: 48 },
        { t: 'drone', x: 20, y: 38 },
        { t: 'crawler', x: 44, y: 30 },
        { t: 'drone', x: 60, y: 30 },
        { t: 'crawler', x: 50, y: 44 },
        { t: 'turret', x: 66, y: 40 },
        { t: 'crawler', x: 48, y: 6 },
        { t: 'drone', x: 58, y: 8 },
        { t: 'crawler', x: 66, y: 6 },
        { t: 'crawler', x: 70, y: 33 },
        { t: 'crawler', x: 54, y: 20 }
      ],
      pickups: [
        { t: 'health', x: 66, y: 10 },
        { t: 'health', x: 71, y: 36 },
        { t: 'health', x: 46, y: 44 }
      ],
      triggers: [
        {
          x: 38, y: 26, w: 6, h: 8,
          lines: [
            ['镜', '探照灯横着扫。右边有引爆器，我去断电。'],
            ['岩', '灯灭之前别让我动。']
          ]
        },
        {
          x: 52, y: 14, w: 6, h: 4,
          lines: [
            ['镜', '头顶是滚木。把追兵引进来，我数三下就放。'],
            ['岩', '你数慢点。']
          ]
        }
      ],
      intro: [
        ['镜', '雷区。探照灯连着机枪，绞盘和引爆器都在里面。'],
        ['岩', '这条腿踩不了太快。'],
        ['镜', '那就让他们来找你。']
      ],
      outro: [
        ['镜', '河谷就在前面。'],
        ['岩', '水声能盖住枪声。']
      ]
    },
    {
      name: '03 · 河谷',
      seed: 37, clutter: 44,
      cols: 84, rows: 60,
      rooms: [
        { x: 4, y: 38, w: 22, h: 16 },
        { x: 26, y: 42, w: 10, h: 4 },
        { x: 36, y: 24, w: 28, h: 26 },
        { x: 64, y: 30, w: 6, h: 10 },
        { x: 70, y: 18, w: 10, h: 26 },
        { x: 36, y: 50, w: 16, h: 6 }
      ],
      p1: { x: 7, y: 44 }, p2: { x: 12, y: 44 },
      mechs: [
        { t: 'lever', x: 22, y: 44, target: 'g1' },
        { t: 'gate', x: 26, y: 42, w: 1, h: 4, id: 'g1', open: false },
        { t: 'laser', x: 36, y: 36, w: 34, h: 1, id: 'l1', on: true },
        { t: 'console', x: 60, y: 44, target: 'l1' },
        { t: 'crusher', x: 64, y: 34, w: 6, h: 2 }
      ],
      enemies: [
        { t: 'crawler', x: 8, y: 44 },
        { t: 'crawler', x: 14, y: 50 },
        { t: 'drone', x: 20, y: 46 },
        { t: 'crawler', x: 42, y: 28 },
        { t: 'drone', x: 52, y: 28 },
        { t: 'crawler', x: 58, y: 44 },
        { t: 'turret', x: 46, y: 44 },
        { t: 'crawler', x: 60, y: 30 },
        { t: 'crawler', x: 74, y: 24 },
        { t: 'drone', x: 74, y: 34 },
        { t: 'crawler', x: 74, y: 40 },
        { t: 'crawler', x: 40, y: 52 },
        { t: 'turret', x: 46, y: 52 }
      ],
      pickups: [
        { t: 'health', x: 76, y: 30 },
        { t: 'health', x: 48, y: 52 },
        { t: 'health', x: 22, y: 40 }
      ],
      triggers: [
        {
          x: 36, y: 24, w: 6, h: 8,
          lines: [
            ['镜', '河岸被探照灯封住了，控制台在东南角。'],
            ['岩', '我先找掩体。']
          ]
        },
        {
          x: 36, y: 50, w: 14, h: 6,
          lines: [
            ['镜', '这里有急救包，还有一段断桥的绞盘。'],
            ['岩', '拿上就走，别停。']
          ]
        }
      ],
      intro: [
        ['镜', '河谷。水不深，但两岸都是他们的哨。'],
        ['岩', '你走前面，我盯着后面。']
      ],
      outro: [
        ['镜', '过了河就是补给站。'],
        ['岩', '我闻到汽油味了。']
      ]
    },
    {
      name: '04 · 补给站',
      seed: 51, clutter: 38,
      cols: 88, rows: 60,
      rooms: [
        { x: 4, y: 40, w: 18, h: 14 },
        { x: 22, y: 44, w: 10, h: 4 },
        { x: 32, y: 30, w: 26, h: 20 },
        { x: 54, y: 34, w: 8, h: 5 },
        { x: 62, y: 22, w: 18, h: 18 },
        { x: 54, y: 44, w: 10, h: 8 },
        { x: 62, y: 40, w: 5, h: 4 },
        { x: 80, y: 30, w: 6, h: 20 }
      ],
      p1: { x: 7, y: 46 }, p2: { x: 12, y: 46 },
      mechs: [
        { t: 'lever', x: 18, y: 46, target: 'g1' },
        { t: 'gate', x: 22, y: 44, w: 1, h: 4, id: 'g1', open: false },
        { t: 'crusher', x: 54, y: 34, w: 8, h: 2 },
        { t: 'laser', x: 32, y: 38, w: 26, h: 1, id: 'l1', on: true },
        { t: 'console', x: 58, y: 48, target: 'l1' }
      ],
      enemies: [
        { t: 'crawler', x: 8, y: 46 },
        { t: 'crawler', x: 14, y: 42 },
        { t: 'drone', x: 18, y: 50 },
        { t: 'crawler', x: 38, y: 34 },
        { t: 'crawler', x: 48, y: 34 },
        { t: 'drone', x: 44, y: 46 },
        { t: 'turret', x: 52, y: 42 },
        { t: 'crawler', x: 66, y: 26 },
        { t: 'crawler', x: 74, y: 30 },
        { t: 'drone', x: 68, y: 36 },
        { t: 'crawler', x: 58, y: 46 },
        { t: 'turret', x: 82, y: 34 },
        { t: 'crawler', x: 82, y: 44 }
      ],
      pickups: [
        { t: 'health', x: 76, y: 24 },
        { t: 'health', x: 60, y: 50 },
        { t: 'health', x: 83, y: 40 }
      ],
      triggers: [
        {
          x: 32, y: 30, w: 6, h: 8,
          lines: [
            ['镜', '补给站。油桶、电台，还有巡逻。'],
            ['岩', '打完这里，前面就是前哨。']
          ]
        },
        {
          x: 54, y: 44, w: 8, h: 8,
          lines: [
            ['镜', '急救包和弹药都在这。'],
            ['岩', '省着点用。']
          ]
        }
      ],
      intro: [
        ['镜', '敌军补给站。电台一直开着，他们在叫援兵。'],
        ['岩', '那就在援兵到之前解决。']
      ],
      outro: [
        ['镜', '前哨在林子尽头。'],
        ['岩', '把炮击指引准备好。']
      ]
    },
    {
      name: '05 · 前哨',
      seed: 73, clutter: 50,
      cols: 84, rows: 58,
      rooms: [
        { x: 4, y: 36, w: 18, h: 14 },
        { x: 22, y: 40, w: 10, h: 4 },
        { x: 32, y: 4, w: 46, h: 36 },
        { x: 32, y: 40, w: 14, h: 8 }
      ],
      p1: { x: 7, y: 42 }, p2: { x: 12, y: 42 },
      mechs: [
        { t: 'console', x: 36, y: 34, target: 'shield' }
      ],
      enemies: [
        { t: 'crawler', x: 40, y: 20 },
        { t: 'crawler', x: 60, y: 30 },
        { t: 'crawler', x: 70, y: 10 },
        { t: 'crawler', x: 46, y: 34 },
        { t: 'drone', x: 72, y: 20 },
        { t: 'drone', x: 36, y: 10 }
      ],
      pickups: [
        { t: 'health', x: 38, y: 44 },
        { t: 'health', x: 70, y: 34 }
      ],
      boss: { x: 54, y: 16, hp: 80 },
      triggers: [
        {
          x: 33, y: 40, w: 10, h: 7,
          lines: [
            ['系统', '敌方装甲单位：铁蜈蚣。干扰器在线。'],
            ['镜', '控制台在左边，我过去叫炮击。'],
            ['岩', '七秒够我换一个弹匣。']
          ]
        }
      ],
      intro: [
        ['镜', '前哨。铁蜈蚣在中间，干扰器开着。'],
        ['岩', '那就让它的护盾停七秒。']
      ],
      outro: [
        ['镜', '目标摧毁。撤离线在东边。'],
        ['岩', '扶我一把，这条腿不听话了。'],
        ['镜', '回去以后，我请你喝热的。']
      ]
    }
  ];

  /* ---------------- 游戏状态 ---------------- */
  const S = {
    state: 'title',
    level: 0, t: 0, time: 0,
    cam: { x: 0, y: 0 }, shake: 0,
    world: { map: [], cols: 0, rows: 0, w: 0, h: 0 },
    player: null, p2: null,
    enemies: [], bullets: [], ebullets: [], parts: [], pickups: [], mechs: [], triggers: [],
    boss: null, dialogue: null, afterDialogue: null,
    clearT: 0, clearing: false, banner: 0, deaths: 0
  };

  /* ---------------- 关卡加载 ---------------- */
  function buildMap(cols, rows, rooms, blocks) {
    const grid = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) row.push('#');
      grid.push(row);
    }
    (rooms || []).forEach(function (rm) {
      for (let y = rm.y; y < rm.y + rm.h; y++) {
        for (let x = rm.x; x < rm.x + rm.w; x++) {
          if (x > 0 && y > 0 && x < cols - 1 && y < rows - 1) grid[y][x] = '.';
        }
      }
    });
    (blocks || []).forEach(function (b) {
      for (let y = b.y; y < b.y + b.h; y++) {
        for (let x = b.x; x < b.x + b.w; x++) {
          if (x > 0 && y > 0 && x < cols - 1 && y < rows - 1) grid[y][x] = '#';
        }
      }
    });
    return grid.map(function (row) { return row.join(''); });
  }

  // 在房间里撒一些灌木/石头当掩体：只撒在大于 10x10 的房间里，避开出生点、机关和敌人
  function scatterClutter(grid, rooms, avoid, seed, density) {
    let s = (seed >>> 0) || 1;
    function rnd() {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    }
    const placed = [];
    for (let r = 0; r < rooms.length; r++) {
      const rm = rooms[r];
      if (rm.w < 10 || rm.h < 10) continue;
      const want = Math.max(6, Math.floor(rm.w * rm.h / density));
      for (let k = 0; k < want; k++) {
        const w = 1 + Math.floor(rnd() * 3);
        const h = 1 + Math.floor(rnd() * 2);
        const x = rm.x + 2 + Math.floor(rnd() * (rm.w - 4 - w));
        const y = rm.y + 2 + Math.floor(rnd() * (rm.h - 4 - h));
        let ok = true;
        for (let a = 0; a < avoid.length && ok; a++) {
          const p = avoid[a];
          if (x < p.x + 2 && x + w > p.x - 2 && y < p.y + 2 && y + h > p.y - 2) ok = false;
        }
        for (let b = 0; b < placed.length && ok; b++) {
          const q = placed[b];
          if (x < q.x + q.w + 1 && x + w > q.x - 1 && y < q.y + q.h + 1 && y + h > q.y - 1) ok = false;
        }
        if (!ok) continue;
        let free = true;
        for (let yy = y; yy < y + h && free; yy++) {
          for (let xx = x; xx < x + w; xx++) {
            if (yy < 0 || xx < 0 || yy >= grid.length || xx >= grid[0].length || grid[yy][xx] !== '.') {
              free = false;
              break;
            }
          }
        }
        if (!free) continue;
        for (let yy = y; yy < y + h; yy++) {
          for (let xx = x; xx < x + w; xx++) grid[yy][xx] = 'x';
        }
        placed.push({ x: x, y: y, w: w, h: h });
      }
    }
  }

  function startLevel(i) {
    S.level = i;
    const L = LEVELS[i];
    // 地图四周留出 14 格密林，保证镜头永远能完整包住小镜
    const O = 14;
    const cols = L.cols + O * 2;
    const rows = L.rows + O * 2;
    const shift = function (r) { return { x: r.x + O, y: r.y + O, w: r.w, h: r.h }; };
    const rooms = (L.rooms || []).map(shift);
    const blocks = (L.blocks || []).map(shift);
    const grid = buildMap(cols, rows, rooms, blocks).map(function (row) { return row.split(''); });

    // 撒障碍时避开出生点、机关、补给、敌人和 Boss
    const avoid = [];
    avoid.push({ x: L.p1.x + O, y: L.p1.y + O });
    avoid.push({ x: L.p2.x + O, y: L.p2.y + O });
    (L.enemies || []).forEach(function (e) { avoid.push({ x: e.x + O, y: e.y + O }); });
    (L.pickups || []).forEach(function (p) { avoid.push({ x: p.x + O, y: p.y + O }); });
    (L.mechs || []).forEach(function (m) { avoid.push({ x: m.x + O, y: m.y + O }); });
    if (L.boss) {
      avoid.push({ x: L.boss.x + O, y: L.boss.y + O });
      avoid.push({ x: L.boss.x + 3 + O, y: L.boss.y + 2 + O });
    }
    scatterClutter(grid, rooms, avoid, L.seed || 1, L.clutter || 95);

    S.world = { map: grid.map(function (row) { return row.join(''); }), cols: cols, rows: rows, w: cols * TILE, h: rows * TILE };

    S.enemies = [];
    S.bullets = [];
    S.ebullets = [];
    S.parts = [];
    S.pickups = [];
    S.mechs = [];
    S.triggers = [];
    S.boss = null;
    S.clearT = 0;
    S.clearing = false;
    S.banner = 3.5;
    S.shake = 0;

    (L.enemies || []).forEach(function (e) { spawnEnemy(e.t, e.x + O, e.y + O); });
    (L.pickups || []).forEach(function (p) {
      S.pickups.push({ x: (p.x + O) * TILE + 8, y: (p.y + O) * TILE + 8, t: p.t, phase: Math.random() * 6 });
    });
    (L.mechs || []).forEach(function (m) {
      S.mechs.push(makeMech({
        t: m.t, x: m.x + O, y: m.y + O, w: m.w, h: m.h,
        id: m.id, open: m.open, on: m.on, target: m.target
      }));
    });
    (L.triggers || []).forEach(function (t) {
      S.triggers.push({
        x: (t.x + O) * TILE, y: (t.y + O) * TILE,
        w: t.w * TILE, h: t.h * TILE, lines: t.lines, fired: false
      });
    });
    if (L.boss) S.boss = makeBoss({ x: L.boss.x + O, y: L.boss.y + O, hp: L.boss.hp });

    S.player = makeActor({ x: L.p1.x + O, y: L.p1.y + O }, 6);
    S.p2 = makeActor({ x: L.p2.x + O, y: L.p2.y + O }, 4);

    const cx = clamp(S.p2.x - VIEW_W / 2, 0, Math.max(0, S.world.w - VIEW_W));
    const cy = clamp(S.p2.y - VIEW_H / 2, 0, Math.max(0, S.world.h - VIEW_H));
    S.cam.x = cx; S.cam.y = cy;

    S.state = 'playing';
    if (L.intro) beginDialogue(L.intro);

    const qs = new URLSearchParams(window.location.search);
    if (qs.get('skip') !== null) {
      S.dialogue = null;
      S.afterDialogue = null;
      S.state = 'playing';
    }
  }

  function makeMech(m) {
    const o = { t: m.t, on: !!m.on, label: '机关' };
    if (m.t === 'lever') {
      o.x = m.x * TILE + 8; o.y = m.y * TILE + 8; o.target = m.target; o.label = '绞盘';
    } else if (m.t === 'gate') {
      o.x = m.x * TILE; o.y = m.y * TILE; o.w = m.w * TILE; o.h = m.h * TILE;
      o.id = m.id; o.open = !!m.open; o.label = '竹闸';
    } else if (m.t === 'console') {
      o.x = m.x * TILE + 8; o.y = m.y * TILE + 8; o.target = m.target; o.label = '引爆器';
    } else if (m.t === 'laser') {
      o.x = m.x * TILE; o.y = m.y * TILE; o.w = m.w * TILE; o.h = m.h * TILE;
      o.id = m.id; o.on = !!m.on; o.label = '探照灯';
    } else if (m.t === 'crusher') {
      o.x = m.x * TILE; o.y = m.y * TILE; o.w = m.w * TILE; o.h = m.h * TILE;
      o.state = 'idle'; o.timer = 0; o.cd = 0; o.label = '滚木';
    }
    return o;
  }

  function spawnEnemy(type, tx, ty) {
    const base = {
      t: type,
      x: tx * TILE + 8, y: ty * TILE + 8,
      w: 14, h: 10, hp: 3, flash: 0,
      shootT: 1 + Math.random() * 1.5, walk: Math.random() * 6,
      dir: Math.random() * Math.PI * 2
    };
    if (type === 'drone') { base.w = 12; base.h = 12; base.hp = 3; base.shootT = 1.2; }
    if (type === 'turret') { base.w = 14; base.h = 12; base.hp = 6; base.shootT = 1.5; }
    S.enemies.push(base);
  }

  function makeBoss(b) {
    return {
      x: b.x * TILE, y: b.y * TILE, w: 56, h: 40,
      hp: b.hp, maxHp: b.hp, shieldDown: 0, shieldCd: 0,
      shootT: 2.2, aimT: 1.6, spawnT: 8, flash: 0, dead: false, t: 0
    };
  }

  /* ---------------- 碰撞 ---------------- */
  function tileChar(px, py) {
    const tx = Math.floor(px / TILE), ty = Math.floor(py / TILE);
    if (tx < 0 || ty < 0 || tx >= S.world.cols || ty >= S.world.rows) return '#';
    return S.world.map[ty][tx];
  }
  function gateAt(px, py) {
    for (let i = 0; i < S.mechs.length; i++) {
      const g = S.mechs[i];
      if (g.t === 'gate' && !g.open) {
        if (px >= g.x && px < g.x + g.w && py >= g.y && py < g.y + g.h) return true;
      }
    }
    return false;
  }
  function blocked(x, y, w, h) {
    const x0 = Math.floor(x / TILE), x1 = Math.floor((x + w - 0.01) / TILE);
    const y0 = Math.floor(y / TILE), y1 = Math.floor((y + h - 0.01) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (tx < 0 || ty < 0 || tx >= S.world.cols || ty >= S.world.rows) return true;
        if (S.world.map[ty][tx] === '#' || S.world.map[ty][tx] === 'x') return true;
      }
    }
    for (let i = 0; i < S.mechs.length; i++) {
      const g = S.mechs[i];
      if (g.t === 'gate' && !g.open) {
        if (x < g.x + g.w && x + w > g.x && y < g.y + g.h && y + h > g.y) return true;
      }
    }
    return false;
  }
  function moveBox(o, dx, dy, w, h) {
    if (dx) {
      const nx = o.x + dx;
      if (!blocked(nx - w / 2, o.y - h / 2, w, h)) o.x = nx;
    }
    if (dy) {
      const ny = o.y + dy;
      if (!blocked(o.x - w / 2, ny - h / 2, w, h)) o.y = ny;
    }
  }

  /* ---------------- 对话 ---------------- */
  function beginDialogue(lines) {
    S.dialogue = { lines: lines, i: 0, chars: 0 };
    S.state = 'dialogue';
  }
  function updateDialogue(dt) {
    const d = S.dialogue;
    if (!d) { S.state = 'playing'; return; }
    const full = d.lines[d.i][1];
    d.chars = Math.min(full.length, d.chars + dt * 46);
    if (hit('Enter') || hit('Space')) {
      if (d.chars < full.length - 0.01) {
        d.chars = full.length;
      } else {
        d.i++;
        d.chars = 0;
        if (d.i >= d.lines.length) {
          const cb = S.afterDialogue;
          S.dialogue = null;
          S.afterDialogue = null;
          S.state = 'playing';
          if (cb) cb();
        }
      }
    }
  }

  /* ---------------- 双人实体 ---------------- */
  function makeActor(pos, hp) {
    return {
      x: pos.x * TILE + 8, y: pos.y * TILE + 8,
      hp: hp, maxHp: hp, face: 4, walk: 0,
      shootCd: 0, invuln: 0, down: false, reviveT: 0, reviveProg: 0, dragging: false, mvx: 0, mvy: 0
    };
  }

  function boxHitsPlayers(x, y, w, h, skip) {
    const list = [S.player, S.p2];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a || a === skip) continue;
      if (overlap(x, y, w, h, a.x - 5, a.y - 6, 10, 12)) return true;
    }
    return false;
  }

  function boxHitsEnemies(x, y, w, h) {
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (overlap(x, y, w, h, e.x - e.w / 2, e.y - e.h / 2, e.w, e.h)) return true;
    }
    return false;
  }

  function boxHitsBoss(x, y, w, h) {
    const B = S.boss;
    if (!B || B.dead) return false;
    return overlap(x, y, w, h, B.x, B.y, B.w, B.h);
  }

  function canMoveTo(a, x, y, other) {
    if (blocked(x - 5, y - 6, 10, 12)) return false;
    if (boxHitsBoss(x - 5, y - 6, 10, 12)) return false;
    // 已经在敌人怀里时允许往外挪，避免卡死
    if (boxHitsEnemies(x - 5, y - 6, 10, 12) && !boxHitsEnemies(a.x - 5, a.y - 6, 10, 12)) return false;
    if (other && other !== a && !other.down) {
      const cur = len2(a.x - other.x, a.y - other.y);
      const nxt = len2(x - other.x, y - other.y);
      // 已经贴在一起时允许往外挪，但不能继续挤进去
      if (nxt < 11 && nxt <= cur) return false;
    }
    return true;
  }

  /* ---------------- 安全绳 / 拖拽 ---------------- */
  const TETHER = 116;

  function ropeFree(x, y) {
    if (blocked(x - 5, y - 6, 10, 12)) return false;
    if (boxHitsBoss(x - 5, y - 6, 10, 12)) return false;
    if (boxHitsEnemies(x - 5, y - 6, 10, 12)) return false;
    return true;
  }

  function enforceTether() {
    const a = S.player, b = S.p2;
    if (!a || !b) return;
    const d = len2(a.x - b.x, a.y - b.y);
    if (d <= TETHER) return;
    const over = d - TETHER;
    const ux = (a.x - b.x) / d;
    const uy = (a.y - b.y) / d;
    // 先把阿岩拉回来；他卡住就把小镜拽回来
    const ax = a.x - ux * over, ay = a.y - uy * over;
    if (ropeFree(ax, ay)) {
      a.x = ax; a.y = ay;
      return;
    }
    const bx = b.x + ux * over, by = b.y + uy * over;
    if (ropeFree(bx, by)) {
      b.x = bx; b.y = by;
    }
  }

  // 把倒地的人拖到站立者身后
  function moveBodyTo(body, tx, ty, dt) {
    const dx = tx - body.x, dy = ty - body.y;
    const d = len2(dx, dy);
    if (d < 0.5) return;
    const step = Math.min(d, 210 * dt);
    const nx = body.x + (dx / d) * step;
    const ny = body.y + (dy / d) * step;
    if (ropeFree(nx, ny)) { body.x = nx; body.y = ny; }
  }

  function dragBody(body, holder, dt) {
    let ux = holder.mvx || 0, uy = holder.mvy || 0;
    if (!ux && !uy) {
      // 站着不动时，保持当前方位
      const bx = body.x - holder.x, by = body.y - holder.y;
      const l = len2(bx, by);
      if (l > 0.01) { ux = bx / l; uy = by / l; } else { ux = -1; uy = 0; }
      moveBodyTo(body, holder.x + ux * 14, holder.y + uy * 14, dt);
    } else {
      // 往身后拖
      moveBodyTo(body, holder.x - ux * 14, holder.y - uy * 14, dt);
    }
  }

  /* P1 阿岩：移动 + 射击 + 按住 K 拉起小镜 */
  function updatePlayer(dt) {
    const p = S.player;
    p.invuln = Math.max(0, p.invuln - dt);
    p.shootCd = Math.max(0, p.shootCd - dt);
    if (p.down) return;

    let mx = 0, my = 0;
    if (down('KeyA')) mx--;
    if (down('KeyD')) mx++;
    if (down('KeyW')) my--;
    if (down('KeyS')) my++;
    if (mx || my) {
      const l = len2(mx, my);
      mx /= l; my /= l;
      p.face = dirFromVec(mx, my);
      p.walk += dt * 8;
      p.mvx = mx; p.mvy = my;
    }
    if (!mx && !my) { p.mvx = 0; p.mvy = 0; }
    const busyDrag = p.dragging || (S.p2.down && down('KeyK') && len2(p.x - S.p2.x, p.y - S.p2.y) < 50);
    let sp = 96;
    let nx = p.x + mx * sp * dt;
    if (canMoveTo(p, nx, p.y, S.p2)) p.x = nx;
    let ny = p.y + my * sp * dt;
    if (canMoveTo(p, p.x, ny, S.p2)) p.y = ny;

    if (!busyDrag && down('KeyJ') && p.shootCd <= 0) {
      const d = DIRS[p.face];
      const bx = p.x + d[0] * 8;
      const by = p.y - 2 + d[1] * 8;
      S.bullets.push({ x: bx, y: by, vx: d[0] * 320, vy: d[1] * 320, life: 0.9, dmg: 1 });
      spawnParts(bx, by, 3, C.cyan, 40, 0.18);
      S.shake = Math.max(S.shake, 2.0);
      sfx('shoot');
      p.shootCd = 0.17;
    }
  }

  /* P2 小镜：移动 + Enter 操作机关 / 拉起阿岩 */
  function updateP2(dt) {
    const p = S.p2;
    p.invuln = Math.max(0, p.invuln - dt);
    if (p.down) return;

    let mx = 0, my = 0;
    if (down('ArrowLeft')) mx--;
    if (down('ArrowRight')) mx++;
    if (down('ArrowUp')) my--;
    if (down('ArrowDown')) my++;
    if (mx || my) {
      const l = len2(mx, my);
      mx /= l; my /= l;
      p.face = dirFromVec(mx, my);
      p.walk += dt * 9;
      p.mvx = mx; p.mvy = my;
    }
    if (!mx && !my) { p.mvx = 0; p.mvy = 0; }
    const busyDrag = p.dragging || (S.player.down && down('Enter') && len2(p.x - S.player.x, p.y - S.player.y) < 50);
    let sp = 96;
    let nx = p.x + mx * sp * dt;
    if (canMoveTo(p, nx, p.y, S.player)) p.x = nx;
    let ny = p.y + my * sp * dt;
    if (canMoveTo(p, p.x, ny, S.player)) p.y = ny;

    if (hit('Enter')) {
      const p1 = S.player;
      const reviving = p1.down && len2(p1.x - p.x, p1.y - p.y) < 34;
      if (!reviving) {
        const m = nearestMech(p);
        if (m) interact(m);
      }
    }
  }

  function damageActor(a, n) {
    if (!a || a.invuln > 0 || a.down) return;
    a.hp -= n;
    a.invuln = 1.1;
    S.shake = Math.max(S.shake, 4);
    spawnParts(a.x, a.y - 2, 10, C.red, 90, 0.4);
    sfx('hurt');
    if (a.hp <= 0) {
      a.hp = 0;
      a.down = true;
      a.reviveT = 12;
      a.reviveProg = 0;
      sfx('down');
    }
  }

  function reviveActor(a, hp) {
    a.down = false;
    a.hp = hp;
    a.invuln = 1.6;
    a.reviveT = 0;
    a.reviveProg = 0;
    sfx('shield');
    spawnParts(a.x, a.y, 16, C.green, 80, 0.5);
  }

  function gameOver() {
    if (S.state !== 'playing') return;
    S.state = 'gameover';
    S.deaths++;
  }

  function updateDownRevive(dt) {
    const p1 = S.player, p2 = S.p2;
    p1.dragging = false;
    p2.dragging = false;
    if (p1.down) p1.reviveT -= dt; else p1.reviveProg = 0;
    if (p2.down) p2.reviveT -= dt; else p2.reviveProg = 0;

    // 小镜拖 / 救阿岩
    if (p1.down && !p2.down) {
      const d = len2(p2.x - p1.x, p2.y - p1.y);
      if (d < 50 && down('Enter')) {
        p2.dragging = true;
        dragBody(p1, p2, dt);
        const moving = down('ArrowLeft') || down('ArrowRight') || down('ArrowUp') || down('ArrowDown');
        if (!moving && len2(p2.x - p1.x, p2.y - p1.y) < 34) {
          p1.reviveProg += dt;
        } else {
          p1.reviveProg = Math.max(0, p1.reviveProg - dt * 3);
        }
        if (p1.reviveProg >= 1.4) reviveActor(p1, 3);
      } else {
        p1.reviveProg = Math.max(0, p1.reviveProg - dt * 2);
      }
    }

    // 阿岩拖 / 救小镜
    if (p2.down && !p1.down) {
      const d = len2(p1.x - p2.x, p1.y - p2.y);
      if (d < 50 && down('KeyK')) {
        p1.dragging = true;
        dragBody(p2, p1, dt);
        const moving = down('KeyW') || down('KeyA') || down('KeyS') || down('KeyD');
        if (!moving && len2(p1.x - p2.x, p1.y - p2.y) < 34) {
          p2.reviveProg += dt;
        } else {
          p2.reviveProg = Math.max(0, p2.reviveProg - dt * 3);
        }
        if (p2.reviveProg >= 1.4) reviveActor(p2, 2);
      } else {
        p2.reviveProg = Math.max(0, p2.reviveProg - dt * 2);
      }
    }

    if (p1.down && p2.down) { gameOver(); return; }
    if ((p1.down && p1.reviveT <= 0) || (p2.down && p2.reviveT <= 0)) gameOver();
  }

  /* ---------------- 机关交互（P2 走近操作） ---------------- */
  function mechDist(m, x, y) {
    if (m.t === 'gate' || m.t === 'laser' || m.t === 'crusher') {
      const cx = clamp(x, m.x, m.x + m.w);
      const cy = clamp(y, m.y, m.y + m.h);
      return len2(cx - x, cy - y);
    }
    return len2(m.x - x, m.y - y);
  }

  function nearestMech(a) {
    let best = null, bd = 26;
    for (let i = 0; i < S.mechs.length; i++) {
      const m = S.mechs[i];
      if (m.t !== 'lever' && m.t !== 'console' && m.t !== 'crusher') continue;
      const d = mechDist(m, a.x, a.y - 2);
      if (d < bd) { bd = d; best = m; }
    }
    return best;
  }

  function mechCenter(m) {
    if (m.t === 'gate' || m.t === 'laser' || m.t === 'crusher') {
      return { x: m.x + m.w / 2, y: m.y + m.h / 2 };
    }
    return { x: m.x, y: m.y };
  }

  function findGate(id) {
    for (let i = 0; i < S.mechs.length; i++) {
      if (S.mechs[i].t === 'gate' && S.mechs[i].id === id) return S.mechs[i];
    }
    return null;
  }
  function findLaser(id) {
    for (let i = 0; i < S.mechs.length; i++) {
      if (S.mechs[i].t === 'laser' && S.mechs[i].id === id) return S.mechs[i];
    }
    return null;
  }

  function interact(m) {
    if (m.t === 'lever') {
      m.on = !m.on;
      const g = findGate(m.target);
      if (g) {
        g.open = m.on;
        spawnParts(g.x + g.w / 2, g.y + g.h / 2, 12, m.on ? C.cyan : C.magenta, 60, 0.5);
      }
      sfx('toggle');
    } else if (m.t === 'console') {
      if (m.target === 'shield') {
        if (!S.boss || S.boss.dead) return;
        if (S.boss.shieldCd > 0) { sfx('hit'); return; }
        S.boss.shieldDown = 7;
        S.boss.shieldCd = 14;
        spawnParts(S.boss.x + S.boss.w / 2, S.boss.y + S.boss.h / 2, 20, C.cyan, 120, 0.6);
        S.shake = Math.max(S.shake, 5);
        sfx('shield');
      } else {
        const lz = findLaser(m.target);
        if (lz) { lz.on = !lz.on; spawnParts(lz.x + lz.w / 2, lz.y + lz.h / 2, 10, lz.on ? C.red : C.green, 60, 0.4); sfx('toggle'); }
      }
    } else if (m.t === 'crusher') {
      if (m.state === 'idle' && m.cd <= 0) {
        m.state = 'warn';
        m.timer = 0.45;
        sfx('toggle');
      }
    }
  }

  /* ---------------- 机关更新 ---------------- */
  function updateMechanisms(dt) {
    const actors = [S.player, S.p2];
    for (let i = 0; i < S.mechs.length; i++) {
      const m = S.mechs[i];
      if (m.t === 'crusher') {
        m.cd = Math.max(0, m.cd - dt);
        if (m.state === 'warn') {
          m.timer -= dt;
          if (m.timer <= 0) {
            m.state = 'down';
            m.timer = 0.45;
            S.shake = Math.max(S.shake, 6);
            sfx('boom');
            for (let k = S.enemies.length - 1; k >= 0; k--) {
              const e = S.enemies[k];
              if (overlap(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h, m.x, m.y, m.w, m.h)) {
                hurtEnemy(e, 3);
              }
            }
            for (let a = 0; a < actors.length; a++) {
              const t = actors[a];
              if (!t.down && overlap(t.x - 5, t.y - 6, 10, 12, m.x, m.y, m.w, m.h)) {
                damageActor(t, 2);
              }
            }
            spawnParts(m.x + m.w / 2, m.y + m.h, 14, C.amber, 90, 0.4);
          }
        } else if (m.state === 'down') {
          m.timer -= dt;
          if (m.timer <= 0) { m.state = 'idle'; m.cd = 1.2; }
        }
      } else if (m.t === 'laser' && m.on) {
        for (let a = 0; a < actors.length; a++) {
          const t = actors[a];
          if (!t.down && overlap(t.x - 5, t.y - 6, 10, 12, m.x, m.y, m.w, m.h)) {
            damageActor(t, 1);
          }
        }
        if (Math.random() < 0.2) spawnParts(m.x + Math.random() * m.w, m.y + m.h / 2, 1, C.red, 20, 0.2);
      }
    }
  }

  /* ---------------- 子弹 ---------------- */
  function updateBullets(dt) {
    for (let i = S.bullets.length - 1; i >= 0; i--) {
      const b = S.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let dead = b.life <= 0;
      if (!dead) {
        const t = tileChar(b.x, b.y);
        if (t === '#' || t === 'x' || gateAt(b.x, b.y)) {
          spawnParts(b.x, b.y, 3, C.cyan, 40, 0.2);
          dead = true;
        }
      }
      if (!dead) {
        for (let k = 0; k < S.enemies.length; k++) {
          const e = S.enemies[k];
          if (overlap(b.x - 2, b.y - 2, 4, 4, e.x - e.w / 2, e.y - e.h / 2, e.w, e.h)) {
            hurtEnemy(e, b.dmg);
            dead = true;
            break;
          }
        }
      }
      if (!dead && S.boss && !S.boss.dead) {
        const B = S.boss;
        if (overlap(b.x - 2, b.y - 2, 4, 4, B.x, B.y, B.w, B.h)) {
          if (B.shieldDown > 0) {
            B.hp -= b.dmg;
            B.flash = 0.1;
            sfx('hit');
            spawnParts(b.x, b.y, 4, C.amber, 60, 0.25);
            if (B.hp <= 0) {
              B.hp = 0;
              B.dead = true;
              S.shake = 10;
              for (let q = 0; q < 60; q++) spawnParts(B.x + B.w / 2, B.y + B.h / 2, 1, q % 2 ? C.amber : C.red, 160, 0.9);
              sfx('boom');
            }
          } else {
            spawnParts(b.x, b.y, 3, C.cyan, 40, 0.2);
          }
          dead = true;
        }
      }
      if (dead) S.bullets.splice(i, 1);
    }

    for (let i = S.ebullets.length - 1; i >= 0; i--) {
      const b = S.ebullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let dead = b.life <= 0;
      const tb = tileChar(b.x, b.y);
      if (!dead && (tb === '#' || tb === 'x')) {
        spawnParts(b.x, b.y, 2, C.red, 30, 0.2);
        dead = true;
      }
      if (!dead) {
        const actors = [S.player, S.p2];
        for (let a = 0; a < actors.length; a++) {
          const t = actors[a];
          if (!t.down && overlap(b.x - 2, b.y - 2, 4, 4, t.x - 5, t.y - 6, 10, 12)) {
            damageActor(t, 1);
            dead = true;
            break;
          }
        }
      }
      if (dead) S.ebullets.splice(i, 1);
    }
  }

  /* ---------------- 敌人 ---------------- */
  function hurtEnemy(e, n) {
    e.hp -= n;
    e.flash = 0.12;
    S.shake = Math.max(S.shake, 2);
    spawnParts(e.x, e.y, 5, C.red, 70, 0.3);
    sfx('hit');
    if (e.hp <= 0) {
      const idx = S.enemies.indexOf(e);
      if (idx >= 0) S.enemies.splice(idx, 1);
      spawnParts(e.x, e.y, 14, C.amber, 110, 0.5);
      sfx('boom');
      if (Math.random() < 0.14) S.pickups.push({ x: e.x, y: e.y, t: 'health', phase: 0 });
    }
  }

  function enemyShoot(e, angle, speed) {
    S.ebullets.push({
      x: e.x, y: e.y,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      life: 2.4
    });
    sfx('shoot');
  }

  function nearestTarget(x, y) {
    let best = null, bd = 1e9;
    const list = [S.player, S.p2];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a || a.down) continue;
      const d = len2(a.x - x, a.y - y);
      if (d < bd) { bd = d; best = a; }
    }
    return best;
  }

  function enemyMove(e, dx, dy) {
    const nx = e.x + dx;
    if (!blocked(nx - e.w / 2, e.y - e.h / 2, e.w, e.h)) e.x = nx;
    const ny = e.y + dy;
    if (!blocked(e.x - e.w / 2, ny - e.h / 2, e.w, e.h)) e.y = ny;
  }

  function contactDamage(e, range) {
    const list = [S.player, S.p2];
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.down && len2(a.x - e.x, a.y - e.y) < range) damageActor(a, 1);
    }
  }

  function updateEnemies(dt) {
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      e.flash = Math.max(0, e.flash - dt);
      e.walk += dt * 6;

      const target = nearestTarget(e.x, e.y);
      if (!target) continue;
      const dx = target.x - e.x, dy = target.y - e.y;
      const d = len2(dx, dy);
      const aim = Math.atan2(dy, dx);

      if (e.t === 'crawler') {
        if (d < 300) enemyMove(e, (dx / (d || 1)) * 46 * dt, (dy / (d || 1)) * 46 * dt);
        contactDamage(e, 16);
      } else if (e.t === 'drone') {
        const want = 92;
        let vx = 0, vy = 0;
        if (d < 290) {
          if (d < want - 14) { vx = -dx / (d || 1); vy = -dy / (d || 1); }
          else if (d > want + 14) { vx = dx / (d || 1); vy = dy / (d || 1); }
          vx += -dy / (d || 1) * 0.6;
          vy += dx / (d || 1) * 0.6;
          const l = len2(vx, vy) || 1;
          enemyMove(e, (vx / l) * 52 * dt, (vy / l) * 52 * dt);
          e.shootT -= dt;
          if (e.shootT <= 0 && d < 270) {
            enemyShoot(e, aim, 105);
            e.shootT = 1.7;
          }
        }
      } else if (e.t === 'turret') {
        e.angle = aim;
        if (d < 280) {
          e.shootT -= dt;
          if (e.shootT <= 0) {
            enemyShoot(e, aim, 125);
            e.shootT = 1.9;
          }
        }
      }
    }
  }

  function pushActor(o, dx, dy) {
    if (!blocked(o.x + dx - 6, o.y + dy - 6, 12, 12)) {
      o.x += dx;
      o.y += dy;
    }
  }

  function separateActors() {
    // 敌人之间
    for (let i = 0; i < S.enemies.length; i++) {
      const a = S.enemies[i];
      for (let j = i + 1; j < S.enemies.length; j++) {
        const b = S.enemies[j];
        if (!overlap(a.x - a.w / 2, a.y - a.h / 2, a.w, a.h, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h)) continue;
        const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
        const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
        if (ox < oy) {
          const dir = a.x < b.x ? -1 : 1;
          pushActor(a, dir * ox * 0.5, 0);
          pushActor(b, -dir * ox * 0.5, 0);
        } else {
          const dir = a.y < b.y ? -1 : 1;
          pushActor(a, 0, dir * oy * 0.5);
          pushActor(b, 0, -dir * oy * 0.5);
        }
      }
    }
    // 敌人与两个玩家
    const actors = [S.player, S.p2];
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      for (let k = 0; k < actors.length; k++) {
        const a = actors[k];
        if (!overlap(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h, a.x - 5, a.y - 6, 10, 12)) continue;
        const dx = e.x - a.x, dy = e.y - a.y;
        const d = len2(dx, dy) || 1;
        pushActor(e, (dx / d) * 5, (dy / d) * 5);
        pushActor(a, (-dx / d) * 2, (-dy / d) * 2);
      }
    }
  }

  /* ---------------- Boss ---------------- */
  function updateBoss(dt) {
    const B = S.boss;
    if (!B || B.dead) return;
    B.t += dt;
    B.flash = Math.max(0, B.flash - dt);
    B.shieldDown = Math.max(0, B.shieldDown - dt);
    B.shieldCd = Math.max(0, B.shieldCd - dt);

    const cx = B.x + B.w / 2, cy = B.y + B.h / 2;
    const target = nearestTarget(cx, cy);
    if (!target) return;
    const ang = Math.atan2(target.y - cy, target.x - cx);
    // 队伍还没进入前哨时，装甲车待机
    if (len2(target.x - cx, target.y - cy) > 340) return;

    B.shootT -= dt;
    if (B.shootT <= 0) {
      B.shootT = 2.6;
      for (let i = 0; i < 10; i++) {
        S.ebullets.push({
          x: cx, y: cy,
          vx: Math.cos(i / 10 * Math.PI * 2 + B.t) * 78,
          vy: Math.sin(i / 10 * Math.PI * 2 + B.t) * 78,
          life: 4
        });
      }
      sfx('shoot');
    }
    B.aimT -= dt;
    if (B.aimT <= 0) {
      B.aimT = 1.7;
      for (let k = -1; k <= 1; k++) {
        const a = ang + k * 0.18;
        S.ebullets.push({ x: cx, y: cy, vx: Math.cos(a) * 110, vy: Math.sin(a) * 110, life: 3 });
      }
      sfx('shoot');
    }
    B.spawnT -= dt;
    if (B.spawnT <= 0) {
      B.spawnT = 10;
      if (S.enemies.length < 4) {
        spawnEnemy('crawler', Math.floor(cx / TILE) + (Math.random() < 0.5 ? -6 : 6), Math.floor(cy / TILE) + 7);
        spawnParts(cx, cy + 40, 12, C.magenta, 70, 0.5);
      }
    }
  }

  /* ---------------- 拾取 / 粒子 / 相机 / 触发 ---------------- */
  function updatePickups(dt) {
    for (let i = S.pickups.length - 1; i >= 0; i--) {
      const k = S.pickups[i];
      k.phase += dt;
      let best = null, bd = 15;
      const list = [S.player, S.p2];
      for (let a = 0; a < list.length; a++) {
        const t = list[a];
        if (t.down) continue;
        const d = len2(k.x - t.x, k.y - t.y);
        if (d < bd) { bd = d; best = t; }
      }
      if (best) {
        best.hp = Math.min(best.maxHp, best.hp + 2);
        S.pickups.splice(i, 1);
        sfx('pickup');
        spawnParts(k.x, k.y, 8, C.green, 60, 0.4);
      }
    }
  }

  function spawnParts(x, y, n, color, speed, life) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = Math.random() * speed;
      S.parts.push({
        x: x, y: y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: life * (0.6 + Math.random() * 0.6), max: life,
        color: color, size: Math.random() < 0.4 ? 2 : 1
      });
    }
  }

  function updateParticles(dt) {
    for (let i = S.parts.length - 1; i >= 0; i--) {
      const q = S.parts[i];
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.vx *= 0.92;
      q.vy *= 0.92;
      q.life -= dt;
      if (q.life <= 0) S.parts.splice(i, 1);
    }
  }

  function updateCamera(dt) {
    const p = S.p2;
    const tx = p.x - VIEW_W / 2;
    const ty = p.y - VIEW_H / 2;
    const cx = clamp(tx, 0, Math.max(0, S.world.w - VIEW_W));
    const cy = clamp(ty, 0, Math.max(0, S.world.h - VIEW_H));
    S.cam.x = cx;
    S.cam.y = cy;
    S.shake = Math.max(0, S.shake - dt * 14);
    S.banner = Math.max(0, S.banner - dt);
  }

  function updateTriggers() {
    const list = [S.player, S.p2];
    for (let i = 0; i < S.triggers.length; i++) {
      const t = S.triggers[i];
      if (t.fired) continue;
      for (let k = 0; k < list.length; k++) {
        const p = list[k];
        if (p.x > t.x && p.x < t.x + t.w && p.y > t.y && p.y < t.y + t.h) {
          t.fired = true;
          beginDialogue(t.lines);
          return;
        }
      }
    }
  }

  /* ---------------- 关卡清理 ---------------- */
  function checkClear(dt) {
    if (S.clearing) return;
    if (S.boss && !S.boss.dead) return;
    if (S.enemies.length > 0) return;
    S.clearT += dt;
    if (S.clearT > 1.0) {
      S.clearing = true;
      const L = LEVELS[S.level];
      S.afterDialogue = function () {
        if (S.level < LEVELS.length - 1) startLevel(S.level + 1);
        else S.state = 'win';
      };
      beginDialogue(L.outro);
    }
  }

  /* ---------------- 主更新 ---------------- */
  function update(dt) {
    S.t += dt;
    if (S.state === 'title') {
      if (hit('Enter')) startLevel(0);
      return;
    }
    if (S.state === 'dialogue') { updateDialogue(dt); return; }
    if (S.state === 'paused') {
      if (hit('Escape') || hit('Enter')) S.state = 'playing';
      return;
    }
    if (S.state === 'gameover') {
      if (hit('Enter')) startLevel(S.level);
      return;
    }
    if (S.state === 'win') {
      if (hit('Enter')) S.state = 'title';
      return;
    }
    if (S.state !== 'playing') return;

    S.time += dt;
    if (hit('Escape')) { S.state = 'paused'; return; }

    updatePlayer(dt);
    updateP2(dt);
    enforceTether();
    updateDownRevive(dt);
    if (S.state !== 'playing') return;
    updateMechanisms(dt);
    updateBullets(dt);
    updateEnemies(dt);
    separateActors();
    updateBoss(dt);
    updatePickups(dt);
    updateTriggers();
    updateParticles(dt);
    updateCamera(dt);
    checkClear(dt);
  }

  /* ============================================================
   * 渲染
   * ============================================================ */

﻿﻿﻿﻿  function render() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = C.black;
    ctx.fillRect(0, 0, cssW, cssH);

    if (S.state === 'title') {
      drawTitle();
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(offX, offY, VIEW_W * scale, VIEW_H * scale);
    ctx.clip();
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);
    const sx = (Math.random() - 0.5) * S.shake;
    const sy = (Math.random() - 0.5) * S.shake;
    ctx.translate(-Math.round(S.cam.x) + sx, -Math.round(S.cam.y) + sy);

    drawWorld();
    drawPickups();
    drawMechs();
    drawSortedEntities();
    drawBullets();
    drawParticles();
    drawFireflies();
    ctx.restore();

    // 雨林滤镜与雨
    drawGreenGrade();
    drawRain();
    drawVignette();

    drawHUD();
    drawOffscreenP1();
    if (S.state === 'dialogue') drawDialogue();
    if (S.state === 'paused') drawPause();
    if (S.state === 'gameover') drawGameOver();
    if (S.state === 'win') drawWin();
  }

  function drawGreenGrade() {
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    ctx.fillStyle = 'rgba(24,48,26,0.10)';
    ctx.fillRect(vx, vy, vw, vh);
    const g = ctx.createLinearGradient(0, vy + vh * 0.55, 0, vy + vh);
    g.addColorStop(0, 'rgba(6,14,8,0)');
    g.addColorStop(1, 'rgba(6,14,8,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(vx, vy, vw, vh);
  }

  function drawRain() {
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    ctx.strokeStyle = 'rgba(180,205,190,0.13)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const seed = hash2(i, 11);
      const speed = 520 + seed * 300;
      const x = vx + ((seed * vw + S.t * 120) % vw);
      const y = vy + ((hash2(i, 5) * vh + S.t * speed) % vh);
      ctx.moveTo(x, y);
      ctx.lineTo(x - 3, y + 9);
    }
    ctx.stroke();
  }

  function drawFireflies() {
    for (let i = 0; i < 22; i++) {
      const bx = (hash2(i, 21) * S.world.w);
      const by = (hash2(i, 33) * S.world.h);
      const x = bx + Math.sin(S.t * 0.7 + i) * 14;
      const y = by + Math.cos(S.t * 0.9 + i * 1.7) * 9;
      const a = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(S.t * 2 + i));
      ctx.fillStyle = 'rgba(214,235,150,' + a.toFixed(2) + ')';
      ctx.fillRect(x - 1, y - 1, 2, 2);
      ctx.fillStyle = 'rgba(180,220,90,0.08)';
      ctx.fillRect(x - 3, y - 3, 6, 6);
    }
  }



  /* ---------------- 地图 ---------------- */
﻿﻿﻿﻿  function isWallTile(x, y) {
    if (x < 0 || y < 0 || x >= S.world.cols || y >= S.world.rows) return true;
    return S.world.map[y][x] === '#';
  }

  function drawProp(px, py, x, y) {
    const h = hash2(x * 5 + 3, y * 3 + 1);
    if (h > 0.18) {
      // 灌木丛：几团叠在一起
      r(px + 1, py + 7, 7, 6, '#1c3311');
      r(px + 7, py + 5, 8, 7, '#243c15');
      r(px + 4, py + 3, 8, 7, '#2f4c1c');
      r(px + 6, py + 2, 4, 3, '#3f6226');
      if (h > 0.75) r(px + 10, py + 9, 4, 3, '#365420');
    } else {
      // 石头
      r(px + 4, py + 6, 9, 5, '#5a5942');
      r(px + 5, py + 5, 7, 3, '#6b6a52');
      r(px + 4, py + 10, 9, 1, '#3a392b');
    }
    r(px + 2, py + 13, 12, 1, 'rgba(0,0,0,0.22)');
  }

  function drawWorld() {
    const cam = S.cam;
    const x0 = Math.max(0, Math.floor(cam.x / TILE) - 1);
    const x1 = Math.min(S.world.cols - 1, Math.ceil((cam.x + VIEW_W) / TILE));
    const y0 = Math.max(0, Math.floor(cam.y / TILE) - 1);
    const y1 = Math.min(S.world.rows - 1, Math.ceil((cam.y + VIEW_H) / TILE));

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x * TILE, py = y * TILE;
        const ch = S.world.map[y][x];
        if (ch === '#') {
          drawWall(px, py, x, y,
            !isWallTile(x, y - 1), !isWallTile(x - 1, y),
            !isWallTile(x + 1, y), !isWallTile(x, y + 1));
        } else if (ch === 'x') {
          drawFloor(px, py, x, y);
          drawProp(px, py, x, y);
        } else {
          drawFloor(px, py, x, y);
        }
      }
    }
  }

  function drawFloor(px, py, x, y) {
    const h = hash2(x, y);
    // 4x4 格一块的大色块：草地 / 泥地
    const region = hash2(Math.floor(x / 4) + 91, Math.floor(y / 4) + 37);
    const dirt = region > 0.58;
    if (dirt) {
      r(px, py, TILE, TILE, h > 0.5 ? '#423c28' : '#3c3724');
      if (h > 0.62) r(px + 4, py + 5, 2, 1, '#4f4830');
      if (h > 0.82) r(px + 9, py + 10, 3, 2, '#4a432c');
      if (h < 0.12) r(px + 6, py + 8, 3, 2, '#4a4a38');
    } else {
      r(px, py, TILE, TILE, h > 0.5 ? C.floor2 : C.floor);
      if (h > 0.74) {
        const gx = px + 2 + Math.floor(hash2(x + 7, y) * 9);
        r(gx, py + 7, 1, 4, '#2c3a1d');
        r(gx + 2, py + 9, 1, 2, '#2c3a1d');
        if (h > 0.9) r(gx + 4, py + 8, 1, 3, '#55663a');
      }
      if (h > 0.97) {
        r(px + 3, py + 9, 4, 3, '#4a4a38');
        r(px + 3, py + 9, 4, 1, '#5d5d48');
      }
    }
    // 积水
    if (h < 0.05) {
      r(px + 4, py + 6, 9, 5, 'rgba(30,58,54,0.65)');
      r(px + 6, py + 7, 4, 1, 'rgba(150,200,190,0.22)');
    }
    // 弹坑
    if (h > 0.94) {
      r(px + 2, py + 4, 12, 8, 'rgba(20,24,14,0.45)');
      r(px + 4, py + 5, 8, 5, 'rgba(12,16,9,0.5)');
    }
    // 木板 / 车辙
    if (h > 0.3 && h < 0.34) {
      r(px + 2, py + 9, 12, 1, 'rgba(70,58,36,0.5)');
      r(px + 4, py + 11, 8, 1, 'rgba(70,58,36,0.4)');
    }
    // 落叶
    if (h > 0.7 && h < 0.72) r(px + 4 + Math.floor(h * 7), py + 4, 2, 1, '#7a6330');
    if (isWallTile(x, y + 1)) r(px, py + TILE - 3, TILE, 3, 'rgba(4,8,3,0.45)');
    if (isWallTile(x - 1, y)) r(px, py, 2, TILE, 'rgba(4,8,3,0.25)');
  }

  function drawWall(px, py, x, y, topOpen, leftOpen, rightOpen, bottomOpen) {
    r(px, py, TILE, TILE, '#070e06');
    r(px + 1, py + 1, TILE - 2, TILE - 2, '#111c0b');
    const h = hash2(x * 3 + 1, y * 7 + 2);
    // 叶团体积
    r(px + 2, py + 5, 6, 5, '#16240f');
    r(px + 8, py + 8, 6, 5, '#13200d');
    if (h > 0.35) r(px + 4, py + 2, 4, 4, '#1b2d12');
    if (h > 0.72) r(px + 9, py + 3, 3, 3, '#243815');
    if (topOpen) {
      r(px, py, TILE, 5, C.wallTop);
      r(px, py, TILE, 2, '#5a7235');
      r(px + 3, py - 1, 2, 2, '#6d8b3e');
      r(px + 10, py - 1, 3, 2, '#5f7c36');
      if (h > 0.72) {
        r(px + 7, py + 4, 2, 8, '#3a2c1a');
        r(px + 6, py + 2, 4, 3, '#223514');
      }
    }
    if (leftOpen) r(px, py, 2, TILE, '#263a17');
    if (rightOpen) r(px + TILE - 2, py, 2, TILE, '#040903');
    if (bottomOpen) r(px, py + TILE - 2, TILE, 2, '#030603');
    if (h > 0.82) {
      const vx = px + 3 + Math.floor(h * 8);
      r(vx, py + 7, 1, 6, '#22351a');
      r(vx, py + 12, 2, 2, '#2e451f');
    }
  }




  /* ---------------- 机关 ---------------- */
  function drawMechs() {
    for (let i = 0; i < S.mechs.length; i++) {
      const m = S.mechs[i];
      if (m.t === 'gate') drawGate(m);
      else if (m.t === 'laser') drawLaser(m);
      else if (m.t === 'lever') drawLever(m);
      else if (m.t === 'console') drawConsole(m);
      else if (m.t === 'crusher') drawCrusher(m);
    }
  }

  function drawGate(g) {
    const vertical = g.h >= g.w;
    if (!g.open) {
      r(g.x - 1, g.y - 1, g.w + 2, g.h + 2, '#080d06');
      if (vertical) {
        for (let yy = g.y + 1; yy < g.y + g.h - 1; yy += 5) {
          r(g.x + 2, yy, g.w - 4, 3, '#6b5a2f');
          r(g.x + 2, yy, g.w - 4, 1, '#8a7440');
        }
        r(g.x + 3, g.y, 3, g.h, '#5a4a26');
        r(g.x + 10, g.y, 3, g.h, '#5a4a26');
      } else {
        for (let xx = g.x + 1; xx < g.x + g.w - 1; xx += 5) {
          r(xx, g.y + 2, 3, g.h - 4, '#6b5a2f');
          r(xx, g.y + 2, 1, g.h - 4, '#8a7440');
        }
        r(g.x, g.y + 3, g.w, 3, '#5a4a26');
        r(g.x, g.y + g.h - 6, g.w, 3, '#5a4a26');
      }
      ctx.fillStyle = 'rgba(200,200,180,0.30)';
      ctx.fillRect(g.x, g.y + 2, g.w, 1);
      ctx.fillRect(g.x, g.y + g.h - 3, g.w, 1);
    } else {
      if (vertical) {
        r(g.x, g.y, 2, 4, '#54452a');
        r(g.x, g.y + g.h - 4, 2, 4, '#54452a');
        r(g.x, g.y, 1, 2, '#7d6a3c');
      } else {
        r(g.x, g.y, 4, 2, '#54452a');
        r(g.x + g.w - 4, g.y, 4, 2, '#54452a');
      }
    }
  }

  function drawLaser(l) {
    const cy = l.y + l.h / 2;
    // 两端灯柱
    r(l.x - 4, cy - 6, 4, 12, '#2f3a24');
    r(l.x - 4, cy - 6, 4, 2, '#4a5a35');
    r(l.x + l.w, cy - 6, 4, 12, '#2f3a24');
    r(l.x + l.w, cy - 6, 4, 2, '#4a5a35');
    if (l.on) {
      const flick = 0.75 + 0.25 * Math.sin(S.t * 9);
      ctx.fillStyle = 'rgba(255,226,150,' + (0.13 * flick).toFixed(2) + ')';
      ctx.fillRect(l.x, l.y - 8, l.w, l.h + 16);
      r(l.x, l.y, l.w, l.h, 'rgba(255,236,170,' + (0.55 * flick).toFixed(2) + ')');
      r(l.x, l.y + l.h / 2, l.w, 1, '#fff6d8');
      for (let x = l.x; x < l.x + l.w; x += 11) {
        const dx = (S.t * 40) % 11;
        r(x + dx, l.y - 3, 2, 1, 'rgba(255,220,150,0.6)');
        r(x + dx + 4, l.y + l.h + 2, 2, 1, 'rgba(255,220,150,0.4)');
      }
    } else {
      r(l.x, cy, l.w, 1, 'rgba(255,236,170,0.18)');
      r(l.x - 4, cy - 2, 2, 2, '#3a4a2a');
    }
  }

  function drawLever(m) {
    const x = m.x, y = m.y;
    // 木头底座 + 绳盘
    r(x - 7, y + 3, 14, 4, '#4a3a22');
    r(x - 7, y + 3, 14, 1, '#6b5530');
    r(x - 6, y + 7, 12, 2, '#241a0e');
    r(x - 4, y - 3, 8, 8, '#5a4626');
    r(x - 4, y - 3, 8, 1, '#7d6236');
    r(x - 3, y - 1, 6, 4, '#3a2c16');
    const a = m.on ? -0.9 : 0.9;
    const ex = x + Math.sin(a) * 7;
    const ey = y - 2 - Math.cos(a) * 7;
    ctx.strokeStyle = '#c9b98a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 2);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = m.on ? C.green : '#8a6a2d';
    ctx.fillRect(ex - 2, ey - 2, 4, 4);
    // 绳子
    ctx.strokeStyle = 'rgba(200,180,130,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 4, y + 1);
    ctx.lineTo(x + 8, y + 5);
    ctx.stroke();
  }

  function drawConsole(m) {
    const x = m.x, y = m.y;
    // 军用起爆器
    r(x - 7, y - 4, 14, 9, '#33402a');
    r(x - 7, y - 4, 14, 1, '#4f6039');
    r(x - 5, y - 2, 10, 3, '#141a10');
    let c = C.green;
    if (m.target === 'shield' && S.boss && !S.boss.dead) {
      c = S.boss.shieldCd > 0 ? C.red : C.amber;
    }
    r(x - 4, y - 1, 6, 1, c);
    r(x - 5, y + 3, 2, 2, '#b33a26');
    r(x + 2, y + 2, 3, 3, '#8a2f20');
    // 手柄
    ctx.strokeStyle = '#c9b98a';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 5, y - 1);
    ctx.lineTo(x + 9, y - 5);
    ctx.stroke();
    // 电线
    r(x - 9, y + 4, 3, 1, '#202a18');
    r(x + 6, y + 4, 4, 1, '#202a18');
  }

  function drawCrusher(m) {
    const warn = m.state === 'warn';
    const slam = m.state === 'down';
    const drop = slam ? 11 : (warn ? -2 : 0);
    const shake = warn ? (Math.floor(S.t * 18) % 2 === 0 ? 1 : -1) : 0;
    // 两根吊绳
    r(m.x + 5, m.y - 10, 1, 14, '#5a4a2a');
    r(m.x + m.w - 6, m.y - 10, 1, 14, '#5a4a2a');
    // 原木
    const ly = m.y + drop + shake;
    r(m.x, ly, m.w, 9, warn ? '#7a5c2e' : '#5c4626');
    r(m.x, ly, m.w, 2, '#8a6c38');
    r(m.x + 2, ly + 4, 3, 3, '#3f2f18');
    r(m.x + m.w - 6, ly + 4, 3, 3, '#3f2f18');
    // 尖刺
    for (let x = m.x + 3; x < m.x + m.w - 2; x += 6) {
      r(x, ly + 9, 2, 2, '#8a7440');
    }
    if (warn) {
      ctx.fillStyle = 'rgba(255,90,60,0.10)';
      ctx.fillRect(m.x, m.y + 8, m.w, m.h + 6);
    }
    r(m.x, ly + 12, m.w, 1, 'rgba(0,0,0,0.30)');
  }

  /* ---------------- 实体 ---------------- */
  function drawLeash() {
    const a = S.player, b = S.p2;
    const d = len2(b.x - a.x, b.y - a.y);
    if (d < 8) return;
    ctx.strokeStyle = d > TETHER - 6 ? 'rgba(255,180,90,0.55)' : 'rgba(210,200,160,0.30)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 10; i += 2) {
      const t0 = i / 10, t1 = (i + 1) / 10;
      const sag = Math.sin(Math.PI * t0) * 2;
      ctx.beginPath();
      ctx.moveTo(a.x + (b.x - a.x) * t0, a.y - 2 + (b.y - a.y) * t0 + sag);
      ctx.lineTo(a.x + (b.x - a.x) * t1, a.y - 2 + (b.y - a.y) * t1 + sag);
      ctx.stroke();
    }
  }

  function drawSortedEntities() {
    drawLeash();
    const list = [];
    list.push({ y: S.player.y, draw: function () { drawPlayer(); } });
    list.push({ y: S.p2.y, draw: function () { drawP2(); } });
    for (let i = 0; i < S.enemies.length; i++) {
      (function (e) { list.push({ y: e.y, draw: function () { drawEnemy(e); } }); })(S.enemies[i]);
    }
    if (S.boss && !S.boss.dead) list.push({ y: S.boss.y + S.boss.h, draw: drawBoss });
    list.sort(function (a, b) { return a.y - b.y; });
    for (let i = 0; i < list.length; i++) list[i].draw();
  }

  function drawShadow(x, y, w) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(Math.round(x - w / 2), Math.round(y + 5), w, 3);
  }

  function drawPlayer() {
    const p = S.player;
    const x = Math.round(p.x), y = Math.round(p.y);
    drawShadow(x, y, 12);
    if (p.down) {
      // 倒地的伤兵
      r(x - 8, y + 1, 15, 5, '#3c472b');
      r(x - 8, y + 1, 5, 4, '#4a5a33');
      r(x + 2, y - 1, 5, 4, '#c9a27a');
      r(x + 4, y - 2, 3, 3, '#d8d2bc');
      r(x - 9, y + 5, 4, 2, '#d8d2bc');
      const blink = Math.floor(S.t * 6) % 2 === 0;
      if (blink) r(x + 3, y, 1, 1, C.red);
      return;
    }
    if (p.invuln > 0 && Math.floor(S.t * 24) % 2 === 0) {
      r(x - 7, y - 12, 14, 20, 'rgba(255,207,107,0.28)');
    }
    const limp = Math.sin(p.walk * 2) > 0 ? 1 : 0;
    const lean = limp ? 1 : 0;
    const bx = x + lean;
    // 腿：左腿缠着绷带，走路一深一浅
    r(bx - 4, y + 2 + limp, 3, 4, '#3c472b');
    r(bx + 1, y + 2 + (1 - limp), 3, 4, '#3c472b');
    r(bx - 4, y + 4 + limp, 3, 2, '#cfc8ae');
    r(bx - 4, y + 2 + limp, 3, 1, '#e6dfc6');
    // 躯干
    r(bx - 5, y - 5, 10, 8, '#4a5a33');
    r(bx - 5, y - 4, 10, 2, '#5d7040');
    r(bx - 5, y + 1, 10, 2, '#38452a');
    r(bx - 6, y - 4, 2, 5, '#2f3a22');
    r(bx + 5, y - 3, 1, 3, '#8f9c82');
    // 头
    r(bx - 3, y - 10, 6, 6, '#c9a27a');
    r(bx - 3, y - 11, 6, 3, '#3f4a2a');
    r(bx - 3, y - 11, 6, 1, '#56643a');
    r(bx + 1, y - 9, 2, 3, '#d8d2bc');
    r(bx + 1, y - 9, 2, 1, '#b8b29c');
    r(bx - 2, y - 8, 1, 1, '#1c1c14');
    // 步枪
    const d = DIRS[p.face];
    const gx = x + Math.round(d[0] * 7);
    const gy = y - 2 + Math.round(d[1] * 7);
    if (Math.abs(d[0]) >= Math.abs(d[1])) {
      r(gx - 4, gy - 1, 8, 2, '#2f3a24');
      r(gx - 4, gy - 1, 3, 2, '#6b5530');
      if (d[0] > 0) r(gx + 4, gy - 1, 2, 1, '#9aa88a');
    } else {
      r(gx - 1, gy - 4, 2, 8, '#2f3a24');
      r(gx - 1, gy + 2, 2, 3, '#6b5530');
      if (d[1] > 0) r(gx - 1, gy + 4, 1, 2, '#9aa88a');
    }
  }

  function drawP2() {
    const p = S.p2;
    const x = Math.round(p.x), y = Math.round(p.y);
    drawShadow(x, y, 12);
    if (p.down) {
      r(x - 8, y + 1, 15, 5, '#3f4f2e');
      r(x - 8, y + 1, 5, 4, '#4a5a33');
      r(x + 2, y - 1, 5, 4, '#c9a27a');
      r(x - 10, y - 1, 4, 4, '#2f3a22');
      r(x + 5, y - 4, 1, 5, '#a8b59a');
      const blink = Math.floor(S.t * 6) % 2 === 0;
      if (blink) r(x + 3, y, 1, 1, C.amber);
      return;
    }
    if (p.invuln > 0 && Math.floor(S.t * 24) % 2 === 0) {
      r(x - 7, y - 12, 14, 20, 'rgba(111,184,160,0.30)');
    }
    const step = Math.sin(p.walk) > 0 ? 1 : 0;
    // 腿
    r(x - 4, y + 2 + step, 3, 4, '#3c472b');
    r(x + 1, y + 2 + (1 - step), 3, 4, '#3c472b');
    // 躯干：通讯兵，浅色围巾
    r(x - 5, y - 5, 10, 8, '#3f4f2e');
    r(x - 5, y - 4, 10, 2, '#55663a');
    r(x - 5, y + 1, 10, 2, '#31401f');
    r(x - 3, y - 5, 6, 2, '#6fb8a0');
    // 电台背包
    r(x + 4, y - 5, 3, 6, '#2f3a22');
    r(x + 5, y - 8, 1, 4, '#a8b59a');
    const blink = Math.floor(S.t * 3) % 2 === 0;
    if (blink) r(x + 5, y - 6, 2, 1, C.amber);
    // 头 + 耳机
    r(x - 3, y - 10, 6, 6, '#c9a27a');
    r(x - 3, y - 11, 6, 3, '#3f4a2a');
    r(x - 3, y - 11, 6, 1, '#56643a');
    r(x - 4, y - 8, 1, 4, '#22261a');
    r(x + 3, y - 8, 1, 3, '#22261a');
    r(x + 3, y - 6, 2, 2, '#a8b59a');
    r(x - 1, y - 7, 1, 1, '#1c1c14');
    r(x + 1, y - 7, 1, 1, '#1c1c14');
    // 手持信号旗
    const d = DIRS[p.face];
    if (Math.abs(d[0]) >= Math.abs(d[1])) {
      r(x + d[0] * 6 - 1, y - 3, 2, 5, '#8a7440');
      r(x + d[0] * 6 + d[0] * 2, y - 4, 3, 2, C.magenta);
    } else {
      r(x - 1, y - 3 + d[1] * 6, 2, 5, '#8a7440');
      r(x - 3, y - 5 + d[1] * 6, 3, 2, C.magenta);
    }
  }

  function drawEnemy(e) {
    const x = Math.round(e.x), y = Math.round(e.y);
    const flash = e.flash > 0;
    drawShadow(x, y, 12);
    if (e.t === 'crawler') {
      // 突击兵：端枪冲锋
      const c1 = flash ? '#ffffff' : '#4a4a30';
      const c2 = flash ? '#ffd0d0' : '#2e3220';
      const step = Math.sin(e.walk) > 0 ? 1 : 0;
      r(x - 4, y + 2 + step, 3, 4, c2);
      r(x + 1, y + 2 + (1 - step), 3, 4, c2);
      r(x - 5, y - 5, 10, 8, c1);
      r(x - 5, y - 4, 10, 1, '#65654a');
      r(x - 3, y - 9, 6, 4, '#3a3a26');
      r(x - 3, y - 10, 6, 1, '#565638');
      r(x - 2, y - 7, 4, 2, '#1a1a12');
      r(x + 2, y - 1, 3, 2, '#b33a26');
      r(x + 6, y - 1, 6, 1, '#20241a');
    } else if (e.t === 'drone') {
      // 狙击手：蹲伏，镜片反光
      const bob = Math.round(Math.sin(e.walk) * 1);
      r(x - 6, y - 1 + bob, 12, 6, flash ? '#ffffff' : '#39402a');
      r(x - 4, y - 5 + bob, 8, 5, '#4a5232');
      r(x + 1, y - 5 + bob, 3, 4, '#2f3620');
      r(x + 3, y - 4 + bob, 2, 2, C.red);
      r(x - 8, y - 2 + bob, 6, 1, '#20241a');
      r(x + 5, y - 1 + bob, 5, 1, '#20241a');
      for (let i = 0; i < 3; i++) r(x - 6 + i * 4, y + 5 + bob, 3, 2, '#2f3a22');
    } else if (e.t === 'turret') {
      // 机枪巢：沙袋 + 机枪
      r(x - 9, y - 2, 18, 8, '#4a4430');
      r(x - 9, y - 2, 18, 2, '#615a3e');
      r(x - 9, y + 2, 6, 4, '#3d3a28');
      r(x + 3, y + 2, 6, 4, '#3d3a28');
      r(x - 4, y - 6, 8, 5, flash ? '#ffffff' : '#3a4028');
      r(x - 3, y - 5, 6, 2, '#1c2016');
      const a = e.angle || 0;
      ctx.strokeStyle = '#9aa88a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x + Math.cos(a) * 11, y - 4 + Math.sin(a) * 11);
      ctx.stroke();
      r(x + Math.cos(a) * 11 - 1, y - 4 + Math.sin(a) * 11 - 1, 2, 2, '#c9b98a');
    }
  }

  function drawBoss() {
    const B = S.boss;
    const x = Math.round(B.x), y = Math.round(B.y);
    const t = S.t;
    // 影子
    r(x + 4, y + B.h - 4, B.w - 8, 5, 'rgba(0,0,0,0.45)');
    // 履带
    r(x + 2, y + B.h - 12, B.w - 4, 9, '#22241a');
    r(x + 2, y + B.h - 12, B.w - 4, 2, '#3d3f2e');
    for (let i = 0; i < 6; i++) {
      r(x + 7 + i * 8, y + B.h - 9, 5, 4, '#343626');
      r(x + 7 + i * 8, y + B.h - 9, 5, 1, '#4a4c36');
    }
    // 车体
    r(x, y + 8, B.w, B.h - 18, B.flash > 0 ? '#ffffff' : '#3f4730');
    r(x, y + 8, B.w, 3, '#59633f');
    r(x + 4, y + 14, B.w - 8, 4, '#2c3322');
    r(x + 6, y + 14, 8, 3, '#1d2218');
    r(x + B.w - 16, y + 14, 8, 3, '#1d2218');
    // 炮塔
    r(x + B.w / 2 - 14, y + 3, 28, 13, '#485236');
    r(x + B.w / 2 - 14, y + 3, 28, 2, '#65704a');
    r(x + B.w / 2 - 6, y + 7, 12, 5, '#20261a');
    const p = S.player;
    const ang = Math.atan2(p.y - (y + 12), p.x - (x + B.w / 2));
    ctx.strokeStyle = '#7d8760';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x + B.w / 2, y + 10);
    ctx.lineTo(x + B.w / 2 + Math.cos(ang) * 20, y + 10 + Math.sin(ang) * 20);
    ctx.stroke();
    // 干扰器天线
    const spin = t * 3;
    r(x + B.w / 2 - 1, y - 8, 2, 10, '#6b7550');
    r(x + B.w / 2 + Math.round(Math.cos(spin) * 7) - 2, y - 9 + Math.round(Math.sin(spin) * 3), 4, 2, C.amber);
    // 警示灯
    const blink = Math.floor(t * 4) % 2 === 0;
    if (blink) {
      r(x + 3, y + 10, 2, 2, C.red);
      r(x + B.w - 5, y + 10, 2, 2, C.red);
    }
    // 干扰护盾
    if (B.shieldDown <= 0) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4);
      ctx.strokeStyle = 'rgba(255,207,107,' + (0.25 + pulse * 0.3).toFixed(2) + ')';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + B.w / 2, y + B.h / 2, 38 + pulse * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(184,227,122,0.16)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(x + B.w / 2, y + B.h / 2, 38 + pulse * 2, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = t * 1.5 + i * Math.PI / 3;
        r(x + B.w / 2 + Math.cos(a) * 38 - 1, y + B.h / 2 + Math.sin(a) * 38 - 1, 2, 2, 'rgba(255,207,107,0.55)');
      }
    }
  }

  function drawPickups() {
    for (let i = 0; i < S.pickups.length; i++) {
      const k = S.pickups[i];
      const bob = Math.round(Math.sin(k.phase * 3) * 2);
      r(k.x - 5, k.y - 4 + bob, 10, 9, '#12391f');
      r(k.x - 4, k.y - 3 + bob, 8, 7, '#1d5a30');
      r(k.x - 1, k.y - 3 + bob, 2, 7, C.green);
      r(k.x - 4, k.y + bob, 8, 2, C.green);
      r(k.x - 6, k.y + 5 + bob, 12, 1, 'rgba(0,0,0,0.35)');
    }
  }

  function drawBullets() {
    for (let i = 0; i < S.bullets.length; i++) {
      const b = S.bullets[i];
      ctx.fillStyle = 'rgba(94,242,255,0.25)';
      ctx.fillRect(b.x - b.vx * 0.008 - 1, b.y - b.vy * 0.008 - 1, 4, 4);
      r(b.x - 1, b.y - 1, 3, 3, C.cyan);
      r(b.x, b.y, 1, 1, '#ffffff');
    }
    for (let i = 0; i < S.ebullets.length; i++) {
      const b = S.ebullets[i];
      ctx.fillStyle = 'rgba(255,90,74,0.25)';
      ctx.fillRect(b.x - b.vx * 0.01 - 1, b.y - b.vy * 0.01 - 1, 4, 4);
      r(b.x - 1, b.y - 1, 3, 3, C.red);
      r(b.x, b.y, 1, 1, '#ffe0d8');
    }
  }

  function drawParticles() {
    for (let i = 0; i < S.parts.length; i++) {
      const q = S.parts[i];
      const a = clamp(q.life / q.max, 0, 1);
      ctx.globalAlpha = a;
      r(q.x, q.y, q.size, q.size, q.color);
      ctx.globalAlpha = 1;
    }
  }

  /* ---------------- 界面 ---------------- */
  function panel(x, y, w, h, alpha) {
    ctx.fillStyle = 'rgba(6,9,14,' + (alpha === undefined ? 0.82 : alpha) + ')';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(94,242,255,0.25)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  }

  function drawOffscreenP1() {
    if (S.state !== 'playing') return;
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    const sx = vx + (S.player.x - S.cam.x) * scale;
    const sy = vy + (S.player.y - S.cam.y) * scale;
    if (sx > vx + 10 && sx < vx + vw - 10 && sy > vy + 10 && sy < vy + vh - 10) return;
    const cx = vx + vw / 2, cy = vy + vh / 2;
    let dx = sx - cx, dy = sy - cy;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    dx /= d; dy /= d;
    const k = Math.min((vw / 2 - 26) / Math.max(0.001, Math.abs(dx)), (vh / 2 - 26) / Math.max(0.001, Math.abs(dy)));
    const ex = cx + dx * k, ey = cy + dy * k;
    const a = Math.atan2(dy, dx);
    ctx.fillStyle = C.cyan;
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(a) * 10, ey + Math.sin(a) * 10);
    ctx.lineTo(ex + Math.cos(a + 2.5) * 8, ey + Math.sin(a + 2.5) * 8);
    ctx.lineTo(ex + Math.cos(a - 2.5) * 8, ey + Math.sin(a - 2.5) * 8);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = C.cyan;
    ctx.font = '9px "Microsoft YaHei", sans-serif';
    ctx.fillText('阿岩', ex, ey + 20);
  }

  function drawHUD() {
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // 左上：关卡 + 两个人
    panel(vx + 10, vy + 10, 252, 86);
    ctx.fillStyle = C.cyan;
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillText(LEVELS[S.level].name, vx + 20, vy + 27);

    const p1 = S.player, p2 = S.p2;
    ctx.fillStyle = C.cyan;
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.fillText('阿岩', vx + 20, vy + 45);
    for (let i = 0; i < p1.maxHp; i++) heart(vx + 56 + i * 10, vy + 38, i < p1.hp ? C.red : '#2a241c');

    ctx.fillStyle = C.magenta;
    ctx.fillText('小镜', vx + 20, vy + 65);
    for (let i = 0; i < p2.maxHp; i++) heart(vx + 56 + i * 10, vy + 58, i < p2.hp ? C.red : '#2a241c');

    ctx.fillStyle = C.grey;
    ctx.font = '9px "Microsoft YaHei", sans-serif';
    ctx.fillText('右眼失明 · 右腿负伤 · 安全绳相连', vx + 20, vy + 80);

    // 右上：剩余敌军 / Boss
    const alive = S.enemies.length + (S.boss && !S.boss.dead ? 1 : 0);
    if (S.boss && !S.boss.dead) {
      const bw = Math.min(320, vw - 260);
      const bx = vx + (vw - bw) / 2;
      panel(bx, vy + 10, bw, 36, 0.75);
      ctx.fillStyle = C.amber;
      ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('铁蜈蚣', vx + vw / 2, vy + 24);
      const ratio = S.boss.hp / S.boss.maxHp;
      ctx.fillStyle = '#241c10';
      ctx.fillRect(bx + 10, vy + 29, bw - 20, 6);
      ctx.fillStyle = S.boss.shieldDown > 0 ? C.cyan : C.amber;
      ctx.fillRect(bx + 10, vy + 29, (bw - 20) * ratio, 6);
      if (S.boss.shieldDown > 0) {
        ctx.fillStyle = C.amber;
        ctx.font = '9px "Microsoft YaHei", sans-serif';
        ctx.fillText('干扰器中断 ' + S.boss.shieldDown.toFixed(1) + 's', vx + vw / 2, vy + 54);
      }
    } else {
      panel(vx + vw - 170, vy + 10, 160, 28, 0.75);
      ctx.fillStyle = C.white;
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('剩余敌军  ' + alive, vx + vw - 20, vy + 29);
    }

    // 目标横幅
    if (S.banner > 0 && S.state === 'playing') {
      const a = Math.min(1, S.banner);
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.fillStyle = C.cyan;
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillText(LEVELS[S.level].name, vx + vw / 2, vy + vh * 0.28);
      ctx.fillStyle = C.grey;
      ctx.font = '10px "Microsoft YaHei", sans-serif';
      ctx.fillText(S.boss ? '呼叫炮击，摧毁装甲车' : '清除区域内敌军', vx + vw / 2, vy + vh * 0.28 + 20);
      ctx.globalAlpha = 1;
    }

    // P2 附近的机关提示
    if (S.state === 'playing' && !p2.down) {
      const m = nearestMech(p2);
      if (m) {
        let label = '[Enter] ' + m.label;
        if (m.t === 'console' && m.target === 'shield' && S.boss && !S.boss.dead) {
          label = S.boss.shieldCd > 0 ? '炮击冷却中...' : '[Enter] 呼叫炮击';
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = C.magenta;
        ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
        ctx.fillText(label, vx + vw / 2, vy + vh - 40);
      }
    }

    // 安全绳绷紧提示
    if (!p1.down && !p2.down) {
      const dd = len2(p1.x - p2.x, p1.y - p2.y);
      if (dd > TETHER - 10) {
        ctx.textAlign = 'center';
        ctx.fillStyle = C.amber;
        ctx.font = '10px "Microsoft YaHei", sans-serif';
        ctx.fillText('安全绳绷紧了', vx + vw / 2, vy + vh - 58);
      }
    }

    // 底部操作提示
    if (S.state === 'playing' || S.state === 'paused') {
      const hintY = vy + vh - 26;
      ctx.fillStyle = 'rgba(5,9,6,0.72)';
      ctx.fillRect(vx, hintY - 6, vw, 32);
      ctx.font = '9px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = C.cyan;
      ctx.fillText('P1  阿岩  WASD 移动 · J 射击 · K 拉起小镜', vx + 16, hintY + 8);
      ctx.fillStyle = C.magenta;
      ctx.fillText('P2  小镜  方向键 移动 · Enter 机关 / 拉起阿岩', vx + 320, hintY + 8);
      ctx.fillStyle = C.grey;
      ctx.textAlign = 'right';
      ctx.fillText('Esc 暂停', vx + vw - 16, hintY + 8);
    }

    // 倒地提示
    if (S.player.down) {
      ctx.textAlign = 'center';
      ctx.fillStyle = C.red;
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.fillText('阿岩倒下  ' + S.player.reviveT.toFixed(1) + 's', vx + vw / 2, vy + vh * 0.40);
      ctx.fillStyle = C.white;
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      ctx.fillText('小镜走到他身边，按住 Enter 把他拖起来', vx + vw / 2, vy + vh * 0.40 + 20);
      if (S.player.reviveProg > 0) {
        const bw = 160;
        ctx.fillStyle = '#241c10';
        ctx.fillRect(vx + vw / 2 - bw / 2, vy + vh * 0.40 + 30, bw, 6);
        ctx.fillStyle = C.green;
        ctx.fillRect(vx + vw / 2 - bw / 2, vy + vh * 0.40 + 30, bw * (S.player.reviveProg / 1.4), 6);
      }
    }
    if (S.p2.down) {
      ctx.textAlign = 'center';
      ctx.fillStyle = C.red;
      ctx.font = 'bold 14px "Microsoft YaHei", sans-serif';
      ctx.fillText('小镜倒地  ' + S.p2.reviveT.toFixed(1) + 's', vx + vw / 2, vy + vh * 0.55);
      ctx.fillStyle = C.white;
      ctx.font = '11px "Microsoft YaHei", sans-serif';
      ctx.fillText('阿岩走近她，按住 K 把她拉起来', vx + vw / 2, vy + vh * 0.55 + 20);
      if (S.p2.reviveProg > 0) {
        const bw = 160;
        ctx.fillStyle = '#241c10';
        ctx.fillRect(vx + vw / 2 - bw / 2, vy + vh * 0.55 + 30, bw, 6);
        ctx.fillStyle = C.green;
        ctx.fillRect(vx + vw / 2 - bw / 2, vy + vh * 0.55 + 30, bw * (S.p2.reviveProg / 1.4), 6);
      }
    }
  }

  function heart(x, y, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 3, 3);
    ctx.fillRect(x + 4, y, 3, 3);
    ctx.fillRect(x - 1, y + 2, 9, 3);
    ctx.fillRect(x + 1, y + 5, 5, 2);
    ctx.fillRect(x + 2, y + 7, 3, 1);
  }

  function wrapText(text, maxWidth) {
    const lines = [];
    let cur = '';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '\n') { lines.push(cur); cur = ''; continue; }
      const test = cur + ch;
      if (ctx.measureText(test).width > maxWidth && cur) {
        lines.push(cur);
        cur = ch;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
    return lines;
  }

  function drawDialogue() {
    const d = S.dialogue;
    if (!d) return;
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    const bw = Math.min(640, vw - 60);
    const bh = 118;
    const bx = vx + (vw - bw) / 2;
    const by = vy + vh - bh - 14;

    ctx.fillStyle = 'rgba(4,8,5,0.90)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = 'rgba(184,227,122,0.40)';
    ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    ctx.fillStyle = 'rgba(184,227,122,0.07)';
    ctx.fillRect(bx + 1, by + 1, bw - 2, 22);

    const line = d.lines[d.i];
    const who = line[0];
    const color = who === '岩' ? C.cyan : (who === '镜' ? C.magenta : C.grey);
    ctx.fillStyle = color;
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(who, bx + 18, by + 18);

    ctx.fillStyle = '#e6eedb';
    ctx.font = '15px "Microsoft YaHei", sans-serif';
    const shown = line[1].slice(0, Math.floor(d.chars));
    const lines = wrapText(shown, bw - 40);
    for (let i = 0; i < lines.length && i < 3; i++) {
      ctx.fillText(lines[i], bx + 20, by + 48 + i * 24);
    }

    ctx.fillStyle = 'rgba(230,238,219,0.65)';
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'right';
    const blink = Math.floor(S.t * 2) % 2 === 0;
    if (blink) ctx.fillText('Enter 继续  ' + (d.i + 1) + '/' + d.lines.length, bx + bw - 18, by + bh - 12);
  }

  function drawPause() {
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    ctx.fillStyle = 'rgba(3,6,4,0.72)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.cyan;
    ctx.font = 'bold 28px "Microsoft YaHei", sans-serif';
    ctx.fillText('隐蔽中', vx + vw / 2, vy + vh / 2 - 10);
    ctx.fillStyle = C.grey;
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    ctx.fillText('Esc 继续', vx + vw / 2, vy + vh / 2 + 24);
  }

  function drawGameOver() {
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    ctx.fillStyle = 'rgba(8,4,2,0.84)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.red;
    ctx.font = 'bold 32px "Microsoft YaHei", sans-serif';
    ctx.fillText('小队失联', vx + vw / 2, vy + vh / 2 - 20);
    ctx.fillStyle = C.grey;
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    ctx.fillText('雨声盖过了无线电。', vx + vw / 2, vy + vh / 2 + 18);
    const blink = Math.floor(S.t * 2) % 2 === 0;
    if (blink) {
      ctx.fillStyle = C.white;
      ctx.font = '14px "Microsoft YaHei", sans-serif';
      ctx.fillText('按 Enter 重试本关', vx + vw / 2, vy + vh / 2 + 58);
    }
  }

  function drawWin() {
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    ctx.fillStyle = 'rgba(3,8,5,0.90)';
    ctx.fillRect(0, 0, cssW, cssH);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.cyan;
    ctx.font = 'bold 30px "Microsoft YaHei", sans-serif';
    ctx.fillText('雨林残响 · 撤离', vx + vw / 2, vy + vh / 2 - 60);
    ctx.fillStyle = C.white;
    ctx.font = '15px "Microsoft YaHei", sans-serif';
    ctx.fillText('三天后，直升机把他们接出了雨林。', vx + vw / 2, vy + vh / 2 - 10);
    ctx.fillStyle = C.grey;
    ctx.font = '13px "Microsoft YaHei", sans-serif';
    ctx.fillText('用时 ' + formatTime(S.time) + ' · 倒下 ' + S.deaths + ' 次', vx + vw / 2, vy + vh / 2 + 24);
    const blink = Math.floor(S.t * 2) % 2 === 0;
    if (blink) {
      ctx.fillStyle = C.magenta;
      ctx.font = '14px "Microsoft YaHei", sans-serif';
      ctx.fillText('按 Enter 回到标题', vx + vw / 2, vy + vh / 2 + 64);
    }
  }

  function formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function drawVignette() {
    const vx = offX, vy = offY, vw = VIEW_W * scale, vh = VIEW_H * scale;
    const g = ctx.createLinearGradient(0, vy, 0, vy + vh * 0.35);
    g.addColorStop(0, 'rgba(0,0,0,0.35)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(vx, vy, vw, vh * 0.35);
  }

  /* ---------------- 标题界面 ---------------- */
  function drawTitle() {
    const w = cssW, h = cssH;
    const t = S.t;

    // 夜色雨林
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#071108');
    bg.addColorStop(0.55, '#0c1a0d');
    bg.addColorStop(1, '#050806');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // 三层树影
    treeLayer(w, h, h * 0.78, '#0a150b', 0.9, 13);
    treeLayer(w, h, h * 0.86, '#081109', 0.7, 9);
    treeLayer(w, h, h * 0.94, '#050b06', 0.5, 7);

    // 雨
    ctx.strokeStyle = 'rgba(170,200,180,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i < 110; i++) {
      const seed = hash2(i, 3);
      const x = (seed * w + t * 160) % w;
      const y = (hash2(i, 9) * h + t * (520 + seed * 320)) % h;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 4, y + 11);
    }
    ctx.stroke();

    // 萤火
    for (let i = 0; i < 34; i++) {
      const x = (hash2(i, 2) * w + Math.sin(t * 0.5 + i) * 20 + w) % w;
      const y = (h * 0.55 + hash2(i, 7) * h * 0.42 + Math.cos(t * 0.7 + i) * 12);
      const a = 0.25 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.8 + i));
      ctx.fillStyle = 'rgba(205,235,140,' + a.toFixed(2) + ')';
      ctx.fillRect(x, y, 2, 2);
      ctx.fillStyle = 'rgba(160,210,80,0.07)';
      ctx.fillRect(x - 2, y - 2, 6, 6);
    }

    // 标题
    ctx.textAlign = 'center';
    const titleSize = Math.min(88, w / 8);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.font = 'bold ' + Math.floor(titleSize) + 'px "Microsoft YaHei", sans-serif';
    ctx.fillText('雨林残响', w / 2 + 5, h * 0.30 + 5);
    ctx.fillStyle = C.white;
    ctx.fillText('雨林残响', w / 2, h * 0.30);
    ctx.fillStyle = C.cyan;
    ctx.font = 'bold ' + Math.floor(Math.min(18, w / 46)) + 'px "Consolas", monospace';
    ctx.fillText('J U N G L E   E C H O', w / 2, h * 0.30 + 40);

    ctx.fillStyle = C.grey;
    ctx.font = Math.floor(Math.min(14, w / 70)) + 'px "Microsoft YaHei", sans-serif';
    ctx.fillText('你只有一只眼、一条好腿，和一个不肯放弃你的搭档。', w / 2, h * 0.30 + 76);

    // 操作说明
    const boxW = Math.min(640, w - 60);
    const boxX = (w - boxW) / 2;
    const boxY = h * 0.52;
    panel(boxX, boxY, boxW, 120, 0.62);
    ctx.textAlign = 'left';
    ctx.fillStyle = C.cyan;
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillText('P1  阿岩（侦察兵）', boxX + 26, boxY + 28);
    ctx.fillStyle = '#cfe0c8';
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.fillText('WASD 八向移动    J 射击    K 拉起小镜', boxX + 26, boxY + 52);
    ctx.fillText('右眼失明 · 右腿负伤（走路一深一浅）', boxX + 26, boxY + 72);

    ctx.fillStyle = C.magenta;
    ctx.font = 'bold 13px "Microsoft YaHei", sans-serif';
    ctx.fillText('P2  小镜（通讯兵）', boxX + boxW / 2 + 10, boxY + 28);
    ctx.fillStyle = '#d8e0c8';
    ctx.font = '12px "Microsoft YaHei", sans-serif';
    ctx.fillText('方向键 移动（镜头始终跟着小镜）', boxX + boxW / 2 + 10, boxY + 52);
    ctx.fillText('Enter 操作机关 / 拉起阿岩', boxX + boxW / 2 + 10, boxY + 72);

    ctx.fillStyle = C.grey;
    ctx.font = '10px "Microsoft YaHei", sans-serif';
    ctx.fillText('两人被 116 像素安全绳连着；倒地后按住救援键还能拖走。', boxX + 26, boxY + 104);

    // 开始
    const blink = Math.floor(t * 2) % 2 === 0;
    if (blink) {
      ctx.textAlign = 'center';
      ctx.fillStyle = C.white;
      ctx.font = 'bold 16px "Microsoft YaHei", sans-serif';
      ctx.fillText('按 Enter 进入雨林', w / 2, boxY + 156);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(143,156,130,0.6)';
    ctx.font = '10px "Consolas", monospace';
    ctx.fillText('v2.0  local co-op', w - 20, h - 16);
  }

  function treeLayer(w, h, baseY, color, scale, count) {
    ctx.fillStyle = color;
    for (let i = 0; i < count; i++) {
      const x = (i + 0.5) * (w / count) + (hash2(i, 4) - 0.5) * (w / count) * 0.6;
      const trunkW = Math.max(4, 10 * scale);
      const trunkH = h - baseY - 10;
      ctx.fillRect(x - trunkW / 2, baseY, trunkW, trunkH);
      const r1 = (w / count) * (0.55 + hash2(i, 6) * 0.4) * scale;
      ctx.beginPath();
      ctx.arc(x, baseY - r1 * 0.15, r1, Math.PI, Math.PI * 2);
      ctx.fill();
      const r2 = r1 * 0.7;
      ctx.beginPath();
      ctx.arc(x - r1 * 0.5, baseY - r1 * 0.05, r2, Math.PI * 0.9, Math.PI * 2.05);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + r1 * 0.5, baseY - r1 * 0.1, r2 * 0.9, Math.PI * 0.95, Math.PI * 2.1);
      ctx.fill();
    }
  }

  /* ---------------- 主循环 ---------------- */
  let last = 0;
  function frame(now) {
    if (!last) last = now;
    let dt = (now - last) / 1000;
    last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0;

    update(dt);
    render();
    for (const k in input.pressed) delete input.pressed[k];
    requestAnimationFrame(frame);
  }

  resize();
  window.addEventListener('resize', resize);

  // 调试/截图用：?skip=1&level=N 直接进入指定关卡
  const bootParams = new URLSearchParams(window.location.search);
  if (bootParams.get('skip') !== null) {
    startLevel(parseInt(bootParams.get('level') || '0', 10) || 0);
  }

  requestAnimationFrame(frame);

  // 便于自动化测试 / 截图
  window.__ECHO__ = {
    S: S,
    startLevel: startLevel,
    update: update,
    render: render,
    input: input,
    LEVELS: LEVELS
  };
})();


















