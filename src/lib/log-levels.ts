// Separate module so src/env.ts can validate log levels without importing the logger
// (which itself reads env).
export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];
