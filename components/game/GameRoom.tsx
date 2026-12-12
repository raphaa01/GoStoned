"use client";

import { requestTimeout } from "@/lib/client/requestTimeout";
import { TournamentGameLink } from "@/components/tournaments/TournamentNotice";

import { Calculator, Check, LogIn, LogOut, RefreshCw, ShieldCheck, Undo2, Wifi, WifiOff, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import { usePlayerIdentity } from "@/components/auth/PlayerIdentityProvider";
import { SkipLink } from "@/components/layout/SkipLink";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ConfirmModal } from "@/components/ui/ConfirmModal";
import { ApiRequestError, readApi } from "@/lib/client/api";
import {
  connectionAfterFailure,
  connectionAfterSuccess,
  connectionAllowsChat,
  connectionAllowsGamePolling,
  connectionAllowsMutations,
  connectionAwaitingRefresh,
  connectionClockObservedAt,
  type GameConnectionState,
  INITIAL_GAME_CONNECTION,
  isTerminalConnection,
  operationAffectsConnection,
} from "@/lib/client/gameConnection";
import {
  assertResponseActor,
  createIdentityRequestAuthority,
  type IdentityRequestToken,
} from "@/lib/client/identityAuthority";
import { leaveGameAndQueue } from "@/lib/client/leaveGame";
import { latestGameMessageId, mergeGameMessages } from "@/lib/client/messages";
import { previewPendingGameMove, type PendingGameMovePreview } from "@/lib/client/optimisticGame";
import { createOperationLatch } from "@/lib/client/operationLatch";
import {
  deriveGameOpponent,
  parseGameChatSnapshot,
  parsePlayerBlockState,
  parseSentGameMessage,
  type GameChatSnapshot,
} from "@/lib/client/playerBlocking";
import { EXPECTED_PLAYER_HEADER } from "@/lib/auth/playerBinding";
import {
  createPollingRequestGuard,
  nextChatPollDelay,
  nextPollDelay,
} from "@/lib/client/polling";
import type { GameMessage } from "@/lib/game/chatService";
import { describeGameChange } from "@/lib/game/gameAccessibility";
import { gamePollUrl, gameStateFromPoll } from "@/lib/game/gamePolling";
import { groupMarkedDeadStones, removeDeadStones, toggleDeadGroup } from "@/lib/game/scoring";
import type { GamePollResponse, GameState, Position, Stone } from "@/lib/game/types";
import { localizedApiError } from "@/lib/i18n/dictionary";
import { ChatPanel } from "./ChatPanel";
import { BrowserBotController } from "./BrowserBotController";
import { proposeJapaneseSettlement } from "@/lib/bot/browserBotClient";
import { goStoneBotModelForIdentity, type GoStoneJapaneseSettlementProposal } from "@/lib/bot/modelV1";
import { GamePanel } from "./GamePanel";
import { GamePassNotice } from "./GamePassNotice";
import { GameResultModal } from "./GameResultModal";
import { FinishedGameBoard } from "./FinishedGameBoard";
import { GoBoard } from "./GoBoard";
import { ScoringHelpDialog } from "./ScoringHelpDialog";

type Confirmation = "resign" | "leave" | "block" | null;
const BLOCKED_CHAT_RECHECK_MS = 15_000;
const SCORING_HELP_HIDDEN_PREFIX = "gostone:scoring-help:v1:hidden:";

function scoringHelpIsHidden(playerKey: string) {
  try {
    return window.localStorage.getItem(`${SCORING_HELP_HIDDEN_PREFIX}${playerKey}`) === "true";
  } catch {
    return false;
  }
}

function rememberScoringHelpHidden(playerKey: string) {
  try {
    window.localStorage.setItem(`${SCORING_HELP_HIDDEN_PREFIX}${playerKey}`, "true");
  } catch {
    // The guide remains available for this game when storage is unavailable.
  }
}

export function GameRoom({ gameId, showSkipLink = true, tournamentNavigation = false }: {
  gameId: string;
  showSkipLink?: boolean;
  tournamentNavigation?: boolean | "mobile";
}) {
  const router = useRouter();
  const { refreshRating } = useAuth();
  const { dictionary, href } = useI18n();
  const copy = dictionary.game;
  const {
    playerKey,
    identityKind,
    loading,
    error: identityError,
    refreshIdentity,
    retry: retryIdentity,
  } = usePlayerIdentity();
  const [game, setGame] = useState<GameState | null>(null);
  const [messages, setMessages] = useState<GameMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [pendingMove, setPendingMove] = useState<PendingGameMovePreview | null>(null);
  const [pendingDeadStones, setPendingDeadStones] = useState<Position[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [estimate, setEstimate] = useState<GoStoneJapaneseSettlementProposal | null>(null);
  const [estimateBusy, setEstimateBusy] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation>(null);
  const [showResult, setShowResult] = useState(false);
  const [showScoringHelp, setShowScoringHelp] = useState(false);
  const [selectedDisputeSelection, setSelectedDisputeSelection] = useState<{
    boardHash: string;
    stone: Position;
  } | null>(null);
  const [identityChanged, setIdentityChanged] = useState(false);
  const [gameAnnouncement, setGameAnnouncement] = useState("");
  const [connectionAnnouncement, setConnectionAnnouncement] = useState("");
  const [connectionState, setConnectionState] = useState<GameConnectionState>(
    INITIAL_GAME_CONNECTION,
  );
  const [chatAvailable, setChatAvailable] = useState(false);
  const [chatPolicyUnavailable, setChatPolicyUnavailable] = useState(false);
  const [blockedByYou, setBlockedByYou] = useState<boolean | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockReconciling, setBlockReconciling] = useState(false);
  const [blockError, setBlockError] = useState<string | null>(null);
  const [blockAnnouncement, setBlockAnnouncement] = useState("");
  const [blockReadNonce, setBlockReadNonce] = useState(0);
  const [moveOperationLatch] = useState(createOperationLatch);
  const lastMessageId = useRef(0);
  const chatTerminal = useRef(false);
  const chatPolicyUnavailableRef = useRef(false);
  const chatAccessGeneration = useRef(0);
  const resultShownForGame = useRef<string | null>(null);
  const latestGameVersion = useRef(-1);
  const lastFullGameResponseAt = useRef(0);
  const gameStatus = useRef<GameState["status"] | null>(null);
  const acceptedGame = useRef<GameState | null>(null);
  const connectionStateRef = useRef<GameConnectionState>(INITIAL_GAME_CONNECTION);
  const identityKey = `${identityKind ?? "none"}:${playerKey ?? "none"}:${gameId}`;
  const identityAuthority = useRef(createIdentityRequestAuthority(identityKey));
  const immediateGameSync = useRef<((markReconnecting?: boolean) => void) | null>(null);
  const immediateChatSync = useRef<(() => void) | null>(null);
  const blockReconciliationPending = useRef(false);
  const blockReadGeneration = useRef(0);
  const boardStatus = useRef<HTMLDivElement>(null);
  const recoveryAction = useRef<HTMLButtonElement>(null);
  const blockActionRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (identityChanged || connectionState.kind === "session_expired") {
      recoveryAction.current?.focus();
    }
  }, [connectionState.kind, identityChanged]);

  const connectionAnnouncementText = useCallback((state: GameConnectionState) => {
    if (state.kind === "live") return copy.live;
    if (state.kind === "final") return copy.resultVerified;
    if (state.kind === "session_expired") return copy.sessionExpired;
    if (state.kind === "unavailable") return copy.unavailable;
    if (state.kind === "reconnecting") {
      return state.reason === "rate_limited" ? copy.syncDelayed : copy.reconnecting;
    }
    return copy.connecting;
  }, [copy]);

  const transitionConnection = useCallback((
    next: GameConnectionState,
    announce = true,
  ) => {
    const previous = connectionStateRef.current;
    const presentationChanged = previous.kind !== next.kind
      || (previous.kind === "reconnecting"
        && next.kind === "reconnecting"
        && previous.reason !== next.reason);
    connectionStateRef.current = next;
    setConnectionState(next);
    if (next.kind === "session_expired" || next.kind === "unavailable") {
      setConfirmation(null);
      setShowResult(false);
      setBusy(false);
      setShowScoringHelp(false);
    }
    if (presentationChanged) {
      setConnectionAnnouncement(announce ? connectionAnnouncementText(next) : "");
    }
  }, [connectionAnnouncementText]);

  const clearGameBoundState = useCallback(() => {
    moveOperationLatch.invalidate();
    acceptedGame.current = null;
    gameStatus.current = null;
    latestGameVersion.current = -1;
    lastFullGameResponseAt.current = 0;
    lastMessageId.current = 0;
    chatTerminal.current = false;
    chatPolicyUnavailableRef.current = false;
    chatAccessGeneration.current += 1;
    blockReconciliationPending.current = false;
    blockReadGeneration.current += 1;
    resultShownForGame.current = null;
    setGame(null);
    setPendingMove(null);
    setPendingDeadStones(null);
    setEstimate(null);
    setMessages([]);
    setChatAvailable(false);
    setChatPolicyUnavailable(false);
    setBlockedByYou(null);
    setBlockBusy(false);
    setBlockReconciling(false);
    setBlockError(null);
    setBlockAnnouncement("");
    setConfirmation(null);
    setShowResult(false);
    setShowScoringHelp(false);
    setGameAnnouncement("");
  }, [moveOperationLatch]);

  const recoverChangedIdentity = useCallback(() => {
    identityAuthority.current.invalidate();
    clearGameBoundState();
    transitionConnection({ kind: "unavailable" });
    setIdentityChanged(true);
    setError(localizedApiError(
      dictionary,
      new ApiRequestError("The player session changed.", {
        status: 409,
        code: "identity_changed",
      }),
      copy.unavailable,
    ));
  }, [clearGameBoundState, copy.unavailable, dictionary, transitionConnection]);

  useLayoutEffect(() => {
    if (!identityAuthority.current.updateIdentity(identityKey)) return;
    clearGameBoundState();
    connectionStateRef.current = INITIAL_GAME_CONNECTION;
    setConnectionState(INITIAL_GAME_CONNECTION);
    setConnectionAnnouncement("");
    setError(null);
    setIdentityChanged(false);
    setBusy(false);
  }, [clearGameBoundState, identityKey]);

  const applyConnectionFailure = useCallback((
    requestError: unknown,
    retryDelayMs: number,
  ) => {
    const previous = connectionStateRef.current;
    const next = connectionAfterFailure(
      previous,
      requestError,
      Date.now(),
      retryDelayMs,
    );
    if (
      previous.kind !== next.kind
      && (next.kind === "session_expired" || next.kind === "unavailable")
    ) {
      identityAuthority.current.invalidate();
    }
    transitionConnection(next);
    if (next.kind === "unavailable") clearGameBoundState();
    return next;
  }, [clearGameBoundState, transitionConnection]);

  const acceptGameResponse = useCallback((
    response: GamePollResponse,
    receivedAt: number,
    requestIdentity: IdentityRequestToken,
  ): boolean => {
    if (
      !identityAuthority.current.isCurrent(requestIdentity)
      || !playerKey
      || isTerminalConnection(connectionStateRef.current)
    ) {
      return false;
    }
    const previousGame = acceptedGame.current;
    const nextGame = gameStateFromPoll(previousGame, response, receivedAt);
    if (!nextGame) return false;
    if (!deriveGameOpponent(nextGame, playerKey)) {
      identityAuthority.current.invalidate();
      transitionConnection({ kind: "unavailable" });
      clearGameBoundState();
      return false;
    }
    latestGameVersion.current = nextGame.version;
    gameStatus.current = nextGame.status;
    if (previousGame?.moveCount !== nextGame.moveCount || nextGame.phase !== "play") setEstimate(null);
    const announcement = describeGameChange(acceptedGame.current, nextGame, copy);
    if (
      nextGame.status === "active"
      && nextGame.phase === "scoring"
      && previousGame?.phase !== "scoring"
      && !scoringHelpIsHidden(playerKey)
    ) {
      setShowScoringHelp(true);
    }
    acceptedGame.current = nextGame;
    if (announcement) setGameAnnouncement(announcement);
    setGame(nextGame);
    transitionConnection(
      connectionAfterSuccess(receivedAt, nextGame.status),
      !announcement,
    );
    if (
      nextGame.status === "finished" &&
      resultShownForGame.current !== nextGame.id
    ) {
      resultShownForGame.current = nextGame.id;
      setConfirmation(null);
      setShowResult(true);
      if (nextGame.rated) void refreshRating().catch(() => undefined);
    }
    return true;
  }, [clearGameBoundState, copy, playerKey, refreshRating, transitionConnection]);

  const refreshGame = useCallback(async (
    signal: AbortSignal,
    requestIdentity: IdentityRequestToken,
    expectedPlayerKey: string,
  ): Promise<boolean> => {
    const requestStartedAt = Date.now();
    const hasCurrentGameCache = acceptedGame.current?.id === gameId;
    const response = await fetch(
      gamePollUrl(
        gameId,
        hasCurrentGameCache ? latestGameVersion.current : -1,
        hasCurrentGameCache ? lastFullGameResponseAt.current : 0,
        requestStartedAt,
      ),
      {
        cache: "no-store",
        headers: { [EXPECTED_PLAYER_HEADER]: expectedPlayerKey },
        signal,
      },
    );
    const data = await readApi<GamePollResponse>(response);
    const receivedAt = Date.now();
    if (signal.aborted || !identityAuthority.current.isCurrent(requestIdentity)) return false;
    const accepted = acceptGameResponse(data, receivedAt, requestIdentity);
    if (accepted && "game" in data) lastFullGameResponseAt.current = receivedAt;
    return accepted;
  }, [acceptGameResponse, gameId]);

  const acceptBrowserBotGame = useCallback((nextGame: GameState) => {
    const requestIdentity = identityAuthority.current.capture();
    if (acceptGameResponse({ game: nextGame }, Date.now(), requestIdentity)) setError(null);
  }, [acceptGameResponse]);

  const reportBrowserBotError = useCallback((requestError: unknown) => {
    if (requestError instanceof ApiRequestError && requestError.status === 409) {
      immediateGameSync.current?.();
      return;
    }
    setError(localizedApiError(dictionary, requestError, copy.unavailable));
  }, [copy.unavailable, dictionary]);

  const refreshChat = useCallback(async (
    signal: AbortSignal,
    requestIdentity: IdentityRequestToken,
    accessGeneration: number,
  ): Promise<GameChatSnapshot | null> => {
    if (!playerKey) return null;
    const response = await fetch(
      `/api/games/${gameId}/chat?after=${lastMessageId.current}`,
      {
        cache: "no-store",
        headers: { [EXPECTED_PLAYER_HEADER]: playerKey },
        signal,
      },
    );
    const data = await readApi<unknown>(response);
    if (
      signal.aborted
      || !identityAuthority.current.isCurrent(requestIdentity)
      || chatAccessGeneration.current !== accessGeneration
    ) {
      return null;
    }
    return parseGameChatSnapshot(data);
  }, [gameId, playerKey]);

  const applyChatMessages = useCallback((
    incoming: readonly GameMessage[],
    requestIdentity: IdentityRequestToken,
    accessGeneration: number,
  ) => {
    if (
      !identityAuthority.current.isCurrent(requestIdentity)
      || chatAccessGeneration.current !== accessGeneration
      || isTerminalConnection(connectionStateRef.current)
      || chatTerminal.current
    ) {
      return false;
    }
    lastMessageId.current = Math.max(
      lastMessageId.current,
      latestGameMessageId(incoming),
    );
    if (incoming.length > 0) {
      setMessages((current) => mergeGameMessages(current, incoming));
    }
    return true;
  }, []);

  const closeChatForPolicy = useCallback(() => {
    chatAccessGeneration.current += 1;
    chatPolicyUnavailableRef.current = true;
    lastMessageId.current = 0;
    setMessages([]);
    setChatAvailable(false);
    setChatPolicyUnavailable(true);
  }, []);

  useEffect(() => {
    if (!playerKey) return;
    const expectedPlayerKey = playerKey;
    const requestIdentity = identityAuthority.current.capture();
    let cancelled = false;
    let gameLoaded = acceptedGame.current !== null;
    let gameTimer: number | undefined;
    let chatTimer: number | undefined;
    const gameGuard = createPollingRequestGuard();
    const chatGuard = createPollingRequestGuard();

    const pollGame = async () => {
      if (
        !identityAuthority.current.isCurrent(requestIdentity)
        || !connectionAllowsGamePolling(connectionStateRef.current, gameStatus.current)
      ) {
        return;
      }
      let requestError: unknown = null;
      const guardSignal = gameGuard.start();
      const signal = requestTimeout(10_000, guardSignal);
      try {
        const accepted = await refreshGame(signal, requestIdentity, expectedPlayerKey);
        if (accepted && gameGuard.isCurrent(guardSignal)) {
          gameLoaded = true;
          setError(null);
        }
      } catch (caughtError) {
        requestError = caughtError;
        if (
          gameGuard.isCurrent(guardSignal)
          && identityAuthority.current.isCurrent(requestIdentity)
        ) {
          if (
            caughtError instanceof ApiRequestError
            && caughtError.code === "identity_changed"
          ) {
            recoverChangedIdentity();
            return;
          }
          const delay = nextPollDelay(900, requestError, document.hidden);
          const next = applyConnectionFailure(requestError, delay);
          if (!gameLoaded && isTerminalConnection(next)) {
            setError(localizedApiError(dictionary, requestError, copy.loadFailed));
          }
        }
      } finally {
        if (
          !cancelled
          && gameGuard.isCurrent(guardSignal)
          && identityAuthority.current.isCurrent(requestIdentity)
          && connectionAllowsGamePolling(connectionStateRef.current, gameStatus.current)
        ) {
          gameTimer = window.setTimeout(
            pollGame,
            nextPollDelay(900, requestError, document.hidden),
          );
        }
      }
    };

    const pollChat = async () => {
      if (
        !identityAuthority.current.isCurrent(requestIdentity)
        || isTerminalConnection(connectionStateRef.current)
        || chatTerminal.current
      ) {
        return;
      }
      let requestError: unknown = null;
      const accessGeneration = chatAccessGeneration.current;
      const guardSignal = chatGuard.start();
      const signal = requestTimeout(10_000, guardSignal);
      try {
        const snapshot = await refreshChat(
          signal,
          requestIdentity,
          accessGeneration,
        );
        if (
          snapshot
          && chatGuard.isCurrent(guardSignal)
          && chatAccessGeneration.current === accessGeneration
        ) {
          if (!snapshot.available) {
            closeChatForPolicy();
          } else if (
            applyChatMessages(
              snapshot.messages,
              requestIdentity,
              accessGeneration,
            )
          ) {
            chatPolicyUnavailableRef.current = false;
            setChatPolicyUnavailable(false);
            setChatAvailable(true);
          }
        }
      } catch (caughtError) {
        requestError = caughtError;
        if (
          chatGuard.isCurrent(guardSignal)
          && identityAuthority.current.isCurrent(requestIdentity)
          && chatAccessGeneration.current === accessGeneration
        ) {
          setChatAvailable(false);
          if (
            caughtError instanceof ApiRequestError
            && [401, 403, 404].includes(caughtError.status)
          ) {
            chatTerminal.current = true;
          }
        }
      } finally {
        if (
          !cancelled
          && chatGuard.isCurrent(guardSignal)
          && identityAuthority.current.isCurrent(requestIdentity)
          && !isTerminalConnection(connectionStateRef.current)
          && !chatTerminal.current
        ) {
          chatTimer = window.setTimeout(
            pollChat,
            chatPolicyUnavailableRef.current
              ? BLOCKED_CHAT_RECHECK_MS
              : nextChatPollDelay(gameStatus.current, requestError, document.hidden),
          );
        }
      }
    };

    const requestImmediateChatSync = () => {
      if (
        !identityAuthority.current.isCurrent(requestIdentity)
        || isTerminalConnection(connectionStateRef.current)
      ) {
        return;
      }
      chatTerminal.current = false;
      if (chatTimer !== undefined) window.clearTimeout(chatTimer);
      chatGuard.cancel();
      void pollChat();
    };
    immediateChatSync.current = requestImmediateChatSync;

    const requestImmediateSync = (markReconnecting = true) => {
      if (
        !identityAuthority.current.isCurrent(requestIdentity)
        || !connectionAllowsGamePolling(connectionStateRef.current, gameStatus.current)
      ) {
        return;
      }
      if (markReconnecting && acceptedGame.current) {
        transitionConnection(connectionAwaitingRefresh(
          connectionStateRef.current,
          "network",
          Date.now(),
        ));
      }
      if (gameTimer !== undefined) window.clearTimeout(gameTimer);
      void pollGame();
    };
    immediateGameSync.current = requestImmediateSync;

    const reconnect = () => {
      requestImmediateSync(true);
      if (chatTerminal.current) requestImmediateChatSync();
    };
    const handleVisibilityChange = () => {
      if (!document.hidden) reconnect();
    };
    const handleOffline = () => {
      if (
        !identityAuthority.current.isCurrent(requestIdentity)
        || !acceptedGame.current
      ) {
        return;
      }
      setChatAvailable(false);
      transitionConnection(connectionAwaitingRefresh(
        connectionStateRef.current,
        "offline",
        Date.now(),
      ));
    };

    gameTimer = window.setTimeout(pollGame, 0);
    chatTimer = window.setTimeout(pollChat, 0);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", reconnect);
    window.addEventListener("offline", handleOffline);
    return () => {
      cancelled = true;
      if (immediateGameSync.current === requestImmediateSync) {
        immediateGameSync.current = null;
      }
      if (immediateChatSync.current === requestImmediateChatSync) {
        immediateChatSync.current = null;
      }
      gameGuard.cancel();
      chatGuard.cancel();
      if (gameTimer !== undefined) window.clearTimeout(gameTimer);
      if (chatTimer !== undefined) window.clearTimeout(chatTimer);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("offline", handleOffline);
    };
  }, [
    applyChatMessages,
    applyConnectionFailure,
    closeChatForPolicy,
    copy.loadFailed,
    dictionary,
    identityKey,
    playerKey,
    recoverChangedIdentity,
    refreshChat,
    refreshGame,
    transitionConnection,
  ]);

  useEffect(() => {
    if (!playerKey) return;
    const requestIdentity = identityAuthority.current.capture();
    const readGeneration = blockReadGeneration.current + 1;
    blockReadGeneration.current = readGeneration;
    const controller = new AbortController();

    void (async () => {
      try {
        const response = await fetch(`/api/games/${gameId}/block`, {
          cache: "no-store",
          headers: { [EXPECTED_PLAYER_HEADER]: playerKey },
          signal: requestTimeout(10_000, controller.signal),
        });
        const data = await readApi<unknown>(response);
        if (
          controller.signal.aborted
          || !identityAuthority.current.isCurrent(requestIdentity)
          || blockReadGeneration.current !== readGeneration
        ) {
          return;
        }
        const state = parsePlayerBlockState(data, playerKey);
        const reconciledMutation = blockReconciliationPending.current;
        blockReconciliationPending.current = false;
        setBlockedByYou(state);
        setBlockReconciling(false);
        setBlockError(null);
        if (reconciledMutation) {
          setBlockAnnouncement(
            state
              ? copy.blockStateRefreshedBlocked
              : copy.blockStateRefreshedUnblocked,
          );
        }
      } catch (requestError) {
        if (
          controller.signal.aborted
          || !identityAuthority.current.isCurrent(requestIdentity)
          || blockReadGeneration.current !== readGeneration
        ) {
          return;
        }
        setBlockedByYou(null);
        setBlockReconciling(false);
        setBlockError(localizedApiError(
          dictionary,
          requestError,
          copy.blockStateFailed,
        ));
      }
    })();

    return () => controller.abort();
  }, [
    blockReadNonce,
    copy.blockStateFailed,
    copy.blockStateRefreshedBlocked,
    copy.blockStateRefreshedUnblocked,
    dictionary,
    gameId,
    identityKey,
    playerKey,
  ]);

  const yourColor: Stone | null =
    game && playerKey
      ? game.blackPlayerKey === playerKey
        ? "black"
        : game.whitePlayerKey === playerKey
          ? "white"
          : null
      : null;
  const opponent = game && playerKey
    ? deriveGameOpponent(game, playerKey)
    : null;
  const latestMove = game?.moves.at(-1) ?? null;
  const previousMove = game?.moves.at(-2) ?? null;
  const canRequestTakeback = Boolean(
    game
    && yourColor
    && game.status === "active"
    && game.phase === "play"
    && !game.takeback
    && (
      (latestMove?.color === yourColor && game.turn !== yourColor)
      || (
        game.turn === yourColor
        && latestMove?.color !== yourColor
        && previousMove?.color === yourColor
      )
    ),
  );
  const gameInteractionAllowed = connectionAllowsMutations(connectionState)
    && Boolean(yourColor);
  const canMove =
    Boolean(
      game
      && yourColor
      && game.status === "active"
      && game.phase === "play"
      && game.turn === yourColor,
    ) && gameInteractionAllowed && !busy && !game?.takeback;
  const canMarkDead = Boolean(
    game
    && yourColor
    && game.status === "active"
    && game.phase === "scoring"
    && game.scoring
    && (!game.browserBotModelVersion || game.scoring.browserBotProposalReady),
  ) && gameInteractionAllowed && !busy;
  const pendingMovePreview = useMemo(
    () => game
      ? previewPendingGameMove(game, pendingMove)
      : null,
    [game, pendingMove],
  );
  const scoringBoard = game?.board ?? null;
  const scoringDeadStones = pendingDeadStones ?? game?.scoring?.deadStones ?? null;
  const scoringBoardHash = game?.scoring?.boardHash ?? null;
  const disputeGroups = useMemo(
    () => scoringBoard
      ? groupMarkedDeadStones(scoringBoard, scoringDeadStones ?? [])
      : [],
    [scoringBoard, scoringDeadStones],
  );
  const selectedDisputeStone = selectedDisputeSelection?.boardHash === scoringBoardHash
    ? selectedDisputeSelection.stone
    : null;
  const selectedDisputeGroup = disputeGroups.find(({ stones }) =>
    selectedDisputeStone
    && stones.some(({ x, y }) => x === selectedDisputeStone.x && y === selectedDisputeStone.y),
  ) ?? disputeGroups[0] ?? null;

  function reconcileAfterOperation(requestError: unknown) {
    if (
      requestError instanceof ApiRequestError
      && requestError.code === "identity_changed"
    ) {
      recoverChangedIdentity();
      return;
    }
    const affectsConnection = operationAffectsConnection(requestError);
    if (affectsConnection) {
      applyConnectionFailure(
        requestError,
        nextPollDelay(900, requestError, document.hidden),
      );
    }
    immediateGameSync.current?.(affectsConnection);
  }

  function refreshChangedIdentity() {
    void refreshIdentity()
      .catch(() => undefined)
      .finally(() => router.replace(href("/play")));
  }

  async function makeMove(
    move: { x?: number; y?: number; isPass?: boolean },
    expectedVersion: number,
  ) {
    if (!game || !playerKey || !gameInteractionAllowed || busy) return;
    const requestIdentity = identityAuthority.current.capture();
    const operationToken = moveOperationLatch.acquire();
    if (!operationToken) return;
    if (
      !move.isPass
      && typeof move.x === "number"
      && typeof move.y === "number"
      && game.turn
    ) {
      setPendingMove({ x: move.x, y: move.y, color: game.turn, gameId: game.id, baseVersion: expectedVersion });
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/games/${game.id}/moves`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [EXPECTED_PLAYER_HEADER]: playerKey,
        },
        body: JSON.stringify({ ...move, expectedVersion }),
      });
      const data = await readApi<{ actor: string; game: GameState }>(response);
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      assertResponseActor(data.actor, playerKey);
      acceptGameResponse({ game: data.game }, Date.now(), requestIdentity);
    } catch (requestError) {
      if (
        !identityAuthority.current.isCurrent(requestIdentity)
        || isTerminalConnection(connectionStateRef.current)
      ) {
        return;
      }
      setError(localizedApiError(dictionary, requestError, copy.moveFailed));
      reconcileAfterOperation(requestError);
    } finally {
      if (
        moveOperationLatch.release(operationToken)
        && identityAuthority.current.isCurrent(requestIdentity)
      ) {
        setPendingMove(null);
        setBusy(false);
      }
    }
  }

  async function resign() {
    if (!game || !playerKey || !gameInteractionAllowed || busy) return;
    const requestIdentity = identityAuthority.current.capture();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/games/${game.id}/resign`, {
        method: "POST",
        headers: { [EXPECTED_PLAYER_HEADER]: playerKey },
      });
      const data = await readApi<{ actor: string; game: GameState }>(response);
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      assertResponseActor(data.actor, playerKey);
      setConfirmation(null);
      acceptGameResponse({ game: data.game }, Date.now(), requestIdentity);
    } catch (requestError) {
      if (
        !identityAuthority.current.isCurrent(requestIdentity)
        || isTerminalConnection(connectionStateRef.current)
      ) {
        return;
      }
      setError(localizedApiError(dictionary, requestError, copy.resignFailed));
      reconcileAfterOperation(requestError);
    } finally {
      if (identityAuthority.current.isCurrent(requestIdentity)) setBusy(false);
    }
  }

  async function scoringAction(
    action: "dead-stones" | "confirm" | "resume",
    body: Record<string, unknown>,
    deadStonePreview?: Position[],
  ) {
    if (!game || !game.scoring || !playerKey || !gameInteractionAllowed || busy) return;
    const requestIdentity = identityAuthority.current.capture();
    if (deadStonePreview !== undefined) setPendingDeadStones(deadStonePreview);
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/games/${game.id}/scoring/${action}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [EXPECTED_PLAYER_HEADER]: playerKey,
        },
        body: JSON.stringify({
          ...body,
          expectedRevision: game.scoring.revision,
        }),
      });
      const data = await readApi<{ actor: string; game: GameState }>(response);
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      assertResponseActor(data.actor, playerKey);
      acceptGameResponse({ game: data.game }, Date.now(), requestIdentity);
    } catch (requestError) {
      if (
        !identityAuthority.current.isCurrent(requestIdentity)
        || isTerminalConnection(connectionStateRef.current)
      ) {
        return;
      }
      setError(localizedApiError(dictionary, requestError, copy.scoringFailed));
      reconcileAfterOperation(requestError);
    } finally {
      if (identityAuthority.current.isCurrent(requestIdentity)) {
        if (deadStonePreview !== undefined) setPendingDeadStones(null);
        setBusy(false);
      }
    }
  }

  async function estimateJapaneseScore() {
    if (!game || estimateBusy) return;
    setEstimateBusy(true);
    setError(null);
    try {
      const model = goStoneBotModelForIdentity(
        game.browserBotModelVersion ?? undefined,
        game.browserBotModelSha256 ?? undefined,
      );
      const proposal = await proposeJapaneseSettlement({
        gameId: game.id,
        boardSize: game.boardSize,
        board: game.board,
        moves: game.moves,
        komi: game.komi,
        targetRating: Number(yourColor === "black" ? game.blackRating : game.whiteRating) || 1_200,
        gameVersion: game.version,
        modelVersion: model.modelVersion,
        modelSha256: model.artifactSha256,
      });
      if (acceptedGame.current?.id === game.id && acceptedGame.current.version === game.version) {
        setEstimate(proposal);
      }
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : copy.estimateFailed);
    } finally {
      setEstimateBusy(false);
    }
  }

  async function takebackAction(action: "request" | "respond", accept?: boolean) {
    if (!game || !playerKey || !gameInteractionAllowed || busy) return;
    const requestIdentity = identityAuthority.current.capture();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/games/${game.id}/takeback`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [EXPECTED_PLAYER_HEADER]: playerKey,
        },
        body: JSON.stringify({ action, ...(accept === undefined ? {} : { accept }), expectedVersion: game.version }),
      });
      const data = await readApi<{ actor: string; game: GameState }>(response);
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      assertResponseActor(data.actor, playerKey);
      setEstimate(null);
      acceptGameResponse({ game: data.game }, Date.now(), requestIdentity);
    } catch (requestError) {
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      setError(localizedApiError(dictionary, requestError, copy.takebackFailed));
      reconcileAfterOperation(requestError);
    } finally {
      if (identityAuthority.current.isCurrent(requestIdentity)) setBusy(false);
    }
  }

  async function sendMessage(message: string) {
    if (
      !playerKey
      || !yourColor
      || !chatAvailable
      || chatTerminal.current
      || !connectionAllowsChat(connectionState)
    ) {
      return;
    }
    const requestIdentity = identityAuthority.current.capture();
    const accessGeneration = chatAccessGeneration.current;
    try {
      const response = await fetch(`/api/games/${gameId}/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          [EXPECTED_PLAYER_HEADER]: playerKey,
        },
        body: JSON.stringify({ message }),
      });
      const data = await readApi<unknown>(response);
      if (!identityAuthority.current.isCurrent(requestIdentity)) {
        if (identityAuthority.current.capture().identityKey === requestIdentity.identityKey) {
          throw new ApiRequestError("Message response lost request authority.", {
            status: 409,
            code: "session_expired",
          });
        }
        return;
      }
      if (chatAccessGeneration.current !== accessGeneration) return;
      const sentMessage = parseSentGameMessage(data, playerKey);
      applyChatMessages([sentMessage], requestIdentity, accessGeneration);
    } catch (requestError) {
      if (!identityAuthority.current.isCurrent(requestIdentity)) {
        if (identityAuthority.current.capture().identityKey === requestIdentity.identityKey) {
          throw requestError;
        }
        return;
      }
      if (
        requestError instanceof ApiRequestError
        && requestError.code === "identity_changed"
      ) {
        recoverChangedIdentity();
        throw requestError;
      }
      if (
        requestError instanceof ApiRequestError
        && [401, 403, 404].includes(requestError.status)
      ) {
        setChatAvailable(false);
        chatTerminal.current = true;
        applyConnectionFailure(
          requestError,
          nextChatPollDelay(gameStatus.current, requestError, document.hidden),
        );
        throw requestError;
      }
      if (chatAccessGeneration.current !== accessGeneration) throw requestError;
      if (
        requestError instanceof ApiRequestError
        && requestError.code === "chat_unavailable"
      ) {
        closeChatForPolicy();
        throw requestError;
      }
      setChatAvailable(false);
      throw requestError;
    }
  }

  async function updateOpponentBlock(blocked: boolean) {
    if (
      !playerKey
      || !opponent
      || opponent.isBot
      || blockBusy
      || blockedByYou === null
      || blockedByYou === blocked
    ) {
      return;
    }
    const requestIdentity = identityAuthority.current.capture();
    const previousState = blockedByYou;
    blockReadGeneration.current += 1;
    setBlockBusy(true);
    setBlockReconciling(false);
    setBlockError(null);
    try {
      const response = await fetch(`/api/games/${gameId}/block`, {
        method: blocked ? "POST" : "DELETE",
        headers: { [EXPECTED_PLAYER_HEADER]: playerKey },
        signal: AbortSignal.timeout(10_000),
      });
      const data = await readApi<unknown>(response);
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      const authoritativeState = parsePlayerBlockState(data, playerKey);
      if (authoritativeState !== blocked) {
        throw new ApiRequestError("The block response did not confirm the requested state.", {
          status: 502,
          code: "invalid_response",
        });
      }
      setBlockedByYou(authoritativeState);
      setConfirmation(null);
      if (authoritativeState) {
        closeChatForPolicy();
        setBlockAnnouncement(
          copy.blockedSuccess.replace("{name}", opponent.playerName),
        );
      } else {
        chatAccessGeneration.current += 1;
        chatTerminal.current = false;
        chatPolicyUnavailableRef.current = true;
        lastMessageId.current = 0;
        setMessages([]);
        setChatAvailable(false);
        setChatPolicyUnavailable(true);
        setBlockAnnouncement(
          copy.unblockedSuccess.replace("{name}", opponent.playerName),
        );
        immediateChatSync.current?.();
      }
    } catch (requestError) {
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      if (
        requestError instanceof ApiRequestError
        && requestError.code === "identity_changed"
      ) {
        recoverChangedIdentity();
        return;
      }
      const outcomeIsAuthoritative = requestError instanceof ApiRequestError
        && requestError.status >= 400
        && requestError.status < 500
        && requestError.status !== 408;
      if (outcomeIsAuthoritative) {
        setBlockedByYou(previousState);
        setBlockError(localizedApiError(
          dictionary,
          requestError,
          blocked ? copy.blockFailed : copy.unblockFailed,
        ));
      } else {
        blockReconciliationPending.current = true;
        setConfirmation(null);
        setBlockedByYou(null);
        setBlockReconciling(true);
        setBlockError(null);
        setBlockAnnouncement(copy.blockOutcomeUncertain);
        setBlockReadNonce((value) => value + 1);
      }
    } finally {
      if (identityAuthority.current.isCurrent(requestIdentity)) setBlockBusy(false);
    }
  }

  async function openGameReview() {
    if (!game || !playerKey) return;
    if (identityKind === "guest") {
      const requestIdentity = identityAuthority.current.capture();
      const response = await fetch(`/api/games/${game.id}/analysis/guest`, {
        method: "POST",
        headers: { [EXPECTED_PLAYER_HEADER]: playerKey },
        signal: AbortSignal.timeout(10_000),
      });
      const body = await readApi<{ actor: string }>(response);
      assertResponseActor(body.actor, playerKey);
      if (!identityAuthority.current.isCurrent(requestIdentity)) throw new Error("Player changed");
    }
    router.replace(href(`/review/${game.id}`));
  }

  async function clearFinishedGame(destination: "/" | "/play" | `/review/${string}`) {
    if (connectionStateRef.current.kind === "session_expired") {
      recoverExpiredSession();
      return;
    }
    const requestIdentity = identityAuthority.current.capture();
    if (playerKey) {
      try {
        const cancellation = await readApi<{ actor: string }>(
          await fetch("/api/matchmaking", {
            method: "DELETE",
            headers: { [EXPECTED_PLAYER_HEADER]: playerKey },
            signal: AbortSignal.timeout(5_000),
          }),
        );
        if (!identityAuthority.current.isCurrent(requestIdentity)) return;
        assertResponseActor(cancellation.actor, playerKey);
      } catch (requestError) {
        if (!identityAuthority.current.isCurrent(requestIdentity)) return;
        if (
          requestError instanceof ApiRequestError
          && requestError.code === "identity_changed"
        ) {
          recoverChangedIdentity();
          return;
        }
        if (requestError instanceof ApiRequestError && requestError.status === 401) {
          applyConnectionFailure(requestError, 0);
          recoverExpiredSession();
          return;
        }
      }
    }
    if (!identityAuthority.current.isCurrent(requestIdentity)) return;
    router.replace(href(destination));
  }

  async function leaveGameRoom() {
    if (!game || !playerKey || !yourColor) return;
    if (isTerminalConnection(connectionStateRef.current)) {
      router.replace(href("/"));
      return;
    }
    if (busy) return;
    if (game.status === "active" && !gameInteractionAllowed) {
      router.replace(href("/"));
      return;
    }
    if (game.status === "active" && confirmation !== "leave") {
      setError(null);
      setConfirmation("leave");
      return;
    }
    const requestIdentity = identityAuthority.current.capture();
    setBusy(true);
    setError(null);
    try {
      const result = await leaveGameAndQueue(game.id, playerKey);
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      setConfirmation(null);
      if (result.kind === "active") {
        setError(copy.leaveFailed);
        if (result.gameId !== game.id) {
          router.replace(href(`/game/${result.gameId}`));
        }
        return;
      }
      router.replace(href("/"));
    } catch (requestError) {
      if (!identityAuthority.current.isCurrent(requestIdentity)) return;
      setError(localizedApiError(dictionary, requestError, copy.leaveFailed));
      reconcileAfterOperation(requestError);
    } finally {
      if (identityAuthority.current.isCurrent(requestIdentity)) setBusy(false);
    }
  }

  function recoverExpiredSession() {
    if (identityKind === "account") {
      const returnTo = `/game/${encodeURIComponent(gameId)}`;
      router.push(
        `${href("/login")}?reauthenticate=1&returnTo=${encodeURIComponent(returnTo)}`,
      );
      return;
    }
    router.replace(href("/play"));
  }

  const connectionLabel = connectionState.kind === "live"
    ? copy.live
    : connectionState.kind === "final"
      ? copy.resultVerified
      : connectionState.kind === "session_expired"
        ? copy.sessionExpired
        : connectionState.kind === "reconnecting"
          ? connectionState.reason === "rate_limited"
            ? copy.syncDelayed
            : copy.reconnecting
          : connectionState.kind === "unavailable"
            ? copy.unavailable
            : copy.connecting;
  const connectionDescription = connectionState.kind === "session_expired"
    ? identityKind === "account"
      ? copy.sessionExpiredAccountDescription
      : copy.sessionExpiredGuestDescription
    : connectionState.kind === "reconnecting"
      ? connectionState.reason === "rate_limited"
        ? copy.syncDelayedDescription
        : copy.reconnectingDescription
      : null;
  const connectionDataState = connectionState.kind === "reconnecting"
    && connectionState.reason === "rate_limited"
    ? "delayed"
    : connectionState.kind;
  const ClockStatusIcon = connectionState.kind === "live"
    ? Wifi
    : connectionState.kind === "final"
      ? ShieldCheck
      : connectionState.kind === "reconnecting"
        ? RefreshCw
        : WifiOff;
  const clockObservedAt = connectionClockObservedAt(connectionState);

  if (
    loading
    || (!playerKey && !identityError)
    || (!game
      && !identityError
      && (connectionState.kind === "connecting" || connectionState.kind === "reconnecting"))
  ) {
    return (
      <>
        {showSkipLink ? <SkipLink /> : null}
        <main aria-busy="true" className="game-loading" id="main-content" tabIndex={-1}>
          <span className="spin-ring" />
          <p aria-atomic="true" aria-live="polite" role="status">
            {connectionState.kind === "reconnecting" ? connectionLabel : copy.loading}
          </p>
          {connectionDescription ? <small>{connectionDescription}</small> : null}
        </main>
      </>
    );
  }

  if (!playerKey || !game) {
    const sessionExpired = connectionState.kind === "session_expired";
    return (
      <>
        {showSkipLink ? <SkipLink /> : null}
        <main className="game-loading" id="main-content" tabIndex={-1}>
          <h1>{sessionExpired ? copy.sessionExpired : copy.unavailable}</h1>
          <p role="alert">
            {identityError
              ?? (sessionExpired ? connectionDescription : null)
              ?? error
              ?? copy.unavailableDescription}
          </p>
          <button
            className="button button--primary"
            onClick={identityError
              ? retryIdentity
              : identityChanged
                ? refreshChangedIdentity
              : sessionExpired
                ? recoverExpiredSession
                : () => router.replace(href("/play"))}
            ref={recoveryAction}
            type="button"
          >
            {identityError
              ? copy.retrySession
              : identityChanged
                ? dictionary.play.refreshSession
              : sessionExpired
                ? identityKind === "account" ? copy.signInAgain : copy.startNewSession
                : copy.returnToPlay}
          </button>
        </main>
      </>
    );
  }

  return (
    <div className="focused-game-shell" data-playing={game.status === "active" && game.phase === "play"}>
      {showSkipLink ? <SkipLink /> : null}
      <p aria-atomic="true" aria-live="polite" className="sr-only" role="status">
        {gameAnnouncement}
      </p>
      <p aria-atomic="true" aria-live="polite" className="sr-only" role="status">
        {connectionAnnouncement}
      </p>
      <p aria-atomic="true" aria-live="polite" className="sr-only" role="status">
        {blockAnnouncement}
      </p>
      <header className="game-topbar">
        <span className="game-brand">
          <span className="brand-mark"><span /><span /></span>
          GoStone
        </span>
        <span className="game-security">
          <ShieldCheck size={15} />
          {connectionState.kind === "live" || connectionState.kind === "final"
            ? copy.serverVerified
            : copy.lastVerifiedState}
        </span>
        <span className="game-connection" data-state={connectionDataState}>
          <ClockStatusIcon
            aria-hidden="true"
            className={connectionState.kind === "reconnecting" ? "spin" : undefined}
            size={15}
          />
          <span className="game-connection-label">{connectionLabel}</span>
        </span>
        {tournamentNavigation && !game.blackPlayerIsBot && !game.whitePlayerIsBot ? <TournamentGameLink key={game.id} gameId={game.id} finished={game.status === "finished"} mobile={tournamentNavigation === "mobile"} /> : null}
        <button
          className="game-exit"
          disabled={busy && gameInteractionAllowed}
          onClick={leaveGameRoom}
          type="button"
        >
          <LogOut aria-hidden="true" size={15} />
          {game.status === "active" && !gameInteractionAllowed
            ? copy.leaveView
            : copy.leaveGame}
        </button>
      </header>

      <main className="focused-game-layout" id="main-content" tabIndex={-1}>
        {playerKey && (game.blackPlayerIsBot || game.whitePlayerIsBot) ? (
          <BrowserBotController
            game={game}
            onError={reportBrowserBotError}
            onGame={acceptBrowserBotGame}
            playerKey={playerKey}
          />
        ) : null}
        {connectionDescription ? (
          <section className="game-connection-notice" data-state={connectionDataState}>
            <ClockStatusIcon aria-hidden="true" size={18} />
            <p>
              <strong>{connectionLabel}</strong>
              <span>{connectionDescription}</span>
            </p>
            {connectionState.kind === "session_expired" ? (
              <button
                className="button button--primary"
                onClick={recoverExpiredSession}
                ref={recoveryAction}
                type="button"
              >
                <LogIn size={17} />
                {identityKind === "account" ? copy.signInAgain : copy.startNewSession}
              </button>
            ) : null}
          </section>
        ) : null}
        <section className="focused-board-panel">
          <div className="focused-board-status" ref={boardStatus} tabIndex={-1}>
            {game.status === "finished" ? <strong>{copy.gameOver} · {game.result}</strong>
              : game.phase === "scoring" ? <strong>{copy.confirmFinalPosition}</strong> : null}
            <span>
              {game.boardSize}×{game.boardSize} · {copy.move}{" "}
              {game.moveCount + (pendingMovePreview?.applied ? 1 : 0)}
            </span>
          </div>
          <GamePassNotice game={game} />
          <div className="focused-board-wrap">
            {game.status === "finished" ? <FinishedGameBoard
              key={identityKey}
              gameId={game.id}
              boardSize={game.boardSize}
              board={game.scoring?.finalizedAt ? removeDeadStones(game.board, game.scoring.deadStones) : game.board}
              moves={game.moves}
              deadStones={game.scoring?.finalizedAt ? game.scoring.deadStones : undefined}
              territory={game.finishReason === "score" && game.scoring?.finalizedAt ? game.scoring.territory : undefined}
            /> : <GoBoard
              boardSize={game.boardSize}
              boardState={pendingMovePreview?.board ?? game.board}
              deadStones={game.status === "active" ? scoringDeadStones ?? undefined : undefined}
              territory={game.phase === "scoring" && !pendingDeadStones
                && (game.status === "active" || game.finishReason === "score")
                ? game.scoring?.territory : undefined}
              selectedDeadStones={game.status === "active" ? selectedDisputeGroup?.stones : undefined}
              disabled={!canMove && !canMarkDead}
              interactionMode={game.status === "active" && game.phase === "scoring" ? "mark-dead" : "play"}
              lastMove={(() => {
                if (pendingMovePreview?.applied && pendingMove) return pendingMove;
                const move = game.moves.at(-1);
                return move && !move.isPass && move.x !== null && move.y !== null
                  ? { x: move.x, y: move.y }
                  : null;
              })()}
              pendingMove={pendingMovePreview?.applied ? pendingMove : null}
              previewColor={yourColor ?? "black"}
              onIntersectionClick={(x, y) => {
                if (game.phase === "scoring" && game.scoring) {
                  const currentDeadStones = scoringDeadStones ?? [];
                  const dead = !currentDeadStones.some(
                    (stone) => stone.x === x && stone.y === y,
                  );
                  const preview = toggleDeadGroup(
                    game.board,
                    currentDeadStones,
                    { x, y },
                    dead,
                  ).deadStones;
                  setSelectedDisputeSelection(dead
                    ? { boardHash: game.scoring.boardHash, stone: { x, y } }
                    : null);
                  void scoringAction("dead-stones", { x, y, dead }, preview);
                } else {
                  void makeMove({ x, y }, game.version);
                }
              }}
              precisionRevision={JSON.stringify([
                game.version,
                game.status,
                game.phase,
                game.turn ?? "none",
                identityKey,
                connectionState.kind,
                busy ? "busy" : "idle",
              ])}
            />}
          </div>
          {error ? <p className="play-error" role="alert">{error}</p> : null}
        </section>

        <aside className="focused-game-side">
          <GamePanel
            busy={busy}
            clockObservedAt={clockObservedAt}
            game={game}
            interactionDisabled={!gameInteractionAllowed}
            onLeave={() => clearFinishedGame("/play")}
            onPass={() => makeMove({ isPass: true }, game.version)}
            onConfirmScore={() => scoringAction("confirm", {})}
            onResolveGroup={(point, dead) => void scoringAction("dead-stones", { ...point, dead })}
            onSelectDisputeGroup={(representative) => {
              if (!game.scoring) return;
              setSelectedDisputeSelection({
                boardHash: game.scoring.boardHash,
                stone: representative,
              });
            }}
            onShowScoringHelp={() => setShowScoringHelp(true)}
            onResign={() => {
              if (!gameInteractionAllowed) return;
              setError(null);
              setConfirmation("resign");
            }}
            onResumePlay={(claim, disputedStone) => {
              void scoringAction("resume", {
                claim,
                x: disputedStone.x,
                y: disputedStone.y,
              });
            }}
            playerKey={playerKey}
            selectedDisputeStone={selectedDisputeStone}
          />
          {game.status === "active" && game.phase === "play" ? (
            <section className="game-panel game-tools-panel" aria-label={copy.gameTools}>
              <details className="game-tools-disclosure">
                <summary>{copy.gameTools}</summary>
                <div className="game-actions">
                  <button disabled={estimateBusy} onClick={() => void estimateJapaneseScore()} type="button">
                    <Calculator size={18} /> {estimateBusy ? copy.estimatingScore : copy.estimateScore}
                  </button>
                  {!game.takeback ? (
                    <button
                      disabled={busy || !canRequestTakeback}
                      onClick={() => void takebackAction("request")}
                      type="button"
                    >
                      <Undo2 size={18} /> {copy.requestTakeback}
                    </button>
                  ) : game.takeback.requestedBy === yourColor ? (
                    <span>{copy.takebackWaiting}</span>
                  ) : (
                    <>
                      <button disabled={busy} onClick={() => void takebackAction("respond", true)} type="button">
                        <Check size={18} /> {copy.acceptTakeback}
                      </button>
                      <button disabled={busy} onClick={() => void takebackAction("respond", false)} type="button">
                        <X size={18} /> {copy.declineTakeback}
                      </button>
                    </>
                  )}
                </div>
                {estimate ? (
                  <div className="final-score-summary">
                    <strong>{copy.japaneseEstimate}</strong>
                    {estimate.estimate ? (
                      <>
                        <span>{copy.black} {estimate.estimate.blackTotal} · {copy.white} {estimate.estimate.whiteTotal}</span>
                        <span>{estimate.estimate.outcome.kind === "jigo" ? copy.draw : `${estimate.estimate.outcome.winner === "black" ? copy.black : copy.white} +${estimate.estimate.outcome.margin}`}</span>
                      </>
                    ) : <span>{copy.estimateUnclear}</span>}
                    {estimate.uncertainStones.length > 0 ? (
                      <span>{copy.uncertainGroups.replace("{count}", String(estimate.groups.filter((group) => group.status === "uncertain").length))}</span>
                    ) : null}
                  </div>
                ) : null}
              </details>
            </section>
          ) : null}
          <ChatPanel
            gameId={gameId}
            blockActionRef={blockActionRef}
            blockedByYou={opponent ? blockedByYou : null}
            blockBusy={blockBusy}
            blockError={confirmation === "block" ? null : blockError}
            blockReconciling={blockReconciling}
            chatPolicyUnavailable={chatPolicyUnavailable}
            disabled={
              !chatAvailable
              || Boolean(opponent?.isBot)
              || !connectionAllowsChat(connectionState)
            }
            key={identityKey}
            messages={messages}
            onBlock={() => {
              if (!opponent || blockedByYou !== false) return;
              setBlockError(null);
              setConfirmation("block");
            }}
            onReloadBlock={() => {
              setBlockedByYou(null);
              setBlockReconciling(true);
              setBlockError(null);
              setBlockReadNonce((value) => value + 1);
            }}
            onSend={sendMessage}
            onUnblock={() => void updateOpponentBlock(false)}
            opponentName={opponent?.playerName ?? copy.opponent}
            opponentIsBot={Boolean(opponent?.isBot)}
            playerKey={playerKey}
          />
        </aside>
      </main>
      <ConfirmModal
        busy={confirmation === "block" ? blockBusy : busy}
        confirmLabel={
          confirmation === "block"
            ? copy.confirmBlock
            : confirmation === "resign" ? copy.resignGame : copy.leaveGame
        }
        description={
          confirmation === "block"
            ? copy.blockDescription
            : confirmation === "resign"
            ? copy.resignDescription
            : copy.leaveDescription
        }
        error={confirmation === "block" ? blockError : error}
        finalFocusRef={confirmation === "block" ? blockActionRef : undefined}
        onCancel={() => {
          setConfirmation(null);
          if (confirmation === "block") setBlockError(null);
        }}
        onConfirm={
          confirmation === "block"
            ? () => void updateOpponentBlock(true)
            : confirmation === "resign" ? resign : leaveGameRoom
        }
        open={
          confirmation === "block"
            ? Boolean(opponent && blockedByYou === false)
            : confirmation !== null && gameInteractionAllowed
        }
        title={
          confirmation === "block"
            ? copy.blockTitle.replace("{name}", opponent?.playerName ?? copy.opponent)
            : confirmation === "resign" ? copy.resignTitle : copy.leaveTitle
        }
      />
      <GameResultModal
        finalFocusRef={boardStatus}
        game={game}
        onAnalyze={openGameReview}
        onHome={() => clearFinishedGame("/")}
        onPlayAgain={() => clearFinishedGame("/play")}
        onViewBoard={() => setShowResult(false)}
        open={showResult}
        playerKey={playerKey}
      />
      <ScoringHelpDialog
        finalFocusRef={boardStatus}
        onClose={() => setShowScoringHelp(false)}
        onHideNextTime={() => {
          if (playerKey) rememberScoringHelpHidden(playerKey);
          setShowScoringHelp(false);
        }}
        open={Boolean(
          showScoringHelp
          && game
          && (
            (game.status === "active" && game.phase === "scoring")
            || (game.status === "finished" && game.finishReason === "score" && game.scoring)
          ),
        )}
      />
    </div>
  );
}
