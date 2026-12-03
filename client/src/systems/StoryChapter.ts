export type ChapterEvent =
  | "met-tavi"
  | "met-bram"
  | "met-jessie"
  | "met-noura"
  | "read-trail-sign"
  | "spoke-with-pella"
  | "found-creek-waymark"
  | "found-grove-waymark"
  | "inspected-returning-road"
  | "defeated-ruin-warden"
  | "inspected-ancient-waystone"
  | "entered-whispering-hollow"
  | "reported-to-tavi"
  | "reported-to-noura"
  | "inspected-route-board"
  | "inspected-inn-folio"
  | "inspected-southern-seam"
  | "braced-southern-seam"
  | "inspected-hollow-warning"
  | "encountered-boss-gromthar"
  | "defeated-hollow-chief"
  | "read-cairn-inscription"
  | "resolved-tavi-ledger"
  | "resolved-bram-forge";

export interface ChapterObjectiveDefinition {
  readonly id: string;
  readonly description: string;
  readonly event: ChapterEvent;
}

export interface ChapterObjectiveSnapshot {
  readonly id: string;
  readonly description: string;
  readonly complete: boolean;
}

export interface StoryChapterSnapshot {
  readonly chapterNumber: number;
  readonly totalChapters: number;
  readonly title: string;
  readonly objective: ChapterObjectiveSnapshot | null;
  readonly completedObjectives: number;
  readonly totalObjectives: number;
  readonly complete: boolean;
  readonly chapterOneComplete: boolean;
  readonly completedLog: readonly string[];
  readonly optionalObjectives: readonly ChapterObjectiveSnapshot[];
  readonly nextChapterTeaser: string | null;
}

export const FIRST_CHAPTER_TITLE = "The Road That Came Back";
export const SECOND_CHAPTER_TITLE = "The Ledger of Borrowed Miles";

export const FIRST_CHAPTER_OBJECTIVES: readonly ChapterObjectiveDefinition[] = [
  {
    id: "find-creek-waymark",
    description: "Check the notched stone behind the cottage where Tavi's tally stopped.",
    event: "found-creek-waymark",
  },
  {
    id: "find-grove-waymark",
    description: "Match the creek notch along the northwest grove trail.",
    event: "found-grove-waymark",
  },
  {
    id: "inspect-returning-road",
    description: "Trace the folded path to Ivo's survey stake at the Old Grove.",
    event: "inspected-returning-road",
  },
  {
    id: "defeat-ruin-warden",
    description: "Cross the east bridge and quiet the Ruin Warden.",
    event: "defeated-ruin-warden",
  },
  {
    id: "inspect-ancient-waystone",
    description: "Press the Warden's Seal into the Ancient Waystone.",
    event: "inspected-ancient-waystone",
  },
  {
    id: "entered-whispering-hollow",
    description: "Enter Whispering Hollow beyond the eastern pass.",
    event: "entered-whispering-hollow",
  },
];

export const SECOND_CHAPTER_OBJECTIVES: readonly ChapterObjectiveDefinition[] = [
  {
    id: "defeat-hollow-chief",
    description: "Confront Gromthar in Whispering Hollow and learn why he guards the pass.",
    event: "defeated-hollow-chief",
  },
  {
    id: "read-cairn-inscription",
    description: "Set Ivo's brass compass into the Echoing Cairn to balance the anchor.",
    event: "read-cairn-inscription",
  },
  {
    id: "inspect-inn-folio",
    description: "Read Ivo Merrick's unclaimed folio outside Briarwood Inn.",
    event: "inspected-inn-folio",
  },
  {
    id: "inspect-southern-seam",
    description: "Inspect the chipped River Quartz seam on the Southern Ridge.",
    event: "inspected-southern-seam",
  },
  {
    id: "resolved-tavi-ledger",
    description: "Return to Mossvale's bridge and hear Tavi's confession.",
    event: "resolved-tavi-ledger",
  },
  {
    id: "resolved-bram-forge",
    description: "Speak with Bram at the forge about sealing the Southern Ridge counterweight.",
    event: "resolved-bram-forge",
  },
];

const OPTIONAL_OBJECTIVES: readonly ChapterObjectiveDefinition[] = [
  {
    id: "inspect-route-board",
    description: "Cottage route board",
    event: "inspected-route-board",
  },
  {
    id: "inspect-hollow-warning",
    description: "Gromthar's warning post",
    event: "inspected-hollow-warning",
  },
  {
    id: "brace-southern-seam",
    description: "Brace southern crack with Creekstone",
    event: "braced-southern-seam",
  },
];

const NEXT_CHAPTER_TEASER =
  "Next Chapter (Planned): The Counterweight Accord — Help Bram and Noura re-balance Mossvale's valley anchors and trace Ivo's path beyond Whispering Hollow.";

function countSequentialProgress(
  objectives: readonly ChapterObjectiveDefinition[],
  discoveredEvents: ReadonlySet<ChapterEvent>,
): number {
  let completed = 0;
  while (completed < objectives.length) {
    const next = objectives[completed];
    if (next === undefined || !discoveredEvents.has(next.event)) {
      break;
    }
    completed += 1;
  }
  return completed;
}

export class StoryChapter {
  private readonly discoveredEvents = new Set<ChapterEvent>();
  private readonly listeners = new Set<
    (snapshot: StoryChapterSnapshot) => void
  >();
  private chapterOneCompleted = 0;
  private chapterTwoCompleted = 0;

  get currentObjective(): ChapterObjectiveDefinition | null {
    if (this.chapterOneCompleted < FIRST_CHAPTER_OBJECTIVES.length) {
      return FIRST_CHAPTER_OBJECTIVES[this.chapterOneCompleted] ?? null;
    }
    return SECOND_CHAPTER_OBJECTIVES[this.chapterTwoCompleted] ?? null;
  }

  hasEvent(event: ChapterEvent): boolean {
    return this.discoveredEvents.has(event);
  }

  getEvents(): readonly ChapterEvent[] {
    return Array.from(this.discoveredEvents);
  }

  restoreEvents(events: readonly ChapterEvent[]): void {
    this.discoveredEvents.clear();
    for (const event of events) {
      this.discoveredEvents.add(event);
    }
    this.recomputeProgress();
    this.notify();
  }

  record(event: ChapterEvent): boolean {
    if (this.discoveredEvents.has(event)) {
      return false;
    }

    this.discoveredEvents.add(event);
    const prevCh1 = this.chapterOneCompleted;
    const prevCh2 = this.chapterTwoCompleted;
    this.recomputeProgress();

    const relevantToActiveList =
      this.chapterOneCompleted !== prevCh1 ||
      this.chapterTwoCompleted !== prevCh2 ||
      SECOND_CHAPTER_OBJECTIVES.some((objective) => objective.event === event) ||
      OPTIONAL_OBJECTIVES.some((objective) => objective.event === event);

    if (relevantToActiveList) {
      this.notify();
    }

    return relevantToActiveList;
  }

  private recomputeProgress(): void {
    this.chapterOneCompleted = countSequentialProgress(
      FIRST_CHAPTER_OBJECTIVES,
      this.discoveredEvents,
    );
    this.chapterTwoCompleted =
      this.chapterOneCompleted >= FIRST_CHAPTER_OBJECTIVES.length
        ? countSequentialProgress(
            SECOND_CHAPTER_OBJECTIVES,
            this.discoveredEvents,
          )
        : 0;
  }

  getSnapshot(): StoryChapterSnapshot {
    const ch1Complete =
      this.chapterOneCompleted >= FIRST_CHAPTER_OBJECTIVES.length;
    const activeObjectives = ch1Complete
      ? SECOND_CHAPTER_OBJECTIVES
      : FIRST_CHAPTER_OBJECTIVES;
    const completedInActive = ch1Complete
      ? this.chapterTwoCompleted
      : this.chapterOneCompleted;
    const currentObjective = activeObjectives[completedInActive] ?? null;
    const allComplete =
      ch1Complete &&
      this.chapterTwoCompleted >= SECOND_CHAPTER_OBJECTIVES.length;

    return {
      chapterNumber: ch1Complete ? 2 : 1,
      totalChapters: 2,
      title: ch1Complete ? SECOND_CHAPTER_TITLE : FIRST_CHAPTER_TITLE,
      objective:
        currentObjective === null
          ? null
          : {
              id: currentObjective.id,
              description: currentObjective.description,
              complete: false,
            },
      completedObjectives: completedInActive,
      totalObjectives: activeObjectives.length,
      complete: allComplete,
      chapterOneComplete: ch1Complete,
      completedLog: activeObjectives
        .slice(0, completedInActive)
        .map((item) => item.description),
      optionalObjectives: OPTIONAL_OBJECTIVES.map((objective) => ({
        id: objective.id,
        description: objective.description,
        complete: this.discoveredEvents.has(objective.event),
      })),
      nextChapterTeaser: allComplete ? NEXT_CHAPTER_TEASER : null,
    };
  }

  subscribe(
    listener: (snapshot: StoryChapterSnapshot) => void,
  ): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());

    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}
