import { getItemDefinition, type ItemId } from "./ItemDefinitions";
import { Inventory } from "./Inventory";
import type { WeaponId } from "./WeaponDefinitions";
import type { ChapterEvent } from "./StoryChapter";
import type { CapeId } from "./CosmeticDefinitions";
import type { PlayerAppearanceId } from "./CharacterProfile";

export interface WalletSnapshot {
  readonly balance: number;
}

export class CurrencyWallet {
  private readonly claimed = new Set<string>();
  private readonly listeners = new Set<(snapshot: WalletSnapshot) => void>();
  private balance: number;

  constructor(balance = 0, claimedRewardIds: readonly string[] = []) {
    this.balance = Number.isSafeInteger(balance) && balance >= 0 ? balance : 0;
    claimedRewardIds.forEach((id) => this.claimed.add(id));
  }

  getSnapshot(): WalletSnapshot {
    return { balance: this.balance };
  }

  get claimedRewardIds(): readonly string[] {
    return [...this.claimed];
  }

  subscribe(listener: (snapshot: WalletSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => this.listeners.delete(listener);
  }

  claimReward(id: string, amount: number): boolean {
    this.validateAmount(amount);
    if (this.claimed.has(id)) return false;
    this.claimed.add(id);
    this.balance += amount;
    this.notify();
    return true;
  }

  spend(amount: number): boolean {
    this.validateAmount(amount);
    if (this.balance < amount) return false;
    this.balance -= amount;
    this.notify();
    return true;
  }

  private validateAmount(amount: number): void {
    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new RangeError("Currency amounts must be non-negative safe integers.");
    }
  }

  private notify(): void {
    const snapshot = this.getSnapshot();
    this.listeners.forEach((listener) => listener(snapshot));
  }
}

export interface ShopOffer {
  readonly id: string;
  readonly itemId: ItemId;
  readonly price: number;
  readonly materials: readonly { readonly itemId: ItemId; readonly quantity: number }[];
  readonly requiresEvent?: ChapterEvent;
  readonly pitch: string;
}

export const BRAM_SHOP_OFFERS: readonly ShopOffer[] = [
  {
    id: "bram-scrap-sword",
    itemId: "scrap_sword",
    price: 64,
    materials: [{ itemId: "creekstone", quantity: 2 }],
    pitch: "Reclaimed steel, balanced for a quicker cut and a short recovery.",
  },
  {
    id: "bram-neon-katana",
    itemId: "neon_katana",
    price: 112,
    materials: [
      { itemId: "sea_glass", quantity: 2 },
      { itemId: "creekstone", quantity: 2 },
    ],
    requiresEvent: "rang-lowharbor-bell",
    pitch: "Bram's fast harbor blade, offered once the warning bell answers again.",
  },
  {
    id: "bram-mecha-greatsword",
    itemId: "mecha_greatsword",
    price: 238,
    materials: [
      { itemId: "creekstone", quantity: 5 },
      { itemId: "bone_shard", quantity: 2 },
    ],
    requiresEvent: "defeated-counterweight-sentinel",
    pitch: "A counterweight-forged greatblade, available after the Cairn sentinel falls.",
  },
  {
    id: "bram-chainsaw-sword",
    itemId: "chainsaw_sword",
    price: 174,
    materials: [
      { itemId: "creekstone", quantity: 4 },
      { itemId: "bone_shard", quantity: 3 },
    ],
    requiresEvent: "defeated-hollow-chief",
    pitch: "A toothed close-range blade Bram will make once the Hollow chief is defeated.",
  },
  {
    id: "bram-creekstone-spear",
    itemId: "creekstone_spear",
    price: 32,
    materials: [{ itemId: "creekstone", quantity: 2 }],
    pitch: "Long reach and a quick thrust. A good first Hollow weapon.",
  },
  {
    id: "bram-bonebound-blade",
    itemId: "bonebound_blade",
    price: 78,
    materials: [
      { itemId: "bone_shard", quantity: 2 },
      { itemId: "creekstone", quantity: 2 },
    ],
    requiresEvent: "entered-whispering-hollow",
    pitch: "A broad cut with a hard stagger. Bring back Hollow bone and stone.",
  },
  {
    id: "bram-quartz-edge",
    itemId: "quartz_edge",
    price: 145,
    materials: [
      { itemId: "creek_crystal", quantity: 2 },
      { itemId: "bone_shard", quantity: 2 },
    ],
    requiresEvent: "defeated-hollow-chief",
    pitch: "A crystal edge with excellent reach. Bram only offers it after the Cairn is safe.",
  },
  {
    id: "bram-solar-blade",
    itemId: "solar_blade",
    price: 206,
    materials: [
      { itemId: "sea_glass", quantity: 3 },
      { itemId: "creek_crystal", quantity: 1 },
    ],
    requiresEvent: "restored-windglass-lens",
    pitch: "A measured amber edge offered after Lowharbor's beacon lens is restored.",
  },
  {
    id: "bram-void-blade",
    itemId: "void_blade",
    price: 264,
    materials: [
      { itemId: "bone_shard", quantity: 4 },
      { itemId: "glowmoss", quantity: 2 },
    ],
    requiresEvent: "defeated-necromancer",
    pitch: "A deliberate crossing blade Bram offers after the Ashen Ossuary is quiet.",
  },
  {
    id: "bram-vibro-blade",
    itemId: "vibro_blade",
    price: 188,
    materials: [
      { itemId: "sea_glass", quantity: 2 },
      { itemId: "creek_crystal", quantity: 1 },
    ],
    requiresEvent: "defeated-glasshouse-guardian",
    pitch: "A precise, long-reach thrust design unlocked by the cold-kiln guardian.",
  },
  {
    id: "bram-plasma-cleaver",
    itemId: "plasma_cleaver",
    price: 232,
    materials: [
      { itemId: "creekstone", quantity: 3 },
      { itemId: "creek_crystal", quantity: 1 },
      { itemId: "bone_shard", quantity: 2 },
    ],
    requiresEvent: "defeated-breakwater-guardian",
    pitch: "A broad cleaver pattern Bram offers after the north breakwater is safe.",
  },
];

export type PurchaseResult =
  | { readonly ok: true; readonly offer: ShopOffer }
  | {
      readonly ok: false;
      readonly reason: "unknown_offer" | "locked" | "owned" | "funds" | "materials" | "inventory_full";
    };

export function purchaseOffer(
  offerId: string,
  wallet: CurrencyWallet,
  inventory: Inventory,
  hasEvent: (event: ChapterEvent) => boolean,
  equippedWeaponId?: WeaponId,
): PurchaseResult {
  const offer = BRAM_SHOP_OFFERS.find((entry) => entry.id === offerId);
  if (offer === undefined) return { ok: false, reason: "unknown_offer" };
  if (offer.requiresEvent !== undefined && !hasEvent(offer.requiresEvent)) {
    return { ok: false, reason: "locked" };
  }
  if (
    inventory.getSnapshot().stacks.some((stack) => stack.itemId === offer.itemId) ||
    getItemDefinition(offer.itemId).weaponId === equippedWeaponId
  ) {
    return { ok: false, reason: "owned" };
  }
  if (wallet.getSnapshot().balance < offer.price) return { ok: false, reason: "funds" };
  for (const material of offer.materials) {
    const count = inventory.getSnapshot().stacks
      .filter((stack) => stack.itemId === material.itemId)
      .reduce((sum, stack) => sum + stack.quantity, 0);
    if (count < material.quantity) return { ok: false, reason: "materials" };
  }
  // All failure conditions are checked before either side of the transaction changes.
  const exchanged = inventory.exchange(
    offer.materials,
    { itemId: offer.itemId, quantity: 1 },
    () => {
      if (!wallet.spend(offer.price)) {
        throw new Error("Shop balance changed during an atomic purchase.");
      }
    },
  );
  if (!exchanged) return { ok: false, reason: "inventory_full" };
  return { ok: true, offer };
}

export function getOfferWeaponId(offer: ShopOffer): WeaponId {
  const weaponId = getItemDefinition(offer.itemId).weaponId;
  if (weaponId === undefined) throw new Error(`Shop offer ${offer.id} is not a weapon.`);
  return weaponId;
}

export type TailorOffer =
  | {
      readonly id: string;
      readonly kind: "cape";
      readonly capeId: CapeId;
      readonly itemId: ItemId;
      readonly price: number;
      readonly pitch: string;
    }
  | {
      readonly id: string;
      readonly kind: "coat";
      readonly appearanceId: PlayerAppearanceId;
      readonly price: number;
      readonly pitch: string;
    };

export const JESSIE_TAILOR_OFFERS: readonly TailorOffer[] = [
  { id: "jessie-river-coat", kind: "coat", appearanceId: "river", price: 42, pitch: "Blue-grey wool with a pale river-thread edge, made for a long walk beside the creek." },
  { id: "jessie-clay-coat", kind: "coat", appearanceId: "clay", price: 48, pitch: "A warm rust-colored coat with soft golden stitching." },
  { id: "jessie-heather-coat", kind: "coat", appearanceId: "heather", price: 76, pitch: "Sage cloth and dusky plum lining; a little more involved to dye evenly." },
  { id: "jessie-forest-green-coat", kind: "coat", appearanceId: "forest_green", price: 54, pitch: "An understated dark green wool with muted brass stitching." },
  { id: "jessie-black-coat", kind: "coat", appearanceId: "black", price: 64, pitch: "A deep charcoal coat with warm brass details that stay readable in low light." },
  { id: "jessie-burgundy-coat", kind: "coat", appearanceId: "burgundy", price: 72, pitch: "A rich dark red dye, balanced carefully with soft golden trim." },
  { id: "jessie-midnight-blue-coat", kind: "coat", appearanceId: "midnight_blue", price: 84, pitch: "A deep navy coat with cool highlights and brass fastenings; the dye is slow to take." },
  { id: "jessie-nature-cape", kind: "cape", capeId: "nature_cape", itemId: "nature_cape", price: 68, pitch: "Leaf-dark panels with a gentle, living sway." },
  { id: "jessie-storm-cape", kind: "cape", capeId: "storm_cape", itemId: "storm_cape", price: 88, pitch: "A tide-blue, electric-looking cape; the animated pack has no separate electric sheet." },
  { id: "jessie-fire-cape", kind: "cape", capeId: "fire_cape", itemId: "fire_cape", price: 104, pitch: "A lively ember mantle, cut to catch the light without hiding the coat beneath." },
  { id: "jessie-ice-cape", kind: "cape", capeId: "ice_cape", itemId: "ice_cape", price: 122, pitch: "Frost-pale cloth with a crystalline shimmer and careful, fine hems." },
  { id: "jessie-arcane-cape", kind: "cape", capeId: "arcane_cape", itemId: "arcane_cape", price: 144, pitch: "Violet rune-work takes time: every luminous thread has to sit just so." },
  { id: "jessie-cleric-cape", kind: "cape", capeId: "cleric_cape", itemId: "cleric_cape", price: 154, pitch: "A calm ivory and gold mantle with exceptionally neat stitching." },
  { id: "jessie-crimson-cowl", kind: "cape", capeId: "crimson_cowl", itemId: "crimson_cowl", price: 166, pitch: "A deep red cowl with a crisp silhouette and reinforced seams." },
  { id: "jessie-holy-cape", kind: "cape", capeId: "holy_cape", itemId: "holy_cape", price: 182, pitch: "A bright, radiant mantle whose fine gold thread is hard to source." },
  { id: "jessie-sorcerer-cape", kind: "cape", capeId: "sorcerer_cape", itemId: "sorcerer_cape", price: 198, pitch: "Layered colors and slow-moving magic make this one of her most intricate pieces." },
  { id: "jessie-necro-cape", kind: "cape", capeId: "necro_cape", itemId: "necro_cape", price: 214, pitch: "Dark, bone-trimmed work with unusually elaborate animated details." },
];

export type TailorPurchaseResult =
  | { readonly ok: true; readonly offer: TailorOffer }
  | { readonly ok: false; readonly reason: "unknown_offer" | "owned" | "funds" };

export function purchaseTailorOffer(
  offerId: string,
  wallet: CurrencyWallet,
  ownedCapeIds: ReadonlySet<CapeId>,
  ownedAppearanceIds: ReadonlySet<PlayerAppearanceId>,
): TailorPurchaseResult {
  const offer = JESSIE_TAILOR_OFFERS.find((entry) => entry.id === offerId);
  if (offer === undefined) return { ok: false, reason: "unknown_offer" };
  const owned = offer.kind === "cape"
    ? ownedCapeIds.has(offer.capeId)
    : ownedAppearanceIds.has(offer.appearanceId);
  if (owned) return { ok: false, reason: "owned" };
  if (wallet.getSnapshot().balance < offer.price) return { ok: false, reason: "funds" };
  if (!wallet.spend(offer.price)) return { ok: false, reason: "funds" };
  return { ok: true, offer };
}
