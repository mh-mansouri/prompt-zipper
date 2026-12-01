import { chain } from '../core/chain';
import type { Compressor } from '../core/types';
import { rulesCompressor } from './rules';
import { structureCompressor } from './structure';

/** Structure goes last: it compares and merges sentences that Rules has already shortened. */
export const rulesAndStructure: Compressor = {
  ...chain('rules+structure', [rulesCompressor, structureCompressor]),
  description: 'Rules first, then Structure. Works for any prompt.',
};

/** Used until another one is picked in the settings. */
export const DEFAULT_METHOD = rulesAndStructure;

/** All available methods. To add one, create src/methods/<id>/index.ts and list it here. */
export const METHODS: readonly Compressor[] = [
  rulesAndStructure,
  rulesCompressor,
  structureCompressor,
];

export function getMethod(id: string): Compressor | undefined {
  return METHODS.find((m) => m.id === id);
}
