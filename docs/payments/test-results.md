# Payment review test results

Commands run in local checkouts with synthetic non-provider values only:

| Check | Result |
|---|---|
| Frontend `npm run build` | Pass. TypeScript and Vite production bundle completed; Vite warned that the main chunk exceeds 500 kB. |
| Frontend `npm test -- --run` | Pass: 13 files, 66 tests. |
| Frontend `npm run lint` | Exit 0; 7 warnings (existing fast-refresh and hook-dependency warnings), no errors. |
| Backend `npm run build` | Pass (`tsc`). |
| Backend full Jest suite (`npx jest --watchman=false --runInBand --silent`) | Partial: 40 suites passed; 6 legacy Payluk suites failed during TypeScript/module resolution; 235 executed tests passed. |
| Backend compatible suite (same command, with only the six stale Payluk files excluded and synthetic config set) | Pass: 40 suites, 235 tests. |
| Backend `npm run lint` | Fails: repository-wide `eslint src/**/*.ts` reported 1,867 errors and 1,054 warnings, mostly formatting/style debt across legacy and changed files. After formatting/fixing changed payment code, error-level lint on all changed backend TypeScript files passes; warning-level rules remain. |

The six failing legacy suites import removed Payluk files (`payluk.service`, `payluk-jobs.service`, `payluk-job-model`) and fields removed from current order/payment types. They cover old payment, order action, inventory, wallet-history and release behavior. They were not deleted or replaced with a different provider. The compatible rerun excluded only these six files and all remaining suites passed. Their failure is an unresolved regression-test compatibility issue; it does not establish whether production legacy callbacks still work.

## Requested end-to-end scenarios

No full external end-to-end flow was run. This workspace had no usable sandbox provider credentials and no controlled provider tenant. The test suite uses mocks/fixtures for provider APIs and does not independently verify merchant outflow and URA treasury inflow. Coverage status:

| Scenarios | Local evidence | External evidence still needed |
|---|---|---|
| 1–3 ordinary registration, store creation and product upload without wallet | Existing application regression tests; no new end-to-end journey executed | Browser/API journey against isolated database and deployment |
| 4–8 wallet activation, KYC, permanent account reuse and merchant linking | Nuvion client/onboarding and merchant-context unit tests | Sandbox entity/KYC approval and account-details read-back; repeat/concurrent provisioning against sandbox |
| 9 bank destination setup | Flutterwave adapter fixtures/unit coverage | Flutterwave sandbox bank resolution, seller ownership/eligibility, subaccount and settlement read-back |
| 10–14 guest NGN 10,000 checkout and NGN 150 commission / NGN 9,850 expected net | Checkout/commission unit tests cover integer calculations, idempotency gates and provider response matching | Full browser journey; provider charge; verified merchant and treasury ledger/statement evidence; fee/settlement contract |
| 15 personal deposit without commission | Unit-level matching/commission exclusions | Sandbox inflow and independent wallet balance reconciliation |
| 16 webhook replay | Signature/deduplication unit tests | Signed sandbox event replay and durable queue/DB verification |
| 17 duplicate wallet/account creation | Onboarding unit tests and unique-index tests | Concurrent sandbox provisioning with provider read-back after uncertain response |
| 18 duplicate commission collection | Commission unit tests and duplicate constraints | Provider transfer lifecycle, timeout, reconciliation, and both account statements |
| 19–20 withdrawal and transaction history | Wallet dashboard unit tests | Approved beneficiary/withdrawal sandbox payout and provider balance/history reconciliation |
| 21–23 FX quote, expiry and international transfer | International-transfer fixtures, including expired quote rejection and disabled route checks | Approved corridor and sandbox FX/transfer evidence |
| 24 refund | No complete real-provider refund exercise; legacy refund tests are among uncompiled Payluk tests | Current provider refund/reversal path and financial ledger reconciliation |
| 25 downtime/uncertain outcomes | Nuvion client timeout/no-retry tests and commission reconciliation unit tests | Injected sandbox outage and provider-side transfer lookup proving no duplicate debit |

No provider capability is marked verified based on fixtures. No real financial activity was initiated.
