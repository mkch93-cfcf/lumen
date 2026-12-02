import {
  CHARACTER_SHEET_PROMPT,
  PREVIOUS_CHARACTER_SHEET_PROMPT,
} from "./character-sheet-prompt";
import type { PromptTemplate, TemplateRepository } from "./types";

export const TEMPLATE_STORAGE_KEY = "lumen.templates.v1";
export const TEMPLATE_INIT_KEY = "lumen.templates.initialized";

type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function isTemplate(value: unknown): value is PromptTemplate {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    typeof record.prompt === "string" &&
    typeof record.createdAt === "number" &&
    typeof record.updatedAt === "number"
  );
}

export function createMemoryTemplateRepository(
  initial: PromptTemplate[] = [],
): TemplateRepository {
  const items = [...initial];
  return {
    list: () => items.map((item) => ({ ...item })),
    save: (template) => {
      const index = items.findIndex((item) => item.id === template.id);
      if (index === -1) items.push({ ...template });
      else items[index] = { ...template };
    },
    remove: (id) => {
      const index = items.findIndex((item) => item.id === id);
      if (index !== -1) items.splice(index, 1);
    },
  };
}

export function createLocalStorageTemplateRepository(
  storage: KeyValueStore,
  key = TEMPLATE_STORAGE_KEY,
): TemplateRepository {
  const read = (): PromptTemplate[] => {
    const raw = storage.getItem(key);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isTemplate);
    } catch {
      return [];
    }
  };

  const write = (templates: PromptTemplate[]) => {
    storage.setItem(key, JSON.stringify(templates));
  };

  return {
    list: read,
    save: (template) => {
      const items = read();
      const index = items.findIndex((item) => item.id === template.id);
      if (index === -1) items.push(template);
      else items[index] = template;
      write(items);
    },
    remove: (id) => {
      write(read().filter((item) => item.id !== id));
    },
  };
}

export const STARTER_TEMPLATES: PromptTemplate[] = [
  {
    id: "starter-still-life",
    name: "Still life",
    prompt:
      "A {style} still life of {subject} on a linen cloth, soft north light, quiet background, photographed from a {angle}.",
    createdAt: 1,
    updatedAt: 1,
  },
  {
    id: "starter-poster",
    name: "Travel poster",
    prompt:
      'A {style} travel poster of {place}. Large title text reading "{title}". Limited palette, visible print texture, no extra lettering.',
    createdAt: 2,
    updatedAt: 2,
  },
  {
    id: "starter-character",
    name: "Character sheet",
    prompt: CHARACTER_SHEET_PROMPT,
    createdAt: 3,
    updatedAt: 3,
  },
];

/**
 * Seed starters once. If the character sheet is still the previous default,
 * replace that prompt. A user-edited prompt is left alone.
 */
export function ensureStarterTemplates(
  repo: TemplateRepository,
  storage: KeyValueStore,
  initKey = TEMPLATE_INIT_KEY,
): PromptTemplate[] {
  const initialized = storage.getItem(initKey) === "1";
  if (!initialized && repo.list().length === 0) {
    for (const template of STARTER_TEMPLATES) repo.save(template);
  }
  const character = repo.list().find((template) => template.id === "starter-character");
  if (character && character.prompt === PREVIOUS_CHARACTER_SHEET_PROMPT) {
    repo.save({ ...character, prompt: CHARACTER_SHEET_PROMPT });
  }
  if (!initialized) storage.setItem(initKey, "1");
  return repo.list();
}
