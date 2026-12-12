import { stripLocalePrefix } from "@/lib/i18n/routing";

const QR_ORIGIN = "https://gostone.app";

export function friendQrPath(token: unknown): string | null {
  return typeof token === "string" && /^[A-Za-z0-9_-]{22}$/.test(token)
    ? `/friends?qr=${token}`
    : null;
}

export function friendQrToken(url: URL): string | null {
  const token = url.searchParams.get("qr");
  return stripLocalePrefix(url.pathname) === "/friends" && !url.hash && friendQrPath(token)
    && [...url.searchParams].length === 1 ? token : null;
}

export function friendQrUrl(token: string): string {
  return QR_ORIGIN + friendQrPath(token);
}

export function scanFriendQr(value: string): string | null {
  try {
    const url = new URL(value);
    return url.origin === QR_ORIGIN && !url.username && !url.password ? friendQrToken(url) : null;
  } catch {
    return null;
  }
}
