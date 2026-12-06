import { Tiktoken } from 'js-tiktoken/lite';
import o200k_base from 'js-tiktoken/ranks/o200k_base';

/**
 * Approximate token count, computed locally. Claude's tokenizer is not public, so this uses
 * OpenAI's o200k_base encoding (GPT-4o, GPT-4.1, GPT-5) as a stand-in. The older cl100k_base
 * counted Persian about twice as high. Show it as "approx." in the UI.
 */
let encoder: Tiktoken | undefined;

export function countTokens(text: string): number {
  encoder ??= new Tiktoken(o200k_base);
  // Treat special tokens such as <|endoftext|> as plain text. By default the encoder throws on them.
  return encoder.encode(text, [], []).length;
}
