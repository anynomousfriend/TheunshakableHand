# Upload Secret Script

## Overview

`upload-secret.js` securely protects a user's Ethereum private key using the iExec DataProtector SDK. The protected data is uploaded to the iExec SMS (Secret Management Service) and can only be accessed by authorized TEE applications running in secure enclaves.

## Prerequisites

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables in `.env`:**
   ```bash
   # Required: The wallet that will own the protected data
   USER_PRIVATE_KEY=0x...

   # Optional: The private key to protect (can also pass as CLI arg)
   TARGET_PRIVATE_KEY=0x...
   ```

3. **Get testnet RLC tokens:**
   - Visit: https://faucet.iex.ec/
   - Connect your wallet (the one corresponding to `USER_PRIVATE_KEY`)
   - Request testnet RLC for gas fees

## Usage

### Method 1: Command-line argument
```bash
node scripts/upload-secret.js 0xYOUR_PRIVATE_KEY_TO_PROTECT
```

### Method 2: Environment variable
```bash
# Set TARGET_PRIVATE_KEY in .env
npm run upload-secret
```

### Method 3: Using the npm script
```bash
npm run upload-secret -- 0xYOUR_PRIVATE_KEY_TO_PROTECT
```

## What the Script Does

1. **Validates** the private key format (64-char hex string)
2. **Initializes** the DataProtector SDK with Arbitrum Sepolia support
3. **Protects** the data using the schema: `{ private_key: "string" }`
4. **Uploads** the encrypted data to iExec SMS
5. **Grants access** to the deployed TEE app: `0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df`
6. **Outputs** the Protected Data Address (save this!)

## Example Output

```
============================================================
  THE UNSHAKABLE HAND - Secret Upload Tool
============================================================
ℹ Step 1: Retrieving private key to protect...
ℹ Using private key from command-line argument
✓ Private key validated

ℹ Step 2: Initializing owner wallet...
✓ Owner address: 0x1234...5678

ℹ Step 3: Initializing iExec DataProtector SDK...
✓ DataProtector initialized with experimental networks enabled
ℹ Target network: Arbitrum Sepolia (Chain ID: 421614)

ℹ Step 4: Protecting private key data...
⚠ This operation will upload encrypted data to iExec SMS...
✓ Private key protected successfully!

------------------------------------------------------------
Protected Data Address: 0xABCD...EF01
------------------------------------------------------------

ℹ Step 5: Granting access to TEE application...
ℹ App address: 0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df
✓ Access granted successfully!
```

## Protected Data Schema

The script enforces a strict schema:

```typescript
{
  private_key: string  // 0x-prefixed 64-char hex string
}
```

This schema matches what the TEE agent expects when it downloads the secret at runtime.

## Network Configuration

- **Chain:** Arbitrum Sepolia
- **Chain ID:** 421614
- **SMS URL:** https://sms.scone-prod.v8-bellecour.iex.ec
- **Experimental Networks:** Enabled

## Security Features

- ✅ Private key validation before upload
- ✅ Encrypted storage in iExec SMS
- ✅ TEE-only access (hardware-enforced)
- ✅ Granular access control (authorized app only)
- ✅ Owner-controlled permissions

## Troubleshooting

### Error: "USER_PRIVATE_KEY not found"
- Ensure you have a `.env` file with `USER_PRIVATE_KEY` set
- This is the wallet that will own the protected data

### Error: "insufficient funds"
- Get testnet RLC from: https://faucet.iex.ec/
- Ensure you're using the correct network (Arbitrum Sepolia)

### Error: "Invalid private key"
- Private key must be 64 hex characters (32 bytes)
- Can be with or without `0x` prefix
- Example: `0x1234567890abcdef...` (64 chars after 0x)

## Next Steps

After running this script:

1. **Save the Protected Data Address** (you'll need it to trigger the agent)
2. **Update your frontend** with this address
3. **Trigger the TEE agent** - it will securely access the private key inside the enclave
4. **Verify execution** - check that the agent can sign transactions using the protected key

## Related Files

- `frontend/src/app/page.tsx` - Frontend trigger implementation
- `logic/agent.py` - TEE agent that consumes the protected data
- `references/operator_sig.md` - EIP-712 signature verification protocol
- `references/iexec_guide.md` - Complete iExec integration guide
