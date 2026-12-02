import assert from "node:assert/strict";
import test from "node:test";
import { CHARACTER_SHEET_PROMPT } from "./character-sheet-prompt";
import { EMOTION_ITEMS } from "./emotion";
import { OUTFIT_CATEGORY_ITEMS } from "./outfit-category";
import { fillTemplate } from "./placeholders";
import {
  createMemoryWildcardRepository,
  ensureDefaultWildcards,
  migrateEmotionWildcard,
  resetDefaultWildcards,
} from "./wildcard-storage";
import { extractWildcards, resolveWildcards } from "./wildcards";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
  };
}

test("extracts wildcard tokens without touching placeholders", () => {
  const prompt = "A {style} outfit category of '__outfit_category__' and __mood__.";
  assert.deepEqual(extractWildcards(prompt), ["outfit_category", "mood"]);
  assert.equal(fillTemplate(prompt, { style: "ink" }).includes("{style}"), false);
  assert.equal(fillTemplate(prompt, { style: "ink" }).includes("__outfit_category__"), true);
});

test("resolves a chosen item and rolls random once per image", () => {
  const prompt = "OUTFIT: __outfit_category__. Again __outfit_category__.";
  const catalogs = { outfit_category: ["Casual", "Formal", "Swimwear"] };
  const picked = resolveWildcards(prompt, { outfit_category: "Formal" }, catalogs, () => 0);
  assert.equal(picked.prompt, "OUTFIT: Formal. Again Formal.");

  let roll = 0;
  const rolls = [0.1, 0.9];
  const first = resolveWildcards(prompt, { outfit_category: "random" }, catalogs, () => rolls[roll++] ?? 0);
  const second = resolveWildcards(prompt, { outfit_category: "random" }, catalogs, () => rolls[roll++] ?? 0);
  assert.equal(first.chosen.outfit_category, "Casual");
  assert.equal(second.chosen.outfit_category, "Swimwear");
  assert.notEqual(first.prompt, second.prompt);
});

test("character sheet prompt is the uploaded text", () => {
  assert.equal(CHARACTER_SHEET_PROMPT.length, 2041);
  assert.equal(CHARACTER_SHEET_PROMPT.includes("__outfit_category__"), true);
  assert.equal(CHARACTER_SHEET_PROMPT.includes("\u2014"), true);
  assert.equal(CHARACTER_SHEET_PROMPT.split("\n").length, 10);
  assert.equal(OUTFIT_CATEGORY_ITEMS.length, 73);
  assert.equal(OUTFIT_CATEGORY_ITEMS[0], "Casual");
  assert.equal(OUTFIT_CATEGORY_ITEMS[72], "2020s Night Out");
});

test("seeded wildcards do not overwrite edits, and reset restores the defaults", () => {
  const storage = memoryStorage();
  const repo = createMemoryWildcardRepository();
  const seeded = ensureDefaultWildcards(repo, storage);
  assert.equal(seeded.find((wildcard) => wildcard.name === "outfit_category")?.items.length, 73);
  assert.equal(seeded.find((wildcard) => wildcard.name === "human_emotion")?.items.length, 32);
  assert.equal(seeded.find((wildcard) => wildcard.name === "emotion"), undefined);
  assert.equal(seeded.find((wildcard) => wildcard.name === "background")?.items.length, 60);
  assert.equal(seeded.find((wildcard) => wildcard.name === "human_emotion")?.items[0], "Happiness / Joy");
  assert.equal(
    seeded.find((wildcard) => wildcard.name === "background")?.items[0],
    "clean white background",
  );

  const outfit = seeded.find((wildcard) => wildcard.name === "outfit_category");
  assert.ok(outfit);
  repo.save({ ...outfit, items: ["Only one"], updatedAt: 9 });
  repo.save({
    id: "custom",
    name: "mood",
    items: ["calm"],
    createdAt: 2,
    updatedAt: 2,
  });
  const again = ensureDefaultWildcards(repo, storage);
  assert.deepEqual(again.find((wildcard) => wildcard.name === "outfit_category")?.items, ["Only one"]);

  const reset = resetDefaultWildcards(repo, 20);
  assert.equal(reset.find((wildcard) => wildcard.name === "outfit_category")?.items.length, 73);
  assert.equal(reset.find((wildcard) => wildcard.name === "human_emotion")?.items.length, 32);
  assert.equal(reset.find((wildcard) => wildcard.name === "background")?.items.length, 60);
  assert.equal(reset.find((wildcard) => wildcard.name === "mood")?.items[0], "calm");
});

test("an older seed gains the new defaults without rewriting outfit_category", () => {
  const storage = memoryStorage();
  storage.setItem("lumen.wildcards.initialized", "1");
  const repo = createMemoryWildcardRepository([
    {
      id: "wildcard-outfit-category",
      name: "outfit_category",
      items: ["Edited"],
      createdAt: 1,
      updatedAt: 4,
    },
  ]);
  const upgraded = ensureDefaultWildcards(repo, storage);
  assert.deepEqual(upgraded.find((wildcard) => wildcard.name === "outfit_category")?.items, ["Edited"]);
  assert.equal(upgraded.find((wildcard) => wildcard.name === "human_emotion")?.items.length, 32);
  assert.equal(upgraded.find((wildcard) => wildcard.name === "background")?.items.length, 60);
  const again = ensureDefaultWildcards(repo, storage);
  assert.equal(again.find((wildcard) => wildcard.name === "human_emotion")?.items.length, 32);
});

test("a version 2 library renames the untouched emotion default", () => {
  const storage = memoryStorage();
  storage.setItem("lumen.wildcards.initialized", "1");
  storage.setItem("lumen.wildcards.seedVersion", "2");
  const repo = createMemoryWildcardRepository([
    {
      id: "wildcard-emotion",
      name: "emotion",
      items: [...EMOTION_ITEMS],
      createdAt: 1,
      updatedAt: 1,
    },
  ]);
  const upgraded = ensureDefaultWildcards(repo, storage);
  assert.equal(upgraded.some((wildcard) => wildcard.name === "emotion"), false);
  assert.equal(upgraded.find((wildcard) => wildcard.name === "human_emotion")?.items.length, 32);
  assert.equal(storage.getItem("lumen.wildcards.seedVersion"), "3");
});

test("renames an existing emotion wildcard when human_emotion is missing", () => {
  const repo = createMemoryWildcardRepository([
    {
      id: "wildcard-emotion",
      name: "emotion",
      items: [...EMOTION_ITEMS],
      createdAt: 1,
      updatedAt: 1,
    },
  ]);
  assert.equal(migrateEmotionWildcard(repo), "renamed");
  assert.equal(repo.list().find((wildcard) => wildcard.name === "emotion"), undefined);
  assert.equal(repo.list().find((wildcard) => wildcard.name === "human_emotion")?.items.length, 32);
});

test("removes an unedited emotion default when human_emotion already exists", () => {
  const repo = createMemoryWildcardRepository([
    {
      id: "wildcard-emotion",
      name: "emotion",
      items: [...EMOTION_ITEMS],
      createdAt: 1,
      updatedAt: 1,
    },
    {
      id: "wildcard-human-emotion",
      name: "human_emotion",
      items: ["Kept"],
      createdAt: 2,
      updatedAt: 2,
    },
  ]);
  assert.equal(migrateEmotionWildcard(repo), "removed-default");
  assert.equal(repo.list().some((wildcard) => wildcard.name === "emotion"), false);
  assert.deepEqual(repo.list().find((wildcard) => wildcard.name === "human_emotion")?.items, ["Kept"]);
});

test("keeps an edited emotion wildcard when human_emotion already exists", () => {
  const repo = createMemoryWildcardRepository([
    {
      id: "custom-emotion",
      name: "emotion",
      items: ["My own feeling"],
      createdAt: 1,
      updatedAt: 3,
    },
    {
      id: "wildcard-human-emotion",
      name: "human_emotion",
      items: [...EMOTION_ITEMS],
      createdAt: 2,
      updatedAt: 2,
    },
  ]);
  assert.equal(migrateEmotionWildcard(repo), "kept-edited");
  assert.deepEqual(repo.list().find((wildcard) => wildcard.name === "emotion")?.items, ["My own feeling"]);
});
