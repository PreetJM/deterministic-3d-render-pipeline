import fs from 'node:fs';
import path from 'node:path';

export const CHECKPOINTS = [
  'FETCH_VO',
  'ANALYZE_TIMING',
  'GEN_SCENE',
  'RENDER_FRAMES',
  'MIX_AUDIO',
  'QA_CHECK',
  'UPLOAD_DRIVE',
  'UPLOAD_YOUTUBE',
  'UPDATE_SHEET'
];

export function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpPath, filePath);
}

export function readJsonSafe(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    throw new Error(`Corrupted JSON state at ${filePath}: ${err.message}`);
  }
}

export function loadRootState(stateFile) {
  return readJsonSafe(stateFile, {
    activeJobId: null,
    quotaPausedUntil: null,
    lastQuotaReason: null,
    updatedAt: null
  });
}

export function saveRootState(stateFile, patch) {
  const current = loadRootState(stateFile);
  const next = {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString()
  };
  writeJsonAtomic(stateFile, next);
  return next;
}

export function getJobDir(jobsDir, jobId) {
  const safeId = String(jobId).replace(/[^a-zA-Z0-9_-]/g, '_');
  return path.join(jobsDir, `job_${safeId}`);
}

export function loadJobState(jobDir) {
  return readJsonSafe(path.join(jobDir, 'state.json'), null);
}

export function initJobState(jobDir, row, styleConfig) {
  const existing = loadJobState(jobDir);
  if (existing && existing.status === 'IN_PROGRESS') {
    return existing;
  }
  const fresh = {
    id: String(row.id),
    rowNumber: row.rowNumber,
    topic: row.topic,
    style: row.style,
    styleId: styleConfig.id,
    script: row.script || '',
    voiceover_file: row.voiceover_file,
    music_mood: row.music_mood || 'upbeat',
    status: 'IN_PROGRESS',
    completedStages: [],
    currentStage: CHECKPOINTS[0],
    qaAttempt: 0,
    qaFeedback: null,
    renderedFrames: 0,
    totalFrames: null,
    artifacts: {},
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  writeJsonAtomic(path.join(jobDir, 'job.json'), {
    id: fresh.id,
    topic: fresh.topic,
    style: fresh.styleId,
    script: fresh.script,
    voiceover_file: fresh.voiceover_file,
    music_mood: fresh.music_mood
  });
  writeJsonAtomic(path.join(jobDir, 'state.json'), fresh);
  return fresh;
}

export function saveJobState(jobDir, jobState) {
  const next = { ...jobState, updatedAt: new Date().toISOString() };
  writeJsonAtomic(path.join(jobDir, 'state.json'), next);
  return next;
}

export function getNextStage(jobState) {
  const done = new Set(jobState.completedStages || []);
  for (const stage of CHECKPOINTS) {
    if (!done.has(stage)) return stage;
  }
  return null;
}

export function markStageDone(jobDir, jobState, stage, extraPatch = {}) {
  const set = new Set(jobState.completedStages || []);
  set.add(stage);
  const nextCompleted = CHECKPOINTS.filter((s) => set.has(s));
  const next = {
    ...jobState,
    ...extraPatch,
    completedStages: nextCompleted,
    currentStage: CHECKPOINTS.find((s) => !set.has(s)) || 'DONE'
  };
  return saveJobState(jobDir, next);
}

export function clearStagesFrom(jobDir, jobState, stageToReset, extraPatch = {}) {
  const idx = CHECKPOINTS.indexOf(stageToReset);
  const keep = new Set(idx >= 0 ? CHECKPOINTS.slice(0, idx) : []);
  const nextCompleted = (jobState.completedStages || []).filter((s) => keep.has(s));
  const next = {
    ...jobState,
    ...extraPatch,
    completedStages: nextCompleted,
    currentStage: stageToReset
  };
  return saveJobState(jobDir, next);
}
