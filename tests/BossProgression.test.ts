import assert from "node:assert/strict";
import test from "node:test";

import {
  getNecromancerPatternCount,
  getNecromancerPhase,
  getNecromancerPhaseTitle,
} from "../client/src/systems/BossProgression.ts";

test("Necromancer transitions through three readable phases at their HP thresholds", () => {
  assert.equal(getNecromancerPhase(1840, 1840), 1);
  assert.equal(getNecromancerPhase(1178, 1840), 1);
  assert.equal(getNecromancerPhase(1177, 1840), 2);
  assert.equal(getNecromancerPhase(553, 1840), 2);
  assert.equal(getNecromancerPhase(551, 1840), 3);
  assert.equal(getNecromancerPhase(0, 1840), 3);
  assert.equal(getNecromancerPhase(100, 0), 3);
});

test("each Necromancer phase expands the attack rotation", () => {
  assert.deepEqual(
    [1, 2, 3].map((phase) => getNecromancerPatternCount(phase as 1 | 2 | 3)),
    [3, 4, 5],
  );
  assert.deepEqual(
    [1, 2, 3].map((phase) => getNecromancerPhaseTitle(phase as 1 | 2 | 3)),
    ["THE SUMMONER", "THE UNBOUND", "FINAL AWAKENING"],
  );
});
