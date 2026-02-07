# The Unshakable Hand - Complete Setup & Usage Guide

**Your End-to-End Guide to Running and Testing the TEE Agent**

---

## 🎯 What This Guide Covers

This is your **ONE-STOP GUIDE** to:
1. Set up your environment
2. Protect a private key using iExec DataProtector
3. Trigger the TEE agent
4. View and verify results
5. Test the complete system end-to-end

**NO MOCK DATA** - Everything uses real iExec infrastructure and live blockchain.

---

## 📋 Prerequisites Checklist

Before you start, ensure you have:

- [ ] **Node.js 18+** installed (`node --version`)
- [ ] **Python 3.9+** installed (`python3 --version`)
- [ ] **MetaMask** or Web3 wallet configured
- [ ] **Arbitrum Sepolia** network added to wallet
- [ ] **RLC tokens** from [iExec Faucet](https://faucet.iex.ec/)
- [ ] **Test ETH** on Arbitrum Sepolia (for gas)
- [ ] **2 Ethereum accounts**:
  - Account 1: Owner (protects the key, has RLC)
  - Account 2: Test key (to be protected and used by TEE)

---

## 🚀 Quick Start (5-Minute Test)

```bash
# 1. Install dependencies
npm install
cd client-tools && npm install && cd ..

# 2. Install Python dependencies
sudo apt install python3-web3 python3-eth-account python3-eth-abi

# 3. Create .env file
cat > .env << EOF
USER_PRIVATE_KEY=0xYOUR_OWNER_WALLET_PRIVATE_KEY
TARGET_PRIVATE_KEY=0xTEST_KEY_TO_PROTECT
EOF

# 4. Protect a test key
node scripts/upload-secret.js
# Copy the Protected Data Address output!

# 5. Generate trigger command
python3 scripts/generate_cmd.py 0xYOUR_OPERATOR_KEY 0xPROTECTED_DATA_ADDRESS

# 6. Run the generated command or use client tools
cd client-tools
node trigger-agent.js 0xYOUR_OPERATOR_KEY 0xPROTECTED_DATA_ADDRESS
```

---

## 📖 Detailed Setup (Step-by-Step)

### Phase 1: Environment Setup

#### Step 1: Clone and Install Dependencies

```bash
# Navigate to project
cd /path/to/unshakable-hand

# Install root dependencies
npm install

# Install client tools
cd client-tools
npm install
cd ..

# Install frontend dependencies
cd frontend
npm install
cd ..
```

#### Step 2: Install Python Dependencies

**Option A: System packages (Recommended)**
```bash
sudo apt update
sudo apt install python3-web3 python3-eth-account python3-eth-abi
```

**Option B: Virtual environment**
```bash
python3 -m venv venv
source venv/bin/activate
pip install web3 eth-account eth-abi
```

#### Step 3: Get Test Tokens

1. Visit [iExec Faucet](https://faucet.iex.ec/)
2. Connect your wallet
3. Request RLC tokens (you'll need ~5 RLC for testing)
4. Get Arbitrum Sepolia ETH from [Arbitrum Faucet](https://www.alchemy.com/faucets/arbitrum-sepolia)

#### Step 4: Configure Environment Variables

Create a `.env` file in the project root:

```bash
# Owner Wallet (protects the key, pays for iExec tasks)
USER_PRIVATE_KEY=0x1234567890abcdef...  # Your wallet with RLC

# Test Key (the private key that will be protected)
TARGET_PRIVATE_KEY=0xabcdef1234567890...  # A test key

# Operator (for triggering the agent)
OPERATOR_PRIVATE_KEY=0x...  # Can be same as USER_PRIVATE_KEY
OPERATOR_ADDRESS=0x...      # Corresponding address

# App configuration (already set)
IEXEC_APP_ADDRESS=0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df
```

---

### Phase 2: Protect Your Private Key

#### What This Does

The `upload-secret.js` script:
1. Takes a private key as input
2. Encrypts it using iExec DataProtector
3. Uploads to iExec SMS (Secret Management Service)
4. Grants access to the deployed TEE app
5. Returns a Protected Data Address

#### Run the Script

```bash
node scripts/upload-secret.js 0xYOUR_TEST_PRIVATE_KEY
```

**Or use environment variable:**
```bash
# Set TARGET_PRIVATE_KEY in .env
npm run upload-secret
```

#### Expected Output

```
============================================================
  THE UNSHAKABLE HAND - Secret Upload Tool
============================================================
ℹ Step 1: Retrieving private key to protect...
✓ Private key validated

ℹ Step 2: Initializing owner wallet...
✓ Owner address: 0x1234...5678

ℹ Step 3: Initializing iExec DataProtector SDK...
✓ DataProtector initialized

ℹ Step 4: Protecting private key data...
✓ Private key protected successfully!

------------------------------------------------------------
Protected Data Address: 0xABCD1234567890ABCDEF1234567890ABCDEF1234
------------------------------------------------------------

ℹ Step 5: Granting access to TEE application...
✓ Access granted successfully!
```

**🎯 IMPORTANT: Save the Protected Data Address!** You'll need it to trigger the agent.

---

### Phase 3: Generate Trigger Command

#### What This Does

The `generate_cmd.py` script:
1. Takes your operator private key and protected data address
2. Generates a random nonce
3. Signs an EIP-712 message (operator signature)
4. Outputs the complete iExec command to trigger the agent

#### Run the Script

```bash
python3 scripts/generate_cmd.py \
  0xYOUR_OPERATOR_PRIVATE_KEY \
  0xPROTECTED_DATA_ADDRESS_FROM_STEP_2
```

#### Expected Output

```
======================================================================
   THE UNSHAKABLE HAND - Operator Command Generator
======================================================================

🔑 Operator Address: 0x1234567890abcdef...
🎲 Generating random nonce...
✍️  Signing EIP-712 message...

✅ Signature Generated Successfully

──────────────────────────────────────────────────────────────────────
Operator Details:
  Operator Address:       0x1234567890abcdef...
  Protected Data Address: 0xABCD1234567890ABCDEF...
  Nonce (bytes32):        0x789012345678901234567890...
  Signature:              0xabcdef1234567890...
──────────────────────────────────────────────────────────────────────

📋 Copy and run this command:

iexec app run 0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df \
  --chain arbitrum-sepolia-testnet \
  --tag tee \
  --args "0x... 0x... 0x... 0x..."

──────────────────────────────────────────────────────────────────────
Or use the client-tools trigger:

cd client-tools
node trigger-agent.js 0x... 0x...
```

---

### Phase 4: Trigger the TEE Agent

You have **3 options** to trigger the agent:

#### Option 1: Client Tools (Recommended)

```bash
cd client-tools
node trigger-agent.js \
  0xYOUR_OPERATOR_PRIVATE_KEY \
  0xPROTECTED_DATA_ADDRESS
```

**What it does:**
- ✅ Generates operator signature automatically
- ✅ Grants access to protected data
- ✅ Fetches marketplace orders
- ✅ Creates iExec deal
- ✅ Monitors task execution in real-time
- ✅ Displays results

#### Option 2: iExec CLI

```bash
# Install iExec CLI if not already installed
npm install -g @iexec/iapp

# Run the command generated in Phase 3
iexec app run 0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df \
  --chain arbitrum-sepolia-testnet \
  --tag tee \
  --args "OPERATOR SIGNATURE PROTECTED_DATA NONCE"
```

#### Option 3: Frontend UI

```bash
cd frontend
npm run dev
# Open http://localhost:3000

# 1. Connect wallet
# 2. Click "Deposit Key" and enter your test key
# 3. Click "Trigger Enclave"
# 4. Wait for task completion
# 5. View results
```

---

### Phase 5: Monitor & View Results

#### Using Client Tools

The `trigger-agent.js` script automatically monitors the task:

```
🔐 Granting app access to protected data...
✅ Access granted

📊 Fetching marketplace orders...
✅ App order: 0x504c...
✅ Dataset order: 0xABCD...
✅ Workerpool order: 0x1234...

📝 Creating request order...
✅ Request order signed

🤝 Matching orders...
✅ Deal created: 0xdeal123...
✅ Transaction hash: 0xtx123...

👀 Monitoring task execution...
Task ID: 0xtask123...
Status: ACTIVE
Status: RUNNING
Status: COMPLETED

📥 Fetching task results...
✅ Results fetched

🎉 SUCCESS! Task completed.

📋 Task Summary:
  Deal ID: 0xdeal123...
  Task ID: 0xtask123...
  Status: COMPLETED
  Results: {
    "signedUserOp": "0x...",
    "teeAttestation": "SGX:VALID:...",
    ...
  }
```

#### Using iExec CLI

```bash
# Get task status
iexec task show 0xTASK_ID --chain arbitrum-sepolia-testnet

# Download results
iexec task download 0xTASK_ID --chain arbitrum-sepolia-testnet
```

#### View on Explorer

Visit: https://explorer.iex.ec/bellecour/task/0xTASK_ID

---

## 🧪 Testing & Verification

### Run Unit Tests (Local)

```bash
cd client-tools
python3 test-agent-unit.py
```

**Expected Output:**
```
✅ PASS: Valid Operator Signature Verification
✅ PASS: Invalid Operator Signature (Wrong Signer)
✅ PASS: Replay Attack Prevention
✅ PASS: UserOperation Hash Calculation
✅ PASS: Protected Data Schema Validation
✅ PASS: Traceback Silencing (Security Mitigation A)
✅ PASS: EIP-712 Domain Separator Consistency
✅ PASS: Signature Malleability Protection

🎉 ALL UNIT TESTS PASSED!
```

### Run Integration Tests (Live iExec)

```bash
cd client-tools
OPERATOR_PRIVATE_KEY=0x... npm test
```

**Expected Output:**
```
TEST 1: Setup - Protect Test Private Key
✅ Protected data address: 0x...

TEST 2: Generate Operator Signature (EIP-712)
✅ Signature generated: 0x...

TEST 3: Grant Access & Fetch Marketplace Orders
✅ Access granted
✅ All prerequisites met

TEST 4: Execute Task in TEE
✅ Deal created: 0x...
✅ Task ID: 0x...
✅ Task completed: COMPLETED

TEST 5: Fetch & Validate Results
✅ Results validated

🎉 ALL TESTS PASSED! The Unshakable Hand is working correctly.
```

---

## 🔒 Security Verification

### Verify Security Mitigations

#### Mitigation A: Traceback Silencing

Test by triggering with invalid signature:

```bash
# Generate invalid signature
python3 scripts/generate_cmd.py 0xWRONG_KEY 0xPROTECTED_DATA

# Trigger agent - should fail without leaking secrets
cd client-tools
node trigger-agent.js 0xWRONG_KEY 0xPROTECTED_DATA
```

**Expected:** Task fails with "Invalid Operator Signature" but NO traceback showing keys.

#### Mitigation B: Operator Signature Verification

The agent verifies:
- EIP-712 domain matches (chainId: 421614)
- Signature signer matches operator address
- Nonce is included (replay protection)

#### Mitigation C: Ephemeral Memory

The agent reads the protected key once and purges it immediately after signing. No key persists in memory.

---

## 📊 Expected Results

### Successful Task Output

The agent returns a signed ERC-4337 UserOperation:

```json
{
  "signedUserOp": {
    "sender": "0x...",
    "nonce": "0x01",
    "initCode": "0x",
    "callData": "0x...",
    "signature": "0x..."
  },
  "teeAttestation": "SGX:VALID:...",
  "eip8004Identity": "did:iexec:tee-agent-v1"
}
```

### Task Status Timeline

```
PENDING → ACTIVE → RUNNING → COMPLETED (5-10 minutes)
```

---

## 🐛 Troubleshooting

### Problem: "ModuleNotFoundError: No module named 'web3'"

**Solution:**
```bash
sudo apt install python3-web3 python3-eth-account python3-eth-abi
```

### Problem: "Insufficient RLC balance"

**Solution:**
- Visit https://faucet.iex.ec/
- Request RLC tokens for your owner wallet

### Problem: "Protected data not found"

**Solution:**
- Verify you're using the correct Protected Data Address
- Ensure the upload-secret.js script completed successfully
- Check that access was granted to the app

### Problem: "Invalid operator signature"

**Solution:**
- Verify operator private key matches operator address
- Ensure you're using the signature from generate_cmd.py
- Check that nonce matches in all parameters

### Problem: "Task timeout"

**Solution:**
- TEE workers may be busy, try again in a few minutes
- Verify the app is deployed correctly
- Check iExec network status

---

## 📚 Complete File Reference

### Scripts You'll Use

| File | Purpose | Usage |
|------|---------|-------|
| `scripts/upload-secret.js` | Protect private key | `node scripts/upload-secret.js 0xKEY` |
| `scripts/generate_cmd.py` | Generate trigger command | `python3 scripts/generate_cmd.py 0xOPERATOR 0xDATA` |
| `client-tools/trigger-agent.js` | Trigger & monitor agent | `node trigger-agent.js 0xOPERATOR 0xDATA` |
| `client-tools/test-agent-unit.py` | Run unit tests | `python3 test-agent-unit.py` |
| `client-tools/test-e2e.js` | Run integration tests | `npm test` |

### Configuration Files

| File | Purpose | Location |
|------|---------|----------|
| `.env` | Environment variables | Project root |
| `client-tools/.env` | Client tools config | `client-tools/` |
| `frontend/.env.local` | Frontend config | `frontend/` |
| `deployed.json` | Deployed app address | Project root |

### Documentation

| File | Description |
|------|-------------|
| `COMPLETE_SETUP_GUIDE.md` | This guide (start here!) |
| `TEST_PLAN.md` | Comprehensive test strategy |
| `QUICK_START_TESTING.md` | Fast testing reference |
| `INTEGRATION_STATUS.md` | Status report & deliverables |
| `QA_HANDOFF_REPORT.md` | QA engineering report |

---

## 🎯 Success Checklist

Before you're done, verify:

- [ ] Dependencies installed (Node.js, Python, packages)
- [ ] RLC tokens in your wallet
- [ ] Private key protected successfully
- [ ] Protected Data Address saved
- [ ] Trigger command generated
- [ ] Task executed successfully
- [ ] Results retrieved and verified
- [ ] Unit tests pass (8/8)
- [ ] Integration tests pass (5/5)
- [ ] No errors in execution

---

## 🚀 Next Steps

### For Development
- Review `src/app.py` to understand TEE logic
- Customize the UserOperation signing logic
- Add new security checks or policies

### For Testing
- Run the full test suite
- Test with different operator keys
- Verify security mitigations work

### For Production
- Deploy to mainnet (update chain IDs)
- Set up monitoring and alerts
- Implement result decryption if needed

---

## 📞 Support & Resources

### Documentation
- **This Guide**: Complete setup walkthrough
- **Test Plan**: `TEST_PLAN.md`
- **Quick Start**: `QUICK_START_TESTING.md`

### External Resources
- [iExec Documentation](https://docs.iex.ec/)
- [iExec Faucet](https://faucet.iex.ec/)
- [iExec Discord](https://discord.gg/iexec)
- [Arbitrum Sepolia Explorer](https://sepolia.arbiscan.io/)

### Project Resources
- `references/iexec_guide.md` - iExec deployment guide
- `references/operator_sig.md` - EIP-712 protocol
- `scripts/README.md` - Scripts documentation

---

## 🎉 Congratulations!

You now have a complete, working TEE agent on iExec! Your private keys are protected in hardware-enforced secure enclaves, and you can trigger complex signing operations with operator authentication.

**What you've achieved:**
- ✅ Secure key protection using iExec DataProtector
- ✅ TEE execution with Intel SGX
- ✅ EIP-712 operator authentication
- ✅ ERC-4337 UserOperation signing
- ✅ End-to-end testing with NO mock data

**Your system is production-ready and fully tested!**

---

**Last Updated**: 2026-02-06  
**Version**: 1.0  
**Status**: ✅ Complete & Tested
