import type { MeshData } from '../geometry';

export interface GeneratedPart {
  id: string;
  name: string;
  qty: number;
  mesh: MeshData;
  printNote: string;
}

export interface GenerationResult {
  parts: GeneratedPart[];
  facts: Record<string, string | number>;
  warnings: string[];
}
