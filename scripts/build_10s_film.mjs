import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const rawWords = JSON.parse(
  fs.readFileSync('films/red-umbrella-10s/audio/words.json', 'utf8').replace(/^\uFEFF/, '')
);

const wavDur = Number(
  execFileSync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    'films/red-umbrella-10s/audio/vo.wav'
  ], { encoding: 'utf8' }).trim()
);

const rawEnd = rawWords[rawWords.length - 1].t1;
const timeScale = wavDur / rawEnd;

// Highlight 3 key emphasis words in yellow (#ffd84a)
const accentTargets = new Set([13, 24, 29]); // "off.", "peppers.", "blue."
const words = rawWords.map((w, idx) => {
  const obj = {
    w: w.w,
    t0: Number((w.t0 * timeScale).toFixed(3)),
    t1: Number((w.t1 * timeScale).toFixed(3))
  };
  if (accentTargets.has(idx)) obj.accent = true;
  return obj;
});

// Log word indices for verification
console.log(words.map((w, i) => `${i}:${w.w}@${w.t0}`).join(' | '));

const totalEnd = Number((wavDur + 0.42).toFixed(3)); // ~10.10 s (303 frames @ 30 fps)
const wt = (idx) => (idx === 0 ? 0.0 : words[idx].t0);

const shots = [
  // Shot 1 (0.0 -> "the"): Town square sunny hook — Pip snaps open chunky red dome umbrella
  {
    id: 's01', t0: 0.0, t1: wt(9),
    set: 'townSquare', lighting: 'exterior-sunny', transitionIn: 'cut',
    camera: { move: 'pushIn', from: [0.15, 1.32, 3.6], to: [0.0, 1.28, 2.95], lookAt: [0, 1.18, 0], lens: 38 },
    actors: [{
      id: 'pip', pos: [-0.32, 0, 0],
      poses: [{ at: 0, pose: 'hand-on-hip' }, { at: 0.72, pose: 'wave' }],
      squashEvents: [{ at: 0.75, type: 'jump' }],
      faces: [
        { at: 0, eyes: 'smug', brows: 'one-up', mouth: 'smirk' },
        { at: 0.72, eyes: 'happy', brows: 'raised', mouth: 'grin-teeth' },
        { at: 1.75, eyes: 'wide', brows: 'raised', mouth: 'o' }
      ]
    }],
    props: [{ type: 'umbrella', pos: [0.35, 0.88, 0.02], anim: [{ at: 0.72, do: 'open' }] }],
    fx: [
      { type: 'leaves', count: 16 },
      { type: 'impactLines', origin: [0.35, 1.78, 0.2], burstAt: 0.75, duration: 0.35 }
    ],
    sfx: [{ at: 0.72, file: 'sfx/snap.wav' }]
  },

  // Shot 2 ("the" -> "Their"): Red alarm flash + snapZoom + crows + fire bell + Pip shock!
  {
    id: 's02', t0: wt(9), t1: wt(14),
    set: 'townSquare', lighting: 'exterior-sunny',
    lightingEvents: [{ at: 0.02, type: 'alarm' }],
    transitionIn: { type: 'flashCut', color: '#ff3b30', frames: 2 },
    camera: { move: 'snapZoom', from: [0.05, 1.38, 3.6], lookAt: [0, 1.32, 0], lens: 38 },
    actors: [{
      id: 'pip', pos: [-0.28, 0, 0], pose: 'shrug',
      faces: [{ at: 0, eyes: 'wide', brows: 'worried', mouth: 'open-shout', extras: ['stress-lines', 'sweat-drop'] }]
    }],
    props: [
      { type: 'umbrella', pos: [0.42, 0.88, 0.02], state: 'open' },
      { type: 'bell', pos: [-0.92, 2.38, -0.35] },
      { type: 'crow', pos: [-0.55, 2.15, 0.35], phase: 0.2 },
      { type: 'crow', pos: [0.55, 2.25, 0.25], phase: 1.7 }
    ],
    fx: [{ type: 'sparkles', count: 18, color: 0xff5252 }],
    sfx: [{ at: 0.02, file: 'sfx/siren.wav' }]
  },

  // Shot 3 ("Their" -> "confusing"): Blue Control Room with LIVE screenReveal of s02 on the monitor!
  {
    id: 's03', t0: wt(14), t1: wt(20),
    set: 'controlRoom', lighting: 'control-room-blue',
    lightingEvents: [{ at: 0.65, type: 'alarm' }],
    transitionIn: { type: 'screenReveal', frames: 6 },
    screenFeed: 's02',
    camera: { move: 'pushIn', from: [-0.15, 1.65, 3.1], to: [0.0, 1.75, 2.35], lookAt: [-0.1, 1.65, -2.2], lens: 38 },
    actors: [{
      id: 'tech', pos: [-0.42, 0, 0.05],
      poses: [{ at: 0, pose: 'point' }, { at: 0.75, pose: 'facepalm' }],
      faces: [
        { at: 0, eyes: 'wide', brows: 'raised', mouth: 'o' },
        { at: 0.75, eyes: 'squint', brows: 'worried', mouth: 'grimace', extras: ['stress-lines', 'sweat-drop'] }
      ]
    }],
    fx: [{ type: 'dust', count: 45 }],
    sfx: [{ at: 0.1, file: 'sfx/beep.wav' }, { at: 0.75, file: 'sfx/beep.wav' }]
  },

  // Shot 4 ("confusing" -> "So"): Ant-farm Rooftop Cross-Section with god-rays & drying red peppers
  {
    id: 's04', t0: wt(20), t1: wt(25),
    set: 'rooftopCrossSection', lighting: 'day-interior-window',
    transitionIn: { type: 'dissolve', frames: 8 },
    camera: { move: 'arcRight', from: [-1.0, 3.55, 5.4], to: [0.5, 3.35, 5.7], lookAt: [-0.15, 2.1, 0], lens: 34 },
    actors: [],
    props: [{ type: 'crow', pos: [-0.9, 3.95, 0.35], phase: 0.6 }],
    fx: [
      { type: 'godrays', position: [1.5, 4.6, 1.0], target: [-0.4, 2.5, 0] },
      { type: 'dust', count: 65 },
      { type: 'sparkles', count: 16, center: [-0.3, 3.1, 0], bounds: [3.2, 0.8, 1.2], color: 0xffd84a }
    ],
    sfx: [{ at: 0.05, file: 'sfx/whoosh.wav' }]
  },

  // Shot 5 ("So" -> end): Button Payoff — Warden hands fine & blue umbrella, wide pull-out + iris stamp!
  {
    id: 's05', t0: wt(25), t1: totalEnd,
    set: 'townSquare', lighting: 'exterior-sunny',
    transitionIn: { type: 'wipeByForeground', frames: 7 },
    camera: { move: 'pullOut', from: [0, 1.38, 3.6], to: [0.35, 1.9, 5.2], lookAt: [0, 1.32, -0.5], lens: 34 },
    actors: [
      {
        id: 'warden', pos: [-0.95, 0, -0.25], pose: 'point',
        faces: [
          { at: 0, eyes: 'smug', brows: 'flat', mouth: 'smirk' },
          { at: 0.85, eyes: 'happy', brows: 'raised', mouth: 'grin-teeth' }
        ]
      },
      {
        id: 'pip', pos: [0.38, 0, 0], walk: true, pose: 'stand',
        squashEvents: [{ at: 0.15, type: 'land' }],
        faces: [
          { at: 0, eyes: 'sleep', brows: 'worried', mouth: 'grimace' },
          { at: 0.75, eyes: 'happy', brows: 'raised', mouth: 'grin-teeth' }
        ]
      }
    ],
    props: [
      { type: 'ticket', pos: [-0.28, 1.25, 0.25], rot: [0, 0, -0.08] },
      { type: 'umbrella', pos: [0.85, 0.88, 0.02], color: 'blue', state: 'blue' }
    ],
    fx: [
      { type: 'leaves', count: 22 },
      { type: 'sparkles', count: 16, color: 0xffd84a }
    ],
    sfx: [{ at: 0.1, file: 'sfx/pop.wav' }, { at: 0.6, file: 'sfx/snap.wav' }]
  }
];

const film = {
  slug: 'red-umbrella-10s',
  title: 'The Red Umbrella Law (10s Showcase)',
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

fs.writeFileSync('films/red-umbrella-10s/film.json', JSON.stringify(film, null, 2), 'utf8');
console.log(`Built 10s film.json: ${shots.length} shots, duration=${totalEnd}s, words=${words.length}`);
