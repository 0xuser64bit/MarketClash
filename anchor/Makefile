# Single source of truth for building and testing the program (see ADR 0005).
#
# SBPF_ARCH: Anchor 1.2 defaults to SBPF v3, which is NOT active on devnet or mainnet-beta
# (feature BUwGLeF3Lxyfv1J1wY8biFHBB2hrk2QhbNftQf3VV3cC, checked 2026-12-18), so a default
# build would pass local tests and then fail to deploy. v0 is cargo-build-sbf's default and
# is accepted by every cluster and by MagicBlock ERs, which clone programs from the base layer.
SBPF_ARCH ?= v0
PLATFORM_TOOLS ?= v1.57

.PHONY: build test fmt fmt-check lint check

build:
	NO_DNA=1 anchor build --arch $(SBPF_ARCH) --tools-version $(PLATFORM_TOOLS)

# Tests embed target/deploy/market_clash.so, so they always run against a fresh build.
test: build
	cargo test

fmt:
	cargo fmt --all

fmt-check:
	cargo fmt --all --check

# Clippy also compiles the tests, which need the built program binary.
lint: build
	cargo clippy --all-targets -- -D warnings

check: fmt-check lint test
