export type NecromancerPhase = 1 | 2 | 3;

export const NECROMANCER_PHASES: readonly {
  readonly phase: NecromancerPhase;
  readonly startsAtHpRatio: number;
  readonly title: string;
  readonly patternCount: number;
}[] = [
  { phase: 1, startsAtHpRatio: 1, title: "THE SUMMONER", patternCount: 3 },
  { phase: 2, startsAtHpRatio: 0.64, title: "THE UNBOUND", patternCount: 4 },
  { phase: 3, startsAtHpRatio: 0.3, title: "FINAL AWAKENING", patternCount: 5 },
];

export function getNecromancerPhase(hp: number, maxHp: number): NecromancerPhase {
  if (maxHp <= 0 || hp <= 0) return 3;
  const ratio = hp / maxHp;
  if (ratio <= 0.3) return 3;
  if (ratio <= 0.64) return 2;
  return 1;
}

export function getNecromancerPatternCount(phase: NecromancerPhase): number {
  return NECROMANCER_PHASES[phase - 1]!.patternCount;
}

export function getNecromancerPhaseTitle(phase: NecromancerPhase): string {
  return NECROMANCER_PHASES[phase - 1]!.title;
}
