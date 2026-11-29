import { protect, restore, unmask } from './protect';
import { countTokens } from './tokens';
import type { CompressOptions, CompressResult, Compressor } from './types';

/**
 * Runs one method on a prompt: masks protected spans, compresses, restores the spans and counts
 * tokens. If the method damaged a protected span, the original text is returned unchanged.
 */
export async function zip(
  input: string,
  method: Compressor,
  opts: CompressOptions,
): Promise<CompressResult> {
  const tokensBefore = countTokens(input);
  const { masked, spans } = protect(input);
  const result = await method.compress(masked, opts);
  const restored = restore(result.output, spans);

  if (!restored.ok) {
    return {
      method: method.id,
      output: input,
      tokensBefore,
      tokensAfter: tokensBefore,
      changes: [],
      intact: false,
    };
  }

  return {
    method: method.id,
    output: restored.text,
    tokensBefore,
    tokensAfter: countTokens(restored.text),
    changes: result.changes.map((c) => ({
      ...c,
      before: unmask(c.before, spans),
      after: unmask(c.after, spans),
    })),
    intact: true,
  };
}
