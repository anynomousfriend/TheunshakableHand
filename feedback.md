# iExec Developer Feedback: The Unshakable Hand

## Project Context
We built **"The Unshakable Hand"**, an Autonomous DeFi Agent that uses iExec TEEs to secure private keys for ERC-4337 Account Abstraction. The project uses the `@iexec/dataprotector` SDK (v2), the `iexec` CLI, and Python application logic wrapped in Docker.

## 1. The "Zero to Hero" TEE Experience (SCONE)
**Friction Point:** Access to `registry.scontain.com`.
- **Issue:** To build a *real* (non-mock) TEE application, developers must "sconify" their image. This requires pulling the `iexec-sconify-image`, which is behind a gated login (Scontain registry).
- **Impact:** New developers hitting the "Advanced" tutorials get blocked immediately if they don't have SCONE credentials.
- **Suggestion:** iExec should provide a public "Community Sconifier" image (perhaps rate-limited or simplified) that allows basic Python/JS app sconification without needing a full vendor account sign-up.

## 2. CLI Developer Experience (`iexec-sdk`)
**Friction Point:** Testing TEE apps on non-TEE workerpools.
- **Issue:** We faced a "Tag Mismatch" error when trying to run our TEE-configured app on a Standard (debug) workerpool.
    ```
    App requirements check failed: Tag mismatch the TEE framework specified by app
    ```
- **Workaround:** We had to deploy a *second* app contract with `mrenclave` removed just to test the logic on the standard pool.
- **Suggestion:** Add a flag like `--skip-tag-check` or `--force-standard` to `iexec order sign/publish`. This would allow devs to use the *same* app ID for both TEE production and Standard debugging cycles without redeploying contracts.

## 3. Testnet Worker Availability
**Friction Point:** Arbitrum Sepolia TEE Workers.
- **Issue:** During our development (Feb 2026), the `sepolia-workerpool` had no active workers accepting TEE tasks (`tag: 0x...3`).
- **Impact:** We were forced to fall back to Standard Mode for all end-to-end testing.
- **Suggestion:** Maintain at least one "Always On" TEE worker on the testnet specifically for the Debug pool, or provide a clearer status dashboard for "Worker Availability by Tag" so devs know instantly if their task is stuck due to code or infrastructure.

## 4. Documentation & SDK (DataProtector v2)
**Positive:** The `prepareBulkRequest` documentation is clear and the feature is powerful for batching agent operations.
**Confusion:** The distinction between `IExecDataProtector` (main class) and `IExecDataProtectorCore` (for bulk ops) in the import structure required some trial and error compared to the v1 SDK.

## 5. General Sentiment
Despite the infrastructure hurdles (SCONE access, worker availability), the iExec stack is incredibly powerful. The ability to run **unmodified Python code** inside a secure enclave and have it sign Ethereum transactions (Account Abstraction) is a "Holy Grail" feature for DeFi agents. The tooling works well once the environment is correctly configured.
