/**
 * Browser stand-in for Node built-ins that client libraries reference on server-only
 * paths (Anchor's NodeWallet reads `fs`). Aliased in next.config.ts; never called.
 */
export {};
