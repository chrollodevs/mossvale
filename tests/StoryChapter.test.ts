import assert from "node:assert/strict";
import { test } from "node:test";

import { FIRST_CHAPTER_OBJECTIVES, StoryChapter } from "../client/src/systems/StoryChapter";

test("chapter objectives advance in order and chapter three unlocks Lowharbor", () => {
  const chapter = new StoryChapter();
  const initial = chapter.getSnapshot();
  assert.equal(initial.objective?.id, "find-creek-waymark");
  assert.equal(initial.completedObjectives, 0);

  chapter.record("found-grove-waymark");
  assert.equal(chapter.getSnapshot().objective?.id, "find-creek-waymark");
  assert.equal(chapter.hasEvent("found-grove-waymark"), true);

  chapter.record("found-creek-waymark");
  const afterWaymarks = chapter.getSnapshot();
  assert.equal(afterWaymarks.completedObjectives, 2);
  assert.equal(afterWaymarks.objective?.id, "inspect-returning-road");

  chapter.record("inspected-returning-road");
  chapter.record("defeated-ruin-warden");
  chapter.record("inspected-ancient-waystone");
  chapter.record("entered-whispering-hollow");

  const afterCh1 = chapter.getSnapshot();
  assert.equal(afterCh1.chapterOneComplete, true);
  assert.equal(afterCh1.chapterNumber, 2);
  assert.equal(afterCh1.complete, false);
  assert.equal(afterCh1.objective?.id, "defeat-hollow-chief");
  assert.equal(afterCh1.completedObjectives, 0);

  chapter.record("defeated-hollow-chief");
  chapter.record("read-cairn-inscription");
  chapter.record("inspected-inn-folio");
  chapter.record("inspected-southern-seam");
  chapter.record("resolved-tavi-ledger");
  chapter.record("resolved-bram-forge");

  const unlocked = chapter.getSnapshot();
  assert.equal(unlocked.complete, false);
  assert.equal(unlocked.chapterNumber, 3);
  assert.equal(unlocked.objective?.id, "ask-noura-accord");

  chapter.record("heard-counterweight-plan");
  chapter.record("measured-southern-anchor");
  chapter.record("defeated-counterweight-sentinel");
  chapter.record("tuned-east-anchor");
  chapter.record("reported-counterweight-accord");

  const completed = chapter.getSnapshot();
  assert.equal(completed.complete, false);
  assert.equal(completed.objective?.id, "meet-lowharbor-keeper");
  assert.equal(completed.chapterNumber, 4);
  assert.equal(completed.nextChapterTeaser, null);
});

test("post-Gromthar boss defeat persists without advancing chapter objectives", () => {
  const chapter = new StoryChapter();
  chapter.record("defeated-hollow-chief");
  chapter.record("defeated-echo-warden");
  chapter.record("defeated-necromancer");
  assert.equal(chapter.hasEvent("defeated-hollow-chief"), true);
  assert.equal(chapter.hasEvent("defeated-echo-warden"), true);
  assert.equal(chapter.hasEvent("defeated-necromancer"), true);
  assert.equal(chapter.getSnapshot().objective?.id, "find-creek-waymark");

  const loaded = new StoryChapter();
  loaded.restoreEvents(chapter.getEvents());
  assert.equal(loaded.hasEvent("defeated-echo-warden"), true);
  assert.equal(loaded.hasEvent("defeated-necromancer"), true);
});

test("restoring an older Chapter 1 save automatically unlocks Chapter 2 without resetting", () => {
  const chapter = new StoryChapter();
  chapter.restoreEvents([
    "found-creek-waymark",
    "found-grove-waymark",
    "inspected-returning-road",
    "defeated-ruin-warden",
    "inspected-ancient-waystone",
    "entered-whispering-hollow",
  ]);

  const snapshot = chapter.getSnapshot();
  assert.equal(snapshot.chapterOneComplete, true);
  assert.equal(snapshot.chapterNumber, 2);
  assert.equal(snapshot.complete, false);
  assert.equal(snapshot.objective?.id, "defeat-hollow-chief");
});

test("optional route-board discovery does not advance the main chapter", () => {
  const chapter = new StoryChapter();
  const snapshots = [];
  chapter.subscribe((snapshot) => snapshots.push(snapshot));

  chapter.record("inspected-route-board");
  const snapshot = chapter.getSnapshot();

  assert.equal(snapshot.objective?.id, "find-creek-waymark");
  assert.equal(
    snapshot.optionalObjectives.find((objective) => objective.id === "inspect-route-board")?.complete,
    true,
  );
  assert.equal(snapshots.length, 2);
});

test("duplicate events are idempotent and do not notify twice", () => {
  const chapter = new StoryChapter();
  let notifications = 0;
  chapter.subscribe(() => {
    notifications += 1;
  });

  assert.equal(chapter.record("found-creek-waymark"), true);
  assert.equal(chapter.record("found-creek-waymark"), false);
  assert.equal(chapter.getSnapshot().completedObjectives, 1);
  assert.equal(notifications, 2);
});

test("a restored Chapter 2 ending opens the new chapter without resetting progress", () => {
  const chapter = new StoryChapter();
  chapter.restoreEvents([
    "found-creek-waymark", "found-grove-waymark", "inspected-returning-road",
    "defeated-ruin-warden", "inspected-ancient-waystone", "entered-whispering-hollow",
    "defeated-hollow-chief", "read-cairn-inscription", "inspected-inn-folio",
    "inspected-southern-seam", "resolved-tavi-ledger", "resolved-bram-forge",
  ]);
  const snapshot = chapter.getSnapshot();
  assert.equal(snapshot.chapterNumber, 3);
  assert.equal(snapshot.completedObjectives, 0);
  assert.equal(snapshot.objective?.id, "ask-noura-accord");
  assert.equal(chapter.hasEvent("resolved-bram-forge"), true);
});
