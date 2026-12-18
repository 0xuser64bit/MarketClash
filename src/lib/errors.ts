/**
 * Application error model. Throw `AppError` for failures the app understands; anything
 * else is treated as unexpected. Codes are added when a feature needs them, never
 * speculatively.
 */
export type AppErrorCode =
  | "INVALID_CONFIGURATION"
  | "GAME_RUNTIME"
  /** A transaction was rejected, failed onchain or did not confirm in time. */
  | "TRANSACTION_FAILED"
  /** The wallet is missing, disconnected or refused to sign. */
  | "WALLET_UNAVAILABLE";

export class AppError extends Error {
  override readonly name = "AppError";
  readonly code: AppErrorCode;

  constructor(
    code: AppErrorCode,
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.code = code;
  }
}

export function isAppError(value: unknown): value is AppError {
  return value instanceof AppError;
}

export interface SerializedError {
  readonly name: string;
  readonly message: string;
  readonly code?: string;
  readonly digest?: string;
  readonly stack?: string;
  readonly cause?: SerializedError;
}

const MAX_CAUSE_DEPTH = 3;

/** Converts any thrown value into a plain, JSON-safe object for structured logs. */
export function serializeError(value: unknown, depth = 0): SerializedError {
  if (!(value instanceof Error)) {
    return { name: "NonError", message: describeNonError(value) };
  }
  const digest = getErrorDigest(value);
  return {
    name: value.name,
    message: value.message,
    ...(isAppError(value) && { code: value.code }),
    ...(digest !== undefined && { digest }),
    ...(value.stack !== undefined && { stack: value.stack }),
    ...(value.cause !== undefined &&
      depth < MAX_CAUSE_DEPTH && {
        cause: serializeError(value.cause, depth + 1),
      }),
  };
}

/** Next.js attaches a `digest` to server errors; it links client reports to server logs. */
export function getErrorDigest(value: unknown): string | undefined {
  if (typeof value === "object" && value !== null && "digest" in value) {
    return String(value.digest);
  }
  return undefined;
}

function describeNonError(value: unknown): string {
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
