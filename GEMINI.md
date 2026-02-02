# Project: THE UNSHAKABLE HAND
**Version**: 1.4.2 (Resilient Bauhaus Edition)
**Deadline**: 8 Days Remaining
**Core Value**: Confidential AI Autonomy through Hardware-Enforced TEEs & On-Chain Verifiability.

---

## 1. MISSION & PROBLEM
Current AI Agents suffer from a "Secret-Sharing Paradox." To act, they need keys; to be safe, they shouldn't have them. 
**The Unshakable Hand** resolves this using Intel SGX TEEs to process private keys and **EIP-8004** to provide a trustless, on-chain identity for the agent.

## 2. EIP-8004 COMPLIANCE (VERIFIED)
The agent is now a verifiable entity in the "Agentic Economy."
- **Identity Registry**: `0x0aBd0A1fac53B3BA986763cd117F19d3f8ACB00D` (Arbitrum Sepolia)
- **Validator Registry**: `0xe9991660f24a4D3DB22D82347808e64c55699609` (Arbitrum Sepolia)
- **Validation Mechanism**: TEE-enforced attestation mapped to the Validator Registry via `scripts/eip8004_setup.js`.

## 3. ACCOUNT ABSTRACTION (ERC-4337)
**Bonus Feature**: The Agent now generates and signs **ERC-4337 UserOperations** inside the TEE.
- **Role**: TEE-Guard (HSM for Smart Accounts).
- **Capability**: Generates valid `UserOpHash` and signs it with the protected key using `eth-abi` and `web3`.
- **Output**: Full Signed UserOperation JSON ready for the Bundler.
- **Current iApp Address**: `0x4484084BEF34A9cA97D8d21c42970a8Cc574D2CF` (Arbitrum Sepolia - SCONE Tagged)

## 4. IEXEC BUILDER GUIDE
### PHASE 1: THE FRONTEND (Arbitrum Sepolia)
- **Tool**: `@iexec/dataprotector` SDK.
- **Config**: Bauhaus Design System (Primary Red/Blue/Yellow, Geometric Sans, Thick Borders, Mondrian Layout).
- **Decoding**: `JSZip` integrated for real-time unzipping of TEE execution proofs.

### PHASE 2: IAPP BUILDING (The Enclave)
- **Tool**: `iexec` CLI.
- **Deployment**: `iexec app deploy --chain arbitrum-sepolia`.

---

## 5. METHODOLOGY: SKILL-DRIVEN DEVELOPMENT

### Skill Creator (Project Modularization)
When the agent identifies a specialized workflow (e.g., TEE wrapping, Operator Signing), it will create a **Skill**.
- **Location**: Created in the project root as `skills.md`.
- **Git Policy**: **IMPORTANT**: `skills.md` must remain untracked. Add `skills.md` to your `.gitignore` immediately to prevent local context from leaking into the repo.
- **Purpose**: To provide specialized knowledge, workflows, and tool integrations (Scripts, References, Assets) that transform the agent into a specialized iExec expert.

### Frontend Aesthetics: Bauhaus / Functionalism
All frontend work must adhere to the "Distinctive Vision" mandate.
- **Tone**: Primary Color Functionalism.
- **Typography**: Functional Sans-Serif (`Helvetica Neue` / `Arial`). No generic Inter.
- **Composition**: Grid-based layout, geometric shapes (Circles, Squares, Triangles), and high-contrast primary palettes.
- **Mandate**: No green/neon (unless strictly functional). No soft gradients. No rounded corners (Strict Geometry).
- **Goal**: Create an unforgettable interface that feels like a modernist manifesto.

---

## 6. SECURE AGENT ARCHITECTURE
- **Mitigation A**: `sys.excepthook` traceback silencer.
- **Mitigation B**: EIP-712 Operator Signature verification (Anti-Spoofing).
- **Mitigation C**: Ephemeral memory—secrets read once and purged.
- **Mitigation D**: ERC-4337 Intent Separation (TEE signs UserOps, EntryPoint executes).
- **Mitigation E**: Resilience Suite (Manual Vault Recovery, RLC Stake Top-up button, RPC Gas-fee polling).

---

## 7. REUSABLE ASSETS & RESOURCES
- **scripts/**: `sconify.sh` (TEE wrapper), `operator_trigger.js` (EIP-712), `eip8004_setup.js` (EIP-8004 Registry).
- **references/**: `operator_sig.md` (Hashing protocol), `iexec_guide.md` (Step-by-step).
- **assets/**: `VaultStatus.tsx` (Bauhaus UI), `CertifiedReceipt.tsx` (Execution Proof UI), `DepositKeyModal.tsx` (Bypass Support).

---

## 8. NEXT STEPS
1. **End-to-End Handshake**: Finalize the "Sign Order" to "Match Order" transition. 
   - *Current Block*: transient RPC error `max fee per gas less than block base fee` during `matchOrders`. Requires investigation into manual gas price injection or Ethers.js provider wrapping for the Match step.
2. **Attestation Loop**: Formalize the SCONE attestation handshake with the EIP-8004 Validator Registry.
3. **Bundler Integration**: Document the flow for sending the signed UserOp to an ERC-4337 Bundler (e.g., Pimlico or Stackup).