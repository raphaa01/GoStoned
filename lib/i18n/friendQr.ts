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
  it: {
    show: "Mostra codice QR",
    scan: "Scansiona codice QR",
    showHint: "Fai scansionare il tuo tavoliere all’altro giocatore per ricevere una richiesta di amicizia.",
    scanHint: "Punta la fotocamera sul codice QR GoStone di un altro giocatore.",
    qrImage: "Il tuo codice QR di amicizia GoStone su un tavoliere di Go",
    cameraError: "Fotocamera non disponibile. Puoi scansionare un’immagine.",
    image: "Scansiona un’immagine",
    invalid: "Nessun codice QR di amicizia GoStone trovato.",
    expired: "Questo codice QR è scaduto. Chiedi al giocatore di mostrarne uno nuovo.",
    own: "Questo è il tuo codice QR.",
    alreadyFriends: "Siete già amici.",
    sending: "Invio della richiesta di amicizia…",
    refresh: "Mostra un nuovo codice"
  },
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
