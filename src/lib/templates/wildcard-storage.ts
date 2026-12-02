import { BACKGROUND_ITEMS } from "./background";
import { EMOTION_ITEMS } from "./emotion";
import { OUTFIT_CATEGORY_ITEMS } from "./outfit-category";
import type { Wildcard, WildcardRepository } from "./wildcard-types";

export const WILDCARD_STORAGE_KEY = "lumen.wildcards.v1";
export const WILDCARD_INIT_KEY = "lumen.wildcards.initialized";
export const WILDCARD_SEED_VERSION_KEY = "lumen.wildcards.seedVersion";
export const WILDCARD_SEED_VERSION = "3";

type KeyValueStore = Pick<Storage, "getItem" | "setItem" | "removeItem">;

type DefaultWildcard = {
  id: string;
  name: string;
  items: readonly string[];
};

export const DEFAULT_WILDCARDS: DefaultWildcard[] = [
  { id: "wildcard-outfit-category", name: "outfit_category", items: OUTFIT_CATEGORY_ITEMS },
  { id: "wildcard-human-emotion", name: "human_emotion", items: EMOTION_ITEMS },
  { id: "wildcard-background", name: "background", items: BACKGROUND_ITEMS },
];

export function defaultWildcard(name: string, now = 1): Wildcard {
  const seeded = DEFAULT_WILDCARDS.find((wildcard) => wildcard.name === name);
  if (!seeded) throw new Error(`Unknown default wildcard: ${name}`);
  return {
    id: seeded.id,
    name: seeded.name,
    items: [...seeded.items],
    createdAt: now,
    updatedAt: now,
  };
}

export function defaultOutfitWildcard(now = 1): Wildcard {
  return defaultWildcard("outfit_category", now);
}

function isWildcard(value: unknown): value is Wildcard {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.name === "string" &&
    Array.isArray(record.items) &&
    record.items.every((item) => typeof item === "string") &&
    typeof record.createdAt === "number" &&
    typeof record.updatedAt === "number"
  );
}

export function createMemoryWildcardRepository(initial: Wildcard[] = []): WildcardRepository {
  const items = initial.map((item) => ({ ...item, items: [...item.items] }));
  return {
    list: () => items.map((item) => ({ ...item, items: [...item.items] })),
    save: (wildcard) => {
      const index = items.findIndex((item) => item.id === wildcard.id);
      const copy = { ...wildcard, items: [...wildcard.items] };
      if (index === -1) items.push(copy);
      else items[index] = copy;
    },
    remove: (id) => {
      const index = items.findIndex((item) => item.id === id);
      if (index !== -1) items.splice(index, 1);
    },
  };
}

export function createLocalStorageWildcardRepository(
  storage: KeyValueStore,
  key = WILDCARD_STORAGE_KEY,
): WildcardRepository {
  const read = (): Wildcard[] => {
    const raw = storage.getItem(key);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(isWildcard);
    } catch {
      return [];
    }
  };
  const write = (wildcards: Wildcard[]) => {
    storage.setItem(key, JSON.stringify(wildcards));
  };
  return {
    list: read,
    save: (wildcard) => {
      const items = read();
      const index = items.findIndex((item) => item.id === wildcard.id);
      if (index === -1) items.push(wildcard);
      else items[index] = wildcard;
      write(items);
    },
    remove: (id) => {
      write(read().filter((item) => item.id !== id));
    },
  };
}

function sameItems(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item, index) => item === right[index]);
}

export type EmotionMigration = "renamed" | "removed-default" | "kept-edited" | "absent";

/**
 * Drop the old `emotion` default in favor of `human_emotion`.
 * If `human_emotion` is missing, rename `emotion` and keep its items.
 * If both exist and `emotion` is still the untouched 32-item default, remove it.
 * An edited `emotion` is left in place when `human_emotion` is already there.
 */
export function migrateEmotionWildcard(repo: WildcardRepository): EmotionMigration {
  const emotion = repo.list().find((wildcard) => wildcard.name === "emotion");
  if (!emotion) return "absent";
  const human = repo.list().find((wildcard) => wildcard.name === "human_emotion");
  if (!human) {
    repo.save({ ...emotion, name: "human_emotion" });
    return "renamed";
  }
  if (sameItems(emotion.items, EMOTION_ITEMS)) {
    repo.remove(emotion.id);
    return "removed-default";
  }
  return "kept-edited";
}

/** Add missing defaults. Existing names, including edited or deleted ones, are left alone. */
export function ensureDefaultWildcards(
  repo: WildcardRepository,
  storage: KeyValueStore,
  initKey = WILDCARD_INIT_KEY,
  versionKey = WILDCARD_SEED_VERSION_KEY,
): Wildcard[] {
  const version =
    storage.getItem(versionKey) ?? (storage.getItem(initKey) === "1" ? "1" : "0");
  if (version !== WILDCARD_SEED_VERSION) {
    migrateEmotionWildcard(repo);
    const names =
      version === "2"
        ? []
        : version === "1"
          ? ["human_emotion", "background"]
          : DEFAULT_WILDCARDS.map((wildcard) => wildcard.name);
    for (const name of names) {
      if (!repo.list().some((wildcard) => wildcard.name === name)) {
        repo.save(defaultWildcard(name));
      }
    }
    storage.setItem(versionKey, WILDCARD_SEED_VERSION);
    storage.setItem(initKey, "1");
  }
  return repo.list();
}

/** Restore every seeded list without deleting wildcards the user created. */
export function resetDefaultWildcards(repo: WildcardRepository, now = Date.now()): Wildcard[] {
  for (const seeded of DEFAULT_WILDCARDS) {
    const existing = repo.list().find((wildcard) => wildcard.name === seeded.name);
    repo.save({
      id: existing?.id ?? seeded.id,
      name: seeded.name,
      items: [...seeded.items],
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });
  }
  return repo.list();
}
