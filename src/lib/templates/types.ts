export type PromptTemplate = {
  id: string;
  name: string;
  prompt: string;
  createdAt: number;
  updatedAt: number;
};

export type TemplateInput = {
  id?: string;
  name: string;
  prompt: string;
};

/**
 * Persistence is behind this interface so localStorage can be swapped
 * for a database later without rewriting the studio UI.
 */
export interface TemplateRepository {
  list(): PromptTemplate[];
  save(template: PromptTemplate): void;
  remove(id: string): void;
}
