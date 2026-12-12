"use client";

import { QrCode, ScanLine } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/components/i18n/I18nProvider";
import { Button } from "@/components/ui/Button";
import { ModalDialog } from "@/components/ui/ModalDialog";
import { EXPECTED_PLAYER_HEADER } from "@/lib/auth/playerBinding";
import { ApiRequestError, readApi } from "@/lib/client/api";
import { friendQrPath, friendQrUrl } from "@/lib/friends/qrLink";
import { getFriendQrCopy } from "@/lib/i18n/friendQr";
import { getFriendsCopy } from "@/lib/i18n/friends";
import { FriendQrScanner } from "./FriendQrScanner";

const FriendQrBoard = lazy(() => import("./FriendQrBoard"));
type Code = { token: string; expiresAt: string };
type Notice = { text: string; error?: boolean };

export function FriendQrActions({ playerKey, qrToken, onSent }: {
  playerKey: string;
  qrToken: string | null;
  onSent: () => void;
}) {
  const { href, locale } = useI18n();
  const router = useRouter();
  const copy = getFriendQrCopy(locale);
  const friends = getFriendsCopy(locale);
  const titleId = useId();
  const [dialog, setDialog] = useState<"show" | "scan" | null>(null);
  const [code, setCode] = useState<Code | null>(null);
  const [issueState, setIssueState] = useState<"loading" | "failed" | "expired" | "ready">("loading");
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const sentLink = useRef<string | null>(null);
  const sendingRef = useRef(false);

  const post = useCallback(async <T,>(body: object) => readApi<T>(await fetch("/api/friends/qr", {
    method: "POST",
    headers: { "Content-Type": "application/json", [EXPECTED_PLAYER_HEADER]: playerKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  })), [playerKey]);

  const send = useCallback(async (token: string) => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setNotice(null);
    setDialog(null);
    try {
      await post({ token });
      setNotice({ text: friends.requestSent });
      onSent();
    } catch (error) {
      switch (error instanceof ApiRequestError ? error.code : null) {
        case "already_friends": setNotice({ text: copy.alreadyFriends }); break;
        case "cannot_friend_self": setNotice({ text: copy.own, error: true }); break;
        case "friend_qr_expired": setNotice({ text: copy.expired, error: true }); break;
        default: setNotice({ text: friends.actionFailed, error: true });
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }, [copy, friends, onSent, post]);

  useEffect(() => {
    if (!qrToken || !friendQrPath(qrToken) || sentLink.current === qrToken) return;
    const timer = setTimeout(() => {
      sentLink.current = qrToken;
      void send(qrToken).then(() => router.replace(href("/friends")));
    }, 0);
    return () => clearTimeout(timer);
  }, [href, qrToken, router, send]);

  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(() => setIssueState("expired"), Math.max(0, Date.parse(code.expiresAt) - Date.now()));
    return () => clearTimeout(timer);
  }, [code]);

  async function showCode() {
    setDialog("show");
    setIssueState("loading");
    setCode(null);
    try {
      setCode(await post<Code>({}));
      setIssueState("ready");
    } catch {
      setIssueState("failed");
    }
  }

  const close = () => setDialog(null);
  return (
    <div className="friend-qr">
      <div className="friend-qr-actions">
        <Button disabled={sending} onClick={() => void showCode()} size="sm" variant="secondary">
          <QrCode aria-hidden="true" size={18} /> {copy.show}
        </Button>
        <Button disabled={sending} onClick={() => setDialog("scan")} size="sm" variant="secondary">
          <ScanLine aria-hidden="true" size={18} /> {copy.scan}
        </Button>
      </div>
      {sending || notice ? <p role={notice?.error ? "alert" : "status"}>{sending ? copy.sending : notice?.text}</p> : null}
      <ModalDialog className="friends-modal friend-qr-modal" onDismiss={close} open={dialog !== null} titleId={titleId}>
        <header><h2 id={titleId}>{dialog === "show" ? copy.show : copy.scan}</h2></header>
        {dialog === "show" ? (
          <>
            <p>{copy.showHint}</p>
            {issueState === "loading" ? <p role="status">{friends.loading}</p> : null}
            {issueState === "ready" && code ? (
              <Suspense fallback={<p role="status">{friends.loading}</p>}>
                <FriendQrBoard label={copy.qrImage} url={friendQrUrl(code.token)} />
              </Suspense>
            ) : null}
            {issueState === "failed" || issueState === "expired" ? (
              <>
                <p role="alert">{issueState === "expired" ? copy.expired : friends.actionFailed}</p>
                <Button onClick={() => void showCode()} variant="secondary">{copy.refresh}</Button>
              </>
            ) : null}
          </>
        ) : dialog === "scan" ? (
          <><p>{copy.scanHint}</p><FriendQrScanner copy={copy} onScan={token => void send(token)} /></>
        ) : null}
        <Button onClick={close} variant="secondary">{friends.close}</Button>
      </ModalDialog>
    </div>
  );
}
