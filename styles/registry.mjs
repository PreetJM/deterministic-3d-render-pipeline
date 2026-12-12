import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PACK_ROOT = path.join(__dirname, '3D-Styles-Pack');

export const STYLES = {
  'stickman-3d-style': {
    id: 'stickman-3d-style',
    displayName: 'Flat Ink Stickmen in a Painted 3D World',
    width: 1080,
    height: 1920,
    fps: 30,
    pixelUpscale: false,
    promptPath: path.join(PACK_ROOT, 'stickman-3d-style', 'ANTIGRAVITY_PROMPT.md'),
    refsDir: path.join(PACK_ROOT, 'stickman-3d-style', 'refs'),
    sharedHelpers: ['/engine/'],
    aliases: ['stickman', 'stickman 3d', 'flat ink stickmen', 'ink stickmen', 'stickman-3d']
  },
  'documentary-evidence-board': {
    id: 'documentary-evidence-board',
    displayName: 'Documentary Evidence Board',
    width: 1920,
    height: 1080,
    fps: 30,
    pixelUpscale: false,
    promptPath: path.join(PACK_ROOT, 'documentary-evidence-board', 'GEMINI_NEON_SKILL.md'),
    refsDir: path.join(PACK_ROOT, 'documentary-evidence-board', 'refs'),
    sharedHelpers: [],
    aliases: ['evidence board', 'documentary', 'netflix doc', 'evidence-board', 'doc board']
  },
  'pixel-explainer-reels': {
    id: 'pixel-explainer-reels',
    displayName: 'Slow-Mo Pixel Machine (Pixelated 3D Shorts)',
    width: 1080,
    height: 1920,
    fps: 60,
    pixelUpscale: true,
    internalWidth: 270,
    internalHeight: 480,
    promptPath: path.join(PACK_ROOT, 'pixel-explainer-reels', 'PIXEL_EXPLAINER_PROMPT.md'),
    refsDir: path.join(PACK_ROOT, 'pixel-explainer-reels', 'refs'),
    sharedHelpers: [
      '/pixel-explainer/palette.js',
      '/pixel-explainer/pixelPost.js',
      '/pixel-explainer/pixelFont.js',
      '/pixel-explainer/hud.js',
      '/pixel-explainer/dynamicUtils.js'
    ],
    aliases: [
      'pixelated 3d',
      'pixelated 3d shorts',
      'pixelated 3d explainer',
      'pixel explainer',
      'pixel',
      'slow-mo pixel',
      'slow-mo pixel machine',
      'pixel shorts'
    ]
  },
  'roblox-style-story-reels': {
    id: 'roblox-style-story-reels',
    displayName: 'Blocky Toy-World Story Reels',
    width: 1080,
    height: 1920,
    fps: 30,
    pixelUpscale: false,
    promptPath: path.join(PACK_ROOT, 'roblox-style-story-reels', 'BLOCKY_STORY_REELS_PROMPT.md'),
    refsDir: path.join(PACK_ROOT, 'roblox-style-story-reels', 'refs'),
    sharedHelpers: [],
    aliases: ['roblox', 'roblox style', 'blocky', 'blocky story', 'blocky story reels', 'toy world']
  },
  'photoreal-3d-explainer-shorts': {
    id: 'photoreal-3d-explainer-shorts',
    displayName: 'Photoreal 3D Explainer Shorts',
    width: 1080,
    height: 1920,
    fps: 30,
    pixelUpscale: false,
    promptPath: path.join(PACK_ROOT, 'photoreal-3d-explainer-shorts', 'PHOTOREAL_3D_SHORTS_PROMPT.md'),
    refsDir: path.join(PACK_ROOT, 'photoreal-3d-explainer-shorts', 'refs'),
    sharedHelpers: [],
    aliases: ['photoreal', 'photoreal 3d', 'photoreal shorts', 'photoreal 3d shorts', 'realistic 3d']
  },
  'mannequin-doc-3d': {
    id: 'mannequin-doc-3d',
    displayName: 'Mannequin Documentary 3D',
    width: 1920,
    height: 818,
    fps: 25,
    pixelUpscale: false,
    promptPath: path.join(PACK_ROOT, 'mannequin-doc-3d', 'MANNEQUIN_DOC_PROMPT.md'),
    refsDir: path.join(PACK_ROOT, 'mannequin-doc-3d', 'refs'),
    sharedHelpers: [],
    aliases: ['mannequin', 'mannequin 3d', 'mannequin doc', 'fern', 'fern documentary']
  },
  'mascot-explainer-reels': {
    id: 'mascot-explainer-reels',
    displayName: 'Mascot Tech Explainer Reels',
    width: 1080,
    height: 1920,
    fps: 30,
    pixelUpscale: false,
    promptPath: path.join(PACK_ROOT, 'mascot-explainer-reels', 'MASCOT_EXPLAINER_PROMPT.md'),
    refsDir: path.join(PACK_ROOT, 'mascot-explainer-reels', 'refs'),
    sharedHelpers: [],
    aliases: ['mascot', 'mascot explainer', 'mascot reels', 'cartoon mascot']
  },
  'ink-story-shorts': {
    id: 'ink-story-shorts',
    displayName: 'Ink Story Shorts (Ligne-Claire 3D Camera)',
    width: 1080,
    height: 1920,
    fps: 30,
    pixelUpscale: false,
    promptPath: path.join(PACK_ROOT, 'ink-story-shorts', 'ANTIGRAVITY_GUIDE_INK_STORY_SHORTS.md'),
    refsDir: path.join(PACK_ROOT, 'ink-story-shorts', 'refs'),
    sharedHelpers: [],
    aliases: ['ink', 'ink story', 'ink shorts', 'ink story shorts', 'ligne claire']
  }
};

function normalizeKey(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, ' ')
    .replace(/[^a-z0-9\- ]/g, '');
}

/**
 * Resolves either a canonical style ID or human-friendly alias from the Google Sheet.
 */
export function resolveStyle(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;
  if (STYLES[raw]) return STYLES[raw];

  const norm = normalizeKey(raw);
  for (const style of Object.values(STYLES)) {
    if (normalizeKey(style.id) === norm) return style;
    if (normalizeKey(style.displayName) === norm) return style;
    for (const alias of style.aliases) {
      if (normalizeKey(alias) === norm) return style;
    }
  }
  return null;
}

/**
 * Validates that every configured style has an existing prompt file and refs directory on disk.
 */
export function validateStylePack() {
  const missing = [];
  for (const style of Object.values(STYLES)) {
    if (!fs.existsSync(style.promptPath)) {
      missing.push(`Missing promptPath for ${style.id}: ${style.promptPath}`);
    }
    if (!fs.existsSync(style.refsDir)) {
      missing.push(`Missing refsDir for ${style.id}: ${style.refsDir}`);
    }
  }
  return { ok: missing.length === 0, missing, count: Object.keys(STYLES).length };
}
