/** Username suffix rules shared by the browser and the server (no database imports here). */

/** Every new username ends in this; people pick only the part before it (2026-12-30). */
export const HANDLE_SUFFIX = "mapfolk";
/** Longest name part: the whole handle stays within 20 characters. */
export const HANDLE_PREFIX_MAX = 20 - HANDLE_SUFFIX.length;
export const withSuffix = (prefix: string) => `${prefix.trim().toLowerCase()}${HANDLE_SUFFIX}`;
export const prefixOf = (handle: string) =>
  handle.endsWith(HANDLE_SUFFIX) ? handle.slice(0, -HANDLE_SUFFIX.length) : handle;
