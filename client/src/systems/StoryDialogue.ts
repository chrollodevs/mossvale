import type { StoryChapter } from "./StoryChapter";

export interface NpcDialogueEntry {
  readonly speaker: string;
  readonly lines: readonly string[];
}

export function getTaviDialogue(story: StoryChapter): NpcDialogueEntry {
  const speaker = "Tavi · Bridge Keeper";

  if (story.hasEvent("read-cairn-inscription")) {
    return {
      speaker,
      lines: [
        "Ivo's brass compass... tucked under an Orcish pact stone. So he made it through the Hollow trying to warn us.",
        "I didn't tear that ledger page over a ghost story. When the old iron bog dried up, I let Bram haul quartz carts off-ledger at dusk so he could keep his forge open without paying Alden's east toll.",
        "Ivo spotted the uneven plank wear and crossed late to measure the ridge counterweight. Tonight I'm taping his page back into the book—and facing whatever comes of it.",
      ],
    };
  }

  if (story.hasEvent("inspected-inn-folio")) {
    return {
      speaker,
      lines: [
        "You found Ivo's folio outside Briarwood. Then you saw my handwriting on the torn sheet.",
        "I let a friend cross off-ledger at dusk to haul ridge stone, and when Ivo caught the forty-pace slip on his chain, he went east alone to prove it.",
        "If you're bound for the Southern Ridge or the Sunken Ruins, don't repeat my mistake—measure what's missing before you blame the dark.",
      ],
    };
  }

  if (story.hasEvent("inspected-ancient-waystone")) {
    return {
      speaker,
      lines: [
        "The Warden's Seal locked into the sunken stone? Then the whole valley really is balanced on an old surveyor's hinge.",
        "Three things fail together when the counterweight drops: the west trail folds back, the Ruin Warden wakes, and tremors roll east into Whispering Hollow.",
      ],
    };
  }

  if (story.hasEvent("found-creek-waymark") && story.hasEvent("found-grove-waymark")) {
    return {
      speaker,
      lines: [
        "Both notched stones point toward the Old Grove... and yet my bridge log insists nobody left town that morning.",
        "Check the Old Grove anchor stone—I heard Ivo drove a brass survey stake there before he vanished.",
      ],
    };
  }

  return {
    speaker,
    lines: [
      "Morning. I'm Tavi. I keep this bridge open and count every boot that crosses it—well, almost every boot.",
      "Lately the west trail has been folding travelers back onto my planks forty paces short, and Hollow Sentinels are stirring by the Sunken Ruins.",
      "Start behind your cottage at the creek stone, or check the unclaimed folio on Briarwood Inn's bench if you want to know whose count went wrong first.",
    ],
  };
}

export function getNouraDialogue(story: StoryChapter): NpcDialogueEntry {
  const speaker = "Noura · Cartographer";

  if (story.hasEvent("read-cairn-inscription")) {
    return {
      speaker,
      lines: [
        "A bilingual pact stone on the east anchor: 'Borrow the mile, leave the stone whole.' Now every anomaly in my survey book fits one rule.",
        "Paired boundary stones hold the shortcut open, and the Southern Ridge quartz balances the Echoing Cairn. With Ivo's compass back in its socket, the fold is steadying.",
      ],
    };
  }

  if (story.hasEvent("inspected-southern-seam")) {
    return {
      speaker,
      lines: [
        "Pickaxe scars on a boundary glyph! That explains why my plumb-line pulled south instead of north.",
        "Each shard chipped off the Southern Ridge lightens the western counterweight—so the borrowed mile shrinks and dumps travelers back onto Tavi's bridge.",
      ],
    };
  }

  if (story.hasEvent("inspected-ancient-waystone")) {
    return {
      speaker,
      lines: [
        "Three old roads hinged on one sunken stone... I owe Pella an apology. Her sign never moved; the ground behind it lost forty paces.",
        "Push east into Whispering Hollow when you're armed for it. Whatever holds the other half of the counterweight is waiting past that pass.",
      ],
    };
  }

  return {
    speaker,
    lines: [
      "I'm Noura. Yesterday I chained the west footpath end to end and walked straight back onto Tavi's bridge without turning once.",
      "Ivo Merrick noticed the same forty-pace slip before he disappeared. Check the notched stones behind your cottage and in the northwest grove to trace where the fold begins.",
    ],
  };
}

export function getPellaDialogue(story: StoryChapter): NpcDialogueEntry {
  const speaker = "Pella · Sign Painter";

  if (story.hasEvent("read-cairn-inscription")) {
    return {
      speaker,
      lines: [
        "So Noura's dividers finally agree with my paintbrush. And Ivo wasn't wrong either—he was the only surveyor in ten years who didn't blame my lettering.",
        "Still: 'leave the stone whole.' Simple rule. Took half a town to forget it.",
      ],
    };
  }

  if (story.hasEvent("spoke-with-pella")) {
    return {
      speaker,
      lines: [
        "Ivo used to lean on my fencepost with his tea, swearing my signposts were straighter than Noura's brass dividers.",
        "Keep an eye on the Old Grove if you're tracing his paces—he borrowed my red chalk the evening before he vanished.",
      ],
    };
  }

  return {
    speaker,
    lines: [
      "That arrow has weathered ten winters without twisting an inch. If you walked in circles, blame the ground, not my lettering.",
      "If an arrow points both ways, it isn't helpful. It's diplomatic. Read the weathered board by the fork to see where the notched stones lead.",
    ],
  };
}

export function getAmbientNpcDialogue(
  npcId: string,
  story: StoryChapter,
): readonly string[] {
  const hasFolio = story.hasEvent("inspected-inn-folio");
  const hasSeam = story.hasEvent("inspected-southern-seam");
  const hasCairn = story.hasEvent("read-cairn-inscription");

  switch (npcId) {
    case "bram":
      if (hasCairn) {
        return [
          "Tavi told me everything—and Orin showed me Ivo's compass. I only mined that blue seam because the old iron bog dried up and creekstone blades kept snapping in the ruins.",
          "I didn't know I was starving the valley's counterweight, or sending Orcs to guard their own dead. From tonight on, I'm sealing the ridge seam with ironwood struts.",
        ];
      }
      if (hasSeam) {
        return [
          "Hold on—pickaxe scars on an old boundary glyph? That's the vein I've been tempering my spears with!",
          "Creekstone alone snaps like dry slate ever since the iron bog gave out. If Ivo was headed south to condemn my quarry... gods, I hope I didn't drive him into the Hollow.",
        ];
      }
      return [
        "Keep your edge sharp—the anvil's hot if you need a spear or blade.",
        "Since the iron bog dried up, only River Quartz from the southern ridge keeps creekstone from shattering—though the ore's been humming against my tongs all week.",
      ];

    case "orin":
      if (hasCairn) {
        return [
          "Ivo left his compass at the Cairn so someone else could balance it. Stubborn to the bone—always tipped double for mint tea and swore Briarwood's crooked floorboards were 'charming.'",
          "I'm keeping Room 2 swept a little longer, traveler. Just in case the unfolded road brings him home.",
        ];
      }
      if (hasFolio) {
        return [
          "You opened Ivo's folio outside Briarwood? I left it on the bench on purpose—couldn't bear boxing up a guest's life like he'd skipped out on his tab.",
          "He drank two cups of mint tea here, argued softly with Tavi about dusk cart ruts, and took his survey stakes south before the mist rolled in.",
        ];
      }
      return [
        "The Crooked Lantern's hearth never goes cold. Pull up a bench whenever the rain rolls in.",
        "Room 2 at Briarwood Inn still belongs to Ivo Merrick. His salt-creased folio's sitting right outside on the inn bench if you want to see where he walked.",
      ];

    case "alden":
      if (hasSeam) {
        return [
          "Wait—my eastbound spice cart looped back from the west grove because someone chipped the southern boundary stone?! No wonder Ivo wanted to inspect my bridge ruts before the next caravan.",
        ];
      }
      return [
        "Fresh herbs from the green, creekstone from the bend—half of Mossvale passes my stalls by noon.",
        "Ivo promised he'd check the east cart ruts before market day. Never knew a surveyor who actually kept his tea appointments till him.",
      ];

    case "jessie":
      if (hasCairn) {
        return [
          "Hear that? The creek sounds steady again—no more hollow echo under the bridge boards.",
          "My cottage sits on the sunny south-east plot; drop by whenever you want to rest your boots.",
        ];
      }
      return [
        "My cottage sits on the sunny south-east plot—stop by whenever you're passing through town.",
        "Ivo used to wave from the road every morning with chalk on his cuffs. Mossvale feels quieter without his boots on the cobbles.",
      ];

    case "maren":
      if (hasCairn) {
        return [
          "So Gromthar wasn't raiding Mossvale—he was guarding the Echoing Cairn against ridge pickaxes. Makes sense why his sentries never crossed Tavi's bridge.",
        ];
      }
      return [
        "Warm yourself by the camp bonfire before heading east toward the ruins.",
        "Strange thing about the Hollow's patrols: they guard the pass like sentries, not raiders, and one of them carries a smashed Mossvale pickaxe as a warning.",
      ];

    case "soren":
      if (hasSeam) {
        return [
          "Chipped stone on the southern ridge, eh? Ivo lent me his pocket whetstone up there last week and told me not to touch the blue seams—said they 'hold the hill together.'",
        ];
      }
      return [
        "Old stone markers keep turning up along the west ridge. Ivo lent me his pocket whetstone there—still waiting to hand it back.",
      ];

    case "kael":
      if (hasCairn) {
        return [
          "Ran the east-to-west loop twice this morning and didn't meet my own footprints once. Whatever you did at the Cairn, my boots thank you.",
        ];
      }
      return [
        "Ever notice how the bridge boards creak even when no one's on the far end? I stopped running dusk routes after Ivo didn't come back from his.",
      ];

    default:
      return ["Mossvale keeps its quiet, even when the roads don't."];
  }
}
