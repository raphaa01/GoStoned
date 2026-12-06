import type { BoardSize, Stone } from "@/lib/game/types";
import type { Locale, LocalizedText } from "@/lib/i18n/config";

export const ANALYSIS_ENGINE_CONTRACT_VERSION = 1 as const;

export type AnalysisMove = {
  color: Stone;
  move: string;
};

export type AnalysisMoveRestriction = {
  player: Stone;
  moves: string[];
  untilDepth: number;
};

export type AnalysisInput = {
  contractVersion: typeof ANALYSIS_ENGINE_CONTRACT_VERSION;
  gameId: string;
  gameVersion: number;
  boardSize: BoardSize;
  komi: number;
  rules: "chinese" | "japanese";
  initialStones?: AnalysisMove[];
  initialPlayer?: Stone;
  allowMoves?: AnalysisMoveRestriction[];
  moves: AnalysisMove[];
};

export type KataGoMoveInfo = {
  move: string;
  order: number;
  visits: number;
  winrate: number;
  scoreLead: number;
  prior?: number;
  pv: string[];
};

export type KataGoTurnResult = {
  turnNumber: number;
  rootInfo: {
    currentPlayer: "B" | "W";
    visits: number;
    winrate: number;
    scoreLead: number;
  };
  moveInfos: KataGoMoveInfo[];
};

export type MoveClassification =
  | "brilliant"
  | "great"
  | "best"
  | "excellent"
  | "good"
  | "inaccuracy"
  | "mistake"
  | "blunder";

export type AnalysisAlternative = {
  move: string;
  winrate: number;
  scoreLead: number;
  visits: number;
  pv: string[];
};

export type MoveAnalysis = {
  moveNumber: number;
  color: Stone;
  playedMove: string;
  // A one-visit root evaluation has no searched move candidate yet.
  classification: MoveClassification | null;
  provisional?: boolean;
  winrateBefore: number;
  winrateAfter: number;
  winrateLoss: number | null;
  scoreLeadBefore: number;
  scoreLeadAfter: number;
  scoreLoss: number | null;
  bestMove: string | null;
  alternatives: AnalysisAlternative[];
  explanation: LocalizedText;
  /** Optional short, grounded model output in the language it was generated in. */
  coachComments?: Partial<Record<Locale, string>>;
};

export type GameAnalysisResult = {
  contractVersion: typeof ANALYSIS_ENGINE_CONTRACT_VERSION;
  engine: {
    name: "KataGo";
    version: string;
    model: string;
    visitsPerTurn: number;
  };
  gameId: string;
  gameVersion: number;
  boardSize: BoardSize;
  analyzedAt: string;
  moves: MoveAnalysis[];
  summary: Record<MoveClassification, number>;
};

export type AnalysisJobStatus = "queued" | "running" | "completed" | "failed";

export type AnalysisJobView = {
  id: string;
  gameId: string;
  gameVersion: number;
  status: AnalysisJobStatus;
  attempts: number;
  result: GameAnalysisResult | null;
  errorCode: string | null;
  localRefinementComplete?: boolean;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  progress?: {
    phase: "preview" | "quality";
    completedMoves: number;
    refinedMoves: number;
    totalMoves: number;
  };
};
