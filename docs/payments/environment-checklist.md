# URA financial environment audit

Templates: [backend.env.example](./backend.env.example), [frontend.env.example](./frontend.env.example), and [worker.env.example](./worker.env.example).

## Configuration visibility

Neither local checkout has a `.env` file, and the current local process has none of the audited deployment variables set. The EC2/production secret store was not accessible from this workspace. The owner has previously said the production Nuvion API key exists on EC2; that is recorded as reported, not host-verified. No values were read or printed.

## Environment checklist

“Local” means this checkout/process only. EC2 and the automatic deployment environment remain unverified from here.

| Variable | Purpose | Req. | Obtained from | Runtime | Configured? | Environment |
|---|---|---:|---|---|---|---|
| `MONGODB_URI` | Mongo connection URI, including production auth/TLS settings | Yes | MongoDB/Atlas administrator | Backend + commission worker | No local value; EC2 unknown | Sandbox/staging and production |
| `DB_NAME` | Database name selected by Mongoose | Yes | Deployment/database owner | Backend + commission worker | No local value; EC2 unknown | Both |
| `NUVION_ENV` | Selects `sandbox` or `production` provider account | Defaults to sandbox | Deployment configuration | Backend + commission worker | No local value; EC2 unknown | Both, one selected per process |
| `NUVION_SANDBOX_BASE_URL` | Sandbox API host | Optional; defaults to `https://api.nuvion.dev` | Nuvion docs | Backend + commission worker | No local override | Sandbox |
| `NUVION_SANDBOX_SECRET_KEY` | Sandbox Bearer API credential | Required for sandbox calls | Nuvion sandbox dashboard | Backend + commission worker | No local value; EC2 unknown | Sandbox only |
| `NUVION_SANDBOX_WEBHOOK_SECRET` | Verifies Nuvion sandbox webhook HMAC | Required for sandbox webhooks | Created with sandbox entity webhook; shown once | Backend | No local value; EC2 unknown | Sandbox only |
| `NUVION_LIVE_BASE_URL` | Production API host | Optional; defaults to `https://api.nuvion.co` | Nuvion docs | Backend + commission worker | No local override | Production |
| `NUVION_LIVE_SECRET_KEY` | Production Bearer API credential | Required for production calls | Nuvion production dashboard | Backend + commission worker | Not local; owner reports a production key on EC2, env name unverified | Production only |
| `NUVION_LIVE_WEBHOOK_SECRET` | Verifies production webhook HMAC | Required for production webhooks | Created with production entity webhook; shown once | Backend | No local value; EC2 unknown | Production only |
| `NUVION_TIMEOUT_MS` | Nuvion request timeout | Optional; defaults to 20 seconds | URA operational setting | Backend + commission worker | Default available | Both |
| `URA_TREASURY_ACCOUNT_ID` | URA’s Nuvion treasury account ID used for commission destination | Required for commission activation | Approved URA treasury Nuvion account | Backend + commission worker | No local value; EC2 unknown | Per Nuvion environment |
| `URA_TREASURY_LEGAL_NAME` | Legal recipient name used when provisioning merchant commission destinations | Required if commission destination must be provisioned | URA legal records | Backend + commission worker | No local value; EC2 unknown | Per environment |
| `URA_TREASURY_ADDRESS_LINE1`, `URA_TREASURY_CITY`, `URA_TREASURY_STATE`, `URA_TREASURY_POSTAL_CODE` | Treasury recipient address required for counterparty setup | Required if creating commission counterparty | URA legal records | Backend + commission worker | No local value; EC2 unknown | Per environment |
| `NUVION_AUTOMATED_COMMERCIAL_DEBITS_APPROVED` | Provider permission gate for merchant-funded automatic commission | Must remain false until confirmed | Written Nuvion approval | Backend + commission worker | Default false; EC2 unknown | Per environment |
| `URA_PLATFORM_FEE_BPS` | Commission rate in basis points; `150` = 1.5% | Optional; default 150 | URA commercial terms | Backend + commission worker | Default present | Both |
| `URA_COMMISSION_TERMS_VERSION` | Version recorded with merchant consent | Optional; code default exists | URA approved terms | Backend + commission worker | Default present | Both |
| `NUVION_NGN_BANK_TRANSFER_FEE_MINOR` | Provider-confirmed Nuvion transfer fee in kobo for wallet send/withdrawal | Required to enable those operations | Nuvion pricing/fee response and approval | Backend | No local value; EC2 unknown | Per environment |
| `URA_IDENTITY_HMAC_KEY` | Reserved identity hashing/config key | Optional in code; currently not referenced by active audited service | Generate URA-managed high-entropy secret if/when used | Backend | No local value; EC2 unknown | Both |
| `FLUTTERWAVE_ENVIRONMENT` | Selects sandbox or production credentials | Optional; defaults to sandbox | Deployment configuration | Backend | No local value; EC2 unknown | Both, one selected per process |
| `FLW_SANDBOX_SECRET_KEY` | Flutterwave v3 sandbox API Bearer key | Required for sandbox account resolve/subaccounts/checkout | Flutterwave sandbox dashboard | Backend | No local value; EC2 unknown | Sandbox only |
| `FLW_SANDBOX_WEBHOOK_SECRET` | Flutterwave v3 configured `verif-hash` secret | Required to authenticate sandbox webhook | Set in Flutterwave sandbox webhook settings | Backend | No local value; EC2 unknown | Sandbox only |
| `FLW_SANDBOX_ACCOUNT_ID` | Flutterwave account ID checked during charge verification | Required for sandbox collections | Flutterwave sandbox dashboard/account details | Backend | No local value; EC2 unknown | Sandbox only |
| `FLW_LIVE_SECRET_KEY` | Flutterwave v3 live API Bearer key | Required for live setup/collections | Flutterwave production dashboard | Backend | No local value; EC2 unknown | Production only |
| `FLW_LIVE_WEBHOOK_SECRET` | Flutterwave v3 configured `verif-hash` secret | Required to authenticate live webhook | Set in Flutterwave production webhook settings | Backend | No local value; EC2 unknown | Production only |
| `FLW_LIVE_ACCOUNT_ID` | Flutterwave live account ID checked during charge verification | Required for live collections | Flutterwave production dashboard/account details | Backend | No local value; EC2 unknown | Production only |
| `FLUTTERWAVE_MERCHANT_SETUP_ENABLED` | Allows merchant bank resolution/subaccount setup | Optional, default off | URA rollout decision after sandbox validation | Backend | Default off; EC2 unknown | Sandbox first, production only after review |
| `FLUTTERWAVE_SETTLEMENT_APPROVED` | Allows checkout after marketplace settlement approval | Must remain false until eligibility/settlement contract confirmed | Flutterwave marketplace approval and URA review | Backend | Default false; EC2 unknown | Per environment |
| `FLUTTERWAVE_SPLIT_TERMS_VERSION` | Records the approved split/fee terms | Required for route approval | URA-approved commercial terms | Backend | Blank in template; host unknown | Per environment |
| `ENABLE_WALLET_ONBOARDING` | Nuvion wallet onboarding gate | Optional, default false | URA rollout decision | Backend | Default false locally; EC2 unknown | Sandbox then production |
| `ENABLE_NUVION_COMPANY_ONBOARDING` | Optional registered-company onboarding | Optional, default false | URA rollout decision | Backend | Default false locally; EC2 unknown | Both |
| `ENABLE_PERSONAL_MERCHANT_SALES` | Allows approved individual merchant sales context | Optional, default false | Nuvion commercial eligibility + URA review | Backend | Default false locally; EC2 unknown | Per environment |
| `ENABLE_NUVION_COLLECTIONS` | Allows Nuvion collection routing | Optional, default false | Nuvion capability confirmation + sandbox reference tests | Backend | Default false locally; EC2 unknown | Per environment |
| `ENABLE_AUTOMATIC_COMMISSION` | Starts the commission worker debit path | Optional, default false | Nuvion debit approval, treasury verification, merchant consent | Backend + commission worker | Default false locally; EC2 unknown | Per environment |
| `ENABLE_WITHDRAWALS` | Enables Nuvion wallet withdrawals | Optional, default false | Provider capability and URA authorization review | Backend | Default false locally; EC2 unknown | Per environment |
| `ENABLE_INTERNATIONAL_TRANSFERS` | Enables FX and cross-border payout routes | Optional, default false | Nuvion corridor-specific approval | Backend | Default false locally; EC2 unknown | Per approved corridor |
| `NUVION_FX_ALLOWED_ROUTES` | Allowlist of confirmed country/currency/scheme routes | Optional; empty disables routes | Nuvion corridor approval | Backend | Empty by default; EC2 unknown | Only confirmed corridors |
| `NUVION_FX_TRANSFER_FEES_MINOR` | Configured pre-transfer fees | Optional; empty blocks submission | Nuvion fee schedule | Backend | Empty by default; EC2 unknown | Per approved corridor |
| `ENABLE_FLUTTERWAVE_COLLECTIONS` | Enables Flutterwave collection capability | Optional, default false | URA rollout decision after approved split test | Backend | Default false locally; EC2 unknown | Per environment |
| `PUBLIC_CHECKOUT_RELEASE_ENABLED`, `PUBLIC_CHECKOUT_ENABLED` | Public checkout master/release gates | Optional, default false | URA pilot approval | Backend | Defaults false locally; EC2 unknown | Per environment |
| `PUBLIC_NUVION_BANK_TRANSFER_ENABLED`, `PUBLIC_FLUTTERWAVE_ENABLED` | Per-method checkout gates | Optional, default false | Provider capability and merchant route verification | Backend | Defaults false locally; EC2 unknown | Per environment |
| `PUBLIC_PURCHASE_REQUESTS_ENABLED` | Enables no-charge purchase requests without a destination | Defaults true | URA product decision | Backend | Default true | Both |
| `NUVION_ORDER_REFERENCE_MATCHING_ENABLED` | Exact provider-reference gate for order inflow allocation | Optional, default false | Sandbox proof of reference fidelity | Backend | Default false locally; EC2 unknown | Sandbox then approved production |
| `GUEST_ORDER_ACCESS_SECRET` | Signs order-scoped guest access credentials | Required to release public checkout/purchase requests | Generate URA-managed 32+ character secret | Backend | No local value; EC2 unknown | Both |
| `AWS_REGION` | S3 region | Optional; defaults to `us-east-1` | AWS account/bucket | Backend | Default available locally; EC2 unknown | Both |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | S3 credentials; current schema requires static keys | Required by current code | AWS IAM credential store; prefer scoped credentials | Backend | No local value; EC2 unknown | Both |
| `AWS_S3_BUCKET_NAME` | Upload bucket | Required by current code | AWS S3 | Backend | No local value; EC2 unknown | Both |
| `VITE_API_BASE_URL` | Frontend API root, including `/api/v1` | Required for browser API calls | Backend public origin | Frontend build | Blank in existing example; no local env | Sandbox/staging and production builds |
| `VITE_API_ROOT_URL` | Backend origin for OAuth redirects/socket URL | Required for those flows | Backend public origin | Frontend build | Blank in existing example; no local env | Both |
| `VITE_PUBLIC_CHECKOUT_ENABLED` | Browser visibility gate only; server flags remain authoritative | Optional, default false | URA deployment config | Frontend build | Default false in example | Both |
| `VITE_SITE_URL`, `VITE_APP_NAME`, `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`, `VITE_VAPID_PUBLIC_KEY`, `VITE_AI_SEARCH_BASE_URL`, `PORT` | Existing frontend public build/development settings | Optional or feature-specific | URA/Cloudinary/VAPID setup | Frontend build | No local `.env`; values unknown | Both/dev as applicable |

### Compatibility names in current backend code

Use the canonical environment-specific names above. The code still reads legacy aliases: Nuvion `NUVION_SANDBOX_API_KEY`, `NUVION_PRODUCTION_API_KEY`, `NUVION_PRODUCTION_WEBHOOK_SECRET`, and (only when no explicit environment is set) `NUVION_API_KEY`, `NUVION_WEBHOOK_SECRET`, `NUVION_BASE_URL`; Flutterwave `FLUTTERWAVE_SANDBOX_SECRET_KEY`, `FLUTTERWAVE_PRODUCTION_SECRET_KEY`, `FLUTTERWAVE_LIVE_SECRET_KEY`, `FLUTTERWAVE_SANDBOX_ACCOUNT_ID`, `FLUTTERWAVE_PRODUCTION_ACCOUNT_ID`, `FLUTTERWAVE_LIVE_ACCOUNT_ID`, `FLUTTERWAVE_SECRET_KEY`, `FLUTTERWAVE_WEBHOOK_SECRET_HASH`, `FLUTTERWAVE_ACCOUNT_ID`, and `FLW_ENVIRONMENT`.

Important: with `NUVION_ENV` explicitly set, the generic `NUVION_API_KEY`/`NUVION_WEBHOOK_SECRET` fallback is not used. Verify that EC2’s reported production key is named `NUVION_LIVE_SECRET_KEY` or the supported `NUVION_PRODUCTION_API_KEY` alias. A live API key does not replace the separately-created live webhook secret.

## Webhook dashboard URLs

Production backend hostname is documented in the repository as `api.ura.com.ng`, so register these production URLs:

- Nuvion production: `https://api.ura.com.ng/api/v1/webhooks/nuvion`
- Flutterwave production: `https://api.ura.com.ng/api/v1/webhooks/flutterwave`

The sandbox hostname is not documented in the local deployment files. Use the separately deployed sandbox/staging backend host with the same respective route paths. Do not send sandbox events to the production process: both providers’ current handlers select one environment’s webhook secret from that process’s environment.

## External dependencies still to verify

1. **Nuvion:** sandbox API key, separate sandbox webhook secret, production key environment variable name, separate production webhook secret, and approval for NGN commercial inflows/automated debits. The owner previously reported a live key in EC2; this workspace cannot validate it.
2. **Flutterwave:** sandbox/live API keys, webhook hashes, account IDs, marketplace subaccount/split approval, bank-only seller eligibility, fee bearer, settlement timing, refunds and chargeback responsibility. No local values or provider approval evidence were found.
3. **Treasury:** approved Nuvion NGN URA account ID, active internal `Wallet` and approved `FinancialEntity` mappings per environment, and legal name/address for commission counterparty setup. No local values or verified mapping evidence found.
4. **International payouts:** provider-confirmed countries, currencies, schemes, legal eligibility, limits, fees, and production permissions. Keep the flag off and route allowlist empty until documented.
5. **AWS:** bucket, region, and currently-required key pair. No local values found. If production uses an EC2 instance role rather than static keys, current env validation/configuration must be changed before relying on the role.
6. **Database:** production Mongo URI/name and replica-set/transaction capability. Atomic paid-order/commission/job writes require multi-document transaction support. The dev Compose Mongo service is a standalone container and its app URI omits the root credentials configured on the Mongo service; do not treat that Compose setup as production-ready.

## Migrations, workers, and deployment

- Dry-run unique-index/duplicate report: `npm run payments:migrate-indexes` (script invokes Bun). It does not modify indexes by default.
- Apply only after reviewing duplicates and taking the normal database backup: `npm run payments:migrate-indexes -- --apply`.
- Existing-user wallet-profile backfill is dry-run by default: `bun run src/scripts/backfill-wallet-profiles.ts`; apply with `bun run src/scripts/backfill-wallet-profiles.ts --apply` after review.
- Read-only legacy checkout/order readiness report: `bun run src/scripts/checkout-readiness-report.ts`.
- Build backend: `npm ci && npm run build`; start API: `npm run start:prod`.
- The API process starts the webhook/Nuvion/reconciliation worker itself after Mongo connects. The commercial commission worker is separate: `npm run worker:commissions`; supervise/restart it with the same DB and selected Nuvion environment.
- Build frontend: `npm ci && npm run build`, with `VITE_*` values present at build time.
- No CI/deployment manifest or public service hostname was present in these checkouts, so the automatic deployment target/command could not be confirmed. No migrations or deployments were run during this audit.

## Current rollout posture

Financial capability flags and public checkout flags default off. Provider settlement, reference fidelity, commission debits, and international corridors remain external approval/test gates. Keep sandbox and production credentials/webhook secrets separate and do not put server secrets in any `VITE_*` variable.
