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
  if (story.hasEvent("resolved-bram-forge")) {
    const speaker = "Noura · Cartographer";
    if (story.hasEvent("reported-counterweight-accord")) {
      return {
        speaker,
        lines: [
          "The full measure is in the book now. The valley's mile is holding, and the chain has stopped pulling against itself.",
          "That is the last mark Ivo left in the valley. I won't make it answer for roads beyond its measure. Lowharbor has its own chart, and its own story to tell.",
        ],
      };
    }
    return {
      speaker,
      lines: story.hasEvent("tuned-east-anchor")
        ? [
            "The new measure holds. That clean note is the same interval Ivo marked in the margins, just written from the other side of the ridge.",
            "You and Bram have given the valley a little room to breathe. I'll keep the chain book open; Ivo's last line still runs past the map.",
          ]
        : [
            "Bram and Tavi put the ledger right. Now the south chain is trembling again, but the pull comes from the Cairn this time.",
            "Ivo wrote a second measure on the ridge. Follow it, then take a River Quartz piece to the Cairn. Let's hear whether both anchors agree.",
          ],
    };
  }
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

  if (story.hasEvent("rang-dawn-chime")) {
    return {
      speaker,
      lines: [
        "Mara sent me the new bell schedule. I drew a coast road on the town board, with space left blank where the sea hasn't been charted yet.",
        "A sign should tell the truth about what it knows—and leave room for the traveler to find out the rest.",
      ],
    };
  }

  if (story.hasEvent("found-pella-private-tally") && !story.hasEvent("returned-pella-private-tally")) {
    return {
      speaker,
      lines: [
        "You found the back tally. Those aren't wrong turns. They're people who stopped long enough to tell me they thought they were the only ones lost.",
        "I wrote their names down so I could paint the sign kinder next spring. Bring me that little list, would you? I don't want it weathering away out there.",
      ],
    };
  }
  if (story.hasEvent("returned-pella-private-tally")) {
    return {
      speaker,
      lines: [
        "I've put the tally in my dry box. Look at that—every name still legible. I used to count my arrows. Turns out the people matter more.",
        "The sign at the fork will keep both directions now. No more pretending a confusing road is somebody else's fault.",
      ],
    };
  }

  if (story.hasEvent("read-cairn-inscription")) {
    return {
      speaker,
      lines: [
        "So Noura's dividers finally agree with my paintbrush. And Ivo wasn't wrong either—he was the only surveyor in ten years who didn't blame my lettering.",
        "Turn that fork sign around sometime. I keep a private tally on the back. Don't smudge it; the rain can do that without help.",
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

export function getSableDialogue(story: StoryChapter): NpcDialogueEntry {
  const speaker = "Sable · Innkeeper";
  if (story.hasEvent("rang-dawn-chime")) {
    return {
      speaker,
      lines: [
        "Lowharbor's new bell carries all the way over the creek on clear mornings. I asked Mara to write the signal in my mother's ferry book.",
        "A warning is easier to bear when it means someone is listening. I'll keep a place for Lowharbor travelers at the Lantern.",
      ],
    };
  }
  if (story.hasEvent("sable-read-bellbook") && !story.hasEvent("sable-returned-bellbook")) {
    return {
      speaker,
      lines: [
        "A ticket from before the ward bridge, with my name on it? I was a baby when Mother brought me here. She always said the north ferry was gone before I could remember it.",
        "I kept that book because she told me to leave one seat for the person who hadn't made it home yet. I thought it was just how innkeepers talk. Now I know where she learned it.",
        "I won't pretend I know what waits beyond the old north bank. But if that crossing was real, it deserves a proper record. Bring me the book's discovery and I'll write it down.",
      ],
    };
  }
  if (story.hasEvent("sable-returned-bellbook")) {
    return {
      speaker,
      lines: story.hasEvent("read-ossuary-register")
        ? [
            "The Ossuary register remembers the winter flood. Mother crossed after it, carrying me and a book of names she could not leave behind.",
            "I used to think the blank line was for a passenger. It was for the people she promised to remember. I think I'll ask Orin to copy the names into his guest book.",
            "Take this roast. No fare for bringing a page home.",
          ]
        : [
            "I filed the page beside Mother's old crossings. It feels less like a ghost story now and more like a direction I never knew I had.",
            "If the Hollow gives you anything worth writing down, bring it here. I have a blank line waiting.",
          ],
    };
  }
  if (story.hasEvent("sable-started-bellbook")) {
    return {
      speaker,
      lines: [
        "Middle guest room, bottom drawer. Mind the hinge; it complains louder than I do, and that's saying something.",
        "The book's tied with blue thread. I haven't opened it since Mother left the inn. I can wait until you have a quiet minute.",
      ],
    };
  }
  return {
    speaker,
    lines: [
      "I'm Sable. I keep the rooms, the stew, and the things people swear they didn't leave behind. The last one is mostly spoons.",
      "There's an old ferry book in the middle guest room. My mother brought it when she came over the river. I never learned why she kept one page folded shut.",
      "If you're curious, have a look. Just don't tell the book I sent you; it has a terrible attitude about being opened.",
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
  const hasOssuaryRegister = story.hasEvent("read-ossuary-register");

  switch (npcId) {
    case "bram":
      if (hasOssuaryRegister) {
        return [
          "A memorial for people with no family left to name them. I thought every old vault was built to hold a weapon or a warning.",
          "I'll bring a small lamp to the ossuary next trip. No hammering, no mining. Some places only need somebody to remember they were gentle once.",
        ];
      }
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
      if (hasOssuaryRegister) {
        return [
          "A list of names nobody else kept. That's a better reason to guard a room than any king's treasure.",
          "I'll copy the names into my guest book. Not the whole tale—just enough that someone can find them again.",
        ];
      }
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
      if (story.hasEvent("found-soren-whetstone") && !story.hasEvent("returned-soren-whetstone")) {
        return [
          "You found Ivo's whetstone? Bring it here a moment. There's always one last mark in his margins.",
          "That little scratch points east, past the chain I marked. Keep the whetstone; Ivo would rather it travel than gather dust.",
        ];
      }
      if (story.hasEvent("returned-soren-whetstone")) {
        return [
          "Ivo's whetstone is back in my pocket. The notch on its heel points east, just like he used to say the road did.",
          "Take this River Quartz. I found it caught in the same briars; might be useful to Bram.",
        ];
      }
      if (story.hasEvent("asked-soren-whetstone")) {
        return [
          "Ivo's whetstone should be near the South Ridge stalker's lair. That creature has been circling something by the old chain marks.",
        ];
      }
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
