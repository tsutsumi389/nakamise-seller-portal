.PHONY: check secrets image

check:
	npm ci --ignore-scripts --no-audit --no-fund
	npm run check
	@test -z "$$(gofmt -l cmd)" || (gofmt -l cmd && exit 1)
	go vet ./cmd/...
	go mod tidy -diff

# 秘密情報が混ざっていないかを、履歴を含めて調べる。
secrets:
	go run github.com/zricethezav/gitleaks/v8@v8.30.1 git --redact .

image:
	docker build -t seller-portal .
