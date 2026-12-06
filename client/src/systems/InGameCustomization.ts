import type Phaser from "phaser";
import type { GameHud } from "../ui/GameHud";
import type { TemporaryExplorer } from "../entities/TemporaryExplorer";
import type { CapeId } from "./CosmeticDefinitions";
import type { CharacterProfile, PlayerAppearanceId } from "./CharacterProfile";
import type { WeaponId } from "./WeaponDefinitions";
import { getExplorerPreviewCanvas } from "../world/explorerSprites";

export interface InGameCustomizationTarget {
  readonly scene: Phaser.Scene;
  readonly hud: GameHud;
  readonly player: TemporaryExplorer;
  readonly profile: CharacterProfile;
  readonly getWeaponId: () => WeaponId;
  readonly getEquippedCapeId: () => CapeId | null;
  /** Persist the chosen look (shared profile, save, multiplayer sync). */
  readonly onPersist: (appearanceId: PlayerAppearanceId, capeId: CapeId | null) => void;
}

/**
 * Opens the existing character creator against the active scene's live player so
 * appearance and cape changes apply immediately, without a reload or scene
 * restart. Reuses GameHud.showCharacterCreator and the shared preview renderer;
 * only the persistence callback differs per scene. While the creator is open the
 * HUD reports input as captured, so movement/combat are suspended.
 */
export function openInGameCustomization(target: InGameCustomizationTarget): void {
  const { scene, hud, player, profile, getWeaponId, getEquippedCapeId, onPersist } = target;
  hud.showCharacterCreator(
    profile,
    (appearanceId, capeId) => getExplorerPreviewCanvas(scene, appearanceId, capeId),
    (appearanceId) => player.setAppearance(appearanceId),
    (nextProfile, capeId) => {
      player.setAppearance(nextProfile.appearanceId);
      player.setEquipment(getWeaponId(), capeId);
      onPersist(nextProfile.appearanceId, capeId);
      hud.closeCharacterCreator();
    },
    getEquippedCapeId(),
    (capeId) => player.setEquipment(getWeaponId(), capeId),
    () => hud.closeCharacterCreator(),
  );
}