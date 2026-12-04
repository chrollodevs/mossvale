# Lowharbor quest object audit

Lowharbor quest interactions must be attached to a visible NPC, landmark, item,
or mechanism. Do not add a progression interaction at a bare coordinate. The
world sprites below are shown only for the existing story-event stage that
needs them, so completed saves keep their progression and do not see stale
quest props.

| Story step | Visible representation | Interaction point / behavior |
| --- | --- | --- |
| Meet Mara | Mara NPC at `(315, 545)` | Talk to the bellkeeper |
| Hear the warning bell | Bell and timber frame at `(428, 367–388)` | Listen within 62 world pixels |
| Read the charter | Parchment beside the bell at `(460, 391)` | Read after hearing the bell |
| Clear the breakwater | Breakwater Guardian at `(670, 200)` | Combat encounter north of the settlement |
| Recover the clapper | Bronze clapper sprite at `(670, 160)` after the guardian falls | Collect from the visible tide-pool find |
| Ring the bell | Bell at `(428, 367)`; clapper appears attached after recovery | Ring after returning the clapper |
| Find singing glass | Floating lens at `(1100, 320)` | Inspect after the bell rings |
| Restore the beacon | Visible socket/lens on the lighthouse; approach its base at `(790, 356)` | Fit the found lens after defeating the furnace guardian |
| Open the drowned archive | Tide-stair hatch at `(1002, 740)`, outside the cottage footprint | Open after the beacon is restored |
| Read the storm record | Open record at `(974, 806)`, outside the cottage collision | Read after opening the archive |
| Reconcile the keepers | Mara and Rill NPCs | Speak to both after reading the archive |
| Open Stormspire | Visible gate at `(1090, 900)` | Open after the keepers reconcile |
| Defeat the Gale Keeper | Boss arena near `(1010, 1060)` | Combat encounter after opening Stormspire |
| Ring the Dawn Chime | Chime at `(1146, 900)` | Ring after the boss is defeated |
| Find Mallow's compass | Crab pot at `(1225, 645)`; brass compass at `(1225, 632)` | Search after Mallow identifies the lost compass |
| Return the compass | Mallow NPC at `(365, 438)` | Deliver after finding it |

The bell, charter, clapper, lens, socket, hatch, record, gate, chime, crab pot,
and compass use small authored pixel sprites in `LowharborScene`; they are not
invisible interaction markers. Existing story event IDs remain unchanged, so
saved quest progress is preserved. Beach bottles and sea glass use their
visible collectible sprites and matching inventory icon crops. The active
quest implementation contains no bacon objective; the meat ingredients that
do exist have artwork registered in `ItemIconRegistry`.

The dock uses the supplied beach-prop sprite. Its blue wet-end caps now face
the sea and the dry landing faces inland. Building, lighthouse, and bus shadows
share the visible artwork's ground line so the objects read as grounded.
