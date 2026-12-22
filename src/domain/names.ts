/** The first name or ID with this prefix, counting from 1, that is not taken. */
export const firstFree = (prefix: string, taken: readonly string[], from = 1): string =>
  taken.includes(`${prefix}${from}`) ? firstFree(prefix, taken, from + 1) : `${prefix}${from}`
