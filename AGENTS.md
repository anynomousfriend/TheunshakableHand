# Project: THE UNSHAKABLE HAND
**Version**: 1.2.0 (Hack4Privacy Production)
**Deadline**: 8 Days Remaining
**Core Value**: Confidential AI Autonomy through Hardware-Enforced TEEs.

---

## 1. MISSION & PROBLEM
Current AI Agents suffer from a "Secret-Sharing Paradox." To act, they need keys; to be safe, they shouldn't have them. 
**The Unshakable Hand** resolves this using Intel SGX TEEs to process private keys in a "lead-lined" digital vault.

## 2. IEXEC BUILDER GUIDE (INTEGRATED)

### PHASE 1: THE FRONTEND (Arbitrum Sepolia)
- **Tool**: `@iexec/dataprotector` SDK.
- **Config**: Enable `allowExperimentalNetworks: true` for Arbitrum Sepolia.
- **Goal**: User protects their `private_key` (Schema: `{ private_key: "string" }`).
- **Chain**: Arbitrum Sepolia (421614). Use the iExec Faucet for RLC.

### PHASE 2: IAPP BUILDING (The Enclave)
- **Tool**: `iapp` CLI (`npm install -g @iexec/iapp`).
- **Deployment**: `iapp deploy --chain arbitrum-sepolia-testnet`.

---

## 3. METHODOLOGY: SKILL-DRIVEN DEVELOPMENT

### Skill Creator (Project Modularization)
When the agent identifies a specialized workflow (e.g., TEE wrapping, Operator Signing), it will create a **Skill**.

- **Project Skillbook (repo-specific)**: `skills.md`
  - What goes here: workflows and decisions **specific to THIS repo** (scripts, contracts, operator signature protocol, UI conventions).
- **Upstream Skillbook (vendor docs)**: `SKILLS.md`
  - What goes here: curated snippets + canonical commands copied from **official iExec documentation** (SDK/CLI install, minimal instantiation examples).

**Git Policy (critical):** both `skills.md` and `SKILLS.md` must remain **untracked**. Add them to `.gitignore` to prevent local context from leaking into the repo.

**Purpose:** Provide specialized knowledge, workflows, and tool integrations (Scripts, References, Assets) that transform the agent into a specialized iExec expert.

### Frontend Aesthetics (Anti-AI Slop)
All frontend work must adhere to the "Distinctive Vision" mandate.
- **Tone**: Industrial Utility / High-Contrast Terminal.
- **Typography**: Characterful pairings (e.g., `JetBrains Mono` + `Geist`). No generic Inter/Arial.
- **Composition**: Asymmetry, grid-breaking elements, and canvas-grain textures.
- **Motion**: High-impact staggered reveals and scroll-triggered micro-interactions.
- **Goal**: Create an unforgettable, production-grade interface that feels *designed*, not generated.

---

## 4. SECURE AGENT ARCHITECTURE
- **Mitigation A**: `sys.excepthook` traceback silencer.
- **Mitigation B**: EIP-712 Operator Signature verification (Anti-Spoofing).
- **Mitigation C**: Ephemeral memory—secrets read once and purged.

---

## 5. REUSABLE ASSETS & RESOURCES
- **scripts/**: `sconify.sh` (TEE wrapper), `operator_trigger.js` (EIP-712 Generator).
- **references/**: `operator_sig.md` (Hashing protocol), `iexec_guide.md` (Step-by-step).
- **assets/**: `VaultStatus.tsx` (Industrial UI component), `DepositKeyModal.tsx` (Secure Injection).

---

## 6. CURRENT PROGRESS (END-TO-END STATUS)

### ✅ Frontend (User → Protected Data)
- `DepositKeyModal.tsx` now uses `@iexec/dataprotector` with `allowExperimentalNetworks: true`.
- User can protect `{ private_key: "string" }` and receive a **Protected Data address**.

### ✅ Frontend Trigger (Protected Data → iExec Deal → Task)
`TRIGGER_ENCLAVE` in `frontend/src/app/page.tsx` is now wired to **real iExec execution**, not a simulated task id:
1. Ensures chain = **Arbitrum Sepolia (421614)**.
2. Grants the deployed app access to the Protected Data via `dataProtector.core.grantAccess()`.
3. Fetches best matching marketplace orders:
   - `iexec.orderbook.fetchAppOrderbook()`
   - `iexec.orderbook.fetchDatasetOrderbook()`
   - `iexec.orderbook.fetchWorkerpoolOrderbook()`
4. Creates + signs a real `requestorder` (`tag: ['tee']`).
5. Matches orders on-chain (`iexec.order.matchOrders`) to produce a **dealid**.
6. Computes the real **taskId** via `iexec.deal.computeTaskId(dealid, 0)`.
7. Subscribes to live task updates via `iexec.task.obsTask()` (currently logged to console).

### ✅ Enclave / Agent (Mitigations + Operator Signature)
- `logic/agent.py` implements:
  - Mitigation A: traceback silencer
  - Mitigation C: secret read once + deleted
  - Mitigation B: EIP-712 operator signature verification
- **Important change:** operator signature payload was updated from `(operator, taskId)` to `(operator, protectedData, nonce)` because `taskId` is only known *after* `matchOrders()`.
  - Docs updated accordingly (`references/operator_sig.md`, `references/iexec_guide.md`).

### ✅ Build Quality
- `frontend` passes `npm run build` and `npm run lint`.

### Required runtime config
- The frontend requires the deployed iExec app address:
  - `NEXT_PUBLIC_IEXEC_APP_ADDRESS=0x...`

---

## 7. NEXT STEPS (PICK UP TOMORROW)
1. **Set `NEXT_PUBLIC_IEXEC_APP_ADDRESS`** (and confirm the app is deployed as a TEE app on Arbitrum Sepolia).
2. **Run a real end-to-end test in the browser**:
   - deposit key → grant access → match orders → task runs → fetch results.
3. **Results UX**:
   - display task status transitions in UI (not just console)
   - add a "Fetch Result" button using `iexec.task.fetchResults(taskId)` (or encrypted result flow if enabled)
4. **Hardening / correctness**:
   - verify the agent reads the correct protected dataset format in a real iExec worker run known to be TEE.
   - (optional) anchor EIP-712 `verifyingContract` to a real contract for stronger domain separation.

