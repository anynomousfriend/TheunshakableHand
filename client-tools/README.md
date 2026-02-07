# Client Tools for The Unshakable Hand

This directory contains client-side tools for interacting with the Unshakable Hand iExec TEE agent.

## Installation

```bash
cd client-tools
npm install
```

## Tools

### 1. `trigger-agent.js` - CLI Agent Trigger Tool

Trigger the iExec TEE agent with real protected data.

**Usage:**
```bash
node trigger-agent.js <operator_private_key> <protected_data_address>
```

**Example:**
```bash
node trigger-agent.js 0xabcd1234... 0x1234abcd...
```

**What it does:**
1. ✍️  Generates EIP-712 operator signature
2. 🔐 Grants app access to protected data
3. 📊 Fetches marketplace orders
4. 📝 Creates and signs request order
5. 🤝 Matches orders and creates a deal
6. 👀 Monitors task execution in real-time
7. 📥 Fetches and displays results

### 2. `test-e2e.js` - End-to-End Integration Test

Comprehensive test that runs the full flow with real iExec execution.

**Usage:**
```bash
npm test
```

Or with environment variables:
```bash
OPERATOR_PRIVATE_KEY=0x... TEST_PROTECTED_DATA_ADDRESS=0x... npm test
```

## Configuration

Create a `.env` file in the `client-tools` directory:

```bash
# Operator Configuration
OPERATOR_PRIVATE_KEY=your_operator_private_key_here
OPERATOR_ADDRESS=your_operator_address_here

# Testing Configuration
TEST_PROTECTED_DATA_ADDRESS=your_test_protected_data_address_here

# iExec Configuration
IEXEC_APP_ADDRESS=0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df
```

## Security Notes

- Never commit your `.env` file or private keys to git
- Use test accounts with small amounts of RLC for testing
- The operator signature verification happens inside the TEE
- Protected data is only accessible within the secure enclave
