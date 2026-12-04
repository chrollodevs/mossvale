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
  | "resolved-bram-forge"
  | "balanced-echoing-cairn"
  | "searched-ivo-camp"
  | "heard-counterweight-plan"
  | "measured-southern-anchor"
  | "defeated-counterweight-sentinel"
  | "tuned-east-anchor"
  | "reported-counterweight-accord"
  | "asked-soren-whetstone"
  | "found-soren-whetstone"
  | "returned-soren-whetstone"
  | "defeated-echo-warden"
  | "defeated-necromancer"
  | "read-ossuary-register"
  | "inspected-west-counterweight"
  | "inspected-red-sigil"
  | "sable-started-bellbook"
  | "sable-read-bellbook"
  | "sable-returned-bellbook"
  | "found-pella-private-tally"
  | "returned-pella-private-tally"
  | "met-lowharbor-keeper"
  | "heard-lowharbor-bell"
  | "read-lowharbor-charter"
  | "defeated-breakwater-guardian"
  | "recovered-lowharbor-clapper"
  | "rang-lowharbor-bell"
  | "met-glasshouse-keeper"
  | "found-singing-glass"
  | "defeated-glasshouse-guardian"
  | "restored-windglass-lens"
  | "entered-drowned-archive"
  | "read-drowned-archive"
  | "reconciled-twin-keepers"
  | "opened-stormspire"
  | "defeated-gale-keeper"
  | "rang-dawn-chime"
  | "met-mallow-compass"
  | "found-mallow-compass"
  | "returned-mallow-compass"
  | "heard-lowharbor-invitation"
  | "told-mara-archive"
  | "told-rill-archive"
  | "pella-heard-lowharbor-news"
  | "found-lowharbor-message-bottle"
  | "found-lowharbor-sea-glass";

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

export interface StoryJournalQuestSnapshot {
  readonly id: string;
  readonly title: string;
  readonly status: "active" | "complete";
  readonly objective: string;
}

export interface StoryDiscoverySnapshot {
  readonly id: string;
  readonly title: string;
  readonly note: string;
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
  readonly sideQuests: readonly StoryJournalQuestSnapshot[];
  readonly discoveries: readonly StoryDiscoverySnapshot[];
  readonly nextChapterTeaser: string | null;
}

export const FIRST_CHAPTER_TITLE = "The Road That Came Back";
export const SECOND_CHAPTER_TITLE = "The Ledger of Borrowed Miles";
export const THIRD_CHAPTER_TITLE = "The Counterweight Accord";
export const FOURTH_CHAPTER_TITLE = "The Bell That Would Not Ring";
export const FIFTH_CHAPTER_TITLE = "The Orchard of Singing Glass";
export const SIXTH_CHAPTER_TITLE = "The Drowned Archive";
export const SEVENTH_CHAPTER_TITLE = "A Morning Without Storms";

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

export const THIRD_CHAPTER_OBJECTIVES: readonly ChapterObjectiveDefinition[] = [
  { id: "ask-noura-accord", description: "Ask Noura what the tremor means for the valley anchors.", event: "heard-counterweight-plan" },
  { id: "measure-southern-anchor", description: "Follow Ivo's chain marks along the Southern Ridge.", event: "measured-southern-anchor" },
  { id: "quiet-anchor-sentinel", description: "Face the sentinel stirring beside the Echoing Cairn.", event: "defeated-counterweight-sentinel" },
  { id: "tune-east-anchor", description: "Tune the Cairn with a piece of River Quartz.", event: "tuned-east-anchor" },
  { id: "report-accord", description: "Bring the new measurements back to Noura.", event: "reported-counterweight-accord" },
];

export const FOURTH_CHAPTER_OBJECTIVES: readonly ChapterObjectiveDefinition[] = [
  { id: "meet-lowharbor-keeper", description: "Meet Lowharbor's bellkeeper and learn why the coast has gone quiet.", event: "met-lowharbor-keeper" },
  { id: "hear-bell-story", description: "Listen to the harbor bell and inspect the old charter beside it.", event: "read-lowharbor-charter" },
  { id: "clear-breakwater", description: "Drive the brinebound guardian from the north breakwater.", event: "defeated-breakwater-guardian" },
  { id: "recover-bell-clapper", description: "Recover the bronze clapper from the cleared breakwater.", event: "recovered-lowharbor-clapper" },
  { id: "ring-lowharbor-bell", description: "Return the bell's clapper and ring the harbor warning again.", event: "rang-lowharbor-bell" },
];

export const FIFTH_CHAPTER_OBJECTIVES: readonly ChapterObjectiveDefinition[] = [
  { id: "meet-glasshouse-keeper", description: "Find the glasskeeper in the salt orchard above Lowharbor.", event: "met-glasshouse-keeper" },
  { id: "find-singing-glass", description: "Follow the strange notes through the abandoned glasshouse.", event: "found-singing-glass" },
  { id: "clear-glasshouse", description: "Defeat the guardian among the cold furnaces.", event: "defeated-glasshouse-guardian" },
  { id: "restore-lens", description: "Fit the windglass lens into the harbor beacon.", event: "restored-windglass-lens" },
];

export const SIXTH_CHAPTER_OBJECTIVES: readonly ChapterObjectiveDefinition[] = [
  { id: "enter-archive", description: "Open the drowned archive beneath the old tide stair.", event: "entered-drowned-archive" },
  { id: "read-archive", description: "Read the keepers' account of the storm below Stormspire.", event: "read-drowned-archive" },
  { id: "reconcile-keepers", description: "Bring the archive's account to both keepers.", event: "reconciled-twin-keepers" },
  { id: "open-stormspire", description: "Use the restored beacon to open the way to Stormspire.", event: "opened-stormspire" },
];

export const SEVENTH_CHAPTER_OBJECTIVES: readonly ChapterObjectiveDefinition[] = [
  { id: "defeat-gale-keeper", description: "Face the Gale Keeper in the crown of Stormspire.", event: "defeated-gale-keeper" },
  { id: "ring-dawn-chime", description: "Choose a new warning note and ring the Dawn Chime with Lowharbor beside you.", event: "rang-dawn-chime" },
];

const MAIN_CHAPTERS = [
  FIRST_CHAPTER_OBJECTIVES,
  SECOND_CHAPTER_OBJECTIVES,
  THIRD_CHAPTER_OBJECTIVES,
  FOURTH_CHAPTER_OBJECTIVES,
  FIFTH_CHAPTER_OBJECTIVES,
  SIXTH_CHAPTER_OBJECTIVES,
  SEVENTH_CHAPTER_OBJECTIVES,
] as const;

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

const STORY_DISCOVERIES: readonly {
  readonly event: ChapterEvent;
  readonly title: string;
  readonly note: string;
}[] = [
  { event: "met-tavi", title: "Tavi's bridge count", note: "Tavi's careful bridge ledger is missing a crossing from the night the west road folded back." },
  { event: "met-noura", title: "Noura's forty-pace measure", note: "Noura walked a straight chain survey and returned to the bridge without turning." },
  { event: "met-bram", title: "Bram's forge stock", note: "Bram's durable blades rely on River Quartz from the Southern Ridge." },
  { event: "met-jessie", title: "Jessie's creekside garden", note: "Jessie tends the sunny cottage plot and hears the creek change before most of Mossvale does." },
  { event: "spoke-with-pella", title: "Pella's trail signs", note: "Pella trusts what the path leaves on its paint more than a ruler's claim that the signs moved." },
  { event: "read-trail-sign", title: "The fork sign", note: "The twin waymarks point together toward an older road." },
  { event: "found-creek-waymark", title: "The creek waymark", note: "The first notched boundary stone has a matching mark farther up the grove trail." },
  { event: "found-grove-waymark", title: "The grove waymark", note: "The matching notch leads toward Ivo's old road." },
  { event: "inspected-returning-road", title: "The road that came back", note: "Ivo's chalk stake records a forty-pace loss on chain three." },
  { event: "defeated-ruin-warden", title: "The Warden's Seal", note: "The Ruin Warden carried a seal that fits the Ancient Waystone." },
  { event: "inspected-ancient-waystone", title: "The three-road hinge", note: "The Warden's Seal revealed the paired boundary stones and the River Quartz counterweight." },
  { event: "reported-to-noura", title: "Noura updates the survey", note: "Noura accepted the Warden's Seal evidence and added the hinge to her chain book." },
  { event: "entered-whispering-hollow", title: "Beyond the eastern pass", note: "The Hollow's patrols were guarding a boundary, not hunting Mossvale travelers." },
  { event: "inspected-inn-folio", title: "Ivo's unclaimed folio", note: "Ivo measured a forty-pace loss and suspected the Southern Ridge counterweight had been chipped." },
  { event: "inspected-southern-seam", title: "The chipped boundary stone", note: "Bram's River Quartz came from a boundary seam; removing it unbalanced the folded road." },
  { event: "braced-southern-seam", title: "A creekstone brace", note: "A Creekstone wedge steadied the western seam, though the eastern anchor still needed attention." },
  { event: "read-cairn-inscription", title: "The Echoing Cairn pact", note: "Gromthar guarded the Cairn by an old promise: 'Borrow the mile, leave the stone whole.' Ivo's compass restored its balance." },
  { event: "defeated-hollow-chief", title: "Gromthar's last warning", note: "The Hollow's chief was defending the Cairn, not raiding Mossvale. His defeat opened the sealed route below it." },
  { event: "searched-ivo-camp", title: "Ivo's abandoned camp", note: "The surveyor left his measures in the Hollow and continued east beneath the ridge." },
  { event: "heard-counterweight-plan", title: "Noura's counterweight plan", note: "The anchors can be tuned to the same pitch; forcing the stone would damage the fold again." },
  { event: "measured-southern-anchor", title: "Ivo's second measure", note: "Worn survey nails show the eastern chain settling toward the Hollow." },
  { event: "defeated-counterweight-sentinel", title: "The Cairn sentinel", note: "The sentinel's seal rang in tune with the eastern anchor." },
  { event: "tuned-east-anchor", title: "The anchors answer", note: "One piece of River Quartz brought the Echoing Cairn back into pitch with the Southern Ridge." },
  { event: "reported-counterweight-accord", title: "The Counterweight Accord", note: "Noura recorded Ivo's final valley measure. Mossvale's folded mile is stable, and the first adventure has reached its close." },
  { event: "reported-to-tavi", title: "Tavi's confession", note: "Tavi restored Ivo's torn page to the bridge ledger and admitted he had hidden the off-ledger quarry crossings." },
  { event: "resolved-tavi-ledger", title: "The bridge ledger mended", note: "Tavi put Ivo's page back in the book and faced the crossings he once left uncounted." },
  { event: "resolved-bram-forge", title: "Bram closes the seam", note: "Bram agreed to brace the ridge and stop taking quartz from the damaged boundary." },
  { event: "inspected-hollow-warning", title: "Gromthar's warning post", note: "A snapped ironwood pick marked the Hollow's boundary and warned miners to leave the stone whole." },
  { event: "inspected-route-board", title: "The cottage route board", note: "A hand-drawn route clue matches the paired waymarks west of the creek." },
  { event: "asked-soren-whetstone", title: "Soren's borrowed whetstone", note: "Soren remembers lending Ivo his pocket whetstone on the South Ridge." },
  { event: "found-soren-whetstone", title: "The briar stalker's cache", note: "The whetstone bears Ivo's initials and a notch pointing east beyond the chain line." },
  { event: "defeated-echo-warden", title: "The west chain settles", note: "The Resonance Warden guarded the west counterweight. Its defeat settled the chain without changing Gromthar's pact." },
  { event: "defeated-necromancer", title: "The red sigils gutter out", note: "The Necromancer's defeat ended the ash binding in the Ossuary. The old survey notch beneath it points farther east." },
  { event: "inspected-west-counterweight", title: "A second chamber", note: "The west chain continues beneath the vault; Ivo's line does not end at the Cairn." },
  { event: "inspected-red-sigil", title: "The mark beneath the ash", note: "The red sigil covered an older survey notch. Its line points beyond the mapped course." },
  { event: "read-ossuary-register", title: "Names kept for one another", note: "The Ashen Ossuary was a communal memorial after a winter flood. Neighbors signed for the dead who had no family left to name them." },
  { event: "sable-started-bellbook", title: "Sable's folded ferry book", note: "Sable has an old ferry book from her mother's crossing, with one page left folded shut." },
  { event: "sable-read-bellbook", title: "A child carried north", note: "The folded ticket records Sable's childhood crossing to Mossvale and a promise that she could choose the return journey herself." },
  { event: "sable-returned-bellbook", title: "Sable keeps the crossing", note: "Sable filed her mother's page beside the inn's guest book and left a meal for the traveler who brought it home." },
  { event: "found-pella-private-tally", title: "Pella's reverse tally", note: "Pella quietly recorded every traveler she walked back to the fork so nobody had to feel foolish for getting lost." },
  { event: "returned-pella-private-tally", title: "Names in the dry box", note: "Pella preserved the names and changed how she thinks about the signs she paints." },
  { event: "returned-soren-whetstone", title: "Ivo's whetstone returned", note: "Soren read the east-pointing notch and gave the recovered whetstone a place in his pocket again." },
  { event: "met-lowharbor-keeper", title: "A silent harbor", note: "Bellkeeper Mara says the storm bell's clapper was torn away in the last gale. The harbor has been listening to the sea without warning it back." },
  { event: "heard-lowharbor-bell", title: "The bell's hollow note", note: "Without its clapper, the old bronze bell answers only with the wind through its cracked lip." },
  { event: "read-lowharbor-charter", title: "Lowharbor's charter", note: "The charter says the bell once warned sailors of weather. It was a promise between neighbors, not a machine that controlled the sea." },
  { event: "defeated-breakwater-guardian", title: "The brinebound", note: "A salt-swollen guardian had nested among the breakwater stones. Its defeat leaves a bronze clapper exposed in the tide pool." },
  { event: "recovered-lowharbor-clapper", title: "The bell's missing voice", note: "You recovered the bronze clapper from the tide pool and carried it back to Mara." },
  { event: "rang-lowharbor-bell", title: "The harbor answers", note: "Mara rang the warning bell again. Far out at sea, a second light answered from the abandoned glass orchard." },
  { event: "met-glasshouse-keeper", title: "Rill of the salt orchard", note: "Rill left the glasshouse when its panes began singing before storms. He insists the sound is a warning, not a curse." },
  { event: "found-singing-glass", title: "A note trapped in glass", note: "The orchard's oldest lens hums the same three-note phrase as the bell charter's margin drawing." },
  { event: "defeated-glasshouse-guardian", title: "The furnace sentinel", note: "A furnace guardian was keeping the lens buried beneath the cold kiln. Its purpose is still unclear." },
  { event: "restored-windglass-lens", title: "The beacon's clear eye", note: "Rill set the singing lens into Lowharbor's beacon. Its light now reaches the old tide stair." },
  { event: "entered-drowned-archive", title: "Below the tide stair", note: "The beacon revealed a dry pocket beneath the harbor, built to keep records above the highest flood mark." },
  { event: "read-drowned-archive", title: "The keepers' account", note: "The archive records that Stormspire's keeper once trapped a gale in a bronze resonator to protect the coast. Later keepers disagreed about when to release it." },
  { event: "reconciled-twin-keepers", title: "Two versions of one promise", note: "Mara and Rill agreed the storm was never meant to be held forever. They will meet you at Stormspire and help choose a safer signal." },
  { event: "opened-stormspire", title: "The stair into weather", note: "The lens opened Stormspire's sealed stair. Wind pours upward from the old resonator chamber." },
  { event: "defeated-gale-keeper", title: "The last keeper's vigil", note: "Stormspire's guardian was bound to the resonator by an old oath. Its defeat leaves the storm's release in the player's hands." },
  { event: "rang-dawn-chime", title: "A warning freely given", note: "Lowharbor chose a new dawn signal together. The old gale is released as a rain squall, and the coast begins its next season without a keeper's chain." },
  { event: "met-mallow-compass", title: "Mallow's missing compass", note: "Mallow, a comic and relentlessly optimistic courier, lost a brass compass while mapping the sea caves." },
  { event: "found-mallow-compass", title: "A compass in a crab pot", note: "The compass was caught in an abandoned crab pot near the tide stair. Its markings record a route toward the northern isles." },
  { event: "returned-mallow-compass", title: "Mallow's impossible route", note: "Mallow recovered the compass and swears the northern isles are real, though the map currently points at a large rock." },
  { event: "heard-lowharbor-invitation", title: "A coast beyond the fold", note: "Mara came from Lowharbor by the ordinary southern road. Her town's trouble began with a storm bell, not Mossvale's old boundary stones." },
  { event: "pella-heard-lowharbor-news", title: "A blank space on the coast map", note: "Pella drew Lowharbor's new bell road on the town board, leaving uncharted water open for someone else's discoveries." },
  { event: "found-lowharbor-message-bottle", title: "A note between tides", note: "A salt-stiff note in a green bottle is too worn to name its sender, but its careful knot suggests someone meant it to be found." },
  { event: "found-lowharbor-sea-glass", title: "Sea glass from the old shore", note: "The smooth green shard was shaped by years of tide. It catches light like a small piece of the coast's forgotten glasswork." },
  { event: "told-mara-archive", title: "Mara hears the other account", note: "Mara learned the old storm was meant to be released when the coast had safe beacons again." },
  { event: "told-rill-archive", title: "Rill hears the other account", note: "Rill learned Mara feared releasing the gale alone, not preserving the keeper's oath forever." },
];

function buildSideQuests(events: ReadonlySet<ChapterEvent>): StoryJournalQuestSnapshot[] {
  const quests: StoryJournalQuestSnapshot[] = [];
  if (events.has("asked-soren-whetstone")) {
    const complete = events.has("returned-soren-whetstone");
    quests.push({
      id: "ivo-whetstone",
      title: "Ivo's Pocket Whetstone",
      status: complete ? "complete" : "active",
      objective: complete
        ? "Returned the whetstone to Soren; its notch points east beyond Ivo's chain line."
        : events.has("found-soren-whetstone")
          ? "Bring the recovered whetstone to Soren."
          : "Search the South Ridge after clearing the briar stalker.",
    });
  }
  if (events.has("sable-started-bellbook")) {
    const complete = events.has("sable-returned-bellbook");
    quests.push({
      id: "sable-bellbook",
      title: "The Folded Ferry Book",
      status: complete ? "complete" : "active",
      objective: complete
        ? "Returned the page. Sable has filed her mother's crossing beside the inn's guest book."
        : events.has("sable-read-bellbook")
          ? "Talk to Sable about the ticket that carries her name."
          : "Read the water-stained ferry book in the middle guest room.",
    });
  }
  if (events.has("spoke-with-pella") && events.has("read-cairn-inscription")) {
    const complete = events.has("returned-pella-private-tally");
    quests.push({
      id: "pella-tally",
      title: "The Reverse of the Sign",
      status: complete ? "complete" : "active",
      objective: complete
        ? "Returned Pella's list; she is keeping the names safe in her dry box."
        : events.has("found-pella-private-tally")
          ? "Ask Pella about the names on her private tally."
          : "Turn over Pella's fork sign and read the pencil marks.",
    });
  }
  if (events.has("defeated-necromancer")) {
    const complete = events.has("read-ossuary-register");
    quests.push({
      id: "ashen-names",
      title: "The Names Beneath the Ash",
      status: complete ? "complete" : "active",
      objective: complete
        ? "Recorded the Ossuary's history as a flood memorial for the unclaimed dead."
        : events.has("inspected-red-sigil")
          ? "Read the Ash Register beneath the extinguished sigil."
          : "Inspect the survey notch beneath the extinguished red sigil.",
    });
  }
  if (events.has("defeated-echo-warden")) {
    const complete = events.has("inspected-west-counterweight");
    quests.push({
      id: "west-counterweight",
      title: "The West Chain",
      status: complete ? "complete" : "active",
      objective: complete
        ? "Recorded the chain's continuation beneath the vault."
        : "Inspect the silent counterweight and read its brass survey mark.",
    });
  }
  if (events.has("met-mallow-compass")) {
    const complete = events.has("returned-mallow-compass");
    quests.push({
      id: "mallow-sea-compass",
      title: "The Very Accurate Compass",
      status: complete ? "complete" : "active",
      objective: complete
        ? "Returned Mallow's compass. The northern-isles route is drawn in the margin."
        : events.has("found-mallow-compass")
          ? "Return the brass compass to Mallow at the Lowharbor docks."
          : "Search the abandoned crab pots near the lower tide stair.",
    });
  }
  if (events.has("found-lowharbor-message-bottle") || events.has("found-lowharbor-sea-glass")) {
    const complete = events.has("found-lowharbor-message-bottle") && events.has("found-lowharbor-sea-glass");
    quests.push({
      id: "lowharbor-beachcomber",
      title: "Between the Tides",
      status: complete ? "complete" : "active",
      objective: complete
        ? "Kept the note and sea glass found along Lowharbor's shore."
        : events.has("found-lowharbor-message-bottle")
          ? "Search the tide line for another trace of the old coast."
          : "Follow the shore and look for a message carried in by the tide.",
    });
  }
  return quests;
}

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
  private chapterThreeCompleted = 0;
  private chapterFourCompleted = 0;
  private chapterFiveCompleted = 0;
  private chapterSixCompleted = 0;
  private chapterSevenCompleted = 0;

  get currentObjective(): ChapterObjectiveDefinition | null {
    const chapters = [
      this.chapterOneCompleted,
      this.chapterTwoCompleted,
      this.chapterThreeCompleted,
      this.chapterFourCompleted,
      this.chapterFiveCompleted,
      this.chapterSixCompleted,
      this.chapterSevenCompleted,
    ];
    const activeIndex = chapters.findIndex((progress, index) => progress < MAIN_CHAPTERS[index]!.length);
    if (activeIndex < 0) return null;
    return MAIN_CHAPTERS[activeIndex]![chapters[activeIndex]!] ?? null;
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
    const prevCh3 = this.chapterThreeCompleted;
    const prevCh4 = this.chapterFourCompleted;
    const prevCh5 = this.chapterFiveCompleted;
    const prevCh6 = this.chapterSixCompleted;
    const prevCh7 = this.chapterSevenCompleted;
    this.recomputeProgress();

    const relevantToActiveList =
      this.chapterOneCompleted !== prevCh1 ||
      this.chapterTwoCompleted !== prevCh2 ||
      this.chapterThreeCompleted !== prevCh3 ||
      this.chapterFourCompleted !== prevCh4 ||
      this.chapterFiveCompleted !== prevCh5 ||
      this.chapterSixCompleted !== prevCh6 ||
      this.chapterSevenCompleted !== prevCh7 ||
      SECOND_CHAPTER_OBJECTIVES.some((objective) => objective.event === event) ||
      THIRD_CHAPTER_OBJECTIVES.some((objective) => objective.event === event) ||
      FOURTH_CHAPTER_OBJECTIVES.some((objective) => objective.event === event) ||
      FIFTH_CHAPTER_OBJECTIVES.some((objective) => objective.event === event) ||
      SIXTH_CHAPTER_OBJECTIVES.some((objective) => objective.event === event) ||
      SEVENTH_CHAPTER_OBJECTIVES.some((objective) => objective.event === event) ||
      OPTIONAL_OBJECTIVES.some((objective) => objective.event === event) ||
      STORY_DISCOVERIES.some((discovery) => discovery.event === event);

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
    this.chapterThreeCompleted =
      this.chapterOneCompleted >= FIRST_CHAPTER_OBJECTIVES.length &&
      this.chapterTwoCompleted >= SECOND_CHAPTER_OBJECTIVES.length
        ? countSequentialProgress(THIRD_CHAPTER_OBJECTIVES, this.discoveredEvents)
        : 0;
    this.chapterFourCompleted = this.chapterThreeCompleted >= THIRD_CHAPTER_OBJECTIVES.length
      ? countSequentialProgress(FOURTH_CHAPTER_OBJECTIVES, this.discoveredEvents) : 0;
    this.chapterFiveCompleted = this.chapterFourCompleted >= FOURTH_CHAPTER_OBJECTIVES.length
      ? countSequentialProgress(FIFTH_CHAPTER_OBJECTIVES, this.discoveredEvents) : 0;
    this.chapterSixCompleted = this.chapterFiveCompleted >= FIFTH_CHAPTER_OBJECTIVES.length
      ? countSequentialProgress(SIXTH_CHAPTER_OBJECTIVES, this.discoveredEvents) : 0;
    this.chapterSevenCompleted = this.chapterSixCompleted >= SIXTH_CHAPTER_OBJECTIVES.length
      ? countSequentialProgress(SEVENTH_CHAPTER_OBJECTIVES, this.discoveredEvents) : 0;
  }

  getSnapshot(): StoryChapterSnapshot {
    const chapterProgress = [
      this.chapterOneCompleted,
      this.chapterTwoCompleted,
      this.chapterThreeCompleted,
      this.chapterFourCompleted,
      this.chapterFiveCompleted,
      this.chapterSixCompleted,
      this.chapterSevenCompleted,
    ];
    const activeIndex = chapterProgress.findIndex((progress, index) => progress < MAIN_CHAPTERS[index]!.length);
    const chapterNumber = activeIndex < 0 ? MAIN_CHAPTERS.length : activeIndex + 1;
    const activeObjectives = MAIN_CHAPTERS[Math.min(chapterNumber - 1, MAIN_CHAPTERS.length - 1)]!;
    const completedInActive = activeIndex < 0 ? activeObjectives.length : chapterProgress[activeIndex]!;
    const ch1Complete = this.chapterOneCompleted >= FIRST_CHAPTER_OBJECTIVES.length;
    const currentObjective = activeObjectives[completedInActive] ?? null;
    const allComplete = activeIndex < 0;
    const chapterTitle = [
      "", FIRST_CHAPTER_TITLE, SECOND_CHAPTER_TITLE, THIRD_CHAPTER_TITLE,
      FOURTH_CHAPTER_TITLE, FIFTH_CHAPTER_TITLE, SIXTH_CHAPTER_TITLE, SEVENTH_CHAPTER_TITLE,
    ][chapterNumber] ?? SEVENTH_CHAPTER_TITLE;

    return {
      chapterNumber,
      totalChapters: MAIN_CHAPTERS.length,
      title: chapterTitle,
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
      completedLog: MAIN_CHAPTERS.flatMap((chapter, index) => {
        const title = [
          FIRST_CHAPTER_TITLE, SECOND_CHAPTER_TITLE, THIRD_CHAPTER_TITLE,
          FOURTH_CHAPTER_TITLE, FIFTH_CHAPTER_TITLE, SIXTH_CHAPTER_TITLE, SEVENTH_CHAPTER_TITLE,
        ][index] ?? "Earlier chapter";
        return chapter
          .slice(0, chapterProgress[index] ?? 0)
          .map((item) => `${title} · ${item.description}`);
      }),
      optionalObjectives: OPTIONAL_OBJECTIVES.filter((objective) => {
        if (objective.event === "inspected-hollow-warning") {
          return this.discoveredEvents.has("entered-whispering-hollow") ||
            this.discoveredEvents.has("inspected-hollow-warning");
        }
        if (objective.event === "braced-southern-seam") {
          return this.discoveredEvents.has("inspected-southern-seam") ||
            this.discoveredEvents.has("braced-southern-seam");
        }
        return true;
      }).map((objective) => ({
        id: objective.id,
        description: objective.description,
        complete: this.discoveredEvents.has(objective.event),
      })),
      sideQuests: buildSideQuests(this.discoveredEvents),
      discoveries: this.getEvents()
        .flatMap((event) => {
          const entry = STORY_DISCOVERIES.find((discovery) => discovery.event === event);
          return entry === undefined ? [] : [{ id: event, title: entry.title, note: entry.note }];
        }),
      nextChapterTeaser: allComplete
        ? "The northern-isles route is marked in Mallow's compass. Lowharbor is ready when the next tide turns."
        : null,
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
