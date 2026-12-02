const PLACEHOLDER = /\{([A-Za-z][A-Za-z0-9_]*)\}/g;

export function extractPlaceholders(prompt: string): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  for (const match of prompt.matchAll(PLACEHOLDER)) {
    const name = match[1];
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  return names;
}

export function fillTemplate(prompt: string, values: Record<string, string>): string {
  return prompt.replace(PLACEHOLDER, (token, name: string) => {
    const value = values[name];
    if (value === undefined || value.trim() === "") return token;
    return value.trim();
  });
}
