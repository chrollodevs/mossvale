import { GameAudioController } from "../audio/GameAudioController";
import { SoundtrackController } from "../audio/SoundtrackController";
import type { PlayerCombatSnapshot } from "../systems/CombatMath";
import {
  WORKSHOP_RECIPES,
  canCraftRecipe,
  craftRecipe,
  getItemCount,
} from "../systems/CraftingSystem";
import {
  ITEM_CATEGORY_META,
  ITEM_DEFINITIONS,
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

const HUD_MARKUP = `
  <div class="game-hud-stage">
    <div class="interaction-prompt" data-interaction-prompt role="status" aria-live="polite" hidden>
      <kbd>E</kbd>
      <span data-interaction-label></span>
    </div>

    <button class="inventory-button" type="button" aria-label="Open inventory (Tab)" aria-expanded="false" aria-controls="inventory-panel">
      PACK <span data-inventory-count>0 / 16</span>
    </button>
    <div class="player-status-bar" data-player-status hidden>
      <div class="status-hp-track" aria-label="Health">
        <div class="status-hp-fill" data-hp-fill></div>
        <span class="status-hp-text" data-hp-text>100 / 100</span>
      </div>
      <span class="status-weapon-pill" data-equipped-weapon>Ashwood Staff</span>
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
        <h2 data-quest-title></h2>
        <ul class="quest-completed-log" data-quest-log hidden></ul>
        <p data-quest-objective></p>
        <p class="quest-optional" data-quest-optional></p>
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
            <canvas data-character-preview width="96" height="128" aria-label="Selected character preview"></canvas>
            <span>YOUR TRAVELER</span>
          </div>
          <div class="character-creator-fields">
            <label class="character-name-field" for="character-name">
              <span>NAME</span>
              <input id="character-name" data-character-name type="text" maxlength="32" autocomplete="nickname" placeholder="e.g. Rowan" required />
            </label>
            <fieldset class="character-appearance-field">
              <legend>TRAVEL COAT</legend>
              <div class="character-appearance-options" data-character-options></div>
              <p data-character-appearance-description></p>
            </fieldset>
          </div>
        </div>
        <p class="character-creator-error" data-character-error role="alert" hidden></p>
        <footer class="character-creator-footer">
          <span>Your name is only saved for this browser session.</span>
          <button type="submit" data-character-submit>BEGIN EXPLORING</button>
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
            <span class="inventory-detail-icon" data-inventory-detail-icon aria-hidden="true"></span>
            <p class="inventory-detail-label">SELECTED FIND</p>
            <h3 data-inventory-item-name>Your pack is empty</h3>
            <p class="inventory-detail-quantity" data-inventory-item-quantity></p>
            <p class="inventory-detail-description" data-inventory-item-description>
              Look for useful things along the paths and creek.
            </p>
            <button class="inventory-action-button" type="button" data-inventory-action hidden></button>
          </aside>
        </div>
        <footer class="inventory-footer">
          <span>Gather with <kbd>E</kbd> · Heal with <kbd>Q</kbd></span>
          <span>Close with <kbd>Tab</kbd> or <kbd>Esc</kbd></span>
        </footer>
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
        <p class="music-status" data-music-status role="status" aria-live="polite"></p>
      </section>

      <details class="menu-section menu-disclosure">
        <summary>Controls</summary>
        <dl class="menu-controls">
          <div><dt>Move</dt><dd>WASD / Arrows</dd></div>
          <div><dt>Sprint</dt><dd>Hold Shift</dd></div>
          <div><dt>Attack</dt><dd>Space / Click</dd></div>
          <div><dt>Use Salve</dt><dd>Q</dd></div>
          <div><dt>Interact</dt><dd>E</dd></div>
          <div><dt>Inventory</dt><dd>Tab</dd></div>
          <div><dt>Menu / back</dt><dd>Escape</dd></div>
        </dl>
      </details>

      <details class="menu-section menu-disclosure">
        <summary>Settings</summary>
        <p class="menu-note">Progress saves automatically to this browser.</p>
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
  private readonly inventoryButton: HTMLButtonElement;
  private readonly inventoryPanel: HTMLElement;
  private readonly inventoryCloseButton: HTMLButtonElement;
  private readonly inventoryGrid: HTMLElement;
  private readonly inventoryCount: HTMLElement;
  private readonly inventorySummary: HTMLElement;
  private readonly inventoryItemName: HTMLElement;
  private readonly inventoryItemQuantity: HTMLElement;
  private readonly inventoryItemDescription: HTMLElement;
  private readonly inventoryDetailIcon: HTMLElement;
  private readonly inventoryActionButton: HTMLButtonElement;
  private readonly playerStatusBar: HTMLElement;
  private readonly worldClockPill: HTMLElement;
  private readonly newGameButton: HTMLButtonElement;
  private readonly hpFill: HTMLElement;
  private readonly hpText: HTMLElement;
  private readonly equippedWeaponLabel: HTMLElement;
  private readonly workshopPanel: HTMLElement;
  private readonly workshopCloseButton: HTMLButtonElement;
  private readonly workshopRecipes: HTMLElement;
  private readonly worldNotice: HTMLElement;
  private readonly questTracker: HTMLElement;
  private readonly questBody: HTMLElement;
  private readonly questToggleButton: HTMLButtonElement;
  private readonly questProgress: HTMLElement;
  private readonly questTitle: HTMLElement;
  private readonly questLog: HTMLElement;
  private readonly questObjective: HTMLElement;
  private readonly questOptional: HTMLElement;
  private readonly characterCreator: HTMLElement;
  private readonly characterForm: HTMLFormElement;
  private readonly characterName: HTMLInputElement;
  private readonly characterOptions: HTMLElement;
  private readonly characterAppearanceDescription: HTMLElement;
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
  private readonly enabledInput: HTMLInputElement;
  private readonly soundEffectsEnabledInput: HTMLInputElement;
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
  private readonly inventoryUnsubscribe: () => void;
  private menuOpen = false;
  private inventoryOpen = false;
  private workshopOpen = false;
  private workshopMode: "workshop" | "field" | "barbecue" = "workshop";
  private questCollapsed = false;
  private selectedStackIndex: number | null = null;
  private equippedWeaponId: WeaponId = "ashwood_staff";
  private onEquipWeapon: ((weaponId: WeaponId) => void) | null = null;
  private onUseSalve: ((itemId?: "herbal_salve" | "tavern_roast" | "spiced_skewer" | "meadow_herb") => void) | null = null;
  private onCraftItem: ((itemId: ItemId) => void) | null = null;
  private onNewGame: (() => void) | null = null;
  private inventoryReturnFocus: HTMLElement | null = null;
  private noticeTimer: number | null = null;
  private characterCreatorOpen = false;
  private selectedAppearance: PlayerAppearanceId = DEFAULT_APPEARANCE_ID;
  private previewForAppearance: ((appearanceId: PlayerAppearanceId) => HTMLCanvasElement) | null =
    null;
  private onAppearanceChange: ((appearanceId: PlayerAppearanceId) => void) | null =
    null;
  private onCharacterCreated: ((profile: CharacterProfile) => void) | null =
    null;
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
    this.inventoryButton =
      this.getRequiredElement<HTMLButtonElement>(".inventory-button");
    this.inventoryPanel =
      this.getRequiredElement<HTMLElement>("[data-inventory-panel]");
    this.inventoryCloseButton =
      this.getRequiredElement<HTMLButtonElement>("[data-inventory-close]");
    this.inventoryGrid =
      this.getRequiredElement<HTMLElement>("[data-inventory-grid]");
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
    this.playerStatusBar =
      this.getRequiredElement<HTMLElement>("[data-player-status]");
    this.worldClockPill =
      this.getRequiredElement<HTMLElement>("[data-world-clock]");
    this.newGameButton =
      this.getRequiredElement<HTMLButtonElement>("[data-new-game]");
    this.hpFill = this.getRequiredElement<HTMLElement>("[data-hp-fill]");
    this.hpText = this.getRequiredElement<HTMLElement>("[data-hp-text]");
    this.equippedWeaponLabel =
      this.getRequiredElement<HTMLElement>("[data-equipped-weapon]");
    this.workshopPanel =
      this.getRequiredElement<HTMLElement>("[data-workshop-panel]");
    this.workshopCloseButton =
      this.getRequiredElement<HTMLButtonElement>("[data-workshop-close]");
    this.workshopRecipes =
      this.getRequiredElement<HTMLElement>("[data-workshop-recipes]");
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
    this.characterCreator =
      this.getRequiredElement<HTMLElement>("[data-character-creator]");
    this.characterForm =
      this.getRequiredElement<HTMLFormElement>("[data-character-form]");
    this.characterName =
      this.getRequiredElement<HTMLInputElement>("[data-character-name]");
    this.characterOptions =
      this.getRequiredElement<HTMLElement>("[data-character-options]");
    this.characterAppearanceDescription =
      this.getRequiredElement<HTMLElement>(
        "[data-character-appearance-description]",
      );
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
    this.enabledInput =
      this.getRequiredElement<HTMLInputElement>("[data-music-enabled]");
    this.soundEffectsEnabledInput = this.getRequiredElement<HTMLInputElement>(
      "[data-sound-effects-enabled]",
    );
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
    this.inventoryPanel.setAttribute("inert", "");
    this.workshopPanel.setAttribute("inert", "");
    this.host.append(this.root);
    this.menuButton.addEventListener("click", this.toggleMenu);
    this.menuCloseButton.addEventListener("click", this.closeMenuFromButton);
    this.inventoryButton.addEventListener("click", this.toggleInventory);
    this.inventoryCloseButton.addEventListener(
      "click",
      this.closeInventoryFromButton,
    );
    this.inventoryGrid.addEventListener("click", this.handleInventoryItemClick);
    this.inventoryActionButton.addEventListener(
      "click",
      this.handleInventoryActionClick,
    );
    this.workshopCloseButton.addEventListener("click", this.closeWorkshop);
    this.workshopRecipes.addEventListener("click", this.handleWorkshopClick);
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
    this.enabledInput.addEventListener("change", this.toggleMusic);
    this.soundEffectsEnabledInput.addEventListener("change", this.toggleSoundEffects);
    this.volumeInput.addEventListener("input", this.changeVolume);
    this.sfxVolumeInput.addEventListener("input", this.changeSfxVolume);
    this.previousButton.addEventListener("click", this.selectPreviousTrack);
    this.nextButton.addEventListener("click", this.selectNextTrack);
    this.dialogueNext.addEventListener("click", this.advanceDialogue);
    this.dialogueClose.addEventListener("click", this.closeDialogue);
    this.characterForm.addEventListener("submit", this.submitCharacterProfile);
    this.characterOptions.addEventListener(
      "click",
      this.selectCharacterAppearance,
    );
    this.characterName.addEventListener("input", this.clearCharacterError);
    document.addEventListener("pointerdown", this.handleOutsidePointerDown);
    document.addEventListener("keydown", this.handleKeyDown);

    this.resizeObserver = new ResizeObserver(this.positionOverlay);
    this.resizeObserver.observe(this.host);
    this.resizeObserver.observe(this.canvas);
    this.positionOverlay();
    this.unsubscribe = this.soundtrack.subscribe(this.updateAudioControls);
    this.sfxUnsubscribe = this.gameAudio.subscribe(this.updateSfxControls);
    this.inventoryUnsubscribe = this.inventory.subscribe(
      this.renderInventory,
    );
  }

  get isInputCaptured(): boolean {
    return (
      this.menuOpen ||
      this.inventoryOpen ||
      this.workshopOpen ||
      this.characterCreatorOpen ||
      !this.dialoguePanel.hidden
    );
  }

  setCombatHandlers(
    onEquipWeapon: (weaponId: WeaponId) => void,
    onUseSalve: (itemId?: "herbal_salve" | "tavern_roast" | "spiced_skewer" | "meadow_herb") => void,
    onCraftItem?: (itemId: ItemId) => void,
  ): void {
    this.onEquipWeapon = onEquipWeapon;
    this.onUseSalve = onUseSalve;
    this.onCraftItem = onCraftItem ?? null;
  }

  setNewGameHandler(onNewGame: () => void): void {
    this.onNewGame = onNewGame;
  }

  updateEnvironmentStatus = (snapshot: EnvironmentSnapshot): void => {
    this.worldClockPill.hidden =
      this.introductionVisible || this.characterCreatorOpen;
    const weatherLabel = snapshot.weather === "rain" ? " · Rain" : "";
    this.worldClockPill.textContent = `${snapshot.formattedTime}${weatherLabel}`;
  };

  updateCombatStatus = (snapshot: PlayerCombatSnapshot): void => {
    this.equippedWeaponId = snapshot.equippedWeaponId;
    this.playerStatusBar.hidden =
      this.introductionVisible || this.characterCreatorOpen;
    const pct = Math.max(0, Math.min(100, (snapshot.hp / snapshot.maxHp) * 100));
    this.hpFill.style.width = `${pct}%`;
    this.hpText.textContent = `${snapshot.hp} / ${snapshot.maxHp}`;
    this.equippedWeaponLabel.textContent = getWeaponDefinition(
      snapshot.equippedWeaponId,
    ).name;
    this.renderInventory(this.inventory.getSnapshot());
  };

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
      visible || this.characterCreatorOpen || !this.dialoguePanel.hidden;
    this.inventoryButton.hidden =
      visible || this.characterCreatorOpen || !this.dialoguePanel.hidden;
    this.playerStatusBar.hidden = visible || this.characterCreatorOpen;
    this.worldClockPill.hidden = visible || this.characterCreatorOpen;
    this.interactionPrompt.hidden = visible;
    this.questTracker.hidden = visible || this.characterCreatorOpen;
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
    this.questTracker.hidden = this.introductionVisible || this.characterCreatorOpen;
    this.questTitle.textContent = snapshot.title;
    this.questProgress.textContent = snapshot.complete
      ? `CHAPTER ${snapshot.chapterNumber} COMPLETE`
      : `CH ${snapshot.chapterNumber} · ${snapshot.completedObjectives + 1} / ${snapshot.totalObjectives}`;
    this.questObjective.textContent =
      snapshot.objective?.description ??
      snapshot.nextChapterTeaser ??
      "Mossvale's folded mile is steady for now.";

    const recentCompleted = snapshot.completedLog.slice(-2);
    this.questLog.replaceChildren();
    if (recentCompleted.length > 0) {
      for (const entry of recentCompleted) {
        const li = document.createElement("li");
        li.textContent = `✓ ${entry}`;
        this.questLog.appendChild(li);
      }
      this.questLog.hidden = false;
    } else {
      this.questLog.hidden = true;
    }

    const completedClues = snapshot.optionalObjectives.filter((o) => o.complete);
    const nextClue = snapshot.optionalObjectives.find((o) => !o.complete);
    if (snapshot.optionalObjectives.length === 0) {
      this.questOptional.hidden = true;
      this.questOptional.textContent = "";
    } else if (nextClue !== undefined) {
      const prefix =
        completedClues.length > 0
          ? `Clues (${completedClues.length}/${snapshot.optionalObjectives.length}) · `
          : "Field clue: ";
      this.questOptional.textContent = `${prefix}${nextClue.description}`;
      this.questOptional.hidden = false;
    } else {
      this.questOptional.textContent = `All ${snapshot.optionalObjectives.length} field clues recorded`;
      this.questOptional.hidden = false;
    }
  }

  showCharacterCreator(
    initialProfile: CharacterProfile | null,
    previewForAppearance: (
      appearanceId: PlayerAppearanceId,
    ) => HTMLCanvasElement,
    onAppearanceChange: (appearanceId: PlayerAppearanceId) => void,
    onCharacterCreated: (profile: CharacterProfile) => void,
  ): void {
    if (this.characterCreatorOpen) {
      throw new Error("Character creation is already open.");
    }

    this.setMenuOpen(false, false);
    this.setInventoryOpen(false, false);
    this.previewForAppearance = previewForAppearance;
    this.onAppearanceChange = onAppearanceChange;
    this.onCharacterCreated = onCharacterCreated;
    this.characterName.value = initialProfile?.name ?? "";
    this.selectedAppearance =
      initialProfile?.appearanceId ?? DEFAULT_APPEARANCE_ID;
    this.renderCharacterAppearances();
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
    this.canvas.inert = false;
    this.menuButton.hidden = this.introductionVisible || !this.dialoguePanel.hidden;
    this.inventoryButton.hidden =
      this.introductionVisible || !this.dialoguePanel.hidden;
    this.questTracker.hidden = this.introductionVisible;
    this.previewForAppearance = null;
    this.onAppearanceChange = null;
    this.onCharacterCreated = null;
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
    this.unsubscribe();
    this.sfxUnsubscribe();
    this.inventoryUnsubscribe();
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
      slotIndex >= snapshot.stacks.length
    ) {
      return;
    }

    this.selectedStackIndex = slotIndex;
    this.renderInventory(snapshot);
    this.gameAudio.playUiConfirm();
  };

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

  private readonly changeVolume = (): void => {
    this.soundtrack.unlockFromUserGesture();
    this.soundtrack.setVolume(Number(this.volumeInput.value));
  };

  private readonly changeSfxVolume = (): void => {
    this.gameAudio.unlockFromUserGesture();
    this.gameAudio.setVolume(Number(this.sfxVolumeInput.value));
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
    }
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

    const selectedIndex =
      this.selectedStackIndex !== null &&
      snapshot.stacks[this.selectedStackIndex] !== undefined
        ? this.selectedStackIndex
        : snapshot.stacks.length > 0
          ? 0
          : null;
    const selectedStack =
      selectedIndex === null ? null : snapshot.stacks[selectedIndex] ?? null;
    this.selectedStackIndex = selectedIndex;

    const fragment = document.createDocumentFragment();
    for (let index = 0; index < snapshot.capacity; index += 1) {
      const stack = snapshot.stacks[index];
      if (stack === undefined) {
        const emptySlot = document.createElement("div");
        emptySlot.className = "inventory-slot is-empty";
        emptySlot.setAttribute("aria-hidden", "true");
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
      return;
    }

    const definition = ITEM_DEFINITIONS[selectedStack.itemId];
    const catMeta = ITEM_CATEGORY_META[definition.category];
    this.applyItemIcon(this.inventoryDetailIcon, selectedStack.itemId, "inventory-detail-icon");
    this.inventoryItemName.textContent = definition.name;
    this.inventoryItemQuantity.textContent =
      `${catMeta.badge} ${catMeta.label.toUpperCase()}  ·  QTY ${selectedStack.quantity}`;
    this.inventoryItemDescription.textContent = definition.description;

    if ("weaponId" in definition && definition.weaponId !== undefined) {
      const isEquipped = definition.weaponId === this.equippedWeaponId;
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = isEquipped;
      this.inventoryActionButton.textContent = isEquipped ? "EQUIPPED" : "EQUIP WEAPON";
    } else if ("healAmount" in definition && definition.healAmount !== undefined) {
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = false;
      this.inventoryActionButton.textContent =
        selectedStack.itemId === "tavern_roast" || selectedStack.itemId === "spiced_skewer"
          ? "EAT FOOD"
          : selectedStack.itemId === "meadow_herb"
            ? "USE MINT"
            : "USE SALVE";
    } else if (selectedStack.itemId === "portable_workbench") {
      this.inventoryActionButton.hidden = false;
      this.inventoryActionButton.disabled = false;
      this.inventoryActionButton.textContent = "OPEN WORKBENCH";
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
        : snapshot.stacks[this.selectedStackIndex];
    if (stack === undefined) {
      return;
    }

    const definition = ITEM_DEFINITIONS[stack.itemId];
    if ("weaponId" in definition && definition.weaponId !== undefined) {
      this.onEquipWeapon?.(definition.weaponId);
      this.gameAudio.playUiConfirm();
    } else if ("healAmount" in definition && definition.healAmount !== undefined) {
      if (
        stack.itemId === "herbal_salve" ||
        stack.itemId === "tavern_roast" ||
        stack.itemId === "spiced_skewer" ||
        stack.itemId === "meadow_herb"
      ) {
        this.onUseSalve?.(stack.itemId);
      }
    } else if (stack.itemId === "portable_workbench") {
      this.gameAudio.playUiConfirm();
      this.openWorkshop("field");
    }
  };

  private readonly handleWorkshopClick = (event: Event): void => {
    if (!(event.target instanceof Element)) {
      return;
    }

    const button = event.target.closest<HTMLButtonElement>("[data-craft-recipe]");
    const recipeId = button?.dataset.craftRecipe;
    if (button === null || recipeId === undefined) {
      return;
    }

    const result = craftRecipe(this.inventory, recipeId);
    if (!result.ok) {
      this.showNotice(
        result.reason === "inventory_full"
          ? "Make room in your pack before crafting."
          : "Missing ingredients for this recipe.",
      );
      return;
    }

    const craftedDef = ITEM_DEFINITIONS[result.recipe.resultItemId];
    this.gameAudio.playUiConfirm();
    this.showNotice(`Crafted ${craftedDef.name}!`);
    if ("weaponId" in craftedDef && craftedDef.weaponId !== undefined) {
      this.onEquipWeapon?.(craftedDef.weaponId);
    }
    this.onCraftItem?.(result.recipe.resultItemId);
    this.renderWorkshop();
  };

  private renderWorkshop(): void {
    const fragment = document.createDocumentFragment();
    const visibleRecipes = WORKSHOP_RECIPES.filter((recipe) => {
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
    PLAYER_APPEARANCE_IDS.forEach((appearanceId) => {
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

    const previewSource = this.previewForAppearance?.(appearanceId);
    if (previewSource !== undefined) {
      this.characterPreviewContext.imageSmoothingEnabled = false;
      this.characterPreviewContext.clearRect(
        0,
        0,
        this.characterPreview.width,
        this.characterPreview.height,
      );
      this.characterPreviewContext.drawImage(
        previewSource,
        0,
        0,
        this.characterPreview.width,
        this.characterPreview.height,
      );
    }

    this.onAppearanceChange?.(appearanceId);
  }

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
    button.dataset.slotIndex = String(slotIndex);
    button.setAttribute(
      "aria-label",
      `${definition.name}, quantity ${stack.quantity}`,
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
    return button;
  }

  private applyItemIcon(
    target: HTMLElement,
    itemId: ItemId,
    baseClass: string,
  ): void {
    const def = ITEM_DEFINITIONS[itemId];
    const url = getItemIconUrl(itemId);
    if (url !== null) {
      target.className = `${baseClass} has-sprite-icon`;
      const img = document.createElement("img");
      img.className = "item-sprite-img";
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
