# URA payments engineering review

Review date: 2026-12-22. This review covers the payment work in the frontend and backend checkouts on `codex/wallet-payment-infrastructure-prompt-01`. It did not deploy code, use real customer data, or initiate financial transactions.

## Summary

The branches contain a reusable Nuvion client; provider/environment-scoped financial records; wallet and individual/company onboarding services; merchant financial context; Flutterwave bank destination setup; public checkout and guest access; commission, wallet dashboard, withdrawal and international transfer services; signed webhook ingestion and background reconciliation; and frontend setup, checkout, wallet and operations screens. Financial routes are gated off by default.

Production readiness is **not established**. Frontend and backend builds pass. Frontend tests pass. Backend unit and existing integration tests have 40 passing suites and 235 passing tests, while six legacy Payluk suites fail to compile because their service/model APIs were removed. New financial coverage is predominantly unit-level with provider fixtures. No Nuvion or Flutterwave sandbox credentials were available in these local processes, and no provider-side movement or settlement was tested.

## Architecture

```mermaid
flowchart TD
  Shopper[Guest or signed-in shopper] --> Store[URA storefront]
  Store --> API[URA API: auth, price, stock and eligibility]
  API --> Order[Order + immutable attempt + destination snapshot]
  Order --> Route{Eligible route?}
  Route -->|Approved split| FLW[Flutterwave hosted checkout]
  Route -->|Approved NGN collection| NUV[Nuvion account details]
  Route -->|No route| Request[No-charge purchase request]
  FLW --> Inbox[Authenticated webhook inbox]
  NUV --> Inbox
  Inbox --> Verify[Provider read-back / reconciliation worker]
  Verify --> Atomic[Atomic order, ledger, commission and outbox writes]
  Atomic --> Receipt[Receipt + merchant notification]
  Atomic --> Commission[Separate commission worker]
  Commission --> Treasury[URA treasury transfer]
  Wallet[Owner wallet] --> NUV
  Wallet --> Withdrawal[Authorised withdrawal]
  Wallet --> FX[Approved FX quote and transfer]
```

Wallet, legal entity, storefront, merchant payment destination, settlement and order are separate records. Card/webhook success alone does not credit a Nuvion wallet. Nuvion order matching requires an explicitly enabled provider-confirmed exact reference. Commission transfers are separate jobs and Flutterwave split sales must not incur a second Nuvion commission.

## Changed files

The full current worktree file lists are captured in [changed-files.md](./changed-files.md). The branches include pre-existing conversation changes; nothing was merged or pushed as part of this review.

## Test status and scenario boundaries

See [test-results.md](./test-results.md). Synthetic fixture tests do not prove that a provider supports an operation, that a seller is eligible, or that a real transfer/settlement will complete.

## Migrations, runtime and rollback

See [operations.md](./operations.md). No migration was applied. Keep all live financial gates off until the provider approvals and sandbox evidence listed in [external-dependencies.md](./external-dependencies.md) are complete.

## Environment and provider dashboards

See [environment-checklist.md](./environment-checklist.md). Production webhook paths are `/api/v1/webhooks/nuvion` and `/api/v1/webhooks/flutterwave` on the documented API host. The sandbox API hostname and any automatically deployed sandbox host were not discoverable in the checked-in deployment files.
