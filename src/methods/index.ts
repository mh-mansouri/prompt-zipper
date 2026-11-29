import type { Compressor } from '../core/types';
import { rulesCompressor } from './rules';

/** All available methods. To add one, create src/methods/<id>/index.ts and list it here. */
export const METHODS: readonly Compressor[] = [rulesCompressor];

export function getMethod(id: string): Compressor | undefined {
  return METHODS.find((m) => m.id === id);
}
