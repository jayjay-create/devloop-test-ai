.PHONY: check

check:
	@plan=$$(tr -d '\r' < docs/agents/checks.md | awk -F'|' 'NF >= 8 { if (!seen++) next; for (i = 2; i <= 8; i++) gsub(/^[ \t`]+|[ \t`]+$$/, "", $$i); if ($$2 ~ /^[-:]+$$/) next; if ($$8 !~ /^(filled$$|skipped \((state|user)\):)/) print "empty", $$2; else if ($$7 == "yes" && $$8 == "filled" && $$4 != "-" && $$4 != "") print "run", $$4; else print "off", $$2 }'); \
	if [ -z "$$plan" ]; then echo "check: docs/agents/checks.md holds no row of the check table"; exit 1; fi; \
	undecided=$$(printf '%s\n' "$$plan" | awk '$$1 == "empty" { printf "%s ", $$2 }'); \
	if [ -n "$$undecided" ]; then \
	  files=$$(git ls-files --cached --others --exclude-standard) || files=unreadable; \
	  if printf '%s\n' "$$files" | grep -v -E '\.md$$|^LICENSE[^/]*$$|^\.gitignore$$|^\.gitattributes$$|^\.editorconfig$$|^\.claude/|^\.github/workflows/checks\.yml$$|^(GNUm|[Mm])akefile$$' | grep -q .; then \
	    echo "check: this project holds code, and these check classes are not decided yet: $$undecided"; \
	    echo "check: run /devloop:setup-checks on this branch, which decides them"; \
	    exit 1; \
	  fi; \
	  echo "check: nothing to check yet, this project holds no code"; \
	  exit 0; \
	fi; \
	red=; \
	for target in $$(printf '%s\n' "$$plan" | awk '$$1 == "run" { print $$2 }'); do \
	  $(MAKE) "$$target" || red="$$red $$target"; \
	done; \
	if [ -n "$$red" ]; then echo "check: red:$$red"; exit 1; fi

BIOME := ./node_modules/.bin/biome

.PHONY: fmt fmt-file fmt-write lint lint-file types

fmt:
	$(BIOME) format .

fmt-file:
	@test -n "$(FILE)" || { echo "fmt-file: FILE=<path> is missing"; exit 1; }
	$(BIOME) format --no-errors-on-unmatched "$(FILE)"

fmt-write:
	$(BIOME) format --write .

lint:
	$(BIOME) lint --error-on-warnings .

lint-file:
	@test -n "$(FILE)" || { echo "lint-file: FILE=<path> is missing"; exit 1; }
	$(BIOME) lint --error-on-warnings --no-errors-on-unmatched "$(FILE)"

types:
	./node_modules/.bin/tsc

.PHONY: test-unit test-file test-e2e test-one

test-unit:
	node --test test/birthdays.test.ts

test-file:
	@test -n "$(FILE)" || { echo "test-file: FILE=<path> is missing"; exit 1; }
	node --test "$(FILE)"

test-e2e:
	node --test test/cli.test.ts
	./node_modules/.bin/playwright test

test-one:
	@test -n "$(NAME)" || { echo "test-one: NAME=<test name> is missing"; exit 1; }
	node --test --test-name-pattern="$(NAME)"

.PHONY: scan-secrets scan-deps

scan-secrets:
	gitleaks git --no-banner --redact .

scan-deps:
	npm audit

.PHONY: services-up

services-up:
	@echo "services-up: no service has to run"
