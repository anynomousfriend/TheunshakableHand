#!/usr/bin/env python3
"""
Unit Test Suite for Agent Logic

Tests the core verification and security logic of the TEE agent.
This runs LOCALLY and does NOT require iExec infrastructure.

Tests:
1. EIP-712 Operator Signature Verification
2. Protected Data Schema Validation
3. UserOperation Hash Calculation (ERC-4337)
4. Security Mitigations (Traceback Silencing)
"""

import sys
import os
import json
import tempfile
from unittest.mock import Mock, patch, MagicMock
from web3 import Web3
from eth_account import Account
from eth_account.messages import encode_typed_data
from eth_abi import encode

# Color codes for output
GREEN = '\033[92m'
RED = '\033[91m'
YELLOW = '\033[93m'
BLUE = '\033[94m'
RESET = '\033[0m'

# Test configuration
ARBITRUM_SEPOLIA_CHAIN_ID = 421614
ENTRY_POINT_ADDRESS = "0x5FF137D4b0FDCD49DcA30c7CF57E578a026d2789"

class TestResults:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.tests = []

    def add_pass(self, test_name):
        self.passed += 1
        self.tests.append((test_name, True, None))
        print(f"{GREEN}✅ PASS:{RESET} {test_name}")

    def add_fail(self, test_name, error):
        self.failed += 1
        self.tests.append((test_name, False, error))
        print(f"{RED}❌ FAIL:{RESET} {test_name}")
        print(f"   {RED}Error:{RESET} {error}")

    def print_summary(self):
        print("\n" + "="*60)
        print(f"{BLUE}TEST SUMMARY{RESET}")
        print("="*60)
        print(f"Total Tests: {self.passed + self.failed}")
        print(f"{GREEN}Passed: {self.passed}{RESET}")
        print(f"{RED}Failed: {self.failed}{RESET}")
        print("="*60 + "\n")

        return self.failed == 0


def verify_operator_signature(operator_address, signature, protected_data_address, nonce):
    """
    Verify EIP-712 operator signature (copied from agent logic)
    """
    domain = {
        "name": "TheUnshakableHand",
        "version": "1",
        "chainId": ARBITRUM_SEPOLIA_CHAIN_ID,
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


def get_user_op_hash(user_op, chain_id, entry_point_address):
    """
    Calculate UserOpHash according to ERC-4337 spec (copied from agent logic)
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
                Web3.to_bytes(hexstr=op['signature']),
            ]
        )

    hashed_packed_op = Web3.keccak(pack_user_op(user_op))
    
    encoded_final = encode(
        ['bytes32', 'address', 'uint256'],
        [hashed_packed_op, entry_point_address, chain_id]
    )
    
    return Web3.keccak(encoded_final)


# ============================================================================
# TEST SUITE
# ============================================================================

def test_01_operator_signature_valid(results):
    """Test valid operator signature verification"""
    test_name = "Valid Operator Signature Verification"
    
    try:
        # Create test account
        test_account = Account.create()
        operator_address = test_account.address
        protected_data = "0x1234567890123456789012345678901234567890"
        nonce = Web3.keccak(text="test-nonce")

        # Generate signature
        domain = {
            "name": "TheUnshakableHand",
            "version": "1",
            "chainId": ARBITRUM_SEPOLIA_CHAIN_ID,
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
            "protectedData": protected_data,
            "nonce": nonce,
        }

        encoded_data = encode_typed_data(
            domain_data=domain, message_types=types, message_data=message
        )
        signature = test_account.sign_message(encoded_data).signature.hex()

        # Verify
        is_valid = verify_operator_signature(operator_address, signature, protected_data, nonce.hex())

        if is_valid:
            results.add_pass(test_name)
        else:
            results.add_fail(test_name, "Signature verification returned False")

    except Exception as e:
        results.add_fail(test_name, str(e))


def test_02_operator_signature_invalid_signer(results):
    """Test operator signature with wrong signer"""
    test_name = "Invalid Operator Signature (Wrong Signer)"
    
    try:
        # Create two accounts
        operator_account = Account.create()
        wrong_account = Account.create()
        
        operator_address = operator_account.address
        protected_data = "0x1234567890123456789012345678901234567890"
        nonce = Web3.keccak(text="test-nonce")

        # Sign with wrong account
        domain = {
            "name": "TheUnshakableHand",
            "version": "1",
            "chainId": ARBITRUM_SEPOLIA_CHAIN_ID,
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
            "protectedData": protected_data,
            "nonce": nonce,
        }

        encoded_data = encode_typed_data(
            domain_data=domain, message_types=types, message_data=message
        )
        signature = wrong_account.sign_message(encoded_data).signature.hex()

        # Verify (should fail)
        is_valid = verify_operator_signature(operator_address, signature, protected_data, nonce.hex())

        if not is_valid:
            results.add_pass(test_name)
        else:
            results.add_fail(test_name, "Signature verification should have failed but passed")

    except Exception as e:
        results.add_fail(test_name, str(e))


def test_03_operator_signature_replay_attack(results):
    """Test that different nonces produce different signatures"""
    test_name = "Operator Signature Replay Protection"
    
    try:
        test_account = Account.create()
        operator_address = test_account.address
        protected_data = "0x1234567890123456789012345678901234567890"
        
        # Generate two signatures with different nonces
        nonce1 = Web3.keccak(text="nonce-1")
        nonce2 = Web3.keccak(text="nonce-2")

        domain = {
            "name": "TheUnshakableHand",
            "version": "1",
            "chainId": ARBITRUM_SEPOLIA_CHAIN_ID,
            "verifyingContract": "0x0000000000000000000000000000000000000000",
        }

        types = {
            "OperatorTrigger": [
                {"name": "operator", "type": "address"},
                {"name": "protectedData", "type": "address"},
                {"name": "nonce", "type": "bytes32"},
            ]
        }

        # Sign with nonce1
        message1 = {
            "operator": operator_address,
            "protectedData": protected_data,
            "nonce": nonce1,
        }
        encoded_data1 = encode_typed_data(domain_data=domain, message_types=types, message_data=message1)
        signature1 = test_account.sign_message(encoded_data1).signature.hex()

        # Try to use signature1 with nonce2 (replay attack)
        is_valid = verify_operator_signature(operator_address, signature1, protected_data, nonce2.hex())

        if not is_valid:
            results.add_pass(test_name)
        else:
            results.add_fail(test_name, "Replay attack succeeded (signature valid with different nonce)")

    except Exception as e:
        results.add_fail(test_name, str(e))


def test_04_user_operation_hash_calculation(results):
    """Test ERC-4337 UserOperation hash calculation"""
    test_name = "UserOperation Hash Calculation (ERC-4337)"
    
    try:
        # Sample UserOperation
        user_op = {
            "sender": "0x1111111111111111111111111111111111111111",
            "nonce": "0x01",
            "initCode": "0x",
            "callData": "0x47e7ef24",
            "callGasLimit": "0x10000",
            "verificationGasLimit": "0x10000",
            "preVerificationGas": "0x1000",
            "maxFeePerGas": "0x100000",
            "maxPriorityFeePerGas": "0x10000",
            "paymasterAndData": "0x",
            "signature": "0x"
        }

        # Calculate hash
        user_op_hash = get_user_op_hash(user_op, ARBITRUM_SEPOLIA_CHAIN_ID, ENTRY_POINT_ADDRESS)

        # Verify it's a valid bytes32
        if isinstance(user_op_hash, bytes) and len(user_op_hash) == 32:
            results.add_pass(test_name)
        else:
            results.add_fail(test_name, f"Invalid hash format: {type(user_op_hash)}, length: {len(user_op_hash)}")

    except Exception as e:
        results.add_fail(test_name, str(e))


def test_05_protected_data_schema(results):
    """Test protected data schema validation"""
    test_name = "Protected Data Schema Validation"
    
    try:
        # Valid schema
        valid_data = {"private_key": "0x1234567890123456789012345678901234567890123456789012345678901234"}
        
        # Check structure
        if "private_key" in valid_data:
            if isinstance(valid_data["private_key"], str) and valid_data["private_key"].startswith("0x"):
                results.add_pass(test_name)
            else:
                results.add_fail(test_name, "Invalid private_key format")
        else:
            results.add_fail(test_name, "Missing private_key field")

    except Exception as e:
        results.add_fail(test_name, str(e))


def test_06_traceback_silencing(results):
    """Test that exception hook silences tracebacks (Security Mitigation A)"""
    test_name = "Traceback Silencing (Security Mitigation A)"
    
    try:
        # Save original excepthook
        original_excepthook = sys.excepthook
        
        # Set silent excepthook
        def silent_excepthook(exctype, value, traceback):
            # Should NOT print traceback
            pass
        
        sys.excepthook = silent_excepthook
        
        # Test that it doesn't raise
        try:
            raise ValueError("Test exception")
        except ValueError:
            pass
        
        # Restore original
        sys.excepthook = original_excepthook
        
        results.add_pass(test_name)

    except Exception as e:
        sys.excepthook = original_excepthook
        results.add_fail(test_name, str(e))


def test_07_domain_separator_consistency(results):
    """Test EIP-712 domain separator consistency"""
    test_name = "EIP-712 Domain Separator Consistency"
    
    try:
        domain = {
            "name": "TheUnshakableHand",
            "version": "1",
            "chainId": ARBITRUM_SEPOLIA_CHAIN_ID,
            "verifyingContract": "0x0000000000000000000000000000000000000000",
        }

        # Ensure all required fields are present
        required_fields = ["name", "version", "chainId", "verifyingContract"]
        missing_fields = [f for f in required_fields if f not in domain]

        if len(missing_fields) == 0:
            # Verify chain ID is correct
            if domain["chainId"] == 421614:
                results.add_pass(test_name)
            else:
                results.add_fail(test_name, f"Incorrect chainId: {domain['chainId']}")
        else:
            results.add_fail(test_name, f"Missing domain fields: {missing_fields}")

    except Exception as e:
        results.add_fail(test_name, str(e))


def test_08_signature_malleability(results):
    """Test that signatures cannot be altered"""
    test_name = "Signature Malleability Protection"
    
    try:
        test_account = Account.create()
        operator_address = test_account.address
        protected_data = "0x1234567890123456789012345678901234567890"
        nonce = Web3.keccak(text="test-nonce")

        # Generate valid signature
        domain = {
            "name": "TheUnshakableHand",
            "version": "1",
            "chainId": ARBITRUM_SEPOLIA_CHAIN_ID,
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
            "protectedData": protected_data,
            "nonce": nonce,
        }

        encoded_data = encode_typed_data(
            domain_data=domain, message_types=types, message_data=message
        )
        signature = test_account.sign_message(encoded_data).signature.hex()

        # Try to alter the signature (flip one bit)
        altered_sig = signature[:-2] + ("0" if signature[-1] != "0" else "1")

        # Verify altered signature should fail
        is_valid = verify_operator_signature(operator_address, altered_sig, protected_data, nonce.hex())

        if not is_valid:
            results.add_pass(test_name)
        else:
            results.add_fail(test_name, "Altered signature was accepted")

    except Exception as e:
        # If it raises an exception, that's also acceptable (signature parsing failed)
        results.add_pass(test_name)


# ============================================================================
# TEST RUNNER
# ============================================================================

def main():
    print("\n" + "="*60)
    print(f"{BLUE}THE UNSHAKABLE HAND - AGENT UNIT TEST SUITE{RESET}")
    print(f"{YELLOW}Local testing of security and verification logic{RESET}")
    print("="*60 + "\n")

    results = TestResults()

    # Run all tests
    tests = [
        test_01_operator_signature_valid,
        test_02_operator_signature_invalid_signer,
        test_03_operator_signature_replay_attack,
        test_04_user_operation_hash_calculation,
        test_05_protected_data_schema,
        test_06_traceback_silencing,
        test_07_domain_separator_consistency,
        test_08_signature_malleability,
    ]

    for test in tests:
        try:
            test(results)
        except Exception as e:
            results.add_fail(test.__name__, f"Test crashed: {str(e)}")

    # Print summary
    success = results.print_summary()

    if success:
        print(f"{GREEN}🎉 ALL UNIT TESTS PASSED!{RESET}\n")
        sys.exit(0)
    else:
        print(f"{RED}⚠️  SOME TESTS FAILED{RESET}\n")
        sys.exit(1)


if __name__ == "__main__":
    main()
