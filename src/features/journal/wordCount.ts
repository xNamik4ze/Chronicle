/** Count words: each letter/digit word counts one, each Han character counts one (Chinese has no spaces between words). */
export function countWords(text: string): number {
  return text.match(/\p{Script=Han}|[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)?.length ?? 0
}
