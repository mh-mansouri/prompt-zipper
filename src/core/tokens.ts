import { Tiktoken } from 'js-tiktoken/lite';
import cl100k_base from 'js-tiktoken/ranks/cl100k_base';

/**
 * Approximate token count, computed locally. Claude's tokenizer is not public, so this uses
 * OpenAI's cl100k_base encoding as a stand-in. Show it as "approx." in the UI.
 */
let encoder: Tiktoken | undefined;

export function countTokens(text: string): number {
  encoder ??= new Tiktoken(cl100k_base);
  // Treat special tokens such as <|endoftext|> as plain text. By default the encoder throws on them.
  return encoder.encode(text, [], []).length;
}
