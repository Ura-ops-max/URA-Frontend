# Outstanding provider and deployment dependencies

## Nuvion

- In each separate sandbox/production Nuvion dashboard, create a webhook for the corresponding backend environment, register only that environment's callback URL, subscribe to `entities.updated`, `account_details.updated`, `inflows.completed`, and relevant `outflows.*` events, and store the resulting webhook signing secret in that environment's backend secret store. Send a signed sandbox delivery and confirm durable acceptance before progressing.
- Sandbox API key and separate sandbox webhook secret are absent from the local process. Sandbox behavior is unverified.
- The owner has reported a live Nuvion key on EC2. This workspace did not inspect the host or validate the key name/permissions. With `NUVION_ENV` explicitly set, configure `NUVION_LIVE_SECRET_KEY` or the supported production alias; the generic key fallback is not selected.
- Create and register a production webhook secret separately from the API key. Confirm event subscriptions and verify exact raw-body HMAC behavior against a signed provider delivery.
- Obtain written permission for individual commercial receipts, reusable NGN account details, exact reference fidelity, automated merchant-funded book transfers to URA, account/child-entity scope, beneficiary/payout operations, and each FX corridor.
- Verify URA's treasury entity/account independently, then verify both merchant outflow and treasury inflow using provider records/statements. Neither has been done.

## Flutterwave

- In the matching sandbox/live Flutterwave dashboard, configure the callback URL and webhook secret hash for that account/environment, then create sandbox subaccounts and splits only after marketplace approval. Keep the account ID and secret in server-side environment configuration. Send a signed webhook and verify a server-side transaction lookup before considering the route.
- No sandbox/live secret, webhook hash, or account ID is locally configured or confirmed.
- Obtain marketplace/subaccount/split approval for each seller category, including eligible individuals without CAC. Confirm seller settlement destination eligibility, commission/split representation, fee bearer, rounding, settlement timing, reversals/refunds and chargeback liability.
- Test bank listing, account resolution, subaccount lookup/create, hosted checkout, signature verification and settlement evidence in the matching sandbox account. Fixtures are not provider proof.

## Treasury, database and AWS

- Treasury account ID and legal counterparty details are not verified in local configuration.
- Confirm MongoDB connection/name, backup, transaction-capable replica-set setup, and scheduled migration window. Atomic order/commission writes depend on Mongo transactions.
- Confirm AWS account, runtime (EC2/ECS/etc.), artifact deployment, secret source/IAM, S3 bucket/region and process supervisor. No deploy manifest or automatic deployment destination was found.
- No verified sandbox backend hostname was found. The production host documented in the repository is `api.ura.com.ng`.

## Keep disabled until cleared

Keep live wallet provisioning, merchant sales, Nuvion collections, automatic commission, withdrawals, international transfers, Flutterwave collections, and public checkout off until the relevant external approvals, signed sandbox events, transaction/settlement evidence, migrations, operations monitoring and rollback exercise are complete.
