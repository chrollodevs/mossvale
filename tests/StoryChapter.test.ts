import assert from "node:assert/strict";
import { test } from "node:test";

import { FIRST_CHAPTER_OBJECTIVES, StoryChapter } from "../client/src/systems/StoryChapter";

test("chapter objectives advance from recorded events and complete in order", () => {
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

  const completed = chapter.getSnapshot();
  assert.equal(completed.complete, true);
  assert.equal(completed.objective, null);
  assert.equal(completed.chapterNumber, 2);
  assert.match(completed.nextChapterTeaser ?? "", /The Counterweight Accord/);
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
  assert.equal(snapshot.optionalObjectives[0]?.complete, true);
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
