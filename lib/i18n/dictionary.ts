import { de } from "./catalogs/de";
import { en, type Dictionary } from "./catalogs/en";
import { es } from "./catalogs/es";
import { fr } from "./catalogs/fr";
import { it } from "./catalogs/it";
import { ja } from "./catalogs/ja";
import { ko } from "./catalogs/ko";
import { ky } from "./catalogs/ky";
import { zh } from "./catalogs/zh";
import type { Locale } from "./config";

export type { Dictionary } from "./catalogs/en";

const DICTIONARIES: Record<Locale, Dictionary> = { de, en, es, fr, it, ja, ko, ky, zh };

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale];
}

export type AuthErrorCode = keyof Dictionary["auth"]["errors"];
export type ApiErrorCode = keyof Dictionary["apiErrors"];

export function localizedAuthError(
  dictionary: Dictionary,
  code: string | undefined,
  fallback: AuthErrorCode,
): string {
  if (code && Object.prototype.hasOwnProperty.call(dictionary.auth.errors, code)) {
    return dictionary.auth.errors[code as AuthErrorCode];
  }
  return dictionary.auth.errors[fallback];
}

export function localizedApiError(
  dictionary: Dictionary,
  error: unknown,
  fallback: string,
): string {
  const code = error && typeof error === "object" && "code" in error
    ? (error as { code?: unknown }).code
    : null;
  if (
    typeof code === "string"
    && Object.prototype.hasOwnProperty.call(dictionary.apiErrors, code)
  ) {
    return dictionary.apiErrors[code as ApiErrorCode];
  }
  return fallback;
}
