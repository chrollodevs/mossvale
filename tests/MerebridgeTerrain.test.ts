import assert from "node:assert/strict";
import test from "node:test";

import {
  isMerebridgeRiverBlocked,
  isMerebridgeWaterTile,
  MEREBRIDGE_BRIDGE_X,
  MEREBRIDGE_TILE_SIZE,
  MEREBRIDGE_WORLD_WIDTH,
  merebridgeRiverCenterAt,
} from "../client/src/world/MerebridgeTerrain";

function rowNear(y: number): number {
  return Math.round((y - MEREBRIDGE_TILE_SIZE / 2) / MEREBRIDGE_TILE_SIZE);
}

test("Merebridge river spans the region continuously with one bridge opening", () => {
  for (const x of [8, 200, 512, 900, 1024, 1400, 1912]) {
    const column = Math.floor(x / MEREBRIDGE_TILE_SIZE);
    const row = rowNear(merebridgeRiverCenterAt(x));
    assert.equal(isMerebridgeWaterTile(column, row), true, `river tile missing at x=${x}`);
  }

  const bridgeColumn = Math.floor(MEREBRIDGE_BRIDGE_X / MEREBRIDGE_TILE_SIZE);
  const bridgeRow = rowNear(merebridgeRiverCenterAt(MEREBRIDGE_BRIDGE_X));
  assert.equal(isMerebridgeRiverBlocked(bridgeColumn, bridgeRow), false);

  const bankColumn = bridgeColumn + 4;
  const bankX = bankColumn * MEREBRIDGE_TILE_SIZE + MEREBRIDGE_TILE_SIZE / 2;
  assert.equal(
    isMerebridgeRiverBlocked(bankColumn, rowNear(merebridgeRiverCenterAt(bankX))),
    true,
    "water beside the bridge remains impassable",
  );
});

test("Merebridge shore tiles stay walkable and the meander remains in bounds", () => {
  for (let x = 8; x < MEREBRIDGE_WORLD_WIDTH; x += 64) {
    const column = Math.floor(x / MEREBRIDGE_TILE_SIZE);
    const shoreRow = rowNear(merebridgeRiverCenterAt(x) + 88);
    assert.equal(isMerebridgeRiverBlocked(column, shoreRow), false);
    assert.ok(merebridgeRiverCenterAt(x) > 0);
    assert.ok(merebridgeRiverCenterAt(x) < 832);
  }
});
