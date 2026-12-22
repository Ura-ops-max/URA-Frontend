# Payment operations, migration, deployment and rollback

## Database migration

The migration is dry-run-first and reports duplicate candidates before creating new unique indexes. From the backend checkout:

```sh
npm ci
npm run payments:migrate-indexes
# Review the output and back up the database before applying:
npm run payments:migrate-indexes -- --apply
```

Do not apply indexes until duplicate provider IDs/references are reviewed. Transactions require a MongoDB replica set or other transaction-capable deployment. The standalone development Compose Mongo service is not sufficient to validate atomic multi-document writes.

The existing-user wallet-profile backfill is separately dry-run-first:

```sh
bun run src/scripts/backfill-wallet-profiles.ts
bun run src/scripts/backfill-wallet-profiles.ts --apply
```

Use the read-only legacy order check before rollout:

```sh
bun run src/scripts/checkout-readiness-report.ts
```

No migration/backfill was applied during this review.

## Runtime startup

API:

```sh
npm ci
npm run build
npm run start:prod
```

Dedicated commission worker (separate supervised process with the same database and matching Nuvion environment):

```sh
npm ci
npm run build
npm run worker:commissions
```

The API also starts its webhook/reconciliation processing after database connection. The worker currently imports the general backend environment validator, so its process needs the required common application configuration as well as commission/Nuvion configuration. Configure secrets in the deployment secret store, never in frontend build variables.

Frontend:

```sh
npm ci
npm run build
```

Set `VITE_*` public values at build time. Do not include Nuvion or Flutterwave secrets in frontend configuration.

## AWS deployment

No checked-in CI/deployment manifest, AWS service definition, or automatic deployment target was found in these checkouts. Therefore there is no verified exact AWS deploy command to provide. Before deployment, identify the actual EC2/ECS/CodeDeploy/SSM process and its secret source. Store independent sandbox/live credentials and webhook secrets in AWS Secrets Manager or SSM SecureString with least-privilege instance/task access. Build and stage the backend and frontend artifacts, apply reviewed database indexes, then deploy to a sandbox/staging target first. Confirm health checks and worker supervision before any production change. This review did not deploy.

Production callback URLs from the repository's documented API host:

- Nuvion: `https://api.ura.com.ng/api/v1/webhooks/nuvion`
- Flutterwave: `https://api.ura.com.ng/api/v1/webhooks/flutterwave`

Use the equivalent routes on the actual sandbox API hostname for sandbox dashboards. Do not point sandbox events at the production process because each process selects one environment's webhook secret.

## Rollback

1. Disable new checkout and method gates (`PUBLIC_CHECKOUT_RELEASE_ENABLED`, `PUBLIC_CHECKOUT_ENABLED`, `PUBLIC_NUVION_BANK_TRANSFER_ENABLED`, `PUBLIC_FLUTTERWAVE_ENABLED`) and applicable wallet, commission, withdrawal and FX flags.
2. Stop creating new attempts/financial instructions. Do not delete webhook inbox rows, payment attempts, ledger entries, commissions, settlements or provider mappings.
3. Keep webhook ingestion and reconciliation running for already-created attempts until their provider status is resolved. Keep the commission worker running for already-queued obligations unless the provider route is known unsafe; if paused, retain jobs for later reconciliation.
4. Route new store traffic back to the previous non-financial/purchase-request flow, while preserving old attempt provider/environment snapshots.
5. Reconcile provider records and statements, then deploy the prior application build only after confirming it can safely read the new database fields. Do not drop indexes or fields as part of application rollback.

Flags and route behavior should be reviewed in the actual host configuration before a rollback; this checklist has not been exercised in a deployed environment.
