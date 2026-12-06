import { GameAudioController } from "../audio/GameAudioController";
import { SoundtrackController } from "../audio/SoundtrackController";
import { weaponMasteryRankForXp, type PlayerCombatSnapshot } from "../systems/CombatMath";
import {
  WORKSHOP_RECIPES,
  canCraftRecipe,
  craftRecipe,
  getItemCount,
} from "../systems/CraftingSystem";
import {
  ITEM_CATEGORY_META,
  ITEM_DEFINITIONS,
  getItemDefinition,
  type ItemId,
} from "../systems/ItemDefinitions";
import { getItemIconUrl } from "./ItemIconRegistry";
import type { EnvironmentSnapshot } from "../systems/WorldEnvironmentSystem";
import { getWeaponDefinition, type WeaponId } from "../systems/WeaponDefinitions";
import {
  Inventory,
  type InventorySnapshot,
  type InventoryStack,
} from "../systems/Inventory";
import {
  DEFAULT_APPEARANCE_ID,
  PLAYER_APPEARANCES,
  PLAYER_APPEARANCE_IDS,
  createCharacterProfile,
  isPlayerAppearanceId,
  normalizeCharacterName,
  type CharacterProfile,
  type PlayerAppearanceId,
} from "../systems/CharacterProfile";
import type { StoryChapterSnapshot } from "../systems/StoryChapter";
import {
  CurrencyWallet,
  BRAM_SHOP_OFFERS,
  JESSIE_TAILOR_OFFERS,
  purchaseOffer,
  purchaseTailorOffer,
  type TailorOffer,
} from "../systems/EconomySystem";
import type { CapeId } from "../systems/CosmeticDefinitions";
import { CAPE_DEFINITIONS } from "../systems/CosmeticDefinitions";

interface ChestStorageUiState {
  readonly overlay: HTMLDivElement;
  readonly playerGrid: HTMLDivElement;
  readonly chestGrid: HTMLDivElement;
  readonly chestInventory: Inventory;
  readonly amount: HTMLInputElement;
  readonly transferButton: HTMLButtonElement;
  readonly status: HTMLElement;
  unsubscribePlayer: () => void;
  unsubscribeChest: () => void;
  readonly onClose: () => void;
  readonly onRecover?: () => boolean;
  selected: { readonly side: "player" | "chest"; readonly index: number } | null;
}

interface MainMenuHandlers {
  readonly onStart: () => void;
  readonly onCustomize: () => void;
  readonly onNewGame: () => void;
  readonly onSettings: () => void;
}

const HUD_MARKUP = `
  <div class="game-hud-stage">
    <div class="interaction-prompt" data-interaction-prompt role="status" aria-live="polite" hidden>
      <kbd>E</kbd>
      <span data-interaction-label></span>
    </div>

    <section class="main-menu-overlay" data-main-menu role="dialog" aria-modal="true" aria-labelledby="main-menu-title" aria-describedby="main-menu-description" aria-hidden="true" hidden>
      <div class="main-menu-scene-wash" aria-hidden="true"></div>
      <div class="main-menu-card">
        <span class="main-menu-eyebrow">A PLACE TO RETURN TO</span>
        <h1 id="main-menu-title">Mossvale</h1>
        <p id="main-menu-description">Creek paths, warm windows, and a little room to wander.</p>
        <p class="main-menu-save-status" data-main-menu-status></p>
        <div class="main-menu-actions">
          <button type="button" data-main-menu-start>Start Game</button>
          <button type="button" data-main-menu-customize>Customize Character</button>
          <button type="button" data-main-menu-settings>Settings</button>
          <button type="button" class="main-menu-reset" data-main-menu-new-game>New Game / Reset Character</button>
        </div>
        <span class="main-menu-footnote">Progress saves automatically in this browser.</span>
      </div>
    </section>

    <button class="inventory-button" type="button" aria-label="Open inventory (Tab)" aria-expanded="false" aria-controls="inventory-panel">
      PACK <span data-inventory-count>0 / 16</span>
    </button>
    <div class="currency-pill" data-currency aria-label="Bridge Marks balance">◈ <span data-currency-value>0</span> Bridge Marks</div>
    <div class="player-status-bar" data-player-status hidden>
      <div class="status-hp-track" aria-label="Health">
        <div class="status-hp-fill" data-hp-fill></div>
        <span class="status-hp-text" data-hp-text>100 / 100</span>
      </div>
      <span class="status-weapon-pill" data-equipped-weapon>Ashwood Staff</span>
      <span class="status-tool-pill" data-equipped-tool hidden>Ironwood Pickaxe</span>
    </div>
    <div class="world-clock-pill" data-world-clock hidden>08:30 · Morning</div>
    <button class="game-menu-button" type="button" aria-label="Open game menu" aria-expanded="false" aria-controls="game-menu">
      ⋯
    </button>
    <p class="world-notice" data-world-notice role="status" aria-live="polite" hidden></p>

    <section class="quest-tracker" data-quest-tracker role="status" aria-live="polite" hidden>
      <div class="quest-tracker-heading">
        <span>JOURNAL</span>
        <div class="quest-tracker-controls">
          <span data-quest-progress></span>
          <button class="quest-toggle-button" type="button" data-quest-toggle aria-expanded="true" aria-label="Collapse field journal">−</button>
        </div>
      </div>
      <div class="quest-tracker-body" data-quest-body>
        <span class="quest-section-label">MAIN STORY</span>
        <h2 data-quest-title></h2>
        <ul class="quest-completed-log" data-quest-log hidden></ul>
        <p data-quest-objective></p>
        <p class="quest-optional" data-quest-optional></p>
        <section class="quest-journal-section" data-journal-side-section hidden>
          <span class="quest-section-label">SIDE STORIES</span>
          <ul class="quest-journal-list" data-journal-side-quests></ul>
        </section>
        <section class="quest-journal-section" data-journal-discovery-section hidden>
          <span class="quest-section-label">DISCOVERIES &amp; PEOPLE</span>
          <ul class="quest-journal-list quest-discoveries" data-journal-discoveries></ul>
        </section>
      </div>
    </section>

    <section class="character-creation-overlay" data-character-creator role="dialog" aria-modal="true" aria-labelledby="character-creator-title" aria-describedby="character-creator-description" aria-hidden="true" hidden>
      <form class="character-creator-window" data-character-form novalidate>
        <header class="character-creator-heading">
          <span>THE ROAD THAT CAME BACK</span>
          <h1 id="character-creator-title">Who comes to Mossvale?</h1>
          <p id="character-creator-description">Choose a name and a travel coat. You can change your look before setting out.</p>
        </header>
        <div class="character-creator-content">
          <div class="character-preview-frame">
            <canvas data-character-preview width="128" height="128" aria-label="Animated selected character preview"></canvas>
            <span>YOUR TRAVELER</span>
          </div>
          <div class="character-creator-fields">
            <label class="character-name-field" for="character-name">
              <span>NAME</span>
              <input id="character-name" data-character-name type="text" maxlength="16" autocomplete="nickname" placeholder="e.g. Rowan" required />
            </label>
            <fieldset class="character-appearance-field">
              <legend>TRAVEL COAT</legend>
              <div class="character-appearance-options" data-character-options></div>
              <p data-character-appearance-description></p>
            </fieldset>
          <fieldset class="character-cape-field">
            <legend>TRAVEL CAPE</legend>
            <div class="character-cape-options" data-character-capes></div>
            <p data-character-cape-description></p>
          </fieldset>
          </div>
        </div>
        <p class="character-creator-error" data-character-error role="alert" hidden></p>
        <footer class="character-creator-footer">
          <span data-character-footer-hint>Your name is saved with this browser's Mossvale save.</span>
          <div class="character-creator-footer-actions">
            <button type="button" data-character-cancel>BACK</button>
            <button type="submit" data-character-submit>BEGIN EXPLORING</button>
          </div>
        </footer>
      </form>
    </section>

    <section class="inventory-overlay" data-inventory-panel id="inventory-panel" role="dialog" aria-modal="true" aria-labelledby="inventory-title" aria-hidden="true" hidden>
      <div class="inventory-window">
        <header class="inventory-heading">
          <div>
            <span class="inventory-eyebrow">MOSSVALE FIELD KIT</span>
            <h2 id="inventory-title">Field pack</h2>
          </div>
          <div class="inventory-heading-actions">
            <span data-inventory-summary></span>
            <button type="button" data-inventory-close aria-label="Close inventory">×</button>
          </div>
        </header>
        <div class="inventory-content">
          <div class="inventory-grid" data-inventory-grid role="group" aria-label="Inventory items"></div>
          <aside class="inventory-details" aria-live="polite">
            <span class="inventory-detail-frame" aria-hidden="true">
              <span class="inventory-detail-icon" data-inventory-detail-icon></span>
            </span>
            <p class="inventory-detail-label">SELECTED FIND</p>
            <h3 data-inventory-item-name>Your pack is empty</h3>
            <p class="inventory-detail-quantity" data-inventory-item-quantity></p>
            <p class="inventory-detail-description" data-inventory-item-description>
              Look for useful things along the paths and creek.
            </p>
            <button class="inventory-action-button" type="button" data-inventory-action hidden></button>
            <label class="inventory-quantity-control">AMOUNT <input data-inventory-quantity type="number" min="1" value="1" inputmode="numeric" /></label>
            <div class="inventory-management-actions">
              <button type="button" data-split-stack>Split stack</button>
              <button type="button" data-discard-stack>Discard</button>
            </div>
          </aside>
        </div>
        <footer class="inventory-footer">
          <span>Gather with <kbd>E</kbd> · Heal with <kbd>Q</kbd></span>
          <span>Close with <kbd>Tab</kbd> or <kbd>Esc</kbd></span>
        </footer>
      </div>
      <div class="inventory-discard-zone" data-inventory-discard-zone hidden aria-hidden="true">
        <strong>Drop outside the pack to discard</strong>
        <span>You will confirm before anything is removed.</span>
      </div>
    </section>

    <section class="shop-overlay" data-shop-panel role="dialog" aria-modal="true" aria-labelledby="shop-title" aria-hidden="true" hidden>
      <div class="workshop-window shop-window">
        <header class="inventory-heading">
          <div><span class="inventory-eyebrow" data-shop-eyebrow>BRAM'S FORGE</span><h2 id="shop-title" data-shop-title>Smith's weapon rack</h2></div>
          <div class="inventory-heading-actions"><span data-shop-balance></span><button type="button" data-shop-close aria-label="Close shop">×</button></div>
        </header>
        <p class="shop-intro" data-shop-intro>Bram trades careful work for Bridge Marks and useful materials. Crafted weapons remain available at the workshop.</p>
        <div class="shop-offers" data-shop-offers></div>
        <footer class="inventory-footer"><span>Bridge Marks come from journal milestones and first victories.</span><span>Close with <kbd>Esc</kbd></span></footer>
      </div>
    </section>

    <section class="workshop-overlay" data-workshop-panel id="workshop-panel" role="dialog" aria-modal="true" aria-labelledby="workshop-title" aria-hidden="true" hidden>
      <div class="workshop-window">
        <header class="inventory-heading">
          <div>
            <span class="inventory-eyebrow" data-workshop-eyebrow>MOSSVALE SMITHY &amp; BENCH</span>
            <h2 id="workshop-title">Workshop</h2>
          </div>
          <div class="inventory-heading-actions">
            <button type="button" data-workshop-close aria-label="Close workshop">×</button>
          </div>
        </header>
        <div class="workshop-recipes" data-workshop-recipes></div>
        <footer class="inventory-footer">
          <span>Craft equipment and salves from gathered finds</span>
          <span>Close with <kbd>Esc</kbd></span>
        </footer>
      </div>
    </section>

    <section class="game-menu-panel" id="game-menu" aria-label="Game menu" aria-hidden="true">
      <header class="game-menu-heading">
        <span>FIELD NOTES</span>
        <button class="game-menu-close" type="button" aria-label="Close game menu">×</button>
      </header>

      <section class="menu-section menu-audio" aria-labelledby="menu-audio-title">
        <h2 id="menu-audio-title">Audio</h2>
        <label class="menu-audio-toggle">
          <input data-music-enabled type="checkbox" checked />
          <span>Background music</span>
        </label>
        <label class="menu-audio-toggle">
          <input data-sound-effects-enabled type="checkbox" checked />
          <span>Sound effects</span>
        </label>
        <label class="menu-audio-toggle">
          <input data-ambient-enabled type="checkbox" checked />
          <span>Coastal and environmental ambience</span>
        </label>
        <p class="music-track" data-music-track aria-live="polite"></p>
        <div class="music-track-actions">
          <button type="button" data-track-previous aria-label="Play previous track">PREV</button>
          <button type="button" data-track-next aria-label="Play next track">NEXT</button>
        </div>
        <label class="music-volume-label">
          <span>Music volume · <strong data-music-volume-value>30%</strong></span>
          <input data-music-volume type="range" min="0" max="1" step="0.01" value="0.3" aria-label="Music volume" />
        </label>
        <label class="music-volume-label">
          <span>Sound effects volume · <strong data-sfx-volume-value>70%</strong></span>
          <input data-sfx-volume type="range" min="0" max="1" step="0.01" value="0.7" aria-label="Sound effects volume" />
        </label>
        <label class="music-volume-label">
          <span>Ambient volume · <strong data-ambient-volume-value>48%</strong></span>
          <input data-ambient-volume type="range" min="0" max="1" step="0.01" value="0.48" aria-label="Ambient volume" />
        </label>
        <p class="music-status" data-music-status role="status" aria-live="polite"></p>
      </section>

      <details class="menu-section menu-disclosure">
        <summary>Controls</summary>
        <dl class="menu-controls">
          <div><dt>Move</dt><dd>WASD / Arrows</dd></div>
          <div><dt>Sprint</dt><dd>Hold Shift</dd></div>
          <div><dt>Attack</dt><dd>Space / Click</dd></div>
          <div><dt>Weapon skill</dt><dd>G · weapon-specific</dd></div>
          <div><dt>Use Salve</dt><dd>Q</dd></div>
          <div><dt>Interact</dt><dd>E</dd></div>
          <div><dt>Inventory</dt><dd>Tab</dd></div>
          <div><dt>Menu / back</dt><dd>Escape</dd></div>
        </dl>
      </details>

      <details class="menu-section menu-disclosure">
        <summary>Settings</summary>
        <p class="menu-note">Progress saves automatically to this browser.</p>
        <button type="button" class="menu-new-game" data-customize-character hidden>Customize Character</button>
        <button type="button" class="menu-new-game" data-new-game>Start New Game</button>
      </details>
    </section>

    <section class="dialogue-panel" data-dialogue-panel role="dialog" aria-modal="true" aria-labelledby="dialogue-speaker" hidden>
      <header class="dialogue-heading">
        <h2 data-dialogue-speaker id="dialogue-speaker"></h2>
        <button type="button" data-dialogue-close aria-label="Close dialogue">×</button>
      </header>
      <p class="dialogue-text" data-dialogue-text aria-live="polite"></p>
      <footer class="dialogue-footer">
        <span data-dialogue-progress></span>
        <button type="button" data-dialogue-next>Continue</button>
      </footer>
    </section>
  </div>
`;

export class GameHud {
  private readonly root: HTMLDivElement;
  private readonly stage: HTMLDivElement;
  private readonly menuButton: HTMLButtonElement;
  private readonly menuPanel: HTMLElement;
  private readonly menuCloseButton: HTMLButtonElement;
  private readonly mainMenu: HTMLElement;
  private readonly mainMenuStatus: HTMLElement;
  private readonly mainMenuStartButton: HTMLButtonElement;
  private readonly mainMenuCustomizeButton: HTMLButtonElement;
  private readonly mainMenuSettingsButton: HTMLButtonElement;
  private readonly mainMenuNewGameButton: HTMLButtonElement;
  private readonly inventoryButton: HTMLButtonElement;
  private readonly inventoryPanel: HTMLElement;
  private readonly inventoryCloseButton: HTMLButtonElement;
  private readonly inventoryGrid: HTMLElement;
  private readonly inventoryDiscardZone: HTMLElement;
  private readonly inventoryCount: HTMLElement;
  private readonly inventorySummary: HTMLElement;
  private readonly inventoryItemName: HTMLElement;
  private readonly inventoryItemQuantity: HTMLElement;
  private readonly inventoryItemDescription: HTMLElement;
  private readonly inventoryDetailIcon: HTMLElement;
  private readonly inventoryActionButton: HTMLButtonElement;
  private readonly inventoryQuantity: HTMLInputElement;
  private readonly splitStackButton: HTMLButtonElement;
  private readonly discardStackButton: HTMLButtonElement;
  private readonly playerStatusBar: HTMLElement;
  private readonly worldClockPill: HTMLElement;
  private readonly newGameButton: HTMLButtonElement;
  private readonly customizeCharacterButton: HTMLButtonElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly equippedWeaponLabel: HTMLElement;
  private readonly equippedToolLabel: HTMLElement;
  private readonly workshopPanel: HTMLElement;
  private readonly workshopCloseButton: HTMLButtonElement;
  private readonly workshopRecipes: HTMLElement;
  private readonly shopPanel: HTMLElement;
  private readonly shopOffers: HTMLElement;
  private readonly shopBalance: HTMLElement;
  private readonly shopEyebrow: HTMLElement;
  private readonly shopTitle: HTMLElement;
  private readonly shopIntro: HTMLElement;
  private readonly currencyValue: HTMLElement;
  private readonly shopCloseButton: HTMLButtonElement;
  private readonly worldNotice: HTMLElement;
  private readonly questTracker: HTMLElement;
  private readonly questBody: HTMLElement;
  private readonly questToggleButton: HTMLButtonElement;
  private readonly questProgress: HTMLElement;
  private readonly questTitle: HTMLElement;
  private readonly questLog: HTMLElement;
  private readonly questObjective: HTMLElement;
  private readonly questOptional: HTMLElement;
  private readonly questSideStories: HTMLElement;
  private readonly questSideSection: HTMLElement;
  private readonly questDiscoveries: HTMLElement;
  private readonly questDiscoverySection: HTMLElement;
  private readonly characterCreator: HTMLElement;
  private readonly characterForm: HTMLFormElement;
  private readonly characterName: HTMLInputElement;
  private readonly characterOptions: HTMLElement;
  private readonly characterCapes: HTMLElement;
  private readonly characterAppearanceDescription: HTMLElement;
  private readonly characterCapeDescription: HTMLElement;
  private readonly characterCreatorTitle: HTMLElement;
  private readonly characterCreatorDescription: HTMLElement;
  private readonly characterFooterHint: HTMLElement;
  private readonly characterSubmitButton: HTMLButtonElement;
  private readonly characterCancelButton: HTMLButtonElement;
  private readonly characterError: HTMLElement;
  private readonly characterPreview: HTMLCanvasElement;
  private readonly characterPreviewContext: CanvasRenderingContext2D;
  private readonly interactionPrompt: HTMLElement;
  private readonly interactionLabel: HTMLElement;
  private readonly trackLabel: HTMLElement;
  private readonly musicStatus: HTMLElement;
  private readonly volumeInput: HTMLInputElement;
  private readonly volumeValue: HTMLElement;
  private readonly sfxVolumeInput: HTMLInputElement;
  private readonly sfxVolumeValue: HTMLElement;
  private readonly ambientVolumeInput: HTMLInputElement;
  private readonly ambientVolumeValue: HTMLElement;
  private readonly enabledInput: HTMLInputElement;
  private readonly soundEffectsEnabledInput: HTMLInputElement;
  private readonly ambientEnabledInput: HTMLInputElement;
  private readonly previousButton: HTMLButtonElement;
  private readonly nextButton: HTMLButtonElement;
  private readonly dialoguePanel: HTMLElement;
  private readonly dialogueSpeaker: HTMLElement;
  private readonly dialogueText: HTMLElement;
  private readonly dialogueProgress: HTMLElement;
  private readonly dialogueNext: HTMLButtonElement;
  private readonly dialogueClose: HTMLButtonElement;
  private readonly resizeObserver: ResizeObserver;
  private readonly unsubscribe: () => void;
  private readonly sfxUnsubscribe: () => void;
  private readonly ambientUnsubscribe: () => void;
  private readonly inventoryUnsubscribe: () => void;
  private walletUnsubscribe: (() => void) | null = null;
  private wallet: CurrencyWallet | null = null;
  private onEconomySave: (() => void) | null = null;
  private hasStoryEvent: ((event: import("../systems/StoryChapter").ChapterEvent) => boolean) | null = null;
  private ownedCapeIds = new Set<CapeId>();
  private ownedAppearanceIds = new Set<PlayerAppearanceId>([DEFAULT_APPEARANCE_ID]);
  private onTailorPurchase: ((offer: import("../systems/EconomySystem").TailorOffer) => void) | null = null;
  private shopOpen = false;
  private shopMode: "bram" | "tailor" = "bram";
  private menuOpen = false;
  private mainMenuOpen = false;
  private returnToMainMenuAfterSettings = false;
  private mainMenuHandlers: MainMenuHandlers | null = null;
  private inventoryOpen = false;
  private workshopOpen = false;
  private workshopMode: "workshop" | "field" | "barbecue" = "workshop";
  private questCollapsed = false;
  private selectedStackIndex: number | null = null;
  private draggingSlotIndex: number | null = null;
  private equippedWeaponId: WeaponId = "ashwood_staff";
  private equippedWeaponMasteryRank = -1;
  private equippedCapeId: CapeId | null = null;
  private equippedToolId: "explorer_pick" | null = null;
  private onEquipWeapon: ((weaponId: WeaponId) => void) | null = null;
  private onEquipCape: ((capeId: CapeId | null) => void) | null = null;
  private onEquipTool: ((toolId: "explorer_pick" | null) => void) | null = null;
  private onUseSalve: ((itemId?: "herbal_salve" | "tavern_roast" | "spiced_skewer" | "meadow_herb" | "small_health_potion") => void) | null = null;
  private cookingExitHandler: (() => void) | null = null;
  private onCraftItem: ((itemId: ItemId) => void) | null = null;
  private onPlaceStorageChest: ((slotIndex: number) => void) | null = null;
  private onCancelChestPlacement: (() => void) | null = null;
  private chestPlacementActive = false;
  private chestStorageUi: ChestStorageUiState | null = null;
  private onNewGame: (() => void) | null = null;
  private onCustomizeCharacter: (() => void) | null = null;
  private inventoryReturnFocus: HTMLElement | null = null;
  private noticeTimer: number | null = null;
  private characterCreatorOpen = false;
  private selectedAppearance: PlayerAppearanceId = DEFAULT_APPEARANCE_ID;
  private selectedCapeId: CapeId | null = null;
  private initialCharacterProfile: CharacterProfile | null = null;
  private initialCapeId: CapeId | null = null;
  private previewSource: HTMLCanvasElement | null = null;
  private previewAnimationTimer: number | null = null;
  private previewStartedAt = 0;
  private previewForAppearance: ((appearanceId: PlayerAppearanceId, capeId: CapeId | null) => HTMLCanvasElement) | null = null;
  private onAppearanceChange: ((appearanceId: PlayerAppearanceId) => void) | null =
    null;
  private onCapePreviewChange: ((capeId: CapeId | null) => void) | null = null;
  private onCharacterCreated: ((profile: CharacterProfile, capeId: CapeId | null) => void) | null =
    null;
  private onCharacterCancel: (() => void) | null = null;
  private dialogueLines: readonly string[] = [];
  private dialogueIndex = 0;
  private dialogueOnClose: (() => void) | null = null;
  private dialogueReturnFocus: HTMLElement | null = null;
  private introductionVisible = false;

  constructor(
    private readonly host: HTMLElement,
    private readonly canvas: HTMLCanvasElement,
    private readonly logicalWidth: number,
    private readonly logicalHeight: number,
    private readonly soundtrack: SoundtrackController,
    private readonly gameAudio: GameAudioController,
    private readonly inventory: Inventory,
  ) {
    this.root = document.createElement("div");
    this.root.className = "game-hud-overlay";
    this.root.innerHTML = HUD_MARKUP;
    this.canvas.tabIndex = 0;
    this.canvas.setAttribute(
      "aria-label",
      "Mossvale game. Move with WASD or the arrow keys, hold Shift to sprint, and press E to interact.",
    );

    this.stage = this.getRequiredElement<HTMLDivElement>(".game-hud-stage");
    this.menuButton =
      this.getRequiredElement<HTMLButtonElement>(".game-menu-button");
    this.menuPanel = this.getRequiredElement<HTMLElement>(".game-menu-panel");
    this.menuCloseButton =
      this.getRequiredElement<HTMLButtonElement>(".game-menu-close");
    this.mainMenu = this.getRequiredElement<HTMLElement>("[data-main-menu]");
    this.mainMenuStatus = this.getRequiredElement<HTMLElement>("[data-main-menu-status]");
    this.mainMenuStartButton = this.getRequiredElement<HTMLButtonElement>("[data-main-menu-start]");
    this.mainMenuCustomizeButton = this.getRequiredElement<HTMLButtonElement>("[data-main-menu-customize]");
    this.mainMenuSettingsButton = this.getRequiredElement<HTMLButtonElement>("[data-main-menu-settings]");
    this.mainMenuNewGameButton = this.getRequiredElement<HTMLButtonElement>("[data-main-menu-new-game]");
    this.inventoryButton =
      this.getRequiredElement<HTMLButtonElement>(".inventory-button");
    this.inventoryPanel =
      this.getRequiredElement<HTMLElement>("[data-inventory-panel]");
    this.inventoryCloseButton =
      this.getRequiredElement<HTMLButtonElement>("[data-inventory-close]");
    this.inventoryGrid =
      this.getRequiredElement<HTMLElement>("[data-inventory-grid]");
    this.inventoryDiscardZone =
      this.getRequiredElement<HTMLElement>("[data-inventory-discard-zone]");
    this.inventoryCount =
      this.getRequiredElement<HTMLElement>("[data-inventory-count]");
    this.inventorySummary =
      this.getRequiredElement<HTMLElement>("[data-inventory-summary]");
    this.inventoryItemName =
      this.getRequiredElement<HTMLElement>("[data-inventory-item-name]");
    this.inventoryItemQuantity =
      this.getRequiredElement<HTMLElement>(
        "[data-inventory-item-quantity]",
      );
    this.inventoryItemDescription =
      this.getRequiredElement<HTMLElement>(
        "[data-inventory-item-description]",
      );
    this.inventoryDetailIcon =
      this.getRequiredElement<HTMLElement>(
        "[data-inventory-detail-icon]",
      );
    this.inventoryActionButton =
      this.getRequiredElement<HTMLButtonElement>("[data-inventory-action]");
    this.inventoryQuantity = this.getRequiredElement<HTMLInputElement>("[data-inventory-quantity]");
    this.splitStackButton = this.getRequiredElement<HTMLButtonElement>("[data-split-stack]");
    this.discardStackButton = this.getRequiredElement<HTMLButtonElement>("[data-discard-stack]");
    this.playerStatusBar =
      this.getRequiredElement<HTMLElement>("[data-player-status]");
    this.worldClockPill =
      this.getRequiredElement<HTMLElement>("[data-world-clock]");
    this.newGameButton =
      this.getRequiredElement<HTMLButtonElement>("[data-new-game]");
    this.customizeCharacterButton =
      this.getRequiredElement<HTMLButtonElement>("[data-customize-character]");
    this.hpFill = this.getRequiredElement<HTMLElement>("[data-hp-fill]");
    this.hpText = this.getRequiredElement<HTMLElement>("[data-hp-text]");
    this.equippedWeaponLabel =
      this.getRequiredElement<HTMLElement>("[data-equipped-weapon]");
    this.equippedToolLabel = this.getRequiredElement<HTMLElement>("[data-equipped-tool]");
    this.workshopPanel =
      this.getRequiredElement<HTMLElement>("[data-workshop-panel]");
    this.workshopCloseButton =
      this.getRequiredElement<HTMLButtonElement>("[data-workshop-close]");
    this.workshopRecipes =
      this.getRequiredElement<HTMLElement>("[data-workshop-recipes]");
    this.shopPanel = this.getRequiredElement<HTMLElement>("[data-shop-panel]");
    this.shopOffers = this.getRequiredElement<HTMLElement>("[data-shop-offers]");
    this.shopBalance = this.getRequiredElement<HTMLElement>("[data-shop-balance]");
    this.shopEyebrow = this.getRequiredElement<HTMLElement>("[data-shop-eyebrow]");
    this.shopTitle = this.getRequiredElement<HTMLElement>("[data-shop-title]");
    this.shopIntro = this.getRequiredElement<HTMLElement>("[data-shop-intro]");
    this.currencyValue = this.getRequiredElement<HTMLElement>("[data-currency-value]");
    this.shopCloseButton = this.getRequiredElement<HTMLButtonElement>("[data-shop-close]");
    this.worldNotice =
      this.getRequiredElement<HTMLElement>("[data-world-notice]");
    this.questTracker =
      this.getRequiredElement<HTMLElement>("[data-quest-tracker]");
    this.questBody =
      this.getRequiredElement<HTMLElement>("[data-quest-body]");
    this.questToggleButton =
      this.getRequiredElement<HTMLButtonElement>("[data-quest-toggle]");
    this.questProgress =
      this.getRequiredElement<HTMLElement>("[data-quest-progress]");
    this.questTitle =
      this.getRequiredElement<HTMLElement>("[data-quest-title]");
    this.questLog =
      this.getRequiredElement<HTMLElement>("[data-quest-log]");
    this.questObjective =
      this.getRequiredElement<HTMLElement>("[data-quest-objective]");
    this.questOptional =
      this.getRequiredElement<HTMLElement>("[data-quest-optional]");
    this.questSideStories =
      this.getRequiredElement<HTMLElement>("[data-journal-side-quests]");
    this.questSideSection =
      this.getRequiredElement<HTMLElement>("[data-journal-side-section]");
    this.questDiscoveries =
      this.getRequiredElement<HTMLElement>("[data-journal-discoveries]");
    this.questDiscoverySection =
      this.getRequiredElement<HTMLElement>("[data-journal-discovery-section]");
    this.characterCreator =
      this.getRequiredElement<HTMLElement>("[data-character-creator]");
    this.characterForm =
      this.getRequiredElement<HTMLFormElement>("[data-character-form]");
    this.characterName =
      this.getRequiredElement<HTMLInputElement>("[data-character-name]");
    this.characterOptions =
      this.getRequiredElement<HTMLElement>("[data-character-options]");
    this.characterCapes = this.getRequiredElement<HTMLElement>("[data-character-capes]");
    this.characterAppearanceDescription =
      this.getRequiredElement<HTMLElement>(
        "[data-character-appearance-description]",
      );
    this.characterCapeDescription = this.getRequiredElement<HTMLElement>("[data-character-cape-description]");
    this.characterCreatorTitle = this.getRequiredElement<HTMLElement>("#character-creator-title");
    this.characterCreatorDescription = this.getRequiredElement<HTMLElement>("#character-creator-description");
    this.characterFooterHint = this.getRequiredElement<HTMLElement>("[data-character-footer-hint]");
    this.characterSubmitButton = this.getRequiredElement<HTMLButtonElement>("[data-character-submit]");
    this.characterCancelButton = this.getRequiredElement<HTMLButtonElement>("[data-character-cancel]");
    this.characterError =
      this.getRequiredElement<HTMLElement>("[data-character-error]");
    this.characterPreview =
      this.getRequiredElement<HTMLCanvasElement>("[data-character-preview]");
    const previewContext = this.characterPreview.getContext("2d");
    if (previewContext === null) {
      throw new Error("The character preview requires a 2D canvas context.");
    }
    this.characterPreviewContext = previewContext;
    this.interactionPrompt =
      this.getRequiredElement<HTMLElement>("[data-interaction-prompt]");
    this.interactionLabel =
      this.getRequiredElement<HTMLElement>("[data-interaction-label]");
    this.trackLabel = this.getRequiredElement<HTMLElement>("[data-music-track]");
    this.musicStatus = this.getRequiredElement<HTMLElement>("[data-music-status]");
    this.volumeInput =
      this.getRequiredElement<HTMLInputElement>("[data-music-volume]");
    this.volumeValue =
      this.getRequiredElement<HTMLElement>("[data-music-volume-value]");
    this.sfxVolumeInput =
      this.getRequiredElement<HTMLInputElement>("[data-sfx-volume]");
    this.sfxVolumeValue =
      this.getRequiredElement<HTMLElement>("[data-sfx-volume-value]");
    this.ambientVolumeInput =
      this.getRequiredElement<HTMLInputElement>("[data-ambient-volume]");
    this.ambientVolumeValue =
      this.getRequiredElement<HTMLElement>("[data-ambient-volume-value]");
    this.enabledInput =
      this.getRequiredElement<HTMLInputElement>("[data-music-enabled]");
    this.soundEffectsEnabledInput = this.getRequiredElement<HTMLInputElement>(
      "[data-sound-effects-enabled]",
    );
    this.ambientEnabledInput = this.getRequiredElement<HTMLInputElement>("[data-ambient-enabled]");
    this.soundEffectsEnabledInput.checked = this.gameAudio.isEnabled;
    this.previousButton =
      this.getRequiredElement<HTMLButtonElement>("[data-track-previous]");
    this.nextButton =
      this.getRequiredElement<HTMLButtonElement>("[data-track-next]");
    this.dialoguePanel =
      this.getRequiredElement<HTMLElement>("[data-dialogue-panel]");
    this.dialogueSpeaker =
      this.getRequiredElement<HTMLElement>("[data-dialogue-speaker]");
    this.dialogueText =
      this.getRequiredElement<HTMLElement>("[data-dialogue-text]");
    this.dialogueProgress =
      this.getRequiredElement<HTMLElement>("[data-dialogue-progress]");
    this.dialogueNext =
      this.getRequiredElement<HTMLButtonElement>("[data-dialogue-next]");
    this.dialogueClose =
      this.getRequiredElement<HTMLButtonElement>("[data-dialogue-close]");

    this.menuPanel.setAttribute("inert", "");
    this.mainMenu.setAttribute("inert", "");
    this.inventoryPanel.setAttribute("inert", "");
    this.workshopPanel.setAttribute("inert", "");
    this.shopPanel.setAttribute("inert", "");
    this.host.append(this.root);
    this.menuButton.addEventListener("click", this.toggleMenu);
    this.menuCloseButton.addEventListener("click", this.closeMenuFromButton);
    this.mainMenuStartButton.addEventListener("click", () => this.mainMenuHandlers?.onStart());
    this.mainMenuCustomizeButton.addEventListener("click", () => this.mainMenuHandlers?.onCustomize());
    this.mainMenuSettingsButton.addEventListener("click", () => this.mainMenuHandlers?.onSettings());
    this.mainMenuNewGameButton.addEventListener("click", () => this.mainMenuHandlers?.onNewGame());
    this.inventoryButton.addEventListener("click", this.toggleInventory);
    this.inventoryCloseButton.addEventListener(
      "click",
      this.closeInventoryFromButton,
    );
    this.inventoryGrid.addEventListener("click", this.handleInventoryItemClick);
    this.inventoryGrid.addEventListener("dragstart", this.handleInventoryDragStart);
    this.inventoryGrid.addEventListener("dragover", this.handleInventoryDragOver);
    this.inventoryGrid.addEventListener("drop", this.handleInventoryDrop);
    this.inventoryGrid.addEventListener("dragend", this.handleInventoryDragEnd);
    this.inventoryActionButton.addEventListener(
      "click",
      this.handleInventoryActionClick,
    );
    this.splitStackButton.addEventListener("click", this.handleSplitStack);
    this.discardStackButton.addEventListener("click", this.handleDiscardStack);
    this.workshopCloseButton.addEventListener("click", this.closeWorkshop);
    this.workshopRecipes.addEventListener("click", this.handleWorkshopClick);
    this.shopCloseButton.addEventListener("click", this.closeShop);
    this.shopOffers.addEventListener("click", this.handleShopClick);
    this.questToggleButton.addEventListener("click", this.toggleQuestTracker);
    try {
      this.applyQuestCollapsed(
        window.localStorage.getItem("qlab.quest-collapsed") === "true",
      );
    } catch {
      this.applyQuestCollapsed(false);
    }
    this.newGameButton.addEventListener("click", () => {
      if (this.onNewGame !== null) {
        this.setMenuOpen(false, false);
        this.onNewGame();
      }
    });
    this.customizeCharacterButton.addEventListener("click", () => {
      if (this.onCustomizeCharacter !== null) {
        this.setMenuOpen(false, true);
        this.onCustomizeCharacter();
      }
    });
    this.enabledInput.addEventListener("change", this.toggleMusic);
    this.soundEffectsEnabledInput.addEventListener("change", this.toggleSoundEffects);
    this.ambientEnabledInput.addEventListener("change", this.toggleAmbient);
    this.volumeInput.addEventListener("input", this.changeVolume);
    this.sfxVolumeInput.addEventListener("input", this.changeSfxVolume);
    this.ambientVolumeInput.addEventListener("input", this.changeAmbientVolume);
    this.previousButton.addEventListener("click", this.selectPreviousTrack);
    this.nextButton.addEventListener("click", this.selectNextTrack);
    this.dialogueNext.addEventListener("click", this.advanceDialogue);
    this.dialogueClose.addEventListener("click", this.closeDialogue);
    this.characterForm.addEventListener("submit", this.submitCharacterProfile);
    this.characterOptions.addEventListener(
      "click",
      this.selectCharacterAppearance,
    );
    this.characterCapes.addEventListener("click", this.selectCharacterCape);
    this.characterCancelButton.addEventListener("click", this.cancelCharacterCreator);
    this.characterName.addEventListener("input", this.clearCharacterError);
    document.addEventListener("pointerdown", this.handleOutsidePointerDown);
    document.addEventListener("dragover", this.handleInventoryDocumentDragOver);
    document.addEventListener("drop", this.handleInventoryDocumentDrop);
    document.addEventListener("keydown", this.handleKeyDown);

    this.resizeObserver = new ResizeObserver(this.positionOverlay);
    this.resizeObserver.observe(this.host);
    this.resizeObserver.observe(this.canvas);
    this.positionOverlay();
    this.unsubscribe = this.soundtrack.subscribe(this.updateAudioControls);
    this.sfxUnsubscribe = this.gameAudio.subscribe(this.updateSfxControls);
    this.ambientUnsubscribe = this.gameAudio.subscribeAmbient(this.updateAmbientControls);
    this.inventoryUnsubscribe = this.inventory.subscribe(
      this.renderInventory,
    );
  }

  get isInputCaptured(): boolean {
    return (
      this.menuOpen ||
      this.mainMenuOpen ||
      this.inventoryOpen ||
      this.workshopOpen ||
      this.shopOpen ||
      this.characterCreatorOpen ||
      this.chestStorageUi !== null ||
      !this.dialoguePanel.hidden
    );
  }

  setCombatHandlers(
    onEquipWeapon: (weaponId: WeaponId) => void,
    onUseSalve: (itemId?: "herbal_salve" | "tavern_roast" | "spiced_skewer" | "meadow_herb" | "small_health_potion") => void,
    onCraftItem?: (itemId: ItemId) => void,
    onEquipCape?: (capeId: CapeId | null) => void,
    onEquipTool?: (toolId: "explorer_pick" | null) => void,
  ): void {
    this.onEquipWeapon = onEquipWeapon;
    this.onUseSalve = onUseSalve;
    this.onCraftItem = onCraftItem ?? null;
    this.onEquipCape = onEquipCape ?? null;
    this.onEquipTool = onEquipTool ?? null;
  }

  setStorageChestHandlers(
    onPlace: (slotIndex: number) => void,
    onCancelPlacement: () => void,
  ): void {
    this.onPlaceStorageChest = onPlace;
    this.onCancelChestPlacement = onCancelPlacement;
    this.renderInventory(this.inventory.getSnapshot());
  }

  setChestPlacementActive(active: boolean): void {
    this.chestPlacementActive = active;
  }

  openChestStorage(chestInventory: Inventory, onClose: () => void, onRecover?: () => boolean): void {
    this.closeChestStorage(false);
    this.setInventoryOpen(false, false);
    const overlay = document.createElement("div");
    overlay.className = "chest-storage-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Trail chest storage");
    overlay.innerHTML = `
      <section class="chest-storage-window">
        <header class="chest-storage-heading">
          <div><span class="inventory-eyebrow">MOSSVALE FIELD KIT</span><h2>Trail Chest</h2></div>
          <button type="button" data-storage-close aria-label="Close chest">×</button>
        </header>
        <div class="chest-storage-columns">
          <section class="chest-storage-side"><h3>Your pack <span data-player-storage-count></span></h3><div class="chest-storage-grid player-storage-grid" data-player-storage-grid></div></section>
          <section class="chest-storage-side"><h3>Chest <span data-chest-storage-count></span></h3><div class="chest-storage-grid chest-storage-grid-items" data-chest-storage-grid></div></section>
        </div>
        <div class="chest-storage-transfer">
          <span data-storage-selection>Select an item in either grid.</span>
          <label>AMOUNT <input data-storage-amount type="number" min="1" value="1" inputmode="numeric"></label>
          <button type="button" data-storage-transfer disabled>Store selected stack</button>
        </div>
        ${onRecover === undefined ? "" : `<div class="chest-storage-recovery"><span data-storage-recovery-hint>Equip your Ironwood Pickaxe to break this chest and carry its contents.</span><button type="button" data-storage-recover>Break chest with pickaxe</button></div>`}
        <footer class="chest-storage-footer"><span>Contents are saved with your Mossvale save.</span><span>Close with <kbd>Esc</kbd></span></footer>
      </section>`;
    const playerGrid = overlay.querySelector<HTMLDivElement>("[data-player-storage-grid]");
    const chestGrid = overlay.querySelector<HTMLDivElement>("[data-chest-storage-grid]");
    const amount = overlay.querySelector<HTMLInputElement>("[data-storage-amount]");
    const transferButton = overlay.querySelector<HTMLButtonElement>("[data-storage-transfer]");
    const status = overlay.querySelector<HTMLElement>("[data-storage-selection]");
    const playerCount = overlay.querySelector<HTMLElement>("[data-player-storage-count]");
    const chestCount = overlay.querySelector<HTMLElement>("[data-chest-storage-count]");
    const closeButton = overlay.querySelector<HTMLButtonElement>("[data-storage-close]");
    const recoverButton = overlay.querySelector<HTMLButtonElement>("[data-storage-recover]");
    const recoverHint = overlay.querySelector<HTMLElement>("[data-storage-recovery-hint]");
    if (playerGrid === null || chestGrid === null || amount === null || transferButton === null ||
      status === null || playerCount === null || chestCount === null || closeButton === null) {
      throw new Error("The chest storage interface is missing a required control.");
    }
    this.stage.append(overlay);
    this.canvas.inert = true;
    const state: ChestStorageUiState = {
      overlay,
      playerGrid,
      chestGrid,
      chestInventory,
      amount,
      transferButton,
      status,
      unsubscribePlayer: (): void => {},
      unsubscribeChest: (): void => {},
      onClose,
      ...(onRecover === undefined ? {} : { onRecover }),
      selected: null,
    };
    this.chestStorageUi = state;
    const render = (): void => {
      if (this.chestStorageUi !== state) return;
      const playerSnapshot = this.inventory.getSnapshot();
      const chestSnapshot = chestInventory.getSnapshot();
      if (recoverButton !== null && recoverHint !== null) {
        const hasPick = playerSnapshot.slots.some((stack) => stack?.itemId === "explorer_pick");
        const pickEquipped = hasPick && this.equippedToolId === "explorer_pick";
        recoverButton.disabled = !pickEquipped;
        recoverButton.textContent = "Break chest with pickaxe";
        recoverHint.textContent = pickEquipped
          ? "Break this chest and carry its contents intact."
          : hasPick
            ? "Equip your Ironwood Pickaxe before breaking this chest."
            : "Craft an Ironwood Pickaxe, then equip it to recover this chest.";
      }
      playerCount.textContent = `${playerSnapshot.occupiedSlots}/${playerSnapshot.capacity}`;
      chestCount.textContent = `${chestSnapshot.occupiedSlots}/${chestSnapshot.capacity}`;
      this.renderStorageGrid(playerGrid, playerSnapshot, "player", state);
      this.renderStorageGrid(chestGrid, chestSnapshot, "chest", state);
      const selected = state.selected;
      const stack = selected === null
        ? null
        : (selected.side === "player" ? playerSnapshot : chestSnapshot).slots[selected.index] ?? null;
      if (stack === null || selected === null) {
        state.status.textContent = "Select an item in either grid.";
        state.transferButton.disabled = true;
        state.transferButton.textContent = "Store selected stack";
        state.amount.disabled = true;
        return;
      }
      const definition = ITEM_DEFINITIONS[stack.itemId];
      state.status.textContent = `${definition.name} · ${stack.quantity} · ${selected.side === "player" ? "in your pack" : "in the chest"}`;
      state.transferButton.textContent = selected.side === "player" ? "Store selected stack" : "Take selected stack";
      state.amount.disabled = stack.itemId === "storage_chest";
      state.amount.max = String(stack.quantity);
      const quantity = Number(state.amount.value);
      const targetInventory = selected.side === "player" ? chestInventory : this.inventory;
      state.transferButton.disabled = stack.itemId === "storage_chest" ||
        !Number.isInteger(quantity) || quantity < 1 || quantity > stack.quantity ||
        !targetInventory.canAdd(stack.itemId, quantity);
    };
    state.unsubscribePlayer = this.inventory.subscribe(render);
    state.unsubscribeChest = chestInventory.subscribe(render);
    amount.addEventListener("input", render);
    overlay.addEventListener("click", (event) => {
      if (!(event.target instanceof Element)) return;
      if (event.target.closest("[data-storage-close]") !== null) {
        this.closeChestStorage();
        return;
      }
      if (event.target.closest("[data-storage-transfer]") !== null) {
        const selected = state.selected;
        if (selected === null) return;
        const source = selected.side === "player" ? this.inventory : chestInventory;
        const destination = selected.side === "player" ? chestInventory : this.inventory;
        const result = source.transferSlotTo(destination, selected.index, Number(state.amount.value));
        if (result.ok) {
          this.gameAudio.playPickup();
          state.selected = null;
          state.amount.value = "1";
          state.status.textContent = "Stack transferred.";
        } else {
          state.status.textContent = result.reason === "full" ? "There is not enough room in the other grid." : "That stack changed; select it again.";
        }
        render();
        return;
      }
      if (event.target.closest("[data-storage-recover]") !== null) {
        if (state.onRecover === undefined) return;
        recoverButton!.disabled = true;
        const recovered = state.onRecover();
        if (recovered) this.closeChestStorage();
        else render();
        return;
      }
      const slot = event.target.closest<HTMLButtonElement>("[data-storage-side][data-storage-index]");
      if (slot === null) return;
      const side = slot.dataset.storageSide;
      const index = Number(slot.dataset.storageIndex);
      if ((side !== "player" && side !== "chest") || !Number.isInteger(index)) return;
      const snapshot = side === "player" ? this.inventory.getSnapshot() : chestInventory.getSnapshot();
      const stack = snapshot.slots[index];
      if (stack === null || stack === undefined) return;
      state.selected = { side, index };
      state.amount.value = String(stack.quantity);
      render();
    });
    overlay.addEventListener("dragstart", (event) => {
      if (!(event.target instanceof Element)) return;
      const slot = event.target.closest<HTMLButtonElement>("[data-storage-side][data-storage-index]");
      if (slot === null || event.dataTransfer === null) return;
      const side = slot.dataset.storageSide;
      const index = Number(slot.dataset.storageIndex);
      if ((side !== "player" && side !== "chest") || !Number.isInteger(index)) return;
      const snapshot = side === "player" ? this.inventory.getSnapshot() : chestInventory.getSnapshot();
      if (snapshot.slots[index] == null) return;
      event.dataTransfer.setData("application/x-mossvale-storage-slot", `${side}:${index}`);
      event.dataTransfer.effectAllowed = "move";
      state.selected = { side, index };
    });
    overlay.addEventListener("dragover", (event) => {
      if (!(event.target instanceof Element) || event.target.closest("[data-storage-side][data-storage-index]") === null) return;
      event.preventDefault();
      if (event.dataTransfer !== null) event.dataTransfer.dropEffect = "move";
    });
    overlay.addEventListener("drop", (event) => {
      if (!(event.target instanceof Element)) return;
      const slot = event.target.closest<HTMLButtonElement>("[data-storage-side][data-storage-index]");
      if (slot === null || event.dataTransfer === null) return;
      event.preventDefault();
      const sourceRef = event.dataTransfer.getData("application/x-mossvale-storage-slot").split(":");
      const [sourceSide, sourceIndexText] = sourceRef;
      const destinationSide = slot.dataset.storageSide;
      const sourceIndex = Number(sourceIndexText);
      const destinationIndex = Number(slot.dataset.storageIndex);
      if ((sourceSide !== "player" && sourceSide !== "chest") || destinationSide === undefined ||
        !Number.isInteger(sourceIndex) || !Number.isInteger(destinationIndex)) return;
      const sourceInventory = sourceSide === "player" ? this.inventory : chestInventory;
      const destinationInventory = destinationSide === "player" ? this.inventory : chestInventory;
      const dragged = sourceInventory.getSnapshot().slots[sourceIndex];
      if (sourceSide !== destinationSide && dragged?.itemId === "storage_chest") {
        state.status.textContent = "A filled chest can only be placed in the world or your house.";
        return;
      }
      const result = sourceInventory.moveSlotTo(destinationInventory, sourceIndex, destinationIndex);
      state.selected = null;
      if (result.ok) {
        this.gameAudio.playPickup();
        state.status.textContent = result.action === "merge" && result.remainingQuantity > 0
          ? `${result.movedQuantity} moved; the rest stayed in its slot.`
          : "Item moved.";
      } else {
        state.status.textContent = result.reason === "full" ? "That slot cannot hold any more." : "That item could not be moved.";
      }
      render();
    });
    closeButton.focus();
    render();
  }

  closeChestStorage(restoreFocus = true): void {
    const state = this.chestStorageUi;
    if (state === null) return;
    this.chestStorageUi = null;
    state.unsubscribePlayer();
    state.unsubscribeChest();
    state.overlay.remove();
    this.canvas.inert = false;
    state.onClose();
    if (restoreFocus && this.canvas.isConnected) this.canvas.focus();
  }

  setEconomy(wallet: CurrencyWallet, onSave: () => void, hasEvent: (event: import("../systems/StoryChapter").ChapterEvent) => boolean): void {
    this.walletUnsubscribe?.();
    this.wallet = wallet;
    this.onEconomySave = onSave;
    this.hasStoryEvent = hasEvent;
    this.walletUnsubscribe = wallet.subscribe(({ balance }) => {
      this.currencyValue.textContent = String(balance);
      this.shopBalance.textContent = `◈ ${balance} Bridge Marks`;
      if (this.shopOpen) this.renderShop();
    });
  }

  setClothingOwnership(
    capeIds: readonly CapeId[],
    appearanceIds: readonly PlayerAppearanceId[],
    onPurchase: (offer: TailorOffer) => void,
  ): void {
    this.ownedCapeIds = new Set(capeIds);
    this.ownedAppearanceIds = new Set([DEFAULT_APPEARANCE_ID, ...appearanceIds]);
    this.onTailorPurchase = onPurchase;
    if (this.characterCreatorOpen) {
      this.renderCharacterAppearances();
      this.renderCharacterCapes();
    }
    if (this.shopOpen && this.shopMode === "tailor") this.renderShop();
  }

  openShop(mode: "bram" | "tailor" = "bram"): void {
    if (this.wallet === null) return;
    this.closeWorkshop();
    this.shopMode = mode;
    this.shopEyebrow.textContent = mode === "tailor" ? "JESSIE'S COTTAGE" : "BRAM'S FORGE";
    this.shopTitle.textContent = mode === "tailor" ? "Jessie's Tailor Shop" : "Smith's weapon rack";
    this.shopIntro.textContent = mode === "tailor"
      ? "Coats and capes stitched or dyed by Jessie. Each purchase is kept for your character, whether you wear it today or later."
      : "Bram trades careful work for Bridge Marks and useful materials. Crafted weapons remain available at the workshop.";
    this.shopOpen = true;
    this.shopPanel.hidden = false;
    this.shopPanel.setAttribute("aria-hidden", "false");
    this.shopPanel.removeAttribute("inert");
    this.renderShop();
    this.shopCloseButton.focus();
  }

  readonly closeShop = (): void => {
    this.shopOpen = false;
    this.shopPanel.hidden = true;
    this.shopPanel.setAttribute("aria-hidden", "true");
    this.shopPanel.setAttribute("inert", "");
    this.canvas.focus();
  };

  setNewGameHandler(onNewGame: () => void): void {
    this.onNewGame = onNewGame;
  }

  // Registers the in-game "Customize Character" entry. The button stays hidden
  // until a scene with a live player provides a handler, so menus never expose a
  // dead action. Only the top (customize) screen takes input while it is open.
  setCustomizeCharacterHandler(onCustomize: (() => void) | null): void {
    this.onCustomizeCharacter = onCustomize;
    this.customizeCharacterButton.hidden = onCustomize === null;
  }

  updateEnvironmentStatus = (snapshot: EnvironmentSnapshot): void => {
    this.worldClockPill.hidden =
      this.introductionVisible || this.characterCreatorOpen || this.mainMenuOpen;
    const weatherLabel = snapshot.weather === "rain" ? " · Rain" : "";
    this.worldClockPill.textContent = `${snapshot.formattedTime}${weatherLabel}`;
  };

  updateCombatStatus = (snapshot: PlayerCombatSnapshot): void => {
    const weaponChanged = this.equippedWeaponId !== snapshot.equippedWeaponId;
    this.equippedWeaponId = snapshot.equippedWeaponId;
    this.playerStatusBar.hidden =
      this.introductionVisible || this.characterCreatorOpen || this.mainMenuOpen;
    const pct = Math.max(0, Math.min(100, (snapshot.hp / snapshot.maxHp) * 100));
    this.hpFill.style.width = `${pct}%`;
    this.hpText.textContent = `${snapshot.hp} / ${snapshot.maxHp}`;
    const masteryRank = weaponMasteryRankForXp(snapshot.weaponMastery[snapshot.equippedWeaponId] ?? 0);
    const weapon = getWeaponDefinition(snapshot.equippedWeaponId);
    const masteryMark = masteryRank > 0 ? ` · M${["I", "II", "III", "IV"][masteryRank - 1]}` : "";
    this.equippedWeaponLabel.textContent = `${weapon.name}${masteryMark}`;
    this.equippedWeaponLabel.title = `G: ${weapon.ability.name} · ${Math.ceil(weapon.ability.cooldownMs / 1000)}s base recovery`;
    if (weaponChanged || masteryRank !== this.equippedWeaponMasteryRank) {
      this.equippedWeaponMasteryRank = masteryRank;
      this.renderInventory(this.inventory.getSnapshot());
    }
  };

  setEquippedCape(capeId: CapeId | null): void {
    this.equippedCapeId = capeId;
    if (this.inventoryOpen) this.renderInventory(this.inventory.getSnapshot());
  }

  setEquippedTool(toolId: "explorer_pick" | null): void {
    this.equippedToolId = toolId;
    this.equippedToolLabel.hidden = toolId === null;
    if (this.inventoryOpen) this.renderInventory(this.inventory.getSnapshot());
  }

  get isPickaxeEquipped(): boolean {
    return this.equippedToolId === "explorer_pick";
  }

  openWorkshop(mode: "workshop" | "field" | "barbecue" = "workshop"): void {
    this.workshopMode = mode;
    const eyebrow = this.root.querySelector<HTMLElement>("[data-workshop-eyebrow]");
    const title = this.root.querySelector<HTMLElement>("#workshop-title");
    if (eyebrow !== null && title !== null) {
      if (mode === "field") {
        eyebrow.textContent = "FIELD WORKBENCH · BASIC HEALING";
        title.textContent = "Field Crafting";
      } else if (mode === "barbecue") {
        eyebrow.textContent = "THE CROOKED LANTERN · HEARTH";
        title.textContent = "Barbecue Grill";
      } else {
        eyebrow.textContent = "MOSSVALE SMITHY & BENCH";
        title.textContent = "Workshop";
      }
    }

    if (this.workshopOpen) {
      this.renderWorkshop();
      return;
    }

    this.setMenuOpen(false, false);
    this.setInventoryOpen(false, false);
    this.workshopOpen = true;
    this.workshopPanel.hidden = false;
    this.workshopPanel.setAttribute("aria-hidden", "false");
    this.workshopPanel.removeAttribute("inert");
    this.canvas.inert = true;
    this.renderWorkshop();
    this.workshopCloseButton.focus();
  }

  readonly closeWorkshop = (): void => {
    if (!this.workshopOpen) {
      return;
    }

    this.workshopOpen = false;
    this.workshopPanel.hidden = true;
    this.workshopPanel.setAttribute("aria-hidden", "true");
    this.workshopPanel.setAttribute("inert", "");
    this.canvas.inert = false;
    this.gameAudio.playUiConfirm();
    this.canvas.focus();
  };

  setInteractionPrompt = (prompt: string | null): void => {
    const visible = prompt !== null;
    this.interactionPrompt.hidden = !visible;
    if (visible) {
      this.interactionLabel.textContent = prompt;
    }
  };

  setIntroductionVisible(visible: boolean): void {
    this.introductionVisible = visible;
    this.menuButton.hidden =
      visible || this.characterCreatorOpen || this.mainMenuOpen || !this.dialoguePanel.hidden;
    this.inventoryButton.hidden =
      visible || this.characterCreatorOpen || this.mainMenuOpen || !this.dialoguePanel.hidden;
    this.playerStatusBar.hidden = visible || this.characterCreatorOpen || this.mainMenuOpen;
    this.worldClockPill.hidden = visible || this.characterCreatorOpen || this.mainMenuOpen;
    this.interactionPrompt.hidden = visible;
    this.questTracker.hidden = visible || this.characterCreatorOpen || this.mainMenuOpen;
  }

  private readonly toggleQuestTracker = (): void => {
    this.applyQuestCollapsed(!this.questCollapsed);
    try {
      window.localStorage.setItem(
        "qlab.quest-collapsed",
        String(this.questCollapsed),
      );
    } catch {
      // Ignore storage errors
    }
    this.gameAudio.playUiConfirm();
  };

  private applyQuestCollapsed(collapsed: boolean): void {
    this.questCollapsed = collapsed;
    this.questTracker.classList.toggle("is-collapsed", collapsed);
    this.questBody.hidden = collapsed;
    this.questToggleButton.textContent = collapsed ? "+" : "−";
    this.questToggleButton.setAttribute("aria-expanded", String(!collapsed));
    this.questToggleButton.setAttribute(
      "aria-label",
      collapsed ? "Expand field journal" : "Collapse field journal",
    );
  }

  updateQuestTracker(snapshot: StoryChapterSnapshot): void {
    this.questTracker.hidden = this.introductionVisible || this.characterCreatorOpen || this.mainMenuOpen;
    this.questTitle.textContent = snapshot.title;
    this.questProgress.textContent = snapshot.complete
      ? `CHAPTER ${snapshot.chapterNumber} COMPLETE`
      : `CH ${snapshot.chapterNumber} · ${snapshot.completedObjectives + 1} / ${snapshot.totalObjectives}`;
    this.questObjective.textContent =
      snapshot.objective?.description ??
      snapshot.nextChapterTeaser ??
      "Mossvale's folded mile is steady for now.";

    this.questLog.replaceChildren();
    if (snapshot.completedLog.length > 0) {
      for (const entry of snapshot.completedLog) {
        const li = document.createElement("li");
        li.textContent = `✓ ${entry}`;
        this.questLog.appendChild(li);
      }
      this.questLog.hidden = false;
    } else {
      this.questLog.hidden = true;
    }

    this.questSideStories.replaceChildren();
    for (const quest of snapshot.sideQuests) {
      const item = document.createElement("li");
      item.className = `quest-journal-entry is-${quest.status}`;
      const heading = document.createElement("strong");
      heading.textContent = `${quest.title} · ${quest.status === "complete" ? "COMPLETE" : "ACTIVE"}`;
      const detail = document.createElement("span");
      detail.textContent = quest.objective;
      item.append(heading, detail);
      this.questSideStories.appendChild(item);
    }
    this.questSideSection.hidden = snapshot.sideQuests.length === 0;

    this.questDiscoveries.replaceChildren();
    for (const discovery of snapshot.discoveries) {
      const item = document.createElement("li");
      item.className = "quest-journal-entry";
      const heading = document.createElement("strong");
      heading.textContent = discovery.title;
      const detail = document.createElement("span");
      detail.textContent = discovery.note;
      item.append(heading, detail);
      this.questDiscoveries.appendChild(item);
    }
    this.questDiscoverySection.hidden = snapshot.discoveries.length === 0;

    const completedClues = snapshot.optionalObjectives.filter((o) => o.complete);
    const nextClue = snapshot.optionalObjectives.find((o) => !o.complete);
    if (snapshot.optionalObjectives.length === 0) {
      this.questOptional.hidden = true;
      this.questOptional.textContent = "";
    } else if (nextClue !== undefined) {
      const prefix = nextClue.id.startsWith("side-")
        ? "Side quest · "
        : completedClues.length > 0
        ? `Other leads (${completedClues.length}/${snapshot.optionalObjectives.length}) · `
        : "Field lead · ";
      this.questOptional.textContent = `${prefix}${nextClue.description}`;
      this.questOptional.hidden = false;
    } else {
      this.questOptional.textContent = `All ${snapshot.optionalObjectives.length} field clues recorded`;
      this.questOptional.hidden = false;
    }
  }

  showMainMenu(hasCharacter: boolean, handlers: MainMenuHandlers): void {
    this.mainMenuHandlers = handlers;
    this.mainMenuStartButton.textContent = hasCharacter ? "CONTINUE JOURNEY" : "START GAME";
    this.mainMenuStatus.textContent = hasCharacter
      ? "Your traveler and trail notes are ready."
      : "Choose a name and travel coat before setting out.";
    this.setMainMenuVisible(true);
  }

  closeMainMenu(): void {
    this.returnToMainMenuAfterSettings = false;
    this.setMainMenuVisible(false);
  }

  openMainMenuSettings(): void {
    this.returnToMainMenuAfterSettings = true;
    this.setMainMenuVisible(false);
    this.setMenuOpen(true, false);
  }

  showCharacterCreator(
    initialProfile: CharacterProfile | null,
    previewForAppearance: (
      appearanceId: PlayerAppearanceId,
      capeId: CapeId | null,
    ) => HTMLCanvasElement,
    onAppearanceChange: (appearanceId: PlayerAppearanceId) => void,
    onCharacterCreated: (profile: CharacterProfile, capeId: CapeId | null) => void,
    initialCapeId: CapeId | null = this.equippedCapeId,
    onCapePreviewChange: (capeId: CapeId | null) => void = () => {},
    onCancel: () => void = () => {},
  ): void {
    if (this.characterCreatorOpen) {
      throw new Error("Character creation is already open.");
    }

    this.setMenuOpen(false, false);
    this.setInventoryOpen(false, false);
    this.setMainMenuVisible(false);
    this.previewForAppearance = previewForAppearance;
    this.onAppearanceChange = onAppearanceChange;
    this.onCapePreviewChange = onCapePreviewChange;
    this.onCharacterCreated = onCharacterCreated;
    this.onCharacterCancel = onCancel;
    this.initialCharacterProfile = initialProfile;
    this.initialCapeId = initialCapeId;
    this.selectedCapeId = initialCapeId;
    this.characterName.value = initialProfile?.name ?? "";
    this.characterCreatorTitle.textContent = initialProfile === null
      ? "Who comes to Mossvale?"
      : "Make this traveler yours";
    this.characterCreatorDescription.textContent = initialProfile === null
      ? "Choose a name and a travel coat. You can change your look before setting out."
      : "Try a different travel coat or one of the capes in your pack, then save your look.";
    this.characterFooterHint.textContent = initialProfile === null
      ? "Your name and appearance are saved with this browser's Mossvale save."
      : "Your existing progress stays safe while you change your look.";
    this.characterSubmitButton.textContent = initialProfile === null ? "BEGIN EXPLORING" : "SAVE APPEARANCE";
    this.selectedAppearance =
      initialProfile?.appearanceId ?? DEFAULT_APPEARANCE_ID;
    this.renderCharacterAppearances();
    this.renderCharacterCapes();
    this.selectAppearance(this.selectedAppearance);
    this.characterCreatorOpen = true;
    this.characterCreator.hidden = false;
    this.characterCreator.setAttribute("aria-hidden", "false");
    this.characterCreator.removeAttribute("inert");
    this.questTracker.hidden = true;
    this.characterError.hidden = true;
    this.menuButton.hidden = true;
    this.inventoryButton.hidden = true;
    this.canvas.inert = true;
    if (this.previewAnimationTimer !== null) window.clearInterval(this.previewAnimationTimer);
    this.previewAnimationTimer = window.setInterval(this.drawCharacterPreview, 90);
    this.characterName.focus();
  }

  closeCharacterCreator(): void {
    if (!this.characterCreatorOpen) {
      return;
    }

    this.characterCreatorOpen = false;
    this.characterCreator.hidden = true;
    this.characterCreator.setAttribute("aria-hidden", "true");
    this.characterCreator.setAttribute("inert", "");
    if (this.previewAnimationTimer !== null) {
      window.clearInterval(this.previewAnimationTimer);
      this.previewAnimationTimer = null;
    }
    this.canvas.inert = false;
    this.menuButton.hidden = this.introductionVisible || !this.dialoguePanel.hidden;
    this.inventoryButton.hidden =
      this.introductionVisible || !this.dialoguePanel.hidden;
    this.questTracker.hidden = this.introductionVisible;
    this.previewForAppearance = null;
    this.onAppearanceChange = null;
    this.onCapePreviewChange = null;
    this.onCharacterCreated = null;
    this.onCharacterCancel = null;
    this.previewSource = null;
    this.canvas.focus();
  }

  showCharacterCreatorError(message: string): void {
    this.characterError.textContent = message;
    this.characterError.hidden = false;
  }

  showDialogue(
    speaker: string,
    lines: readonly string[],
    onClose: () => void,
  ): void {
    if (lines.length === 0) {
      throw new Error("Dialogue requires at least one line.");
    }
    if (!this.dialoguePanel.hidden) {
      throw new Error("A dialogue is already open.");
    }

    this.setMenuOpen(false, false);
    this.dialogueLines = lines;
    this.dialogueIndex = 0;
    this.dialogueOnClose = onClose;
    this.dialogueReturnFocus =
      document.activeElement instanceof HTMLElement
        && this.root.contains(document.activeElement)
        ? document.activeElement
        : null;
    this.menuButton.hidden = true;
    this.inventoryButton.hidden = true;
    this.canvas.inert = true;
    this.dialogueSpeaker.textContent = speaker;
    this.dialoguePanel.hidden = false;
    this.renderDialogueLine();
    this.dialogueNext.focus();
  }

  showNotice(message: string): void {
    this.worldNotice.textContent = message;
    this.worldNotice.hidden = false;
    if (this.noticeTimer !== null) {
      window.clearTimeout(this.noticeTimer);
    }

    this.noticeTimer = window.setTimeout(() => {
      this.worldNotice.hidden = true;
      this.noticeTimer = null;
    }, 1900);
  }

  destroy(): void {
    if (this.previewAnimationTimer !== null) window.clearInterval(this.previewAnimationTimer);
    this.closeChestStorage(false);
    this.cancelInventoryDrag();
    this.unsubscribe();
    this.sfxUnsubscribe();
    this.ambientUnsubscribe();
    this.inventoryUnsubscribe();
    this.walletUnsubscribe?.();
    this.resizeObserver.disconnect();
    if (this.noticeTimer !== null) {
      window.clearTimeout(this.noticeTimer);
    }
    this.canvas.inert = false;
    this.characterForm.removeEventListener(
      "submit",
      this.submitCharacterProfile,
    );
    this.characterOptions.removeEventListener(
      "click",
      this.selectCharacterAppearance,
    );
    this.characterName.removeEventListener("input", this.clearCharacterError);
    this.menuButton.removeEventListener("click", this.toggleMenu);
    this.menuCloseButton.removeEventListener("click", this.closeMenuFromButton);
    this.inventoryButton.removeEventListener("click", this.toggleInventory);
    this.inventoryCloseButton.removeEventListener(
      "click",
      this.closeInventoryFromButton,
    );
    this.inventoryGrid.removeEventListener(
      "click",
      this.handleInventoryItemClick,
    );
    this.inventoryGrid.removeEventListener("dragstart", this.handleInventoryDragStart);
    this.inventoryGrid.removeEventListener("dragover", this.handleInventoryDragOver);
    this.inventoryGrid.removeEventListener("drop", this.handleInventoryDrop);
    this.inventoryGrid.removeEventListener("dragend", this.handleInventoryDragEnd);
    this.inventoryActionButton.removeEventListener("click", this.handleInventoryActionClick);
    this.splitStackButton.removeEventListener("click", this.handleSplitStack);
    this.discardStackButton.removeEventListener("click", this.handleDiscardStack);
    this.workshopCloseButton.removeEventListener("click", this.closeWorkshop);
    this.workshopRecipes.removeEventListener("click", this.handleWorkshopClick);
    this.shopCloseButton.removeEventListener("click", this.closeShop);
    this.shopOffers.removeEventListener("click", this.handleShopClick);
    this.enabledInput.removeEventListener("change", this.toggleMusic);
    this.soundEffectsEnabledInput.removeEventListener(
      "change",
      this.toggleSoundEffects,
    );
    this.volumeInput.removeEventListener("input", this.changeVolume);
    this.previousButton.removeEventListener("click", this.selectPreviousTrack);
    this.nextButton.removeEventListener("click", this.selectNextTrack);
    this.dialogueNext.removeEventListener("click", this.advanceDialogue);
    this.dialogueClose.removeEventListener("click", this.closeDialogue);
    document.removeEventListener("pointerdown", this.handleOutsidePointerDown);
    document.removeEventListener("dragover", this.handleInventoryDocumentDragOver);
    document.removeEventListener("drop", this.handleInventoryDocumentDrop);
    document.removeEventListener("keydown", this.handleKeyDown);
    this.root.remove();
  }

  private readonly toggleMenu = (): void => {
    this.setMenuOpen(!this.menuOpen, false);
    if (this.menuOpen) {
      this.soundtrack.unlockFromUserGesture();
      this.gameAudio.playUiConfirm();
    }
  };

  private readonly closeMenuFromButton = (): void => {
    this.setMenuOpen(false, true);
    this.gameAudio.playUiConfirm();
  };

  private readonly toggleInventory = (): void => {
    this.setInventoryOpen(!this.inventoryOpen, false);
    if (this.inventoryOpen) {
      this.gameAudio.playUiConfirm();
    }
  };

  private readonly closeInventoryFromButton = (): void => {
    this.setInventoryOpen(false, true);
    this.gameAudio.playUiConfirm();
  };

  private readonly handleInventoryItemClick = (event: Event): void => {
    if (!(event.target instanceof Element)) {
      return;
    }

    const itemButton = event.target.closest<HTMLButtonElement>(
      "[data-slot-index]",
    );
    const slotIndex = Number(itemButton?.dataset.slotIndex);
    const snapshot = this.inventory.getSnapshot();
    if (
      itemButton === null ||
      !Number.isInteger(slotIndex) ||
      slotIndex < 0 ||
      slotIndex >= snapshot.capacity ||
      snapshot.slots[slotIndex] === null
    ) {
      return;
    }

    this.selectedStackIndex = slotIndex;
    this.renderInventory(snapshot);
    this.gameAudio.playUiConfirm();
  };

  private readonly handleInventoryDragStart = (event: DragEvent): void => {
    if (!(event.target instanceof Element)) return;
    const itemButton = event.target.closest<HTMLButtonElement>(
      "button[data-slot-index]",
    );
    const slotIndex = Number(itemButton?.dataset.slotIndex);
    const stack = this.inventory.getSnapshot().slots[slotIndex];
    if (
      itemButton === null ||
      !Number.isInteger(slotIndex) ||
      slotIndex < 0 ||
      stack === null ||
      stack === undefined
    ) {
      event.preventDefault();
      return;
    }

    this.draggingSlotIndex = slotIndex;
    itemButton.classList.add("is-drag-source");
    this.inventoryPanel.classList.add("is-dragging");
    this.inventoryDiscardZone.hidden = false;
    this.inventoryDiscardZone.setAttribute("aria-hidden", "false");
    if (event.dataTransfer !== null) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(slotIndex));
      event.dataTransfer.setDragImage(
        itemButton,
        Math.floor(itemButton.offsetWidth / 2),
        Math.floor(itemButton.offsetHeight / 2),
      );
    }
  };

  private readonly handleInventoryDragOver = (event: DragEvent): void => {
    if (this.draggingSlotIndex === null || !(event.target instanceof Element)) return;
    const targetButton = event.target.closest<HTMLElement>("[data-slot-index]");
    if (targetButton === null) return;
    const targetIndex = Number(targetButton.dataset.slotIndex);
    if (!Number.isInteger(targetIndex)) return;
    event.preventDefault();
    if (event.dataTransfer !== null) event.dataTransfer.dropEffect = "move";

    const source = this.inventory.getSnapshot().slots[this.draggingSlotIndex];
    const destination = this.inventory.getSnapshot().slots[targetIndex];
    const canDrop =
      targetIndex !== this.draggingSlotIndex &&
      source !== null &&
      source !== undefined &&
      (destination === null ||
        destination === undefined ||
        destination.itemId !== source.itemId ||
        destination.quantity < getItemDefinition(source.itemId).maxStack);
    this.clearInventoryDropTargets();
    targetButton.classList.add(canDrop ? "is-drop-valid" : "is-drop-invalid");
  };

  private readonly handleInventoryDrop = (event: DragEvent): void => {
    if (this.draggingSlotIndex === null || !(event.target instanceof Element)) return;
    const targetButton = event.target.closest<HTMLElement>("[data-slot-index]");
    if (targetButton === null) return;
    event.preventDefault();
    event.stopPropagation();
    const targetIndex = Number(targetButton.dataset.slotIndex);
    if (!Number.isInteger(targetIndex)) return;
    this.commitInventorySlotMove(this.draggingSlotIndex, targetIndex);
  };

  private readonly handleInventoryDocumentDragOver = (event: DragEvent): void => {
    if (this.draggingSlotIndex === null) return;
    event.preventDefault();
    if (event.dataTransfer !== null) event.dataTransfer.dropEffect = "move";
    const target = event.target instanceof Node ? event.target : null;
    const inventoryWindow = this.inventoryPanel.querySelector<HTMLElement>(
      ".inventory-window",
    );
    const isDiscardTarget =
      target !== null &&
      (this.inventoryDiscardZone.contains(target) ||
        (inventoryWindow !== null && !inventoryWindow.contains(target)));
    this.inventoryDiscardZone.classList.toggle("is-drop-target", isDiscardTarget);
  };

  private readonly handleInventoryDocumentDrop = (event: DragEvent): void => {
    if (this.draggingSlotIndex === null) return;
    const target = event.target instanceof Node ? event.target : null;
    const inventoryWindow = this.inventoryPanel.querySelector<HTMLElement>(
      ".inventory-window",
    );
    if (
      target === null ||
      (inventoryWindow !== null && inventoryWindow.contains(target))
    ) {
      return;
    }
    event.preventDefault();
    const sourceIndex = this.draggingSlotIndex;
    const stack = this.inventory.getSnapshot().slots[sourceIndex];
    if (stack !== null && stack !== undefined) {
      this.discardInventorySlot(sourceIndex, stack.quantity);
    }
    this.cancelInventoryDrag();
  };

  private readonly handleInventoryDragEnd = (): void => {
    this.cancelInventoryDrag();
  };

  private commitInventorySlotMove(fromIndex: number, toIndex: number): void {
    const result = this.inventory.moveSlot(fromIndex, toIndex);
    this.cancelInventoryDrag();
    if (!result.ok) {
      const message = result.reason === "full"
        ? "That stack has no room for more items."
        : result.reason === "empty"
          ? "That slot is empty."
          : "Choose a different slot.";
      this.showNotice(message);
      return;
    }

    this.selectedStackIndex =
      result.action === "merge" && result.remainingQuantity > 0
        ? fromIndex
        : toIndex;
    this.renderInventory(this.inventory.getSnapshot());
    this.onEconomySave?.();
    this.gameAudio.playUiConfirm();
    const message = result.action === "move"
      ? "Moved item to the new slot."
      : result.action === "swap"
        ? "Swapped the two items."
        : result.remainingQuantity > 0
          ? `Merged ${result.movedQuantity}; ${result.remainingQuantity} remain in the original stack.`
          : `Merged ${result.movedQuantity} items.`;
    this.showNotice(message);
  }

  private discardInventorySlot(slotIndex: number, quantity: number): void {
    const stack = this.inventory.getSnapshot().slots[slotIndex];
    if (stack === null || stack === undefined) return;
    if (stack.instanceId !== undefined) {
      this.showNotice("Place this carried chest in your house or the world before moving it elsewhere.");
      return;
    }
    const definition = ITEM_DEFINITIONS[stack.itemId];
    if (
      ("weaponId" in definition && definition.weaponId === this.equippedWeaponId) ||
      ("capeId" in definition && definition.capeId === this.equippedCapeId)
    ) {
      this.showNotice("Unequip this equipment before discarding it.");
      return;
    }
    const amount = Math.max(1, Math.min(stack.quantity, Math.floor(quantity)));
    const warning =
      definition.category === "weapon" ||
      definition.category === "relic" ||
      definition.category === "cosmetic" ||
      stack.itemId === "creek_crystal"
        ? " This is rare or equipment."
        : "";
    if (!window.confirm(`Discard ${amount} ${definition.name}?${warning} This cannot be undone.`)) {
      return;
    }
    if (!this.inventory.removeFromSlot(slotIndex, amount).ok) {
      this.showNotice("That stack changed before it could be discarded. Try again.");
      return;
    }
    this.onEconomySave?.();
    this.gameAudio.playUiConfirm();
    this.showNotice(`Discarded ${amount} ${definition.name}.`);
  }

  private clearInventoryDropTargets(): void {
    this.inventoryGrid
      .querySelectorAll(".is-drop-valid, .is-drop-invalid, .is-drag-source")
      .forEach((element) =>
        element.classList.remove("is-drop-valid", "is-drop-invalid", "is-drag-source"),
      );
  }

  private cancelInventoryDrag(): void {
    this.draggingSlotIndex = null;
    this.inventoryPanel.classList.remove("is-dragging");
    this.inventoryDiscardZone.classList.remove("is-drop-target");
    this.inventoryDiscardZone.hidden = true;
    this.inventoryDiscardZone.setAttribute("aria-hidden", "true");
    this.clearInventoryDropTargets();
  }

  private readonly handleOutsidePointerDown = (event: PointerEvent): void => {
    if (!this.menuOpen || !(event.target instanceof Node)) {
      return;
    }

    if (
      !this.menuPanel.contains(event.target) &&
      !this.menuButton.contains(event.target)
    ) {
      this.setMenuOpen(false, false);
      this.gameAudio.playUiConfirm();
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (this.chestStorageUi !== null) {
      event.stopPropagation();
      if (event.key === "Escape" || event.key === "Tab") {
        event.preventDefault();
        this.closeChestStorage();
      }
      return;
    }
    if (event.key === "Escape" && this.chestPlacementActive && this.onCancelChestPlacement !== null) {
      event.preventDefault();
      event.stopPropagation();
      this.onCancelChestPlacement();
      return;
    }
    if (event.key === "Escape" && this.cookingExitHandler !== null) {
      event.preventDefault();
      event.stopPropagation();
      this.cookingExitHandler();
      return;
    }

    if (this.characterCreatorOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
      }
      return;
    }

    if (this.workshopOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.closeWorkshop();
      }
      return;
    }

    if (this.shopOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.closeShop();
      }
      return;
    }

    if (this.workshopOpen) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.closeWorkshop();
      }
      return;
    }

    if (this.inventoryOpen) {
      if (event.key === "Escape" || event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        this.setInventoryOpen(false, true);
        this.gameAudio.playUiConfirm();
      }
      return;
    }

    if (!this.dialoguePanel.hidden) {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        this.closeDialogue();
      } else if (
        event.key === "Enter" ||
        event.key === " " ||
        event.key.toLowerCase() === "e"
      ) {
        event.preventDefault();
        event.stopPropagation();
        this.advanceDialogue();
      }
      return;
    }

    if (
      event.key === "Tab" &&
      !this.menuOpen &&
      !this.introductionVisible
    ) {
      event.preventDefault();
      event.stopPropagation();
      this.setInventoryOpen(true, false);
      this.gameAudio.playUiConfirm();
      return;
    }

    if (
      event.key.toLowerCase() === "j" &&
      !this.menuOpen &&
      !this.introductionVisible
    ) {
      event.preventDefault();
      this.toggleQuestTracker();
      return;
    }

    if (event.key === "Escape" && this.menuButton.hidden) {
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (this.menuOpen) {
        this.setMenuOpen(false, true);
        this.gameAudio.playUiConfirm();
      } else {
        this.setMenuOpen(true, false);
        this.menuButton.focus();
        this.soundtrack.unlockFromUserGesture();
        this.gameAudio.playUiConfirm();
      }
    }
  };

  setCookingExitHandler(handler: (() => void) | null): void {
    this.cookingExitHandler = handler;
  }

  private keepInventoryFocusInside(event: KeyboardEvent): void {
    const focusable = Array.from(
      this.inventoryPanel.querySelectorAll<HTMLButtonElement>(
        "button:not(:disabled)",
      ),
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (first === undefined || last === undefined) {
      return;
    }

    const activeElement = document.activeElement;
    if (
      event.shiftKey &&
      (activeElement === first ||
        !this.inventoryPanel.contains(activeElement))
    ) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private readonly toggleMusic = (): void => {
    this.gameAudio.playUiConfirm();
    if (this.enabledInput.checked) {
      this.soundtrack.unlockFromUserGesture();
      this.soundtrack.setEnabled(true);
    } else {
      this.soundtrack.setEnabled(false);
    }
  };

  private readonly toggleSoundEffects = (): void => {
    this.gameAudio.setEnabled(this.soundEffectsEnabledInput.checked);
    this.gameAudio.playUiConfirm();
  };

  private readonly toggleAmbient = (): void => {
    this.gameAudio.unlockFromUserGesture();
    this.gameAudio.setAmbientEnabled(this.ambientEnabledInput.checked);
  };

  private readonly changeVolume = (): void => {
    this.soundtrack.unlockFromUserGesture();
    this.soundtrack.setVolume(Number(this.volumeInput.value));
  };

  private readonly changeSfxVolume = (): void => {
    this.gameAudio.unlockFromUserGesture();
    this.gameAudio.setVolume(Number(this.sfxVolumeInput.value));
  };

  private readonly changeAmbientVolume = (): void => {
    this.gameAudio.unlockFromUserGesture();
    this.gameAudio.setAmbientVolume(Number(this.ambientVolumeInput.value));
  };

  private readonly selectPreviousTrack = (): void => {
    this.soundtrack.unlockFromUserGesture();
    this.gameAudio.playUiConfirm();
    this.soundtrack.selectPrevious();
  };

  private readonly selectNextTrack = (): void => {
    this.soundtrack.unlockFromUserGesture();
    this.gameAudio.playUiConfirm();
    this.soundtrack.selectNext();
  };

  private readonly advanceDialogue = (): void => {
    if (this.dialogueIndex >= this.dialogueLines.length - 1) {
      this.closeDialogue();
      return;
    }

    this.gameAudio.playDialogueAdvance();
    this.dialogueIndex += 1;
    this.renderDialogueLine();
  };

  private readonly closeDialogue = (): void => {
    if (this.dialoguePanel.hidden) {
      return;
    }

    this.gameAudio.playUiConfirm();
    this.dialoguePanel.hidden = true;
    this.menuButton.hidden = this.introductionVisible || this.characterCreatorOpen;
    this.inventoryButton.hidden =
      this.introductionVisible || this.characterCreatorOpen;
    this.canvas.inert = false;
    this.dialogueLines = [];
    this.dialogueIndex = 0;
    const onClose = this.dialogueOnClose;
    this.dialogueOnClose = null;
    onClose?.();

    const focusTarget = this.dialogueReturnFocus;
    this.dialogueReturnFocus = null;
    if (focusTarget !== null && focusTarget.isConnected) {
      focusTarget.focus();
    } else {
      this.canvas.focus();
    }
  };

  private setMenuOpen(open: boolean, restoreFocus: boolean): void {
    if (this.menuOpen === open) {
      return;
    }

    this.menuOpen = open;
    this.menuButton.setAttribute("aria-expanded", String(open));
    this.menuButton.setAttribute(
      "aria-label",
      open ? "Close game menu" : "Open game menu",
    );
    this.menuPanel.setAttribute("aria-hidden", String(!open));
    this.menuPanel.classList.toggle("is-open", open);
    if (open) {
      this.menuPanel.removeAttribute("inert");
    } else {
      this.menuPanel.setAttribute("inert", "");
      if (restoreFocus) {
        this.menuButton.focus();
      }
      if (this.returnToMainMenuAfterSettings) {
        this.returnToMainMenuAfterSettings = false;
        this.setMainMenuVisible(true);
      }
    }
  }

  private setMainMenuVisible(open: boolean): void {
    this.mainMenuOpen = open;
    this.mainMenu.hidden = !open;
    this.mainMenu.setAttribute("aria-hidden", String(!open));
    if (open) {
      this.mainMenu.removeAttribute("inert");
      this.setMenuOpen(false, false);
      this.setInventoryOpen(false, false);
      this.menuButton.hidden = true;
      this.inventoryButton.hidden = true;
      this.playerStatusBar.hidden = true;
      this.worldClockPill.hidden = true;
      this.questTracker.hidden = true;
      this.interactionPrompt.hidden = true;
      this.canvas.inert = true;
      this.mainMenuStartButton.focus();
      return;
    }

    this.mainMenu.setAttribute("inert", "");
    this.canvas.inert = false;
    const controlsHidden = this.introductionVisible || this.characterCreatorOpen || !this.dialoguePanel.hidden;
    this.menuButton.hidden = controlsHidden;
    this.inventoryButton.hidden = controlsHidden;
    this.playerStatusBar.hidden = controlsHidden;
    this.worldClockPill.hidden = controlsHidden;
    this.questTracker.hidden = controlsHidden;
    this.canvas.focus();
  }

  private setInventoryOpen(open: boolean, restoreFocus: boolean): void {
    if (this.inventoryOpen === open) {
      return;
    }

    if (open) {
      this.setMenuOpen(false, false);
      this.inventoryReturnFocus =
        document.activeElement instanceof HTMLElement &&
        this.root.contains(document.activeElement)
          ? document.activeElement
          : null;
    } else {
      this.cancelInventoryDrag();
    }

    this.inventoryOpen = open;
    this.inventoryButton.setAttribute("aria-expanded", String(open));
    this.inventoryButton.setAttribute(
      "aria-label",
      open ? "Close inventory (Tab)" : "Open inventory (Tab)",
    );
    this.inventoryPanel.hidden = !open;
    this.inventoryPanel.setAttribute("aria-hidden", String(!open));
    if (open) {
      this.inventoryPanel.removeAttribute("inert");
      this.inventoryButton.setAttribute("inert", "");
      this.menuButton.setAttribute("inert", "");
      this.canvas.inert = true;
      const firstItem = this.inventoryGrid.querySelector<HTMLButtonElement>(
        "[data-slot-index]",
      );
      (firstItem ?? this.inventoryCloseButton).focus();
    } else {
      this.inventoryPanel.setAttribute("inert", "");
      this.inventoryButton.removeAttribute("inert");
      this.menuButton.removeAttribute("inert");
      this.canvas.inert = false;
      if (restoreFocus) {
        const focusTarget = this.inventoryReturnFocus;
        if (focusTarget !== null && focusTarget.isConnected) {
          focusTarget.focus();
        } else {
          this.inventoryButton.focus();
        }
      }
      this.inventoryReturnFocus = null;
    }
  }

  private readonly renderInventory = (
    snapshot: InventorySnapshot,
  ): void => {
    this.inventoryCount.textContent =
      `${snapshot.occupiedSlots} / ${snapshot.capacity}`;
    this.inventorySummary.textContent =
      `${snapshot.occupiedSlots}/${snapshot.capacity} slots · ${snapshot.totalItems} items`;

    const firstOccupiedIndex = snapshot.slots.findIndex((stack) => stack !== null);
    const selectedIndex =
      this.selectedStackIndex !== null &&
      snapshot.slots[this.selectedStackIndex] !== null
        ? this.selectedStackIndex
        : firstOccupiedIndex >= 0
          ? firstOccupiedIndex
          : null;
    const selectedStack =
      selectedIndex === null ? null : snapshot.slots[selectedIndex] ?? null;
    this.selectedStackIndex = selectedIndex;

    const fragment = document.createDocumentFragment();
    for (let index = 0; index < snapshot.capacity; index += 1) {
      const stack = snapshot.slots[index];
      if (stack === null || stack === undefined) {
        const emptySlot = document.createElement("button");
        emptySlot.type = "button";
        emptySlot.className = "inventory-slot is-empty";
        emptySlot.dataset.slotIndex = String(index);
        emptySlot.setAttribute("aria-label", `Empty slot ${index + 1}`);
        emptySlot.setAttribute("aria-pressed", "false");
        fragment.append(emptySlot);
      } else {
        fragment.append(
          this.createInventorySlot(stack, index, selectedIndex),
        );
      }
    }
    this.inventoryGrid.replaceChildren(fragment);

    if (selectedStack === null) {
      this.inventoryDetailIcon.className =
        "inventory-detail-icon is-empty";
      this.inventoryDetailIcon.replaceChildren();
      this.inventoryItemName.textContent = "Your pack is empty";
      this.inventoryItemQuantity.textContent = "";
      this.inventoryItemDescription.textContent =
        "Look for useful things along the paths and creek.";
      this.inventoryActionButton.hidden = true;
      this.inventoryQuantity.disabled = true;
      this.splitStackButton.disabled = true;
      this.discardStackButton.disabled = true;
      return;
    }

    const definition = ITEM_DEFINITIONS[selectedStack.itemId];
    const catMeta = ITEM_CATEGORY_META[definition.category];
    this.applyItemIcon(this.inventoryDetailIcon, selectedStack.itemId, "inventory-detail-icon");
    this.inventoryItemName.textContent = definition.name;
    this.inventoryItemQuantity.textContent =
      `${catMeta.badge} ${catMeta.label.toUpperCase()}  ·  QTY ${selectedStack.quantity}`;
    this.inventoryItemDescription.textContent = definition.description;
    this.inventoryQuantity.disabled = false;
    this.inventoryQuantity.max = String(selectedStack.quantity);
    if (Number(this.inventoryQuantity.value) > selectedStack.quantity) {
      this.inventoryQuantity.value = String(selectedStack.quantity);
    }
    this.splitStackButton.disabled = selectedStack.quantity < 2 || snapshot.occupiedSlots >= snapshot.capacity;
    const weaponEquipped = "weaponId" in definition && definition.weaponId === this.equippedWeaponId;
    const capeEquipped = "capeId" in definition && definition.capeId === this.equippedCapeId;
    const toolEquipped = selectedStack.itemId === "explorer_pick" && this.equippedToolId === "explorer_pick";
    const equipped = weaponEquipped || capeEquipped || toolEquipped;
    this.discardStackButton.disabled = equipped;
    this.discardStackButton.textContent = equipped ? "Equipped" : "Discard";

    if ("weaponId" in definition && definition.weaponId !== undefined) {
      const isEquipped = definition.weaponId === this.equippedWeaponId;
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = isEquipped;
      this.inventoryActionButton.textContent = isEquipped ? "EQUIPPED" : "EQUIP WEAPON";
    } else if ("capeId" in definition && definition.capeId !== undefined) {
      const isEquipped = definition.capeId === this.equippedCapeId;
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = this.onEquipCape === null;
      this.inventoryActionButton.textContent = isEquipped ? "UNEQUIP CAPE" : "EQUIP CAPE";
    } else if (selectedStack.itemId === "explorer_pick") {
      const isEquipped = this.equippedToolId === "explorer_pick";
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = this.onEquipTool === null;
      this.inventoryActionButton.textContent = isEquipped ? "UNEQUIP PICKAXE" : "EQUIP PICKAXE";
    } else if ("healAmount" in definition && definition.healAmount !== undefined) {
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = false;
      this.inventoryActionButton.textContent =
        selectedStack.itemId === "tavern_roast" || selectedStack.itemId === "spiced_skewer"
          ? "EAT FOOD"
          : selectedStack.itemId === "meadow_herb"
            ? "USE MINT"
            : selectedStack.itemId === "small_health_potion"
              ? "DRINK POTION"
              : "USE SALVE";
    } else if (selectedStack.itemId === "portable_workbench") {
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = false;
      this.inventoryActionButton.textContent = "OPEN WORKBENCH";
    } else if (selectedStack.itemId === "storage_chest") {
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = this.onPlaceStorageChest === null;
      this.inventoryActionButton.textContent = "PLACE CHEST";
    } else {
      this.inventoryActionButton.hidden = true;
    }

    if (this.workshopOpen) {
      this.renderWorkshop();
    }
  };

  private readonly handleInventoryActionClick = (): void => {
    const snapshot = this.inventory.getSnapshot();
    const stack =
      this.selectedStackIndex === null
        ? undefined
        : snapshot.slots[this.selectedStackIndex];
    if (stack === undefined || stack === null) {
      return;
    }

    const definition = ITEM_DEFINITIONS[stack.itemId];
    if ("weaponId" in definition && definition.weaponId !== undefined) {
      this.equipWeapon(definition.weaponId);
    } else if ("capeId" in definition && definition.capeId !== undefined) {
      const nextCape = definition.capeId === this.equippedCapeId ? null : definition.capeId;
      this.equippedCapeId = nextCape;
      this.onEquipCape?.(nextCape);
      this.gameAudio.playEquip();
      this.onEconomySave?.();
      this.showNotice(nextCape === null ? "Cape unequipped." : `${definition.name} equipped.`);
      this.renderInventory(this.inventory.getSnapshot());
    } else if (stack.itemId === "explorer_pick") {
      const nextTool = this.equippedToolId === "explorer_pick" ? null : "explorer_pick";
      this.setEquippedTool(nextTool);
      this.onEquipTool?.(nextTool);
      this.gameAudio.playEquip();
      this.onEconomySave?.();
      this.showNotice(nextTool === null
        ? "Ironwood Pickaxe unequipped."
        : "Ironwood Pickaxe equipped. Open a chest and choose Break chest with pickaxe to recover it.");
    } else if ("healAmount" in definition && definition.healAmount !== undefined) {
      if (
        stack.itemId === "herbal_salve" ||
        stack.itemId === "tavern_roast" ||
        stack.itemId === "spiced_skewer" ||
        stack.itemId === "meadow_herb" ||
        stack.itemId === "small_health_potion"
      ) {
        this.onUseSalve?.(stack.itemId);
      }
    } else if (stack.itemId === "portable_workbench") {
      this.gameAudio.playUiConfirm();
      this.openWorkshop("field");
    } else if (stack.itemId === "storage_chest") {
      if (this.onPlaceStorageChest === null || this.selectedStackIndex === null) return;
      const slotIndex = this.selectedStackIndex;
      this.setInventoryOpen(false, false);
      this.onPlaceStorageChest(slotIndex);
    }
  };

  private readonly handleSplitStack = (): void => {
    const index = this.selectedStackIndex;
    const stack = index === null ? undefined : this.inventory.getSnapshot().slots[index];
    if (index === null || stack === undefined || stack === null) return;
    const quantity = Math.floor(Number(this.inventoryQuantity.value));
    const result = this.inventory.splitSlot(index, quantity);
    if (!result.ok) {
      this.showNotice(result.reason === "full" ? "Your pack has no free slot for a split stack." : "Choose an amount smaller than the stack.");
      return;
    }
    this.gameAudio.playUiConfirm();
    this.onEconomySave?.();
    this.showNotice(`Moved ${quantity} ${getItemDefinition(stack.itemId).name} to a new slot.`);
  };

  private readonly handleDiscardStack = (): void => {
    const index = this.selectedStackIndex;
    const stack = index === null ? undefined : this.inventory.getSnapshot().slots[index];
    if (index === null || stack === undefined || stack === null) return;
    const quantity = Math.max(1, Math.min(stack.quantity, Math.floor(Number(this.inventoryQuantity.value) || 1)));
    this.discardInventorySlot(index, quantity);
  };

  private readonly handleShopClick = (event: Event): void => {
    if (!(event.target instanceof Element) || this.wallet === null) return;
    const button = event.target.closest<HTMLButtonElement>("[data-buy-offer]");
    const offerId = button?.dataset.buyOffer;
    if (offerId === undefined) return;
    if (this.shopMode === "tailor") {
      const result = purchaseTailorOffer(offerId, this.wallet, this.ownedCapeIds, this.ownedAppearanceIds);
      if (!result.ok) {
        this.showNotice(result.reason === "funds" ? "Jessie says good cloth takes time. Save a few more Bridge Marks." : "That piece is already yours.");
      } else {
        if (result.offer.kind === "cape") this.ownedCapeIds.add(result.offer.capeId);
        else this.ownedAppearanceIds.add(result.offer.appearanceId);
        this.onTailorPurchase?.(result.offer);
        this.onEconomySave?.();
        this.showNotice(`${result.offer.kind === "cape" ? getItemDefinition(result.offer.itemId).name : PLAYER_APPEARANCES[result.offer.appearanceId].label + " Coat"} is yours. Jessie wraps it carefully.`);
      }
      this.renderShop();
      return;
    }
    if (this.hasStoryEvent === null) return;
    const result = purchaseOffer(offerId, this.wallet, this.inventory, this.hasStoryEvent, this.equippedWeaponId);
    if (!result.ok) {
      const messages = {
        unknown_offer: "Bram cannot find that order.",
        locked: "Bram is holding this design until the road is safer.",
        owned: "You already own this weapon.",
        funds: "You need more Bridge Marks.",
        materials: "Bring Bram the listed materials first.",
        inventory_full: "Make room in your pack before buying.",
      };
      this.showNotice(messages[result.reason]);
      this.renderShop();
      return;
    }
    const weaponId = getItemDefinition(result.offer.itemId).weaponId;
    if (weaponId !== undefined) this.equipWeapon(weaponId);
    this.onEconomySave?.();
    this.showNotice(`${getItemDefinition(result.offer.itemId).name} purchased and equipped.`);
    this.renderShop();
  };

  private renderShop(): void {
    if (this.wallet === null) return;
    const balance = this.wallet.getSnapshot().balance;
    const fragment = document.createDocumentFragment();
    if (this.shopMode === "tailor") {
      for (const offer of JESSIE_TAILOR_OFFERS) {
        const cape = offer.kind === "cape" ? CAPE_DEFINITIONS[offer.capeId] : null;
        const owned = offer.kind === "cape" ? this.ownedCapeIds.has(offer.capeId) : this.ownedAppearanceIds.has(offer.appearanceId);
        const card = document.createElement("article");
        card.className = `shop-offer${owned ? " is-owned" : ""}`;
        const icon = document.createElement("span");
        if (offer.kind === "cape") this.applyItemIcon(icon, offer.itemId, "inventory-item-icon");
        else {
          icon.className = "character-appearance-swatch shop-offer-icon";
          icon.style.setProperty("--appearance-hair", PLAYER_APPEARANCES[offer.appearanceId].swatch.hair);
          icon.style.setProperty("--appearance-outfit", PLAYER_APPEARANCES[offer.appearanceId].swatch.outfit);
          icon.style.setProperty("--appearance-trim", PLAYER_APPEARANCES[offer.appearanceId].swatch.trim);
        }
        icon.classList.add("shop-offer-icon");
        const details = document.createElement("div"); details.className = "shop-offer-details";
        const name = document.createElement("h3"); name.textContent = offer.kind === "cape" ? cape!.name : `${PLAYER_APPEARANCES[offer.appearanceId].label} Coat`;
        const pitch = document.createElement("p"); pitch.textContent = offer.pitch;
        const price = document.createElement("p"); price.className = "shop-offer-requirements"; price.textContent = `◈ ${offer.price} Bridge Marks`;
        details.append(name, pitch, price);
        const buy = document.createElement("button"); buy.type = "button"; buy.dataset.buyOffer = offer.id;
        buy.textContent = owned ? "OWNED" : balance < offer.price ? "NEED MARKS" : "BUY";
        buy.disabled = owned || balance < offer.price;
        card.append(icon, details, buy); fragment.append(card);
      }
      this.shopOffers.replaceChildren(fragment);
      return;
    }
    if (this.hasStoryEvent === null) return;
    for (const offer of BRAM_SHOP_OFFERS) {
      const definition = getItemDefinition(offer.itemId);
      const weaponId = definition.weaponId;
      if (weaponId === undefined) throw new Error(`Shop offer ${offer.id} has no weapon definition.`);
      const weapon = getWeaponDefinition(weaponId);
      const owned = this.inventory.getSnapshot().stacks.some((stack) => stack.itemId === offer.itemId);
      const locked = offer.requiresEvent !== undefined && !this.hasStoryEvent(offer.requiresEvent);
      const materialsReady = offer.materials.every((material) => getItemCount(this.inventory, material.itemId) >= material.quantity);
      const card = document.createElement("article");
      card.className = `shop-offer${locked ? " is-locked" : ""}`;
      const icon = document.createElement("span");
      this.applyItemIcon(icon, offer.itemId, "inventory-item-icon");
      icon.classList.add("shop-offer-icon");
      const details = document.createElement("div");
      details.className = "shop-offer-details";
      const name = document.createElement("h3");
      name.textContent = definition.name;
      const stats = document.createElement("div");
      stats.className = "shop-offer-stats";
      const weaponStats = [
        { label: "DAMAGE", value: String(weapon.damage), detail: "Damage per basic hit." },
        { label: "POWER", value: String(Math.round(weapon.knockback * weapon.stagger)), detail: "Impact force applied on a hit." },
        { label: "REACH", value: String(weapon.range), detail: "Basic attack range in world units." },
      ];
      for (const stat of weaponStats) {
        const cell = document.createElement("span");
        cell.className = "shop-offer-stat";
        cell.title = stat.detail;
        const label = document.createElement("small");
        label.textContent = stat.label;
        const value = document.createElement("strong");
        value.textContent = stat.value;
        cell.append(label, value);
        stats.append(cell);
      }
      const skill = document.createElement("p");
      skill.className = "shop-offer-skill";
      skill.textContent = `G · ${weapon.ability.name} · ${weapon.ability.damage} skill damage · ${Math.ceil(weapon.ability.cooldownMs / 1000)}s recovery`;
      const pitch = document.createElement("p");
      pitch.textContent = offer.pitch;
      const requirements = document.createElement("p");
      requirements.className = "shop-offer-requirements";
      requirements.textContent = `◈ ${offer.price} Bridge Marks · ${offer.materials.map((entry) => `${entry.quantity} ${getItemDefinition(entry.itemId).name}`).join(" + ")}${locked ? " · Story locked" : ""}`;
      details.append(name, stats, skill, pitch, requirements);
      const buy = document.createElement("button");
      buy.type = "button";
      buy.dataset.buyOffer = offer.id;
      buy.textContent = owned ? "OWNED" : locked ? "LOCKED" : balance < offer.price ? "NEED MARKS" : !materialsReady ? "NEED MATERIALS" : "BUY & EQUIP";
      buy.disabled = owned || locked || balance < offer.price || !materialsReady;
      card.append(icon, details, buy);
      fragment.append(card);
    }
    this.shopOffers.replaceChildren(fragment);
  }

  private readonly handleWorkshopClick = (event: Event): void => {
    if (!(event.target instanceof Element)) {
      return;
    }

    const button = event.target.closest<HTMLButtonElement>("[data-craft-recipe]");
    const recipeId = button?.dataset.craftRecipe;
    if (button === null || recipeId === undefined) {
      return;
    }

    const result = craftRecipe(this.inventory, recipeId, this.hasStoryEvent ?? undefined);
    if (!result.ok) {
      this.showNotice(
        result.reason === "inventory_full"
          ? "Make room in your pack before crafting."
          : result.reason === "locked"
            ? "Bram has not shown you that recipe yet."
            : "Missing ingredients for this recipe.",
      );
      return;
    }

    const craftedDef = ITEM_DEFINITIONS[result.recipe.resultItemId];
    this.gameAudio.playCraftSuccess();
    this.showNotice(`Crafted ${craftedDef.name}!`);
    if ("weaponId" in craftedDef && craftedDef.weaponId !== undefined) {
      this.equipWeapon(craftedDef.weaponId);
    }
    this.onCraftItem?.(result.recipe.resultItemId);
    this.renderWorkshop();
  };

  private equipWeapon(weaponId: WeaponId): void {
    if (weaponId === this.equippedWeaponId) return;
    this.onEquipWeapon?.(weaponId);
    this.gameAudio.playEquip();
  }

  private renderWorkshop(): void {
    const fragment = document.createDocumentFragment();
    const visibleRecipes = WORKSHOP_RECIPES.filter((recipe) => {
      if (recipe.requiresEvent !== undefined && !this.hasStoryEvent?.(recipe.requiresEvent)) {
        return false;
      }
      if (this.workshopMode === "field") {
        return recipe.fieldCraftable === true;
      }
      if (this.workshopMode === "barbecue") {
        return recipe.barbecueOnly === true;
      }
      return recipe.barbecueOnly !== true;
    });

    for (const recipe of visibleRecipes) {
      const resultDef = ITEM_DEFINITIONS[recipe.resultItemId];
      const catMeta = ITEM_CATEGORY_META[resultDef.category];
      const craftable = canCraftRecipe(this.inventory, recipe);

      const card = document.createElement("div");
      card.className = "workshop-recipe-card";

      const preview = document.createElement("div");
      preview.className = "workshop-recipe-preview";
      preview.setAttribute("aria-hidden", "true");
      const previewIcon = document.createElement("span");
      this.applyItemIcon(previewIcon, recipe.resultItemId, "inventory-item-icon");
      preview.append(previewIcon);

      const info = document.createElement("div");
      info.className = "workshop-recipe-info";

      const header = document.createElement("div");
      header.className = "workshop-recipe-header";

      const title = document.createElement("h3");
      title.textContent = resultDef.name;

      const badge = document.createElement("span");
      badge.className = "item-category-badge";
      badge.textContent = `${catMeta.badge} ${catMeta.label}`;

      header.append(title, badge);

      const summary = document.createElement("p");
      summary.className = "workshop-recipe-summary";
      summary.textContent = recipe.summary;

      const ingredients = document.createElement("div");
      ingredients.className = "workshop-recipe-ingredients";
      recipe.ingredients.forEach((ing) => {
        const ingDef = ITEM_DEFINITIONS[ing.itemId];
        const have = getItemCount(this.inventory, ing.itemId);
        const chip = document.createElement("span");
        chip.className =
          have >= ing.quantity
            ? "workshop-ingredient-chip is-ready"
            : "workshop-ingredient-chip";
        const dot = document.createElement("span");
        this.applyItemIcon(dot, ing.itemId, "workshop-ingredient-dot");
        dot.setAttribute("aria-hidden", "true");
        const text = document.createElement("span");
        text.textContent = `${ingDef.name} ${have}/${ing.quantity}`;
        chip.append(dot, text);
        ingredients.append(chip);
      });

      info.append(header, summary, ingredients);

      const button = document.createElement("button");
      button.type = "button";
      button.className = "workshop-craft-button";
      button.dataset.craftRecipe = recipe.id;
      button.disabled = !craftable;
      button.textContent = this.workshopMode === "barbecue" ? "GRILL" : "CRAFT";

      card.append(preview, info, button);
      fragment.append(card);
    }
    this.workshopRecipes.replaceChildren(fragment);
  }

  private renderCharacterAppearances(): void {
    const fragment = document.createDocumentFragment();
    PLAYER_APPEARANCE_IDS.filter((id) => this.ownedAppearanceIds.has(id)).forEach((appearanceId) => {
      const appearance = PLAYER_APPEARANCES[appearanceId];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "character-appearance-choice";
      button.dataset.appearanceId = appearanceId;
      button.setAttribute("aria-pressed", "false");
      button.setAttribute(
        "aria-label",
        `${appearance.label}: ${appearance.description}`,
      );
      button.style.setProperty("--appearance-hair", appearance.swatch.hair);
      button.style.setProperty("--appearance-outfit", appearance.swatch.outfit);
      button.style.setProperty("--appearance-trim", appearance.swatch.trim);

      const swatch = document.createElement("span");
      swatch.className = "character-appearance-swatch";
      swatch.setAttribute("aria-hidden", "true");
      const label = document.createElement("span");
      label.textContent = appearance.label;
      button.append(swatch, label);
      fragment.append(button);
    });

    this.characterOptions.replaceChildren(fragment);
  }

  private readonly selectCharacterAppearance = (event: Event): void => {
    if (!(event.target instanceof Element)) {
      return;
    }

    const button = event.target.closest<HTMLButtonElement>(
      "[data-appearance-id]",
    );
    const appearanceId = button?.dataset.appearanceId;
    if (button === null || appearanceId === undefined) {
      return;
    }

    if (!isPlayerAppearanceId(appearanceId)) {
      return;
    }

    this.selectAppearance(appearanceId);
  };

  private selectAppearance(appearanceId: PlayerAppearanceId): void {
    this.selectedAppearance = appearanceId;
    this.characterOptions
      .querySelectorAll<HTMLButtonElement>("[data-appearance-id]")
      .forEach((button) => {
        button.setAttribute(
          "aria-pressed",
          String(button.dataset.appearanceId === appearanceId),
        );
      });
    this.characterAppearanceDescription.textContent =
      PLAYER_APPEARANCES[appearanceId].description;

    this.previewSource = this.previewForAppearance?.(appearanceId, this.selectedCapeId) ?? null;
    this.previewStartedAt = performance.now();
    this.drawCharacterPreview();
    this.onAppearanceChange?.(appearanceId);
  }

  private readonly selectCharacterCape = (event: MouseEvent): void => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>("[data-cape-id]");
    if (button === null) return;
    const rawCapeId = button.dataset.capeId;
    const capeId = rawCapeId === "" ? null : rawCapeId as CapeId;
    if (capeId !== null && !Object.prototype.hasOwnProperty.call(CAPE_DEFINITIONS, capeId)) return;
    const ownedCapeIds = this.getOwnedCapeIds();
    if (capeId !== null && !ownedCapeIds.has(capeId)) return;
    this.selectedCapeId = capeId;
    this.characterCapes.querySelectorAll<HTMLButtonElement>("[data-cape-id]").forEach((option) => {
      option.setAttribute("aria-pressed", String(option.dataset.capeId === (capeId ?? "")));
    });
    this.characterCapeDescription.textContent = capeId === null
      ? "A clear, familiar travel coat."
      : `${CAPE_DEFINITIONS[capeId].name} · animated pack artwork`;
    this.previewSource = this.previewForAppearance?.(this.selectedAppearance, capeId) ?? null;
    this.previewStartedAt = performance.now();
    this.drawCharacterPreview();
    this.onCapePreviewChange?.(capeId);
  };

  private getOwnedCapeIds(): Set<CapeId> {
    const owned = new Set(this.ownedCapeIds);
    this.inventory.getSnapshot().slots.forEach((stack) => {
      if (stack === null) return;
      const definition = ITEM_DEFINITIONS[stack.itemId];
      if ("capeId" in definition && definition.capeId !== undefined) owned.add(definition.capeId);
    });
    return owned;
  }

  private renderCharacterCapes(): void {
    const ownedCapeIds = this.getOwnedCapeIds();
    if (this.selectedCapeId !== null && !ownedCapeIds.has(this.selectedCapeId)) {
      this.selectedCapeId = null;
    }
    const options: Array<{ id: CapeId | null; label: string }> = [
      { id: null, label: "No cape" },
      ...Array.from(ownedCapeIds, (id) => ({ id, label: CAPE_DEFINITIONS[id].name })),
    ];
    this.characterCapes.replaceChildren();
    for (const option of options) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "character-cape-choice";
      button.dataset.capeId = option.id ?? "";
      button.setAttribute("aria-pressed", String(option.id === this.selectedCapeId));
      button.textContent = option.label;
      this.characterCapes.append(button);
    }
    this.characterCapeDescription.textContent = this.selectedCapeId === null
      ? "A clear, familiar travel coat."
      : `${CAPE_DEFINITIONS[this.selectedCapeId].name} · animated pack artwork`;
  }

  private readonly drawCharacterPreview = (): void => {
    const source = this.previewSource;
    if (source === null) return;
    const elapsed = Math.max(0, performance.now() - this.previewStartedAt);
    let frame = 0;
    if (this.selectedCapeId !== null) {
      const durations = CAPE_DEFINITIONS[this.selectedCapeId].frameDurationsMs;
      const cycle = durations.reduce((sum, duration) => sum + duration, 0);
      let inCycle = elapsed % cycle;
      while (frame < durations.length - 1 && inCycle >= (durations[frame] ?? 130)) {
        inCycle -= durations[frame] ?? 130;
        frame += 1;
      }
    } else {
      frame = Math.floor(elapsed / 360) % 4;
    }
    frame = Math.min(frame, Math.floor(source.width / 64) - 1);
    this.characterPreviewContext.imageSmoothingEnabled = false;
    this.characterPreviewContext.clearRect(0, 0, this.characterPreview.width, this.characterPreview.height);
    this.characterPreviewContext.drawImage(source, frame * 64, 0, 64, 64, 0, 0, this.characterPreview.width, this.characterPreview.height);
  };

  private readonly cancelCharacterCreator = (): void => {
    if (this.initialCharacterProfile !== null) {
      this.onAppearanceChange?.(this.initialCharacterProfile.appearanceId);
    }
    this.onCapePreviewChange?.(this.initialCapeId);
    const onCancel = this.onCharacterCancel;
    this.closeCharacterCreator();
    onCancel?.();
  };

  private readonly submitCharacterProfile = (event: SubmitEvent): void => {
    event.preventDefault();
    const name = normalizeCharacterName(this.characterName.value);
    if (name === null) {
      this.showCharacterCreatorError(
        "Use 1–16 letters or numbers, spaces, apostrophes, or hyphens. Names must start and end with a letter or number.",
      );
      this.characterName.focus();
      return;
    }

    this.characterError.hidden = true;
    this.onCharacterCreated?.(
      createCharacterProfile(name, this.selectedAppearance),
      this.selectedCapeId,
    );
  };

  private readonly clearCharacterError = (): void => {
    this.characterError.hidden = true;
  };

  private createInventorySlot(
    stack: InventoryStack,
    slotIndex: number,
    selectedIndex: number | null,
  ): HTMLButtonElement {
    const definition = ITEM_DEFINITIONS[stack.itemId];
    const button = document.createElement("button");
    button.type = "button";
    button.className = "inventory-slot";
    button.draggable = true;
    button.dataset.slotIndex = String(slotIndex);
    button.dataset.category = definition.category;
    const isEquipped =
      ("weaponId" in definition && definition.weaponId === this.equippedWeaponId) ||
      ("capeId" in definition && definition.capeId === this.equippedCapeId);
    if (isEquipped) button.classList.add("is-equipped");
    const itemTooltip = `${definition.name} · quantity ${stack.quantity}${isEquipped ? " · equipped" : ""}`;
    button.title = itemTooltip;
    button.setAttribute(
      "aria-label",
      `${definition.name}, quantity ${stack.quantity}${isEquipped ? ", equipped" : ""}`,
    );
    button.setAttribute(
      "aria-pressed",
      String(slotIndex === selectedIndex),
    );

    const icon = document.createElement("span");
    this.applyItemIcon(icon, stack.itemId, "inventory-item-icon");
    icon.setAttribute("aria-hidden", "true");

    const label = document.createElement("span");
    label.className = "inventory-slot-name";
    label.textContent = definition.name;

    const quantity = document.createElement("span");
    quantity.className = "inventory-slot-quantity";
    quantity.textContent = String(stack.quantity);

    button.append(icon, label, quantity);
    if (isEquipped) {
      const equippedBadge = document.createElement("span");
      equippedBadge.className = "inventory-slot-equipped";
      equippedBadge.textContent = "E";
      equippedBadge.setAttribute("aria-hidden", "true");
      button.append(equippedBadge);
    }
    return button;
  }

  private renderStorageGrid(
    grid: HTMLElement,
    snapshot: InventorySnapshot,
    side: "player" | "chest",
    state: ChestStorageUiState,
  ): void {
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < snapshot.capacity; index += 1) {
      const stack = snapshot.slots[index];
      const button = document.createElement("button");
      button.type = "button";
      button.className = "inventory-slot";
      button.dataset.storageSide = side;
      button.dataset.storageIndex = String(index);
      button.draggable = stack !== null && stack !== undefined;
      if (stack === null || stack === undefined) {
        button.classList.add("is-empty");
        button.setAttribute("aria-label", `Empty slot ${index + 1}`);
      } else {
        const definition = ITEM_DEFINITIONS[stack.itemId];
        button.setAttribute("aria-pressed", String(state.selected?.side === side && state.selected.index === index));
        button.setAttribute("aria-label", `${definition.name}, quantity ${stack.quantity}`);
        button.title = `${definition.name} · ${stack.quantity}`;
        const icon = document.createElement("span");
        this.applyItemIcon(icon, stack.itemId, "inventory-item-icon");
        icon.setAttribute("aria-hidden", "true");
        const label = document.createElement("span");
        label.className = "inventory-slot-name";
        label.textContent = definition.name;
        const quantity = document.createElement("span");
        quantity.className = "inventory-slot-quantity";
        quantity.textContent = String(stack.quantity);
        button.append(icon, label, quantity);
      }
      fragment.append(button);
    }
    grid.replaceChildren(fragment);
  }

  private applyItemIcon(
    target: HTMLElement,
    itemId: ItemId,
    baseClass: string,
  ): void {
    const def = ITEM_DEFINITIONS[itemId];
    const url = getItemIconUrl(itemId);
    if (url !== null) {
      target.className = `${baseClass} has-sprite-icon${itemId === "small_health_potion" ? " animated-icon-crop" : ""}`;
      const img = document.createElement("img");
      img.className = "item-sprite-img";
      if (itemId === "small_health_potion") img.classList.add("item-sprite-img--small-health-potion");
      img.src = url;
      img.alt = "";
      target.replaceChildren(img);
    } else {
      target.className = `${baseClass} inventory-item-icon--${def.iconClass}`;
      target.replaceChildren();
    }
  }

  private renderDialogueLine(): void {
    const line = this.dialogueLines[this.dialogueIndex];
    if (line === undefined) {
      throw new Error(`Dialogue line ${this.dialogueIndex} is missing.`);
    }

    this.dialogueText.textContent = line;
    this.dialogueProgress.textContent =
      `${this.dialogueIndex + 1} / ${this.dialogueLines.length}`;
    this.dialogueNext.textContent =
      this.dialogueIndex === this.dialogueLines.length - 1 ? "Close" : "Continue";
  }

  private readonly updateAudioControls = (
    snapshot: ReturnType<SoundtrackController["getSnapshot"]>,
  ): void => {
    this.trackLabel.textContent =
      `${snapshot.currentIndex + 1} / ${snapshot.trackCount} · ${snapshot.trackTitle}`;
    this.musicStatus.textContent =
      snapshot.error ??
      (snapshot.status === "locked"
        ? "Starts after a game-menu or audio-control gesture."
        : snapshot.status === "loading"
          ? "Loading soundtrack…"
          : snapshot.status === "error"
            ? "No playable tracks are available."
            : "");
    this.enabledInput.checked = snapshot.enabled;
    this.volumeInput.value = String(snapshot.volume);
    this.volumeValue.textContent = `${Math.round(snapshot.volume * 100)}%`;
    this.previousButton.disabled = snapshot.trackCount < 2;
    this.nextButton.disabled = snapshot.trackCount < 2;
  };

  private readonly updateSfxControls = (
    snapshot: ReturnType<GameAudioController["getSnapshot"]>,
  ): void => {
    this.soundEffectsEnabledInput.checked = snapshot.enabled;
    this.sfxVolumeInput.value = String(snapshot.volume);
    this.sfxVolumeValue.textContent = `${Math.round(snapshot.volume * 100)}%`;
  };

  private readonly updateAmbientControls = (
    snapshot: ReturnType<GameAudioController["getAmbientSnapshot"]>,
  ): void => {
    this.ambientEnabledInput.checked = snapshot.enabled;
    this.ambientVolumeInput.value = String(snapshot.volume);
    this.ambientVolumeValue.textContent = `${Math.round(snapshot.volume * 100)}%`;
  };

  private readonly positionOverlay = (): void => {
    const canvasBounds = this.canvas.getBoundingClientRect();
    const hostBounds = this.host.getBoundingClientRect();
    const scaleX = canvasBounds.width / this.logicalWidth;
    const scaleY = canvasBounds.height / this.logicalHeight;

    this.root.style.left = `${canvasBounds.left - hostBounds.left}px`;
    this.root.style.top = `${canvasBounds.top - hostBounds.top}px`;
    this.root.style.width = `${canvasBounds.width}px`;
    this.root.style.height = `${canvasBounds.height}px`;
    this.stage.style.transform = `scale(${scaleX}, ${scaleY})`;
  };

  private getRequiredElement<T extends HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (element === null) {
      throw new Error(`The game HUD is missing the required element "${selector}".`);
    }

    return element;
  }
}
