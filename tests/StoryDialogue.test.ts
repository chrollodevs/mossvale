import assert from "node:assert/strict";
import test from "node:test";

import {
  FIRST_CHAPTER_TITLE,
  SECOND_CHAPTER_TITLE,
  StoryChapter,
} from "../client/src/systems/StoryChapter.ts";
import {
  getAmbientNpcDialogue,
  getNouraDialogue,
  getPellaDialogue,
  getTaviDialogue,
} from "../client/src/systems/StoryDialogue.ts";

test("StoryChapter starts on The Road That Came Back and unlocks The Ledger of Borrowed Miles", () => {
  const chapter = new StoryChapter();
  assert.equal(chapter.getSnapshot().title, FIRST_CHAPTER_TITLE);
  assert.equal(FIRST_CHAPTER_TITLE, "The Road That Came Back");
  assert.equal(SECOND_CHAPTER_TITLE, "The Ledger of Borrowed Miles");

  assert.equal(chapter.record("inspected-inn-folio"), true);
  assert.equal(chapter.record("inspected-southern-seam"), true);
  assert.equal(chapter.record("inspected-hollow-warning"), true);
  assert.equal(chapter.record("braced-southern-seam"), true);

  const optionals = chapter.getSnapshot().optionalObjectives;
  assert.equal(
    optionals.find((o) => o.id === "inspect-hollow-warning")?.complete,
    true,
  );
  assert.equal(
    optionals.find((o) => o.id === "brace-southern-seam")?.complete,
    true,
  );
});

test("StoryDialogue reacts to Ivo's folio, the southern quartz seam, and the Echoing Cairn", () => {
  const chapter = new StoryChapter();

  assert.match(getTaviDialogue(chapter).lines[0], /Tavi/);
  chapter.record("inspected-inn-folio");
  assert.match(getTaviDialogue(chapter).lines[0], /Ivo's folio/);
  assert.match(getAmbientNpcDialogue("orin", chapter)[0], /Ivo's folio/);

  chapter.record("inspected-southern-seam");
  assert.match(getAmbientNpcDialogue("bram", chapter)[0], /boundary glyph/);
  assert.match(getNouraDialogue(chapter).lines[1], /Southern Ridge/);

  chapter.record("read-cairn-inscription");
  assert.match(getTaviDialogue(chapter).lines[0], /compass/);
  assert.match(getTaviDialogue(chapter).lines[1], /off-ledger/);
  assert.match(getAmbientNpcDialogue("bram", chapter)[0], /iron bog/);
  assert.match(getPellaDialogue(chapter).lines[0], /Noura/);
  assert.match(getAmbientNpcDialogue("maren", chapter)[0], /Gromthar/);
});
