# Operator Signature Protocol (EIP-712)

The Unshakable Hand uses EIP-712 to prevent replay attacks and ensure only authorized operators can trigger the TEE agent.

## Domain
- **Name**: `TheUnshakableHand`
- **Version**: `1`
- **ChainID**: `421614` (Arbitrum Sepolia)
- **Verifying Contract**: `0x0000000000000000000000000000000000000000` (None required for this implementation)

## Types
### OperatorTrigger
| Field | Type | Description |
|---|---|---|
| operator | address | The Ethereum address of the authorized operator. |
| protectedData | address | The Protected Data address being authorized/processed. |
| nonce | bytes32 | Random nonce to prevent replay. |

## Implementation (JavaScript/Ethers.js)
```javascript
const domain = {
  name: "TheUnshakableHand",
  version: "1",
  chainId: 421614,
  verifyingContract: "0x0000000000000000000000000000000000000000"
};

const types = {
  OperatorTrigger: [
    { name: "operator", type: "address" },
    { name: "protectedData", type: "address" },
    { name: "nonce", type: "bytes32" }
  ]
};

const value = {
  operator: operatorAddress,
  protectedData: protectedDataAddress,
  nonce
};

const signature = await signer._signTypedData(domain, types, value);
```
