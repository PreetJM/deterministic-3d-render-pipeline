import fs from 'node:fs';

const rawWords = JSON.parse(
  fs.readFileSync('films/red-umbrella/audio/words.json', 'utf8').replace(/^\uFEFF/, '')
);

// Scale word timestamps to match exact vo.wav duration (54.585s)
const wavDur = 54.585;
const rawEnd = rawWords[rawWords.length - 1].t1;
const timeScale = wavDur / rawEnd;

// Accent words (max 3 per film per Section 8)
const accentTargets = new Set([14, 52, 163]); // "off.", "red", "peace."
const words = rawWords.map((w, idx) => {
  const obj = {
    w: w.w,
    t0: Number((w.t0 * timeScale).toFixed(3)),
    t1: Number((w.t1 * timeScale).toFixed(3))
  };
  if (accentTargets.has(idx)) obj.accent = true;
  return obj;
});

const totalEnd = Number((words[words.length - 1].t1 + 0.5).toFixed(3));
const wt = (idx) => (idx === 0 ? 0.0 : words[idx].t0);

// 24 shots, every shot 1.4s - 3.4s, cutting on exact word boundaries
const shots = [
  {
    id: 's01', t0: 0.0, t1: wt(10),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'pushIn', from: [0.2, 1.25, 3.3], to: [0.05, 1.22, 2.7], lookAt: [0, 1.15, 0], lens: 40 },
    actors: [{
      id: 'pip', pos: [-0.2, 0, 0],
      poses: [{ at: 0, pose: 'stand' }, { at: 1.1, pose: 'wave' }],
      faces: [{ at: 0, eyes: 'happy', brows: 'raised', mouth: 'grin-teeth' }, { at: 1.3, eyes: 'wide', brows: 'raised', mouth: 'o' }]
    }],
    props: [{ type: 'umbrella', pos: [0.35, 0.25, 0.08], anim: [{ at: 0.9, do: 'open' }] }],
    fx: [{ type: 'leaves', count: 14 }],
    sfx: [{ at: 0.9, file: 'sfx/snap.wav' }]
  },
  {
    id: 's02', t0: wt(10), t1: wt(15),
    set: 'townSquare', lighting: 'exterior-sunny',
    lightingEvents: [{ at: 0.05, type: 'alarm' }],
    transitionIn: { type: 'flashCut', color: '#ff3b30', frames: 2 },
    camera: { move: 'snapZoom', from: [0, 1.35, 3.2], lookAt: [0, 1.25, 0], lens: 42 },
    actors: [{
      id: 'pip', pos: [-0.15, 0, 0], pose: 'shrug',
      faces: [{ at: 0, eyes: 'wide', brows: 'worried', mouth: 'open-shout', extras: ['stress-lines'] }]
    }],
    props: [
      { type: 'umbrella', pos: [0.35, 0.25, 0.08], state: 'open' },
      { type: 'bell', pos: [-0.9, 2.35, -0.4] }
    ],
    fx: [{ type: 'sparkles', count: 16, color: 0xff4d4d }],
    sfx: [{ at: 0.05, file: 'sfx/siren.wav' }]
  },
  {
    id: 's03', t0: wt(15), t1: wt(20),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'arcLeft', from: [-0.6, 1.5, 2.8], lookAt: [-1.1, 1.55, -1.2], lens: 45 },
    actors: [{
      id: 'warden', pos: [-0.55, 0, -0.8], pose: 'point',
      faces: [{ at: 0, eyes: 'smug', brows: 'angry', mouth: 'line' }, { at: 0.8, eyes: 'dot', brows: 'flat', mouth: 'smirk' }]
    }],
    props: [{ type: 'umbrella', color: 'blue', state: 'blue', pos: [0.4, 0.25, -0.6] }],
    fx: [{ type: 'dust', count: 50 }],
    sfx: [{ at: 0.0, file: 'sfx/whoosh.wav' }]
  },
  {
    id: 's04', t0: wt(20), t1: wt(23),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'pushIn', from: [2.1, 1.35, 0.8], to: [2.25, 1.32, 0.2], lookAt: [2.6, 1.25, -1.6], lens: 48 },
    actors: [{
      id: 'mayor', pos: [1.9, 0, -0.8], pose: 'arms-crossed',
      faces: [{ at: 0, eyes: 'smug', brows: 'one-up', mouth: 'smirk' }]
    }],
    fx: [{ type: 'leaves', count: 10 }]
  },
  {
    id: 's05', t0: wt(23), t1: wt(28),
    set: 'townSquare', lighting: 'day-interior-window', transitionIn: 'cut',
    camera: { move: 'pullOut', from: [-1.1, 1.95, -0.2], lookAt: [-1.35, 1.9, -1.76], lens: 52 },
    actors: [],
    fx: [{ type: 'godrays', position: [1.2, 3.8, -1.0], target: [-1.3, 1.5, -1.7] }, { type: 'dust', count: 60 }]
  },
  {
    id: 's06', t0: wt(28), t1: wt(32),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'arcRight', from: [0.2, 1.4, 4.2], lookAt: [0, 1.25, -0.5], lens: 32 },
    actors: [
      { id: 'warden', pos: [-0.8, 0, -0.5], pose: 'hand-on-hip', faces: [{ at: 0, eyes: 'dot', brows: 'angry', mouth: 'line' }] },
      { id: 'mayor', pos: [0.85, 0, -0.3], pose: 'stand', faces: [{ at: 0, eyes: 'side', brows: 'flat', mouth: 'line' }] }
    ],
    fx: [{ type: 'leaves', count: 16 }]
  },
  {
    id: 's07', t0: wt(32), t1: wt(38),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'pushIn', from: [-0.25, 1.28, 2.5], to: [-0.15, 1.32, 2.0], lookAt: [0, 1.25, 0], lens: 50 },
    actors: [{
      id: 'pip', pos: [0, 0, 0], pose: 'hand-on-hip',
      faces: [{ at: 0, eyes: 'smug', brows: 'one-up', mouth: 'smirk' }, { at: 1.0, eyes: 'happy', brows: 'raised', mouth: 'grin-teeth' }]
    }],
    props: [{ type: 'umbrella', pos: [0.42, 0.05, 0.05], state: 'closed' }],
    sfx: [{ at: 0.1, file: 'sfx/pop.wav' }]
  },
  {
    id: 's08', t0: wt(38), t1: wt(45),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'arcLeft', from: [0.3, 1.35, 2.1], lookAt: [0, 1.32, 0], lens: 55 },
    actors: [{
      id: 'pip', pos: [0, 0, 0], pose: 'shrug', speaking: true,
      faces: [{ at: 0, eyes: 'smug', brows: 'raised', mouth: 'talk-a' }, { at: 1.4, eyes: 'side', brows: 'one-up', mouth: 'smirk' }]
    }],
    props: [{ type: 'umbrella', pos: [0.45, 0.2, 0.05], state: 'closed' }]
  },
  {
    id: 's09', t0: wt(45), t1: wt(51),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'pushIn', from: [-0.4, 1.15, 3.0], to: [0, 1.2, 2.4], lookAt: [0, 1.15, 0], lens: 40 },
    actors: [{
      id: 'pip', pos: [0, 0, 0], walk: true, pose: 'stand',
      faces: [{ at: 0, eyes: 'happy', brows: 'raised', mouth: 'smirk' }]
    }],
    props: [{ type: 'umbrella', pos: [0.4, 0.25, 0.08], state: 'closed' }],
    sfx: [{ at: 0.0, file: 'sfx/whoosh.wav' }]
  },
  {
    id: 's10', t0: wt(51), t1: wt(56),
    set: 'townSquare', lighting: 'exterior-sunny',
    transitionIn: { type: 'flashCut', color: '#ffffff', frames: 2 },
    camera: { move: 'snapZoom', from: [0, 1.25, 2.6], lookAt: [0, 1.25, 0], lens: 44 },
    actors: [{
      id: 'pip', pos: [-0.1, 0, 0], pose: 'shout-with-fist-up',
      squashEvents: [{ at: 0.05, type: 'jump' }],
      faces: [{ at: 0, eyes: 'happy', brows: 'raised', mouth: 'open-shout' }]
    }],
    props: [{ type: 'umbrella', pos: [0.38, 0.35, 0.08], anim: [{ at: 0.02, do: 'open' }] }],
    fx: [{ type: 'sparkles', count: 20, color: 0xffd84a }],
    sfx: [{ at: 0.02, file: 'sfx/snap.wav' }]
  },
  {
    id: 's11', t0: wt(56), t1: wt(63),
    set: 'townSquare', lighting: 'exterior-sunny',
    lightingEvents: [{ at: 0, type: 'alarm' }],
    transitionIn: { type: 'flashCut', color: '#ff3030', frames: 2 },
    camera: { move: 'handheld', from: [0.4, 1.4, 3.1], to: [0.1, 1.35, 2.8], lookAt: [0, 1.3, 0], lens: 38 },
    actors: [{
      id: 'pip', pos: [0, 0, 0], pose: 'facepalm',
      faces: [{ at: 0, eyes: 'wide', brows: 'worried', mouth: 'grimace', extras: ['stress-lines', 'sweat-drop'] }]
    }],
    props: [
      { type: 'umbrella', pos: [0.45, 0.3, 0.1], state: 'open' },
      { type: 'bell', pos: [-0.85, 2.3, -0.3] }
    ],
    sfx: [{ at: 0.0, file: 'sfx/siren.wav' }]
  },
  {
    id: 's12', t0: wt(63), t1: wt(69),
    set: 'townSquare', lighting: 'exterior-sunny',
    lightingEvents: [{ at: 0, type: 'alarm' }],
    transitionIn: { type: 'whipPan', frames: 6 },
    camera: { move: 'arcLeft', from: [-0.6, 1.65, 3.4], lookAt: [0, 1.45, 0], lens: 35 },
    actors: [{
      id: 'pip', pos: [0, 0, 0], pose: 'shrug',
      faces: [{ at: 0, eyes: 'squint', brows: 'worried', mouth: 'open-shout', extras: ['sweat-drop'] }]
    }],
    props: [
      { type: 'crow', pos: [-0.7, 2.1, 0.4], phase: 0.2 },
      { type: 'crow', pos: [0.5, 2.25, 0.2], phase: 1.5 },
      { type: 'crow', pos: [0.1, 1.9, 0.8], phase: 2.8 },
      { type: 'umbrella', pos: [0.4, 0.25, 0.08], state: 'open' }
    ],
    fx: [{ type: 'leaves', count: 22 }],
    sfx: [{ at: 0.1, file: 'sfx/whoosh.wav' }]
  },
  {
    id: 's13', t0: wt(69), t1: wt(76),
    set: 'townSquare', lighting: 'canteen-spotlight', transitionIn: { type: 'wipeByForeground', frames: 8 },
    camera: { move: 'pushIn', from: [0, 1.25, 3.3], to: [0, 1.25, 2.6], lookAt: [0, 1.2, 0], lens: 42 },
    actors: [
      { id: 'warden', pos: [-0.65, 0, 0.2], pose: 'point', faces: [{ at: 0, eyes: 'squint', brows: 'angry', mouth: 'grimace' }] },
      { id: 'pip', pos: [0.65, 0, 0], pose: 'peek-from-behind', faces: [{ at: 0, eyes: 'wide', brows: 'worried', mouth: 'o', extras: ['sweat-drop'] }] }
    ],
    sfx: [{ at: 0.15, file: 'sfx/pop.wav' }]
  },
  {
    id: 's14', t0: wt(76), t1: wt(82),
    set: 'townSquare', lighting: 'canteen-spotlight', transitionIn: 'cut',
    camera: { move: 'snapZoom', from: [-0.55, 1.32, 2.1], lookAt: [-0.65, 1.32, 0.2], lens: 52 },
    actors: [{
      id: 'warden', pos: [-0.65, 0, 0.2], pose: 'shout-with-fist-up', speaking: true, hold: true,
      faces: [{ at: 0, eyes: 'dot', brows: 'angry', mouth: 'open-shout' }]
    }],
    sfx: [{ at: 0.05, file: 'sfx/beep.wav' }]
  },
  {
    id: 's15', t0: wt(82), t1: wt(91),
    set: 'townSquare', lighting: 'night-cell-moon', transitionIn: 'cut',
    camera: { move: 'pushIn', from: [0.1, 1.3, 2.3], to: [0, 1.32, 1.85], lookAt: [0, 1.3, 0], lens: 50 },
    actors: [{
      id: 'pip', pos: [0, 0, 0], pose: 'hold-phone',
      faces: [{ at: 0, eyes: 'side', brows: 'worried', mouth: 'o', extras: ['sweat-drop', 'stress-lines'] }]
    }],
    fx: [{ type: 'dust', count: 55 }],
    sfx: [{ at: 0.2, file: 'sfx/pop.wav' }]
  },
  {
    id: 's16', t0: wt(91), t1: wt(98),
    set: 'rooftopCrossSection', lighting: 'day-interior-window',
    transitionIn: { type: 'dissolve', frames: 10 },
    camera: { move: 'pullOut', from: [-0.3, 2.6, 3.6], to: [-0.2, 2.1, 5.8], lookAt: [-0.2, 1.6, 0], lens: 34 },
    actors: [],
    fx: [{ type: 'godrays', position: [1.5, 4.5, 1.0], target: [-0.5, 2.5, 0] }, { type: 'dust', count: 70 }],
    sfx: [{ at: 0.0, file: 'sfx/whoosh.wav' }]
  },
  {
    id: 's17', t0: wt(98), t1: wt(105),
    set: 'rooftopCrossSection', lighting: 'day-interior-window', transitionIn: 'cut',
    camera: { move: 'arcRight', from: [-1.4, 3.35, 2.5], to: [0.4, 3.45, 2.5], lookAt: [-0.3, 2.95, 0], lens: 45 },
    actors: [],
    fx: [{ type: 'sparkles', count: 18, center: [-0.3, 3.1, 0], bounds: [3.2, 0.8, 1.2], color: 0xffd84a }]
  },
  {
    id: 's18', t0: wt(105), t1: wt(115),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'craneDown', from: [0.4, 3.6, 2.8], to: [0.2, 2.4, 2.6], lookAt: [0, 1.2, 0], lens: 36 },
    actors: [{
      id: 'pip', pos: [0, 0, 0], pose: 'stand',
      faces: [{ at: 0, eyes: 'dot', brows: 'raised', mouth: 'o' }]
    }],
    props: [{ type: 'umbrella', pos: [0.25, 0.3, 0.05], state: 'open' }],
    fx: [{ type: 'leaves', count: 14 }]
  },
  {
    id: 's19', t0: wt(115), t1: wt(121),
    set: 'rooftopCrossSection', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'craneUp', from: [0, 3.2, 4.0], to: [0.3, 4.2, 4.4], lookAt: [0, 3.0, 0], lens: 38 },
    actors: [],
    props: [
      { type: 'crow', pos: [-1.2, 3.9, 0.4], phase: 0.4 },
      { type: 'crow', pos: [0.1, 4.1, 0.2], phase: 1.8 },
      { type: 'crow', pos: [1.0, 3.7, 0.5], phase: 3.1 }
    ],
    sfx: [{ at: 0.1, file: 'sfx/whoosh.wav' }]
  },
  {
    id: 's20', t0: wt(121), t1: wt(135),
    set: 'cameraMacro', lighting: 'night-cell-moon',
    transitionIn: { type: 'flashCut', color: '#29d4ff', frames: 2 },
    camera: { move: 'arcRight', from: [0.2, 1.48, 3.4], to: [0.7, 1.42, 2.9], lookAt: [0.2, 1.35, 0.25], lens: 42 },
    actors: [],
    fx: [{ type: 'sparkles', count: 22, center: [0.6, 1.35, 0.6], bounds: [1.8, 1.2, 1.2], color: 0xff4d4d }],
    sfx: [{ at: 0.1, file: 'sfx/beep.wav' }]
  },
  {
    id: 's21', t0: wt(135), t1: wt(146),
    set: 'controlRoom', lighting: 'control-room-blue',
    lightingEvents: [{ at: 0.6, type: 'alarm' }],
    transitionIn: 'cut',
    camera: { move: 'pushIn', from: [-0.3, 1.7, 1.8], to: [0, 1.9, 0.4], lookAt: [0, 1.85, -2.5], lens: 42 },
    actors: [{
      id: 'tech', pos: [-0.8, 0, -0.4], pose: 'facepalm',
      faces: [{ at: 0, eyes: 'wide', brows: 'worried', mouth: 'o', extras: ['stress-lines'] }]
    }],
    fx: [{ type: 'dust', count: 40 }],
    sfx: [{ at: 0.6, file: 'sfx/beep.wav' }]
  },
  {
    id: 's22', t0: wt(146), t1: wt(152),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: { type: 'dissolve', frames: 8 },
    camera: { move: 'pushIn', from: [-0.15, 1.25, 3.5], to: [0, 1.25, 3.0], lookAt: [0, 1.2, 0], lens: 40 },
    actors: [
      { id: 'warden', pos: [-0.55, 0, 0.1], pose: 'point', faces: [{ at: 0, eyes: 'smug', brows: 'flat', mouth: 'smirk' }] },
      { id: 'pip', pos: [0.55, 0, 0], pose: 'shrug', faces: [{ at: 0, eyes: 'sleep', brows: 'worried', mouth: 'grimace' }] }
    ],
    props: [{ type: 'ticket', pos: [0.05, 1.2, 0.35], rot: [0, 0, -0.08] }],
    sfx: [{ at: 0.15, file: 'sfx/pop.wav' }]
  },
  {
    id: 's23', t0: wt(152), t1: wt(158),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'arcLeft', from: [0.3, 1.25, 2.6], lookAt: [0, 1.2, 0], lens: 44 },
    actors: [{
      id: 'pip', pos: [0, 0, 0], pose: 'hand-on-hip',
      squashEvents: [{ at: 0.1, type: 'land' }],
      faces: [{ at: 0, eyes: 'happy', brows: 'raised', mouth: 'smirk' }]
    }],
    props: [{ type: 'umbrella', pos: [0.38, 0.25, 0.08], color: 'blue', state: 'blue' }],
    sfx: [{ at: 0.1, file: 'sfx/snap.wav' }]
  },
  {
    id: 's24', t0: wt(158), t1: totalEnd,
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'pullOut', from: [0, 1.4, 3.2], to: [0.4, 2.2, 5.4], lookAt: [0, 1.35, -0.8], lens: 32 },
    actors: [
      { id: 'pip', pos: [0.2, 0, 0], walk: true, pose: 'stand', faces: [{ at: 0, eyes: 'happy', brows: 'flat', mouth: 'grin-teeth' }] },
      { id: 'warden', pos: [-1.1, 0, -0.6], pose: 'wave', faces: [{ at: 0, eyes: 'happy', brows: 'raised', mouth: 'smirk' }] }
    ],
    props: [{ type: 'umbrella', pos: [0.55, 0.25, 0.08], color: 'blue', state: 'blue' }],
    fx: [{ type: 'leaves', count: 24 }, { type: 'sparkles', count: 14, color: 0xffd84a }]
  }
];

const film = {
  slug: 'red-umbrella',
  title: 'The Red Umbrella Law',
  fps: 30,
  width: 1080,
  height: 1920,
  vo: 'audio/vo.wav',
  words,
  cast: {
    pip: {
      body: 'bean',
      bodyH: 0.95,
      color: '#2fb5a6',
      hair: 'tuft-brown',
      extras: ['nametag:TOURIST']
    },
    warden: {
      body: 'capsule-tall',
      bodyH: 1.15,
      color: '#2f5fd0',
      hat: 'cap-police',
      extras: ['badge', 'belt']
    },
    mayor: {
      body: 'stout',
      bodyH: 0.90,
      color: '#6b4a2e',
      hair: 'side-part-black',
      extras: ['tie']
    },
    tech: {
      body: 'bean',
      bodyH: 0.95,
      color: '#7d4fc9',
      hair: 'bun-pencil',
      extras: ['headset']
    }
  },
  shots
};

fs.writeFileSync('films/red-umbrella/film.json', JSON.stringify(film, null, 2), 'utf8');
console.log(`Built film.json: ${shots.length} shots, duration=${totalEnd}s, words=${words.length}`);
