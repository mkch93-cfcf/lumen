export type WildcardChoice = string | "random";

const WILDCARD = /__([A-Za-z][A-Za-z0-9_]*)__/g;

export function extractWildcards(prompt: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const match of prompt.matchAll(WILDCARD)) {
    const name = match[1];
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

/**
 * Replace each __name__ once per call. A random choice is rolled once for that
 * name, so repeated tokens in one prompt share a value. Call again per image.
 */
export function resolveWildcards(
  prompt: string,
  choices: Record<string, WildcardChoice>,
  catalogs: Record<string, readonly string[]>,
  random: () => number = Math.random,
): { prompt: string; chosen: Record<string, string> } {
  const chosen: Record<string, string> = {};
  for (const name of extractWildcards(prompt)) {
    const items = catalogs[name] ?? [];
    const choice = choices[name] ?? "random";
    if (choice !== "random" && items.includes(choice)) {
      chosen[name] = choice;
      continue;
    }
    if (items.length === 0) continue;
    const index = Math.min(items.length - 1, Math.floor(random() * items.length));
    chosen[name] = items[index] ?? items[0];
  }

  const resolved = prompt.replace(WILDCARD, (token, name: string) => chosen[name] ?? token);
  return { prompt: resolved, chosen };
}
