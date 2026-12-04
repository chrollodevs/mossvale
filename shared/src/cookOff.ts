export type CookKey = "W" | "A" | "S" | "D";
export type DishId = "soup" | "grilled_fish" | "mushroom_stew" | "roast_vegetables" | "copper_ladle_special";
export interface DishDefinition { id: DishId; name: string; sequenceLength: number; baseScore: number; reward: number }
export const DISHES: readonly DishDefinition[] = [
  { id: "soup", name: "Hearth Soup", sequenceLength: 5, baseScore: 100, reward: 8 },
  { id: "grilled_fish", name: "River-Grilled Fish", sequenceLength: 6, baseScore: 135, reward: 11 },
  { id: "mushroom_stew", name: "Mushroom Stew", sequenceLength: 7, baseScore: 170, reward: 14 },
  { id: "roast_vegetables", name: "Roasted Vegetables", sequenceLength: 8, baseScore: 205, reward: 17 },
  { id: "copper_ladle_special", name: "Copper Ladle Special", sequenceLength: 9, baseScore: 260, reward: 22 },
];
export function makeSequence(seed: number, length: number): CookKey[] {
  let state = seed >>> 0;
  const keys: CookKey[] = ["W", "A", "S", "D"];
  return Array.from({ length }, () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return keys[(state >>> 16) % keys.length]!; });
}
export const COOK_RECOVERY_PENALTY_MS = 600;
export const COOK_INPUT_MIN_INTERVAL_MS = 120;

export interface CookProgress {
  expected: readonly CookKey[];
  index: number;
  combo: number;
  bestCombo: number;
  mistakes: number;
  correct: number;
  consecutiveMistakes: number;
  recoveryUntilMs: number;
  recoveryTriggered: boolean;
  lastInputAtMs: number;
}

export interface CookInputResult {
  progress: CookProgress;
  accepted: boolean;
  correct: boolean;
  recoveryStarted: boolean;
  recovering: boolean;
}

export function createCookProgress(expected: readonly CookKey[]): CookProgress {
  return {
    expected, index: 0, combo: 0, bestCombo: 0, mistakes: 0, correct: 0,
    consecutiveMistakes: 0, recoveryUntilMs: 0, recoveryTriggered: false,
    lastInputAtMs: Number.NEGATIVE_INFINITY,
  };
}

export function submitCookKey(state: CookProgress, key: CookKey, nowMs: number): CookInputResult {
  if (nowMs < state.recoveryUntilMs) {
    return { progress: state, accepted: false, correct: false, recoveryStarted: false, recovering: true };
  }
  if (nowMs - state.lastInputAtMs < COOK_INPUT_MIN_INTERVAL_MS) {
    return { progress: state, accepted: false, correct: false, recoveryStarted: false, recovering: false };
  }
  if (state.index >= state.expected.length) {
    return { progress: state, accepted: false, correct: false, recoveryStarted: false, recovering: false };
  }

  const lastInputAtMs = nowMs;
  if (state.expected[state.index] === key) {
    const combo = state.combo + 1;
    return {
      progress: {
        ...state, index: state.index + 1, combo, bestCombo: Math.max(state.bestCombo, combo),
        correct: state.correct + 1, consecutiveMistakes: 0, recoveryUntilMs: 0,
        recoveryTriggered: false, lastInputAtMs,
      },
      accepted: true, correct: true, recoveryStarted: false, recovering: false,
    };
  }

  const consecutiveMistakes = state.consecutiveMistakes + 1;
  const recoveryStarted = consecutiveMistakes >= 3 && !state.recoveryTriggered;
  const progress = {
    ...state,
    combo: 0,
    mistakes: state.mistakes + 1,
    consecutiveMistakes,
    recoveryUntilMs: recoveryStarted ? nowMs + COOK_RECOVERY_PENALTY_MS : state.recoveryUntilMs,
    recoveryTriggered: state.recoveryTriggered || recoveryStarted,
    lastInputAtMs,
  };
  return { progress, accepted: true, correct: false, recoveryStarted, recovering: recoveryStarted };
}
export function scoreCookOrder(dish: DishDefinition, progress: CookProgress, secondsLeft: number): number {
  const accuracy = progress.correct / Math.max(1, progress.correct + progress.mistakes);
  return Math.max(0, Math.round(dish.baseScore * accuracy + Math.max(0, secondsLeft) * 2 + progress.bestCombo * 5));
}
