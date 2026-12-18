import { env } from "@/env";
import { serializeError } from "./errors";
import type { LogLevel } from "./log-levels";

export type { LogLevel } from "./log-levels";

export type LogContext = Readonly<Record<string, unknown>>;

export interface LogRecord {
  readonly level: LogLevel;
  readonly time: string;
  readonly msg: string;
  readonly [key: string]: unknown;
}

export type LogSink = (record: LogRecord) => void;

export interface Logger {
  debug(msg: string, context?: LogContext): void;
  info(msg: string, context?: LogContext): void;
  warn(msg: string, context?: LogContext): void;
  error(msg: string, context?: LogContext): void;
  /** Returns a logger that adds `bindings` (e.g. `{ scope: "game" }`) to every record. */
  child(bindings: LogContext): Logger;
}

export interface LoggerOptions {
  level?: LogLevel;
  bindings?: LogContext;
  sink?: LogSink;
  now?: () => Date;
}

const SEVERITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

export function createLogger(options: LoggerOptions = {}): Logger {
  const {
    level = "info",
    bindings = {},
    sink = defaultSink,
    now = () => new Date(),
  } = options;

  const write = (recordLevel: LogLevel, msg: string, context?: LogContext) => {
    if (SEVERITY[recordLevel] < SEVERITY[level]) return;
    // Core fields are written last so context can never overwrite them.
    sink({
      ...bindings,
      ...normalizeContext(context),
      level: recordLevel,
      time: now().toISOString(),
      msg,
    });
  };

  return {
    debug: (msg, context) => write("debug", msg, context),
    info: (msg, context) => write("info", msg, context),
    warn: (msg, context) => write("warn", msg, context),
    error: (msg, context) => write("error", msg, context),
    child: (childBindings) =>
      createLogger({
        level,
        sink,
        now,
        bindings: { ...bindings, ...childBindings },
      }),
  };
}

function normalizeContext(
  context: LogContext | undefined,
): Record<string, unknown> {
  if (!context) return {};
  const normalized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(context)) {
    normalized[key] = value instanceof Error ? serializeError(value) : value;
  }
  return normalized;
}

/** JSON that tolerates bigint (lamports, slots) and circular references. */
export function stringifyRecord(record: LogRecord): string {
  const seen = new WeakSet<object>();
  return JSON.stringify(record, (_key, value: unknown) => {
    if (typeof value === "bigint") return value.toString();
    if (typeof value === "object" && value !== null) {
      if (seen.has(value)) return "[Circular]";
      seen.add(value);
    }
    return value;
  });
}

const CONSOLE_METHOD = {
  debug: "debug",
  info: "info",
  warn: "warn",
  error: "error",
} as const satisfies Record<LogLevel, keyof Console>;

/**
 * Server: one JSON object per line (machine-parseable by any log drain).
 * Browser: readable message plus the structured record for devtools.
 */
const defaultSink: LogSink =
  typeof window === "undefined"
    ? (record) => console[CONSOLE_METHOD[record.level]](stringifyRecord(record))
    : (record) => console[CONSOLE_METHOD[record.level]](record.msg, record);

export const logger = createLogger({
  level:
    env.NEXT_PUBLIC_LOG_LEVEL ??
    (env.NODE_ENV === "production" ? "info" : "debug"),
});
