import type { Compressor } from './types';

/** Runs methods one after another, each on the previous one's output. */
export function chain(id: string, methods: readonly Compressor[]): Compressor {
  return {
    id,
    name: methods.map((m) => m.name).join(' + '),
    async compress(input, opts) {
      let output = input;
      const changes = [];
      for (const method of methods) {
        const r = await method.compress(output, opts);
        output = r.output;
        changes.push(...r.changes);
      }
      return { output, changes };
    },
  };
}
