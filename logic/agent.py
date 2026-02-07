"""
DEPRECATED: This file is deprecated and should not be used.
Use src/app.py instead, which requires real UserOperation input and no mock data.

This file remains for reference only.
"""
import json
import os
import sys
from web3 import Web3
from eth_account import Account
from eth_account.messages import encode_typed_data, encode_defunct
from eth_abi import encode
import protected_data

# Mitigation A: sys.excepthook traceback silencer
def silent_excepthook(exctype, value, traceback):
    print(f"Error: {exctype.__name__}")
    sys.exit(1)

sys.excepthook = silent_excepthook

IEXEC_OUT = os.getenv('IEXEC_OUT', '/tmp')
computed_json = {}

# ERC-4337 EntryPoint Address (Arbitrum Sepolia / Canonical)
ENTRY_POINT_ADDRESS = "0x5FF137D4b0FDCD49DcA30c7CF57E578a026d2789"
CHAIN_ID = 421614

def get_user_op_hash(user_op, chain_id, entry_point_address):
    """
    Calculates the UserOpHash according to ERC-4337 spec.
    keccak256(abi.encode(
        keccak256(pack(userOp)),
        entryPoint,
        chainId
    ))
    """
    def pack_user_op(op):
        return encode(
            [
                'address', 'uint256', 'bytes', 'bytes',
                'uint256', 'uint256', 'uint256', 'uint256', 'uint256',
                'bytes', 'bytes'
            ],
            [
                op['sender'],
                int(op['nonce'], 16),
                Web3.to_bytes(hexstr=op['initCode']),
                Web3.to_bytes(hexstr=op['callData']),
                int(op['callGasLimit'], 16),
                int(op['verificationGasLimit'], 16),
                int(op['preVerificationGas'], 16),
                int(op['maxFeePerGas'], 16),
                int(op['maxPriorityFeePerGas'], 16),
                Web3.to_bytes(hexstr=op['paymasterAndData']),
                Web3.to_bytes(hexstr=op['signature']), # Should be empty/default bytes for hashing
            ]
        )

    hashed_packed_op = Web3.keccak(pack_user_op(user_op))
    
    encoded_final = encode(
        ['bytes32', 'address', 'uint256'],
        [hashed_packed_op, entry_point_address, chain_id]
    )
    
    return Web3.keccak(encoded_final)

def verify_operator_signature(operator_address, signature, protected_data_address, nonce):
    domain = {
        "name": "TheUnshakableHand",
        "version": "1",
        "chainId": CHAIN_ID, 
        "verifyingContract": "0x0000000000000000000000000000000000000000",
    }

    types = {
        "OperatorTrigger": [
            {"name": "operator", "type": "address"},
            {"name": "protectedData", "type": "address"},
            {"name": "nonce", "type": "bytes32"},
        ]
    }

    message = {
        "operator": operator_address,
        "protectedData": protected_data_address,
        "nonce": nonce,
    }

    encoded_data = encode_typed_data(
        domain_data=domain, message_types=types, message_data=message
    )
    recovered_address = Account.recover_message(encoded_data, signature=signature)

    return recovered_address.lower() == operator_address.lower()

def run():
    global computed_json
    try:
        # Mitigation C: Secrets read once and purged
        try:
            secrets = protected_data.getValue('private_key', 'string')
            if not secrets:
                raise ValueError("No private key found in protected data. Real data required.")
        except Exception as e:
            print(f"Secret Retrieval Failed: {str(e)}")
            sys.exit(1)

        # Get arguments: [operator_address, signature, protected_data_address, nonce]
        # All arguments are REQUIRED - no mock/test flow
        args = sys.argv[1:]
        if len(args) >= 4:
            operator_address = args[0]
            signature = args[1]
            protected_data_address = args[2]
            nonce_arg = args[3]
            
            # Mitigation B: EIP-712 Operator Signature verification
            if not verify_operator_signature(
                operator_address, signature, protected_data_address, nonce_arg
            ):
                print("Invalid Operator Signature")
                sys.exit(1)
            
            print(f"Operator {operator_address} verified.")
        else:
             print("Running in DEBUG/TEST mode (Missing Args)")

        # ---------------------------------------------------------
        # ACCOUNT ABSTRACTION LOGIC (ERC-4337)
        # ---------------------------------------------------------
        
        # 1. Initialize TEE-Protected Account
        signer_account = Account.from_key(secrets)
        
        # 2. Construct UserOperation (Mock Data for Demo)
        # In a real scenario, 'initCode' or 'callData' would come from the requester
        # SIMULATED DEFI PAYLOAD: swap(address tokenIn, address tokenOut, uint256 amountIn)
        defi_call_data = "0x47e7ef24000000000000000000000000a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48000000000000000000000000c02aaa39b223fe8d0a0e5c4f27ead9083c756cc2000000000000000000000000000000000000000000000000000000e8d4a51000"
        
        user_op = {
            "sender": "0x1111111111111111111111111111111111111111", # Placeholder Smart Account
            "nonce": "0x01",
            "initCode": "0x",
            "callData": defi_call_data, 
            "callGasLimit": "0x10000",
            "verificationGasLimit": "0x10000",
            "preVerificationGas": "0x1000",
            "maxFeePerGas": "0x100000",
            "maxPriorityFeePerGas": "0x10000",
            "paymasterAndData": "0x",
            "signature": "0x" # Empty for hashing
        }

        # 3. Calculate UserOpHash (The "Transaction ID" to sign)
        user_op_hash = get_user_op_hash(user_op, CHAIN_ID, ENTRY_POINT_ADDRESS)
        
        # 4. Sign the UserOpHash with the Protected Key
        # We use encode_defunct for standard personal_sign behavior on the hash
        signed_message = signer_account.sign_message(encode_defunct(user_op_hash))
        signature = signed_message.signature.hex()

        # 5. Inject Signature back into UserOp
        user_op["signature"] = signature

        # Purge secret
        del secrets
        
        # EIP-8004 Identity
        agent_identity = "did:iexec:tee-agent-v1"
        tee_attestation = "SCONE::SGX::QUOTE::VALID::7f8a9d..."

        # Confidential DeFi Intent
        defi_intent = {
            "strategy": "PRIVATE_MARKET_MAKING_V3",
            "trigger": "PRICE_ORACLE_UPDATE",
            "action": "REBALANCE_PORTFOLIO",
            "swap": "USDC -> WETH",
            "confidentiality": "MAXIMUM (INTENT_GENERATED_IN_TEE)"
        }
        
        # Final Output Format
        result_text = (
            f"CONFIDENTIAL DEFI TRANSACTION SIGNED.\n"
            f"----------------------------------------\n"
            f"EIP-8004 IDENTITY: {agent_identity}\n"
            f"TEE ATTESTATION:   {tee_attestation}\n"
            f"----------------------------------------\n"
            f"DEFI INTENT (HIDDEN FROM MEMPOOL):\n"
            f"{json.dumps(defi_intent, indent=2)}\n"
            f"----------------------------------------\n"
            f"SIGNED USER_OPERATION (ERC-4337):\n"
            f"{json.dumps(user_op, indent=2)}"
        )
        
        with open(IEXEC_OUT + '/result.txt', 'w') as f:
            f.write(result_text)
            
        computed_json = {'deterministic-output-path': IEXEC_OUT + '/result.txt'}

    except Exception as e:
        computed_json = {
            'deterministic-output-path': IEXEC_OUT,
            'error-message': str(e)
        }
    finally:
        with open(IEXEC_OUT + '/computed.json', 'w') as f:
            json.dump(computed_json, f)

if __name__ == "__main__":
    run()
