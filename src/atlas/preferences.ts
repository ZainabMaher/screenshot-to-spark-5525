export const THEME_KEY = "concept-atlas:theme";
export const HINT_KEY = "concept-atlas:connection-hint";
export function readTheme(): boolean {
  try { return localStorage.getItem(THEME_KEY) === "dark"; } catch { return false; }
}
export function saveTheme(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
  try { localStorage.setItem(THEME_KEY, dark ? "dark" : "light"); } catch { /* Theme remains usable without storage. */ }
}
export function keyboardAction(event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">, editing: boolean) {
  if (event.key === "Escape") return "close";
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") return "search";
  if (!editing && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.toLowerCase() === "n") return "add";
  return undefined;
}export function readHintSeen(): boolean {
  try { return localStorage.getItem(HINT_KEY) === "seen"; } catch { return false; }
}
export function saveHintSeen() {
  try { localStorage.setItem(HINT_KEY, "seen"); } catch { /* Hint simply reappears next visit. */ }
}
export function hasSavedStore(): boolean {
  try { return localStorage.getItem("concept-atlas:v1") !== null; } catch { return false; }
}
