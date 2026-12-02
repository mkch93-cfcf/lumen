import assert from "node:assert/strict";
import test from "node:test";
import {
  createLocalStorageTemplateRepository,
  createMemoryTemplateRepository,
  ensureStarterTemplates,
  TEMPLATE_INIT_KEY,
  TEMPLATE_STORAGE_KEY,
} from "./storage";
import type { PromptTemplate } from "./types";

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

const sample: PromptTemplate = {
  id: "one",
  name: "One",
  prompt: "A {subject}",
  createdAt: 1,
  updatedAt: 1,
};

test("memory repository saves and removes", () => {
  const repo = createMemoryTemplateRepository();
  repo.save(sample);
  assert.equal(repo.list()[0]?.name, "One");
  repo.remove("one");
  assert.equal(repo.list().length, 0);
});

test("local storage repository round-trips and ignores corrupt data", () => {
  const storage = memoryStorage();
  const repo = createLocalStorageTemplateRepository(storage);
  repo.save(sample);
  const again = createLocalStorageTemplateRepository(storage);
  assert.equal(again.list()[0]?.prompt, "A {subject}");

  storage.setItem(TEMPLATE_STORAGE_KEY, "{");
  assert.deepEqual(createLocalStorageTemplateRepository(storage).list(), []);
});

test("starters seed once and stay gone after deletion", () => {
  const storage = memoryStorage();
  const repo = createLocalStorageTemplateRepository(storage);
  const seeded = ensureStarterTemplates(repo, storage);
  assert.equal(seeded.length, 3);
  assert.equal(storage.getItem(TEMPLATE_INIT_KEY), "1");

  for (const template of repo.list()) repo.remove(template.id);
  const second = ensureStarterTemplates(repo, storage);
  assert.equal(second.length, 0);
});
