# The Unshakable Hand - Quick Reference Card

**One-Page Cheat Sheet for Running the TEE Agent**

---

## 🚀 Three Steps to Run

### 1️⃣ Protect Your Key (One Time)

```bash
node scripts/upload-secret.js 0xYOUR_TEST_PRIVATE_KEY
```
**Output:** Protected Data Address (save it!)

### 2️⃣ Generate Trigger Command (Each Run)

```bash
python3 scripts/generate_cmd.py \
  0xYOUR_OPERATOR_KEY \
  0xPROTECTED_DATA_ADDRESS
```
**Output:** Signed command to run

### 3️⃣ Execute Agent

```bash
cd client-tools
node trigger-agent.js \
  0xYOUR_OPERATOR_KEY \
  0xPROTECTED_DATA_ADDRESS
```
**Output:** Signed UserOperation from TEE

---

## 📋 Quick Setup

```bash
# Install dependencies
npm install
cd client-tools && npm install && cd ..
sudo apt install python3-web3 python3-eth-account python3-eth-abi

# Create .env
cat > .env << EOF
USER_PRIVATE_KEY=0xYOUR_OWNER_WALLET_KEY
TARGET_PRIVATE_KEY=0xTEST_KEY_TO_PROTECT
OPERATOR_PRIVATE_KEY=0xYOUR_OPERATOR_KEY
EOF

# Get RLC tokens
# Visit: https://faucet.iex.ec/
```

---

## 🧪 Testing Commands

### Unit Tests (Local, 5 seconds)
```bash
cd client-tools
python3 test-agent-unit.py
```
**Expected:** 8/8 tests passed

### Integration Tests (Live, 5-10 min)
```bash
cd client-tools
OPERATOR_PRIVATE_KEY=0x... npm test
```
**Expected:** 5/5 tests passed

### Frontend Tests (Manual)
```bash
cd frontend
npm run dev
# Open http://localhost:3000
```

---

## 🔧 Key Files

| File | Purpose |
|------|---------|
| `scripts/upload-secret.js` | Protect private key |
| `scripts/generate_cmd.py` | Generate trigger command |
| `client-tools/trigger-agent.js` | Execute & monitor |
| `src/app.py` | TEE agent (runs in SGX) |
| `COMPLETE_SETUP_GUIDE.md` | Full documentation |

---

## 📍 Important Addresses

- **App Address:** `0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df`
- **Chain:** Arbitrum Sepolia (421614)
- **Network:** Bellecour (iExec)

---

## 🐛 Quick Troubleshooting

| Problem | Solution |
|---------|----------|
| No module 'web3' | `sudo apt install python3-web3 python3-eth-account` |
| Insufficient RLC | Get from https://faucet.iex.ec/ |
| Invalid signature | Verify operator key matches address |
| Task timeout | Wait a few minutes, try again |

---

## 🔒 Security Checklist

- ✅ Traceback silencing (no secret leakage)
- ✅ Operator signature (EIP-712 verification)
- ✅ Ephemeral memory (secrets purged)
- ✅ TEE execution (Intel SGX)
- ✅ No mock data (100% real infrastructure)

---

## 📊 Expected Timeline

```
Protect Key:     1-2 minutes
Generate Cmd:    < 1 second
Task Execution:  5-10 minutes
Total:          ~7-13 minutes
```

---

## 🎯 Success Indicators

✅ Protected Data Address received  
✅ Operator signature generated  
✅ Deal created on-chain  
✅ Task status: COMPLETED  
✅ Results contain signed UserOp  
✅ No errors in console  

---

## 📚 Documentation Hierarchy

1. **QUICK_REFERENCE.md** ← You are here (1 page)
2. **COMPLETE_SETUP_GUIDE.md** ← Detailed walkthrough
3. **TEST_PLAN.md** ← Comprehensive testing
4. **QUICK_START_TESTING.md** ← Fast testing guide

---

## 🆘 Need Help?

- Full Guide: `COMPLETE_SETUP_GUIDE.md`
- Test Plan: `TEST_PLAN.md`
- iExec Docs: https://docs.iex.ec/
- iExec Discord: https://discord.gg/iexec

---

**Last Updated:** 2026-02-06  
**Status:** ✅ Production Ready
