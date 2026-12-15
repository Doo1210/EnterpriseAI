export const assistantPromptLimit = 20_000

// Match the counter for characters outside the BMP as well as ordinary text.
export function assistantPromptLength(text: string) {
  return Array.from(text).length
}
