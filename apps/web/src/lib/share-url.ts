import { encodeShareState } from "@kerfkit/core";

/**
 * Encodes a studio state payload into the `?s=` query parameter, updates the
 * current URL via `history.replaceState`, and copies the link to the clipboard.
 */
export async function copyShareStateUrl(state: unknown): Promise<string> {
  const token = encodeShareState(state);
  const url = new URL(window.location.href);
  url.searchParams.set("s", token);
  const shareUrl = url.toString();
  await navigator.clipboard.writeText(shareUrl);
  window.history.replaceState({}, "", shareUrl);
  return shareUrl;
}
