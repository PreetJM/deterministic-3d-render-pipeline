import * as THREE from 'three';
import { createDustMotes, createStarfield } from './particles.js';
import { createGodRays } from './godrays.js';
import { createSparkles } from './sparkles.js';
import { createDebris, createFloorCracks } from './debris.js';
import { createIceCrystals, createWaterSphere } from './ice.js';
import { createMoneyBills } from './money.js';
import { createAutumnLeaves } from './leaves.js';
import { createSmokePuffs, createImpactLines } from './smoke.js';

export function buildShotFX(fxList = [], shotId = 's01') {
  const group = new THREE.Group();
  group.name = 'shot_fx';
  const updaters = [];

  fxList.forEach((fx, idx) => {
    const seedKey = `${shotId}_fx_${idx}_${fx.type}`;
    let obj = null;
    if (fx.type === 'dust') {
      obj = createDustMotes({ ...fx, seedKey });
    } else if (fx.type === 'godrays') {
      obj = createGodRays(fx);
    } else if (fx.type === 'sparkles') {
      obj = createSparkles({ ...fx, seedKey });
    } else if (fx.type === 'starfield') {
      obj = createStarfield({ ...fx, seedKey });
    } else if (fx.type === 'debris') {
      obj = createDebris({ ...fx, seedKey });
    } else if (fx.type === 'cracks') {
      obj = createFloorCracks({ ...fx, seedKey });
    } else if (fx.type === 'money') {
      obj = createMoneyBills({ ...fx, seedKey });
    } else if (fx.type === 'leaves') {
      obj = createAutumnLeaves({ ...fx, seedKey });
    } else if (fx.type === 'ice') {
      obj = createIceCrystals({ ...fx, seedKey });
    } else if (fx.type === 'waterSphere') {
      obj = createWaterSphere(fx);
    } else if (fx.type === 'smoke' || fx.type === 'steam') {
      obj = createSmokePuffs({ ...fx, seedKey });
    } else if (fx.type === 'impactLines') {
      obj = createImpactLines(fx);
    }
    if (obj) {
      group.add(obj.mesh);
      updaters.push(obj);
    }
  });

  return {
    group,
    update(localTime) {
      for (const u of updaters) u.update(localTime);
    }
  };
}
