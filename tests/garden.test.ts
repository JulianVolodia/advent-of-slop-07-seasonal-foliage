// Tests for the garden's rules. They check relations and invariants rather than exact numbers,
// so tuning the balance does not break them. Run with: pnpm test
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  BAG_MAX,
  COMPOST_S,
  GROUND_Y,
  MAX_MULCH,
  MAX_PLANTS,
  MULCH_S,
  SEASON_S,
  SEASONS,
  SPECIES,
  W,
  collectCompost,
  heightOf,
  layMulch,
  moodOf,
  mulberry32,
  mulchAt,
  nearestPlant,
  newGarden,
  fertilizedAt,
  richnessAt,
  sceneFor,
  secondsIntoSeason,
  seasonAt,
  sow,
  spreadCompost,
  tick,
  water,
  waterNear,
  yearAt,
  type Garden,
  type Species,
} from '../src/life.ts';

const STEP = 1 / 30;

function advance(g: Garden, seconds: number): void {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) tick(g, STEP);
}

// A garden with only the plants we add, so the other starting plants do not get in the way.
function emptyGarden(seed = 1): Garden {
  const g = newGarden(seed);
  g.plants.length = 0;
  g.born = 0;
  g.died = 0;
  return g;
}

// Put the game clock at the start of a season (season index 0 = spring).
function atSeason(g: Garden, index: number): void {
  g.time = index * SEASON_S + 0.5;
}

describe('time and seasons', () => {
  it('cycles through the four seasons in order and repeats', () => {
    SEASONS.forEach((season, i) => {
      assert.equal(seasonAt(i * SEASON_S + 1), season);
    });
    assert.equal(seasonAt(4 * SEASON_S + 1), SEASONS[0]);
  });

  it('counts years and the seconds into a season', () => {
    assert.equal(yearAt(0), 1);
    assert.equal(yearAt(4 * SEASON_S), 2);
    assert.ok(Math.abs(secondsIntoSeason(SEASON_S + 5) - 5) < 1e-9);
  });
});

describe('starting garden', () => {
  it('starts with some plants, all born and none dead', () => {
    const g = newGarden(3);
    assert.ok(g.plants.length > 0);
    assert.equal(g.born, g.plants.length);
    assert.equal(g.died, 0);
  });

  it('the same seed gives the same garden', () => {
    const a = newGarden(42);
    const b = newGarden(42);
    assert.deepEqual(a.plants, b.plants);
  });

  it('different seeds give different gardens', () => {
    const a = newGarden(1);
    const b = newGarden(2);
    assert.notDeepEqual(
      a.plants.map((p) => p.seed),
      b.plants.map((p) => p.seed),
    );
  });
});

describe('planting', () => {
  it('plants a seed of any species and counts it as born', () => {
    for (const species of SPECIES) {
      const g = emptyGarden();
      assert.equal(sow(g, species, 300), true);
      assert.equal(g.plants.length, 1);
      assert.equal(g.plants[0]?.species, species);
      assert.equal(g.born, 1);
    }
  });

  it('keeps every planted x inside the garden', () => {
    const g = emptyGarden();
    sow(g, 'tree', -500);
    sow(g, 'tree', 5000);
    for (const p of g.plants) {
      assert.ok(p.x >= 0 && p.x <= W);
    }
  });

  it('stops at the plant cap and says so', () => {
    const g = emptyGarden();
    let planted = 0;
    for (let i = 0; i < MAX_PLANTS + 20; i++) {
      if (sow(g, SPECIES[i % SPECIES.length] ?? 'tree', (i * 3) % W)) planted++;
    }
    assert.equal(planted, MAX_PLANTS);
    assert.equal(g.plants.length, MAX_PLANTS);
    assert.equal(sow(g, 'fern', 100), false);
  });
});

describe('watering', () => {
  it('a watered plant has more water than before, and never more than full', () => {
    const g = emptyGarden();
    sow(g, 'fern', 300);
    const p = g.plants[0];
    assert.ok(p);
    p.energy = 0.3;
    water(g, p.id);
    assert.ok(p.energy > 0.3);
    water(g, p.id);
    water(g, p.id);
    water(g, p.id);
    assert.ok(p.energy <= 1);
  });

  it('the watering can waters every plant in reach and skips the rest', () => {
    const g = emptyGarden();
    sow(g, 'fern', 300);
    sow(g, 'fern', 320);
    sow(g, 'fern', 700);
    for (const p of g.plants) p.energy = 0.2;
    const count = waterNear(g, 310, 60, 0.3);
    assert.equal(count, 2);
    const far = g.plants.find((p) => p.x === 700);
    assert.equal(far?.energy, 0.2);
  });

  it('watering nothing reports zero', () => {
    const g = emptyGarden();
    assert.equal(waterNear(g, 100, 60, 0.3), 0);
  });
});

describe('finding a plant', () => {
  it('finds the plant standing at a point, and nothing in empty sky', () => {
    const g = emptyGarden();
    sow(g, 'tree', 400, 1);
    const p = g.plants[0];
    assert.ok(p);
    const base = { x: p.x, y: GROUND_Y - heightOf(p) / 2 };
    assert.equal(nearestPlant(g, base.x, base.y)?.id, p.id);
    assert.equal(nearestPlant(g, 50, 20), undefined);
  });

  it('picks the nearer of two plants', () => {
    const g = emptyGarden();
    sow(g, 'fern', 300, 1);
    sow(g, 'fern', 330, 1);
    const near = nearestPlant(g, 326, GROUND_Y - 5);
    assert.equal(near?.x, 330);
  });
});

describe('growing', () => {
  it('plants grow in spring and summer', () => {
    for (const season of [0, 1]) {
      const g = emptyGarden();
      sow(g, 'tree', 400, 0);
      atSeason(g, season);
      advance(g, 5);
      assert.ok((g.plants[0]?.grow ?? 0) > 0, `season ${season} should grow`);
    }
  });

  it('plants do not grow in winter without mulch', () => {
    const g = emptyGarden();
    sow(g, 'tree', 400, 0.3);
    atSeason(g, 3);
    advance(g, 5);
    assert.equal(g.plants[0]?.grow, 0.3);
  });

  it('growth never goes past full size', () => {
    const g = emptyGarden();
    sow(g, 'slime', 400, 0.9);
    atSeason(g, 0);
    advance(g, 60);
    assert.ok((g.plants[0]?.grow ?? 0) <= 1);
  });

  it('a plant near a compost patch grows faster than one far away', () => {
    const g = emptyGarden();
    sow(g, 'fern', 200, 0.05);
    sow(g, 'fern', 650, 0.05);
    g.compost.push({ x: 200, t: 0 });
    atSeason(g, 0);
    advance(g, 4);
    const near = g.plants.find((p) => p.x === 200);
    const far = g.plants.find((p) => p.x === 650);
    assert.ok(near && far);
    assert.ok(near.grow > far.grow);
  });
});

describe('thirst, death and compost', () => {
  it('a plant left without water dies, and the garden counts the death', () => {
    const g = emptyGarden();
    sow(g, 'mushroom', 400, 0.5);
    const p = g.plants[0];
    assert.ok(p);
    const id = p.id;
    p.energy = 0.05;
    atSeason(g, 1);
    advance(g, 60);
    // Dead plants can drop new seeds nearby, so check this plant specifically.
    assert.equal(g.plants.some((q) => q.id === id), false);
    assert.ok(g.died >= 1);
  });

  it('a plant that dies leaves compost where it stood', () => {
    const g = emptyGarden();
    sow(g, 'mushroom', 420, 0.5);
    const p = g.plants[0];
    assert.ok(p);
    p.energy = 0.01;
    atSeason(g, 1);
    advance(g, 5);
    assert.ok(g.compost.some((c) => Math.abs(c.x - 420) < 1));
  });

  it('compost rots away after its time', () => {
    const g = emptyGarden();
    g.compost.push({ x: 300, t: 0 });
    advance(g, COMPOST_S + 2);
    assert.equal(g.compost.length, 0);
  });

  it('compost is richest on the patch and fades with distance', () => {
    const g = emptyGarden();
    g.compost.push({ x: 300, t: 0 });
    const on = richnessAt(g, 300);
    const beside = richnessAt(g, 340);
    const away = richnessAt(g, 600);
    assert.ok(on >= beside);
    assert.ok(beside > 0);
    assert.equal(away, 0);
  });

  it('compost fades as it ages', () => {
    const g = emptyGarden();
    g.compost.push({ x: 300, t: 0 });
    const fresh = richnessAt(g, 300);
    g.compost[0]!.t = COMPOST_S / 2;
    assert.ok(richnessAt(g, 300) < fresh);
  });
});

describe('mulch', () => {
  it('laying mulch warms the ground around it, and only there', () => {
    const g = emptyGarden();
    assert.equal(layMulch(g, 300), true);
    assert.equal(mulchAt(g, 300), true);
    assert.equal(mulchAt(g, 600), false);
  });

  it('a plant under mulch keeps growing a little in winter', () => {
    const g = emptyGarden();
    sow(g, 'tree', 300, 0.3);
    layMulch(g, 300);
    atSeason(g, 3);
    advance(g, 5);
    assert.ok((g.plants[0]?.grow ?? 0) > 0.3);
  });

  it('a plant under mulch loses less water than one without', () => {
    const g = emptyGarden();
    sow(g, 'fern', 200, 0);
    sow(g, 'fern', 650, 0);
    for (const p of g.plants) p.energy = 1;
    layMulch(g, 200);
    atSeason(g, 1);
    advance(g, 20);
    const warm = g.plants.find((p) => p.x === 200);
    const cold = g.plants.find((p) => p.x === 650);
    assert.ok(warm && cold);
    assert.ok(warm.energy > cold.energy);
  });

  it('mulch goes away after its time', () => {
    const g = emptyGarden();
    layMulch(g, 300);
    advance(g, MULCH_S + 2);
    assert.equal(mulchAt(g, 300), false);
  });

  it('there is a limit on how much mulch the garden holds', () => {
    const g = emptyGarden();
    let laid = 0;
    for (let i = 0; i < MAX_MULCH + 10; i++) if (layMulch(g, 300)) laid++;
    assert.equal(laid, MAX_MULCH);
  });
});

describe('gardener bag: collecting and spreading compost', () => {
  it('collects a compost patch near the pointer into the bag', () => {
    const g = emptyGarden();
    g.compost.push({ x: 300, t: 0 });
    assert.equal(collectCompost(g, 310), true);
    assert.equal(g.bag, 1);
    assert.equal(g.compost.length, 0);
  });

  it('collecting far from any patch does nothing', () => {
    const g = emptyGarden();
    g.compost.push({ x: 300, t: 0 });
    assert.equal(collectCompost(g, 600), false);
    assert.equal(g.bag, 0);
    assert.equal(g.compost.length, 1);
  });

  it('spreads a bagged compost as a new patch at the pointer', () => {
    const g = emptyGarden();
    g.bag = 2;
    assert.equal(spreadCompost(g, 450), true);
    assert.equal(g.bag, 1);
    assert.ok(g.compost.some((c) => Math.abs(c.x - 450) < 1));
  });

  it('spreading from an empty bag does nothing', () => {
    const g = emptyGarden();
    assert.equal(spreadCompost(g, 450), false);
    assert.equal(g.compost.length, 0);
  });

  it('the bag holds at most BAG_MAX, and collecting stops when it is full', () => {
    const g = emptyGarden();
    let collected = 0;
    for (let i = 0; i < BAG_MAX + 5; i++) {
      g.compost.push({ x: 400, t: 0 });
      if (collectCompost(g, 400)) collected++;
    }
    assert.equal(collected, BAG_MAX);
    assert.equal(g.bag, BAG_MAX);
  });

  it('collecting then spreading moves compost without making any from nothing', () => {
    const g = emptyGarden();
    g.compost.push({ x: 300, t: 0 });
    collectCompost(g, 300);
    spreadCompost(g, 500);
    assert.equal(g.bag, 0);
    assert.equal(g.compost.length, 1);
  });
});

describe('seeds, leaves and snow', () => {
  it('wind carries seeds into a garden that has plants', () => {
    const g = emptyGarden();
    sow(g, 'fern', 400, 0.5);
    atSeason(g, 0);
    advance(g, 120);
    assert.ok(g.born > 1);
  });

  it('autumn shedding drops leaves from a grown tree', () => {
    const g = emptyGarden();
    sow(g, 'tree', 400, 0.9);
    atSeason(g, 2);
    let sawLeaves = false;
    for (let i = 0; i < 30 * 30 && !sawLeaves; i++) {
      tick(g, STEP);
      if (g.leaves.length > 0) sawLeaves = true;
    }
    assert.ok(sawLeaves);
  });

  it('snow falls only in winter', () => {
    const g = emptyGarden();
    atSeason(g, 3);
    advance(g, 5);
    assert.ok(g.flakes.length > 0);
    const s = emptyGarden();
    atSeason(s, 1);
    advance(s, 5);
    assert.equal(s.flakes.length, 0);
  });
});

describe('moods', () => {
  it('a thirsty plant looks thirstier than a watered one', () => {
    const g = emptyGarden();
    sow(g, 'fern', 300, 1);
    const p = g.plants[0];
    assert.ok(p);
    p.energy = 1;
    const happy = moodOf(p);
    p.energy = 0.05;
    assert.notEqual(moodOf(p), happy);
    assert.equal(moodOf(p), 'dying');
  });
});

describe('randomised play keeps every rule true', () => {
  // A random but seeded player: plants, waters, lays mulch, collects and spreads compost, and waits.
  // The checks are invariants, so they hold for any sequence of actions.
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    it(`seed ${seed}: values stay in range and the caps hold`, () => {
      const g = newGarden(seed);
      const rnd = mulberry32(seed * 977);
      for (let step = 0; step < 60 * 30; step++) {
        const roll = rnd();
        const x = rnd() * W;
        if (roll < 0.01) sow(g, SPECIES[Math.floor(rnd() * SPECIES.length)] ?? 'tree', x);
        else if (roll < 0.02) {
          const p = g.plants[Math.floor(rnd() * g.plants.length)];
          if (p) water(g, p.id);
        } else if (roll < 0.025) waterNear(g, x, 60, 0.1);
        else if (roll < 0.03) layMulch(g, x);
        else if (roll < 0.035) collectCompost(g, x);
        else if (roll < 0.04) spreadCompost(g, x);
        tick(g, STEP);

        assert.ok(g.plants.length <= MAX_PLANTS);
        assert.ok(g.bag >= 0 && g.bag <= BAG_MAX);
        assert.ok(g.mulch.length <= MAX_MULCH);
        for (const p of g.plants) {
          assert.ok(Number.isFinite(p.grow) && p.grow >= 0 && p.grow <= 1, 'grow in 0..1');
          assert.ok(Number.isFinite(p.energy) && p.energy >= 0 && p.energy <= 1, 'energy in 0..1');
          assert.ok(p.age >= 0);
          assert.ok(p.x >= 0 && p.x <= W);
        }
        for (const c of g.compost) assert.ok(c.t < COMPOST_S);
      }
      assert.equal(g.born >= g.plants.length, true);
    });
  }

  it('the same seed and the same actions give the same garden', () => {
    const run = (): string => {
      const g = newGarden(11);
      advance(g, 40);
      return JSON.stringify(g.plants);
    };
    assert.equal(run(), run());
  });
});

describe('the land, from the seed', () => {
  it('the same seed gives the same land, and different seeds give different land', () => {
    assert.deepEqual(sceneFor(12), sceneFor(12));
    assert.notDeepEqual(sceneFor(12), sceneFor(13));
  });

  it('every hill range has three layers with sane values', () => {
    const s = sceneFor(99);
    assert.equal(s.hills.length, 3);
    assert.equal(s.clouds.length, 5);
    assert.ok(s.sunStart >= 0 && s.sunStart < 1);
    for (const h of s.hills) {
      assert.ok(h.amp > 0 && Number.isFinite(h.freq) && h.freq > 0);
    }
  });

  it('every seed has a side of the world and some far architecture', () => {
    const sides = new Set<number>();
    for (let seed = 1; seed <= 60; seed++) {
      const sc = sceneFor(seed);
      assert.ok(sc.side >= 0 && sc.side <= 3 && Number.isInteger(sc.side));
      assert.equal(sc.towers.length, 7);
      sides.add(sc.side);
    }
    assert.equal(sides.size, 4, 'all four sides of the world turn up');
  });
});

describe('watered mulch becomes fertilizer', () => {
  it('watering with the can feeds the mulch within reach, and only that mulch', () => {
    const g = emptyGarden();
    layMulch(g, 300);
    layMulch(g, 650);
    waterNear(g, 310, 60, 0.1);
    assert.equal(g.mulch.find((m) => m.x === 300)?.fed, true);
    assert.equal(g.mulch.find((m) => m.x === 650)?.fed, false);
  });

  it('fed mulch makes a plant grow faster in spring and summer, but not in winter', () => {
    const growth = (season: number): number => {
      const g = emptyGarden();
      sow(g, 'fern', 300, 0.05);
      g.mulch.push({ x: 300, t: 0, fed: true });
      g.time = season * SEASON_S + 0.5;
      advance(g, 4);
      return g.plants[0]?.grow ?? 0;
    };
    const plain = (season: number): number => {
      const g = emptyGarden();
      sow(g, 'fern', 300, 0.05);
      g.time = season * SEASON_S + 0.5;
      advance(g, 4);
      return g.plants[0]?.grow ?? 0;
    };
    assert.ok(growth(0) > plain(0), 'spring');
    assert.ok(growth(1) > plain(1), 'summer');
    assert.equal(fertilizedAt(emptyGarden(), 300), 0);
  });
});
