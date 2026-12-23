---
runner: make
all: check
---

<!-- devloop: 0.242.0 1664125 -->
# Checks

| Class | Per-file | Whole | Files | Duration | Blocking | Status |
|---|---|---|---|---|---|---|
| format | fmt-file | fmt | src/**,test/**,e2e/**,playwright.config.ts,*.json | 1s | yes | filled |
| lint | lint-file | lint | src/**,test/**,e2e/**,playwright.config.ts,*.json | 1s | yes | filled |
| types | - | types | src/**,test/**,e2e/**,playwright.config.ts,tsconfig.json,package.json | 1s | yes | filled |
| unit | test-file | test-unit | src/**,test/** | 1s | yes | filled |
| integration | - | - | - | - | - | skipped (state): no interacting parts and no external service |
| end-to-end | - | test-e2e | src/**,test/**,e2e/**,playwright.config.ts | 7s | yes | filled |
| secrets | - | scan-secrets | - | 1s | yes | filled |
| dependencies | - | scan-deps | package.json,package-lock.json | 2s | no | filled |
| code-security | - | - | - | - | - | skipped (state): too little code of the project's own |

## Running a single test

make test-one NAME=<test name>

## What these checks do not cover

- Integration is off: no parts talk to each other and nothing external is used.
- Code security is off: there is too little code of the project's own to analyse.
- The dependency audit asks the npm registry and therefore does not block.

## Services that must be running

make services-up
