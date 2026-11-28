import type { GoStoneBotMove } from "./modelV1";

export type BrowserBotCandidate = Readonly<{
  move: GoStoneBotMove;
  logit: number;
  safeAlternative?: boolean;
  beginnerPriority?: () => number;
}>;

// Policy odds, not territory points: exp(bestLogit - candidateLogit).
export const BROWSER_BOT_MAXIMUM_POLICY_ODDS = 8;
const maximumLogitGap = Math.log(BROWSER_BOT_MAXIMUM_POLICY_ODDS);

export function browserBotSelectionProfile(targetRating: number) {
  const rating = Math.max(500, Math.min(2_100, Number.isFinite(targetRating) ? targetRating : 1_200));
  // 30 kyu = 500, 25 kyu = 750, 20 kyu = 1000. Fade out by 18 kyu.
  const beginner = Math.max(0, Math.min(1, (1_100 - rating) / 600));
  const beginnerWeight = beginner * (2 - beginner);
  const candidateLimit = rating >= 2_000 ? 1 : rating >= 1_700 ? 2
    : rating >= 1_400 ? 3 : rating >= 1_100 ? 5 : Math.round(5 + 19 * beginner);
  const temperature = rating >= 2_000 ? 0.08
    : Math.max(0.2, 1.65 - (Math.max(rating, 1_100) - 600) / 1_050) * (1 - 0.7 * beginnerWeight);
  return {
    beginner,
    beginnerWeight,
    candidateLimit,
    temperature,
    maximumLogitGap: maximumLogitGap + Math.log(32) * beginnerWeight,
    maximumPriorityGap: maximumLogitGap * (1 - beginnerWeight) + 0.25 * beginnerWeight,
  };
}

export function selectBrowserBotMove(
  candidates: readonly BrowserBotCandidate[],
  targetRating: number,
  randomUnit: number,
): GoStoneBotMove {
  if (candidates.length === 0) return { kind: "pass" };
  const ordered = [...candidates].sort((left, right) => right.logit - left.logit);
  const profile = browserBotSelectionProfile(targetRating);
  const maximum = ordered[0].logit;
  // First bound the model candidates, then rank by what the beginner can see.
  const ranked = ordered
    .filter(({ logit, safeAlternative }, index) => index === 0
      || (safeAlternative !== false && maximum - logit < profile.maximumLogitGap))
    .map(({ move, logit, beginnerPriority }) => ({
      move,
      priority: (logit - maximum) * (1 - 0.75 * profile.beginnerWeight)
        + (profile.beginnerWeight > 0 ? profile.beginnerWeight * (beginnerPriority?.() ?? 0) : 0),
    }))
    .sort((left, right) => right.priority - left.priority);
  const bestPriority = ranked[0].priority;
  const pool = ranked.slice(0, profile.candidateLimit)
    .filter(({ priority }) => bestPriority - priority < profile.maximumPriorityGap);
  if (pool.length === 1) return pool[0].move;

  const unit = Math.max(0, Math.min(0.999999999, randomUnit));
  const weights = pool.map(({ priority }) => Math.exp((priority - bestPriority) / profile.temperature));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let cursor = unit * total;
  for (let index = 0; index < pool.length; index += 1) {
    cursor -= weights[index];
    if (cursor <= 0) return pool[index].move;
  }
  return pool.at(-1)!.move;
}
