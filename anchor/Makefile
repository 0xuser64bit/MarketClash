# Single source of truth for building and testing the program (see ADRs 0005 and 0011).
#
# SBPF_ARCH: the deployable binary. SIMD-0500 (feature B8JJXCy5amZyWG9r7EnUYLwzXSXTxG7GZ1qZ1qggo83g,
# active on devnet since slot 528768000, checked 2026-12-18) makes the upgradeable loader reject
# SBPF v0, v1 and v2 ELFs on deploy and upgrade, so only v3 deploys.
#
# TEST_SBPF_ARCH: LiteSVM 0.10 cannot load v3, so the in-process tests run the same source built
# as v0. A devnet end-to-end match exercises the deployed v3 binary (ADR 0011).
SBPF_ARCH ?= v3
TEST_SBPF_ARCH ?= v0
PLATFORM_TOOLS ?= v1.57
TEST_SO_DIR := target/litesvm

.PHONY: build build-test test fmt fmt-check lint check

build:
	NO_DNA=1 anchor build --arch $(SBPF_ARCH) --tools-version $(PLATFORM_TOOLS)

build-test:
	NO_DNA=1 cargo build-sbf --manifest-path programs/market-clash/Cargo.toml \
		--arch $(TEST_SBPF_ARCH) --tools-version $(PLATFORM_TOOLS) --sbf-out-dir $(TEST_SO_DIR)

# Tests embed target/litesvm/market_clash.so, so they always run against a fresh build.
test: build-test
	cargo test

fmt:
	cargo fmt --all

fmt-check:
	cargo fmt --all --check

# Clippy also compiles the tests, which need the test binary.
lint: build-test
	cargo clippy --all-targets -- -D warnings

check: fmt-check lint test build
