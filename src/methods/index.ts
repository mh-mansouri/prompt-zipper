import { chain } from '../core/chain';
import type { Compressor } from '../core/types';
import { rulesCompressor } from './rules';
import { structureCompressor } from './structure';

/** Structure goes last: it compares and merges sentences that Rules has already shortened. */
export const rulesAndStructure = chain('rules+structure', [rulesCompressor, structureCompressor]);

/** All available methods. To add one, create src/methods/<id>/index.ts and list it here. */
export const METHODS: readonly Compressor[] = [
  rulesCompressor,
  structureCompressor,
  rulesAndStructure,
];

export function getMethod(id: string): Compressor | undefined {
  return METHODS.find((m) => m.id === id);
}
