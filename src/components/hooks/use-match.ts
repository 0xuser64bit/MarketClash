"use client";

import type { Connection, PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  type MatchLocation,
  type MatchView,
  decodeMatch,
  locateMatch,
} from "@/chain/client";
import { baseConnection, clockOffset, erConnection } from "@/chain/connections";
import { fetchPrices, type FeedPrice } from "@/chain/oracle";
import { PROGRAM_ID } from "@/chain/program";
import {
  DEFAULT_VALIDATOR,
  type ErValidator,
  validatorByIdentity,
} from "@/chain/validators";
import { AppError, serializeError } from "@/lib/errors";
import { logger } from "@/lib/logger";
import { useProgram } from "./use-chain";

const log = logger.child({ scope: "match-feed" });

/** A failed background read is retried on the next tick; keep it for debugging only. */
const quiet =
  (what: string) =>
  (err: unknown): null => {
    log.debug(`${what} failed`, { err: serializeError(err) });
    return null;
  };

export interface LiveMatch {
  readonly match: MatchView | null;
  /** "loading" until the first read; "delegated" means the live copy is on `validator`. */
  readonly location: MatchLocation | "loading";
  readonly validator: ErValidator | null;
  /**
   * False while only the Solana copy of a delegated match is known: that copy is the
   * state at delegation (old session keys, no moves), so nothing should act on it.
   */
  readonly live: boolean;
  /** Bumps on every fresh state, so effects can react to same-shaped updates. */
  readonly version: number;
  /** Reads the match again now, e.g. right after a settlement or claim confirms. */
  readonly refresh: () => Promise<void>;
  /**
   * Resolves with the Solana copy once the match is back there (at once if it already
   * is), so an action can be pressed while a finished match is still returning.
   */
  readonly untilOnBase: () => Promise<MatchView>;
}

/** How often to look for a finished match's return to Solana (it takes about a second). */
const RETURN_POLL_MS = 400;
/** How long to wait for that return before giving up on an action. */
const RETURN_TIMEOUT_MS = 45_000;

/**
 * Follows a match wherever it lives: Solana while open or after settlement, its ER while
 * delegated (websocket updates with a polling fallback).
 */
export function useMatch(address: PublicKey | null): LiveMatch {
  const program = useProgram();
  const [state, setState] = useState<
    Omit<LiveMatch, "refresh" | "untilOnBase"> & {
      readonly address: PublicKey | null;
    }
  >({
    address: null,
    match: null,
    location: "loading",
    validator: null,
    live: false,
    version: 0,
  });
  const refreshRef = useRef<() => Promise<void>>(() => Promise.resolve());

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    let erPoll: ReturnType<typeof setInterval> | undefined;
    let returnPoll: ReturnType<typeof setInterval> | undefined;
    let following: string | undefined;

    const decode = (data: Buffer): MatchView | null => {
      try {
        return decodeMatch(program, address, data);
      } catch (err) {
        // RPC account data is untrusted: a wrong account type, closed match or bad bytes
        // must read as a missing match, never as an unhandled rejection.
        log.debug("Ignoring an undecodable match account", {
          address: address.toBase58(),
          err: serializeError(err),
        });
        return null;
      }
    };

    const publish = (
      match: MatchView | null,
      location: MatchLocation,
      validator: ErValidator | null,
      live = true,
    ) => {
      if (cancelled) return;
      setState((prev) => ({
        address,
        match,
        location,
        validator,
        live,
        version: prev.address?.equals(address) === true ? prev.version + 1 : 1,
      }));
      // A finished match is about to return to Solana (about a second); look often
      // instead of waiting for the base poll, so the claim goes out the moment it lands.
      if (
        live &&
        location === "delegated" &&
        match &&
        (match.status === "finished" || match.status === "voided")
      ) {
        void checkBase();
        returnPoll ??= setInterval(() => void checkBase(), RETURN_POLL_MS);
      }
    };

    const followEr = (validator: ErValidator) => {
      if (following === validator.id) return;
      stopEr();
      following = validator.id;
      const er = erConnection(validator);
      const read = async () => {
        const info = await er
          .getAccountInfo(address, "processed")
          .catch(quiet("ER account read"));
        if (info?.owner.equals(PROGRAM_ID)) {
          const match = decode(info.data);
          if (match) publish(match, "delegated", validator);
        }
      };
      void read();
      const id = er.onAccountChange(
        address,
        (info) => {
          if (info.owner.equals(PROGRAM_ID)) {
            const match = decode(info.data);
            if (match) publish(match, "delegated", validator);
          }
        },
        { commitment: "processed" },
      );
      unsubscribe = () =>
        void er.removeAccountChangeListener(id).catch(() => {});
      erPoll = setInterval(() => void read(), 2_000);
    };

    const stopEr = () => {
      if (returnPoll) clearInterval(returnPoll);
      returnPoll = undefined;
      unsubscribe?.();
      unsubscribe = undefined;
      if (erPoll) clearInterval(erPoll);
      erPoll = undefined;
      following = undefined;
    };

    async function checkBase(): Promise<void> {
      const current = address;
      if (!current) return;
      try {
        const located = await locateMatch(baseConnection(), current).catch(
          () => null,
        );
        if (!located || cancelled) return;
        if (located.location === "missing") {
          stopEr();
          publish(null, "missing", null);
          return;
        }
        if (located.location === "base" && located.data) {
          stopEr();
          const match = decode(located.data);
          publish(match, match ? "base" : "missing", null);
          return;
        }
        if (located.location === "delegated" && located.data && !following) {
          // The Solana copy is the state at delegation: enough to find the validator.
          const snapshot = decode(located.data);
          if (!snapshot) {
            publish(null, "missing", null);
            return;
          }
          const validator =
            validatorByIdentity(snapshot.validator) ?? DEFAULT_VALIDATOR;
          publish(snapshot, "delegated", validator, false);
          followEr(validator);
        }
      } catch (err) {
        log.debug("Match lookup failed", {
          address: current.toBase58(),
          err: serializeError(err),
        });
      }
    }

    refreshRef.current = checkBase;
    void checkBase();
    const basePoll = setInterval(() => void checkBase(), 2_000);
    return () => {
      cancelled = true;
      refreshRef.current = () => Promise.resolve();
      clearInterval(basePoll);
      stopEr();
    };
  }, [address, program]);

  const untilOnBase = useCallback(async (): Promise<MatchView> => {
    if (!address) {
      throw new AppError(
        "TRANSACTION_FAILED",
        "There is no match to wait for.",
      );
    }
    const deadline = Date.now() + RETURN_TIMEOUT_MS;
    for (;;) {
      const located = await locateMatch(baseConnection(), address).catch(
        quiet("Return check"),
      );
      if (located?.location === "base" && located.data) {
        const match = decodeMatch(program, address, located.data);
        void refreshRef.current();
        return match;
      }
      if (Date.now() > deadline) {
        throw new AppError(
          "TRANSACTION_FAILED",
          "The result has not reached Solana yet. Try again in a moment.",
        );
      }
      await new Promise((r) => setTimeout(r, RETURN_POLL_MS));
    }
  }, [address, program]);

  if (!address) {
    return {
      match: null,
      location: "missing",
      validator: null,
      live: true,
      version: 0,
      refresh: () => Promise.resolve(),
      untilOnBase,
    };
  }
  if (state.address?.equals(address) !== true) {
    return {
      match: null,
      location: "loading",
      validator: null,
      live: false,
      version: 0,
      refresh: () => Promise.resolve(),
      untilOnBase,
    };
  }
  return {
    match: state.match,
    location: state.location,
    validator: state.validator,
    live: state.live,
    version: state.version,
    refresh: () => refreshRef.current(),
    untilOnBase,
  };
}

export interface ChainClock {
  /** Chain time in unix seconds, or null before the first local tick. */
  readonly now: number | null;
  /** Chain time minus local time, in seconds (0 until the first sync). */
  readonly offset: number;
}

/**
 * Chain time for deadlines: the Clock sysvar of `connection` (the ER while a match runs
 * there), resynced every 15 s and advanced locally four times a second between syncs.
 */
export function useChainClock(connection: Connection | null): ChainClock {
  const [clock, setClock] = useState<ChainClock>({ now: null, offset: 0 });
  const offset = useRef(0);

  useEffect(() => {
    const target = connection ?? baseConnection();
    let cancelled = false;
    const sync = async () => {
      const measured = await clockOffset(target).catch(quiet("Clock sync"));
      if (measured !== null && !cancelled) offset.current = measured;
    };
    const tick = () =>
      setClock({
        now: Date.now() / 1000 + offset.current,
        offset: offset.current,
      });
    void sync();
    tick();
    const resync = setInterval(() => void sync(), 15_000);
    const ticker = setInterval(tick, 250);
    return () => {
      cancelled = true;
      clearInterval(resync);
      clearInterval(ticker);
    };
  }, [connection]);

  return clock;
}

export interface PricePoint {
  readonly at: number;
  readonly price: bigint;
}

/** Live oracle prices from an ER (where the feeds update), with a short history per asset. */
export function usePrices(
  validator: ErValidator | null,
  capacity = 90,
): {
  latest: (FeedPrice | null)[];
  history: PricePoint[][];
} {
  const connection = useMemo(
    () => erConnection(validator ?? DEFAULT_VALIDATOR),
    [validator],
  );
  const [state, setState] = useState<{
    latest: (FeedPrice | null)[];
    history: PricePoint[][];
  }>({
    latest: [],
    history: [],
  });

  useEffect(() => {
    let cancelled = false;
    const read = async () => {
      if (document.visibilityState !== "visible") return;
      const prices = await fetchPrices(connection).catch(quiet("Price read"));
      if (!prices || cancelled) return;
      const at = Date.now();
      setState((prev) => ({
        latest: prices,
        history: prices.map((p, i) => {
          const series = prev.history[i] ?? [];
          if (!p) return series;
          const next = [...series, { at, price: p.price }];
          return next.length > capacity
            ? next.slice(next.length - capacity)
            : next;
        }),
      }));
    };
    void read();
    const timer = setInterval(() => void read(), 1_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [connection, capacity]);

  return state;
}
