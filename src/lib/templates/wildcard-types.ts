export type Wildcard = {
  id: string;
  name: string;
  items: string[];
  createdAt: number;
  updatedAt: number;
};

export interface WildcardRepository {
  list(): Wildcard[];
  save(wildcard: Wildcard): void;
  remove(id: string): void;
}
