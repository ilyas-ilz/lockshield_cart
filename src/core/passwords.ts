const COMMON = ["password", "passw", "qwerty", "welcome", "letmein", "admin", "lockshield", "iloveyou", "abcdef", "dubai", "firesafety", "changeme", "secret"];
/** Refuses the passwords people try first. Returns one plain sentence, or null when it is fine. */
export function weakPassword(p: string, about: string[] = []): string | null {
  const low = p.toLowerCase(), left = [...COMMON, ...about.flatMap((x) => x.toLowerCase().split(/[^a-z0-9]+/)).filter((x) => x.length > 2)].reduce((s, w) => s.split(w).join(""), low).replace(/[^a-z0-9]/g, "");
  if (new Set(low).size < 5) return "Use more different letters and numbers";
  if (/^\d+$/.test(p)) return "Numbers alone are easy to guess. Add some words";
  if (left.replace(/\d/g, "").length < 4 && left.length < 8) return "This password is easy to guess. Try three words that do not belong together";
  return null;
}
