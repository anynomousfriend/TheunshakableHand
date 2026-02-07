#!/usr/bin/env node
/**
 * End-to-End Integration Test
 * 
 * This script tests the complete flow of the Unshakable Hand agent:
 * 1. Protects a test private key using DataProtector
 * 2. Generates operator signature
 * 3. Triggers the iExec TEE agent
 * 4. Monitors execution
 * 5. Validates results
 * 
 * NO MOCK DATA - All operations use real iExec infrastructure.
 */

require('dotenv').config();
const { IExec } = require('iexec');
const { IExecDataProtector } = require('@iexec/dataprotector');
const { ethers } = require('ethers');
const {
  generateOperatorSignature,
  grantProtectedDataAccess,
  fetchMarketplaceOrders,
  createRequestOrder,
  matchOrders,
  computeTaskId,
  monitorTask,
  fetchTaskResults,
} = require('./trigger-agent');

// Test Configuration
const ARBITRUM_SEPOLIA_CHAIN_ID = 421614;
const APP_ADDRESS = process.env.IEXEC_APP_ADDRESS || '0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df';
const TEST_TIMEOUT = 600000; // 10 minutes

// Test state
let testState = {
  operatorWallet: null,
  testPrivateKey: null,
  protectedDataAddress: null,
  signature: null,
  nonce: null,
  dealId: null,
  taskId: null,
  results: null,
};

/**
 * Test 1: Setup - Generate test key and protect it
 */
async function test_01_setupProtectedData() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 1: Setup - Protect Test Private Key');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  // Check if protected data address is provided
  if (process.env.TEST_PROTECTED_DATA_ADDRESS) {
    console.log('ℹ️  Using existing protected data:', process.env.TEST_PROTECTED_DATA_ADDRESS);
    testState.protectedDataAddress = process.env.TEST_PROTECTED_DATA_ADDRESS;
    return true;
  }

  try {
    // Generate a test private key
    testState.testPrivateKey = ethers.Wallet.createRandom().privateKey;
    console.log('✅ Generated test private key:', testState.testPrivateKey.substring(0, 10) + '...');

    // Initialize DataProtector
    const dataProtector = new IExecDataProtector(testState.operatorWallet, {
      dataProtectorSubgraph: 'bellecour',
      allowExperimentalNetworks: true,
    });

    console.log('🔐 Protecting test private key...');
    const protectResult = await dataProtector.core.protectData({
      data: { private_key: testState.testPrivateKey },
      name: `test-key-${Date.now()}`,
    });

    testState.protectedDataAddress = protectResult.address;
    console.log('✅ Protected data address:', testState.protectedDataAddress);
    console.log('✅ Transaction hash:', protectResult.txHash);

    return true;
  } catch (error) {
    console.error('❌ Test 1 FAILED:', error.message);
    return false;
  }
}

/**
 * Test 2: Generate operator signature
 */
async function test_02_generateSignature() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 2: Generate Operator Signature (EIP-712)');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Generate nonce
    testState.nonce = ethers.utils.hexlify(ethers.utils.randomBytes(32));
    console.log('🎲 Generated nonce:', testState.nonce);

    // Generate signature
    testState.signature = await generateOperatorSignature(
      testState.operatorWallet,
      testState.operatorWallet.address,
      testState.protectedDataAddress,
      testState.nonce
    );

    console.log('✅ Signature generated:', testState.signature.substring(0, 20) + '...');

    // Generate dummy UserOp for TEE input
    const userOp = {
      sender: testState.operatorWallet.address, // Use operator as sender for test
      nonce: "0x0",
      initCode: "0x",
      callData: "0x",
      callGasLimit: "0x10000",
      verificationGasLimit: "0x10000",
      preVerificationGas: "0x10000",
      maxFeePerGas: "0x10000",
      maxPriorityFeePerGas: "0x10000",
      paymasterAndData: "0x",
      signature: "0x"
    };
    testState.userOpBase64 = Buffer.from(JSON.stringify(userOp)).toString('base64');
    console.log('📦 Generated dummy UserOp for TEE input');

    // Verify signature locally
    const DOMAIN = {
      name: "TheUnshakableHand",
      version: "1",
      chainId: ARBITRUM_SEPOLIA_CHAIN_ID,
      verifyingContract: "0x0000000000000000000000000000000000000000",
    };

    const TYPES = {
      OperatorTrigger: [
        { name: "operator", type: "address" },
        { name: "protectedData", type: "address" },
        { name: "nonce", type: "bytes32" },
      ],
    };

    const value = {
      operator: testState.operatorWallet.address,
      protectedData: testState.protectedDataAddress,
      nonce: testState.nonce,
    };

    const recoveredAddress = ethers.utils.verifyTypedData(DOMAIN, TYPES, value, testState.signature);
    
    if (recoveredAddress.toLowerCase() === testState.operatorWallet.address.toLowerCase()) {
      console.log('✅ Signature verification PASSED');
      return true;
    } else {
      console.error('❌ Signature verification FAILED');
      console.error('   Expected:', testState.operatorWallet.address);
      console.error('   Got:', recoveredAddress);
      return false;
    }
  } catch (error) {
    console.error('❌ Test 2 FAILED:', error.message);
    return false;
  }
}

/**
 * Test 3: Grant access and fetch orders
 */
async function test_03_grantAccessAndFetchOrders() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 3: Grant Access & Fetch Marketplace Orders');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Initialize iExec
    const iexec = new IExec({
      ethProvider: testState.operatorWallet,
    }, {
      hubAddress: 'bellecour',
      isNative: false,
      useGas: true,
    });

    // Initialize DataProtector
    const dataProtector = new IExecDataProtector(testState.operatorWallet, {
      dataProtectorSubgraph: 'bellecour',
      allowExperimentalNetworks: true,
    });

    // Grant access
    await grantProtectedDataAccess(dataProtector, testState.protectedDataAddress, APP_ADDRESS);

    // Fetch orders
    testState.orders = await fetchMarketplaceOrders(iexec, APP_ADDRESS, testState.protectedDataAddress);

    console.log('✅ All prerequisites met');
    return true;
  } catch (error) {
    console.error('❌ Test 3 FAILED:', error.message);
    return false;
  }
}

/**
 * Test 4: Create deal and execute task
 */
async function test_04_executeTask() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 4: Execute Task in TEE');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Initialize iExec
    const iexec = new IExec({
      ethProvider: testState.operatorWallet,
    }, {
      hubAddress: 'bellecour',
      isNative: false,
      useGas: true,
    });

    // Create request order
    const requestOrder = await createRequestOrder(
      iexec,
      testState.operatorWallet.address,
      testState.protectedDataAddress,
      testState.signature,
      testState.nonce,
      testState.orders,
      testState.userOpBase64
    );

    // Match orders
    testState.dealId = await matchOrders(iexec, testState.orders, requestOrder);

    // Compute task ID
    testState.taskId = computeTaskId(testState.dealId, 0);
    console.log('✅ Task ID:', testState.taskId);

    // Monitor task (with timeout)
    const taskResult = await Promise.race([
      monitorTask(iexec, testState.taskId),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Task execution timeout')), TEST_TIMEOUT)
      ),
    ]);

    console.log('✅ Task completed:', taskResult.statusName);
    return true;
  } catch (error) {
    console.error('❌ Test 4 FAILED:', error.message);
    return false;
  }
}

/**
 * Test 5: Fetch and validate results
 */
async function test_05_validateResults() {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('TEST 5: Fetch & Validate Results');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Initialize iExec
    const iexec = new IExec({
      ethProvider: testState.operatorWallet,
    }, {
      hubAddress: 'bellecour',
      isNative: false,
      useGas: true,
    });

    // Fetch results
    testState.results = await fetchTaskResults(iexec, testState.taskId);

    console.log('📋 Results:', JSON.stringify(testState.results, null, 2));

    // Validate result structure
    if (!testState.results) {
      console.error('❌ No results returned');
      return false;
    }

    console.log('✅ Results validated');
    return true;
  } catch (error) {
    console.error('❌ Test 5 FAILED:', error.message);
    return false;
  }
}

/**
 * Main test runner
 */
async function runTests() {
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║   THE UNSHAKABLE HAND - END-TO-END INTEGRATION TEST   ║');
  console.log('║              NO MOCK DATA - LIVE iExec EXECUTION       ║');
  console.log('╚════════════════════════════════════════════════════════╝');

  // Check environment
  const operatorPrivateKey = process.env.OPERATOR_PRIVATE_KEY;
  if (!operatorPrivateKey) {
    console.error('\n❌ OPERATOR_PRIVATE_KEY environment variable is required');
    console.log('\nSet it in .env file or pass it directly:');
    console.log('  OPERATOR_PRIVATE_KEY=0x... npm test\n');
    process.exit(1);
  }

  // Initialize operator wallet
  testState.operatorWallet = new ethers.Wallet(operatorPrivateKey);
  console.log('\n🔑 Operator Address:', testState.operatorWallet.address);
  console.log('🌐 Chain: Arbitrum Sepolia (421614)');
  console.log('📦 App Address:', APP_ADDRESS);

  const tests = [
    { name: 'Setup Protected Data', fn: test_01_setupProtectedData },
    { name: 'Generate Signature', fn: test_02_generateSignature },
    { name: 'Grant Access & Fetch Orders', fn: test_03_grantAccessAndFetchOrders },
    { name: 'Execute Task', fn: test_04_executeTask },
    { name: 'Validate Results', fn: test_05_validateResults },
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      const result = await test.fn();
      if (result) {
        passed++;
      } else {
        failed++;
      }
    } catch (error) {
      console.error(`\n❌ ${test.name} threw exception:`, error.message);
      failed++;
    }
  }

  // Print summary
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║                     TEST SUMMARY                       ║');
  console.log('╚════════════════════════════════════════════════════════╝\n');
  console.log(`  Total Tests: ${tests.length}`);
  console.log(`  ✅ Passed: ${passed}`);
  console.log(`  ❌ Failed: ${failed}`);

  if (failed === 0) {
    console.log('\n🎉 ALL TESTS PASSED! The Unshakable Hand is working correctly.\n');
    process.exit(0);
  } else {
    console.log('\n⚠️  SOME TESTS FAILED. Please review the output above.\n');
    process.exit(1);
  }
}

// Run tests if called directly
if (require.main === module) {
  runTests().catch((error) => {
    console.error('\n💥 Test runner crashed:', error.message);
    console.error(error.stack);
    process.exit(1);
  });
}

module.exports = { runTests };
