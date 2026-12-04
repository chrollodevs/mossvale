import type { CharacterProfile } from "../systems/CharacterProfile";

export interface MultiplayerHandlers {
  readonly create: (name: string, appearanceId: string) => Promise<string>;
  readonly join: (roomIdOrLink: string, name: string, appearanceId: string) => Promise<string>;
  readonly leave: () => Promise<void>;
}

export class MultiplayerPanel {
  private readonly root: HTMLDivElement;
  private readonly toggle: HTMLButtonElement;
  private readonly createButton: HTMLButtonElement;
  private readonly joinButton: HTMLButtonElement;
  private readonly leaveButton: HTMLButtonElement;
  private readonly copyButton: HTMLButtonElement;
  private readonly copyCodeButton: HTMLButtonElement;
  private readonly codeInput: HTMLInputElement;
  private readonly inviteInput: HTMLInputElement;
  private readonly nameInput: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly connectionView: HTMLElement;
  private readonly roomCodeView: HTMLElement;
  private readonly appearance: string;

  constructor(
    host: HTMLElement,
    profile: CharacterProfile | null,
    private readonly handlers: MultiplayerHandlers,
  ) {
    const stage = host.querySelector<HTMLElement>(".game-hud-stage");
    if (stage === null) throw new Error("The multiplayer panel needs the Mossvale HUD stage.");
    this.root = document.createElement("div");
    this.root.className = "multiplayer-controls";
    this.root.innerHTML = `
      <button class="multiplayer-toggle" type="button" aria-expanded="false" aria-controls="multiplayer-panel">PLAY ONLINE</button>
      <section class="multiplayer-panel" id="multiplayer-panel" aria-label="Play Mossvale with friends" hidden>
        <header><strong>Mossvale together</strong><button type="button" data-close aria-label="Close multiplayer panel">×</button></header>
        <label>Character name<input data-name maxlength="18" autocomplete="nickname"></label>
        <button type="button" class="multiplayer-primary" data-create>Create a room</button>
        <div class="multiplayer-divider"><span>or join a friend</span></div>
        <label>Invitation code or link<input data-code autocomplete="off" placeholder="Room code or invite link"></label>
        <button type="button" data-join>Join room</button>
        <div data-connection hidden>
          <div data-room-code hidden>
            <label>Room code<output data-code></output></label>
            <button type="button" data-copy-code>Copy code</button>
          </div>
          <label>Share this invite<input data-invite readonly></label>
          <button type="button" data-copy>Copy invite link</button>
          <button type="button" data-leave>Leave room</button>
        </div>
        <p data-status role="status" aria-live="polite">Create a private room for up to four players.</p>
      </section>`;
    stage.append(this.root);
    this.toggle = this.required(".multiplayer-toggle");
    this.createButton = this.required("[data-create]");
    this.joinButton = this.required("[data-join]");
    this.leaveButton = this.required("[data-leave]");
    this.copyButton = this.required("[data-copy]");
    this.copyCodeButton = this.required("[data-copy-code]");
    this.codeInput = this.required("[data-code]");
    this.inviteInput = this.required("[data-invite]");
    this.nameInput = this.required("[data-name]");
    this.status = this.required("[data-status]");
    this.connectionView = this.required("[data-connection]");
    this.roomCodeView = this.required("[data-room-code]");
    this.nameInput.value = profile?.name ?? "Traveler";
    this.appearance = profile?.appearanceId ?? "moss-green";
    this.toggle.addEventListener("click", this.togglePanel);
    this.required("[data-close]").addEventListener("click", this.closePanel);
    this.createButton.addEventListener("click", this.createRoom);
    this.joinButton.addEventListener("click", this.joinRoom);
    this.leaveButton.addEventListener("click", this.leaveRoom);
    this.copyButton.addEventListener("click", this.copyInvite);
    this.copyCodeButton.addEventListener("click", this.copyRoomCode);
    const roomId = new URLSearchParams(window.location.search).get("roomId");
    if (roomId !== null) {
      this.togglePanel();
      this.codeInput.value = roomId;
      this.status.textContent = "Joining your friend's Mossvale room…";
      void this.connect(() => handlers.join(roomId, this.playerName(), this.appearance));
    }
  }

  get isInputCaptured(): boolean {
    const active = document.activeElement;
    return active instanceof HTMLInputElement && this.root.contains(active);
  }

  setDisconnected(message: string): void {
    this.setBusy(false);
    this.connectionView.hidden = true;
    this.roomCodeView.hidden = true;
    this.createButton.hidden = false;
    this.joinButton.hidden = false;
    this.status.textContent = message;
  }

  destroy(): void {
    this.toggle.removeEventListener("click", this.togglePanel);
    this.required("[data-close]").removeEventListener("click", this.closePanel);
    this.createButton.removeEventListener("click", this.createRoom);
    this.joinButton.removeEventListener("click", this.joinRoom);
    this.leaveButton.removeEventListener("click", this.leaveRoom);
    this.copyButton.removeEventListener("click", this.copyInvite);
    this.copyCodeButton.removeEventListener("click", this.copyRoomCode);
    this.root.remove();
  }

  private readonly togglePanel = (): void => {
    const panel = this.required<HTMLElement>(".multiplayer-panel");
    const isOpen = !panel.hidden;
    panel.hidden = isOpen;
    this.toggle.setAttribute("aria-expanded", String(!isOpen));
  };

  private readonly closePanel = (): void => {
    const panel = this.required<HTMLElement>(".multiplayer-panel");
    panel.hidden = true;
    this.toggle.setAttribute("aria-expanded", "false");
  };

  private readonly createRoom = (): void => {
    void this.connect(() => this.handlers.create(this.playerName(), this.appearance));
  };

  private readonly joinRoom = (): void => {
    void this.connect(() => this.handlers.join(this.codeInput.value, this.playerName(), this.appearance));
  };

  private readonly leaveRoom = (): void => {
    void this.handlers.leave().catch((error: unknown) => this.showError(error));
  };

  private readonly copyInvite = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(this.inviteInput.value);
      this.status.textContent = "Invite link copied. Send it to your friends.";
    } catch {
      this.inviteInput.focus();
      this.inviteInput.select();
      this.status.textContent = "Copy is unavailable here. Select the invite link and copy it.";
    }
  };

  private readonly copyRoomCode = async (): Promise<void> => {
    const codeOutput = this.required<HTMLElement>("[data-room-code] output");
    const roomCode = codeOutput.textContent?.trim();
    if (!roomCode) return;
    try {
      await navigator.clipboard.writeText(roomCode);
      this.status.textContent = "Room code copied. Share it with your friends.";
      this.copyCodeButton.textContent = "Copied!";
      setTimeout(() => { this.copyCodeButton.textContent = "Copy code"; }, 1800);
    } catch {
      codeOutput.focus();
      this.status.textContent = "Copy is unavailable here. Select the room code and copy it.";
    }
  };

  private async connect(connectRoom: () => Promise<string>): Promise<void> {
    this.setBusy(true);
    this.status.textContent = "Connecting to the room…";
    try {
      const roomId = await connectRoom();
      this.inviteInput.value = `${window.location.origin}${window.location.pathname}?roomId=${encodeURIComponent(roomId)}`;
      this.connectionView.hidden = false;
      this.roomCodeView.hidden = false;
      this.required<HTMLElement>("[data-room-code] output").textContent = roomId;
      this.createButton.hidden = true;
      this.joinButton.hidden = true;
      this.status.textContent = `Connected to room ${roomId}. Share the link or room code to invite up to three friends.`;
      this.setBusy(false);
    } catch (error) {
      this.setBusy(false);
      this.showError(error);
    }
  }

  private setBusy(busy: boolean): void {
    this.createButton.disabled = busy;
    this.joinButton.disabled = busy;
    this.leaveButton.disabled = busy;
    this.copyButton.disabled = busy;
  }

  private showError(error: unknown): void {
    const message = error instanceof Error ? error.message : "The room connection failed.";
    this.status.textContent = message;
  }

  private playerName(): string { return this.nameInput.value.trim() || "Traveler"; }
  private required<T extends HTMLElement = HTMLButtonElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (element === null) throw new Error(`Missing multiplayer UI element: ${selector}`);
    return element;
  }
}
