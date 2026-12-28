import { v7 } from "uuid";

/** New row id: UUIDv7, time-ordered so indexes stay compact (DECISIONS D-28). */
export const newId = (): string => v7();
