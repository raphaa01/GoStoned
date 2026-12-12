import type { Locale } from "./config";

const en = {
  show: "Show QR code",
  scan: "Scan QR code",
  showHint: "Let the other player scan your board to send you a friend request.",
  scanHint: "Point your camera at another player’s GoStone QR code.",
  qrImage: "Your GoStone friend QR code on a Go board",
  cameraError: "Camera unavailable. You can scan an image instead.",
  image: "Scan an image",
  invalid: "No GoStone friend QR code found.",
  expired: "This QR code has expired. Ask the player to show a new one.",
  own: "This is your own QR code.",
  alreadyFriends: "You are already friends.",
  sending: "Sending friend request…",
  refresh: "Show a new code",
};

const copy: Partial<Record<Locale, typeof en>> = {
  de: {
    show: "QR-Code zeigen",
    scan: "QR-Code scannen",
    showHint: "Wer dein Go-Brett scannt, sendet dir eine Freundschaftsanfrage.",
    scanHint: "Richte die Kamera auf den GoStone-QR-Code der anderen Person.",
    qrImage: "Dein GoStone-Freundschaftscode auf einem Go-Brett",
    cameraError: "Die Kamera ist nicht verfügbar. Du kannst stattdessen ein Bild scannen.",
    image: "Bild scannen",
    invalid: "Kein GoStone-Freundschaftscode gefunden.",
    expired: "Der QR-Code ist abgelaufen. Bitte die andere Person um einen neuen.",
    own: "Das ist dein eigener QR-Code.",
    alreadyFriends: "Ihr seid bereits befreundet.",
    sending: "Freundschaftsanfrage wird gesendet …",
    refresh: "Neuen Code zeigen",
  },
};

export function getFriendQrCopy(locale: Locale) {
  return copy[locale] ?? en;
}
