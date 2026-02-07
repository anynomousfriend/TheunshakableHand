#!/usr/bin/env node
/**
 * CLI Client Tool: Trigger iExec TEE Agent
 * 
 * This tool allows you to trigger the Unshakable Hand agent with real data.
 * It handles:
 * 1. Operator signature generation (EIP-712)
 * 2. Protected data access granting
 * 3. iExec order matching and task execution
 * 4. Task monitoring and result retrieval
 */

require('dotenv').config();
const { IExec } = require('iexec');
const { IExecDataProtector } = require('@iexec/dataprotector');
const { ethers } = require('ethers');

// Configuration
const ARBITRUM_SEPOLIA_CHAIN_ID = 421614;
const APP_ADDRESS = process.env.IEXEC_APP_ADDRESS || '0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df';

// EIP-712 Domain for Operator Signature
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

/**
 * Generate EIP-712 Operator Signature
 */
async function generateOperatorSignature(wallet, operatorAddress, protectedDataAddress, nonce) {
  const value = {
    operator: operatorAddress,
    protectedData: protectedDataAddress,
    nonce: nonce,
  };

  const signature = await wallet._signTypedData(DOMAIN, TYPES, value);
  return signature;
}

/**
 * Grant access to protected data for the app
 */
async function grantProtectedDataAccess(dataProtector, protectedDataAddress, appAddress) {
  console.log('\n🔐 Granting app access to protected data...');
  
  try {
    const grantResult = await dataProtector.core.grantAccess({
      protectedData: protectedDataAddress,
      authorizedApp: appAddress,
      authorizedUser: appAddress, // TEE app is the user
    });
    
    console.log('✅ Access granted:', grantResult.txHash);
    return grantResult;
  } catch (error) {
    if (error.message.includes('already granted')) {
      console.log('ℹ️  Access already granted');
      return { alreadyGranted: true };
    }
    throw error;
  }
}

/**
 * Fetch best matching orders from the marketplace
 */
async function fetchMarketplaceOrders(iexec, appAddress, protectedDataAddress) {
  console.log('\n📊 Fetching marketplace orders...');
  
  const [appOrderbook, datasetOrderbook, workerpoolOrderbook] = await Promise.all([
    iexec.orderbook.fetchAppOrderbook(appAddress),
    iexec.orderbook.fetchDatasetOrderbook(protectedDataAddress),
    iexec.orderbook.fetchWorkerpoolOrderbook({ category: 0 }),
  ]);

  const appOrder = appOrderbook?.orders?.[0]?.order;
  const datasetOrder = datasetOrderbook?.orders?.[0]?.order;
  const workerpoolOrder = workerpoolOrderbook?.orders?.[0]?.order;

  if (!appOrder || !datasetOrder || !workerpoolOrder) {
    throw new Error('Missing required orders in marketplace');
  }

  console.log('✅ App order:', appOrder.app);
  console.log('✅ Dataset order:', datasetOrder.dataset);
  console.log('✅ Workerpool order:', workerpoolOrder.workerpool);

  return { appOrder, datasetOrder, workerpoolOrder };
}

/**
 * Create and sign a request order
 */
async function createRequestOrder(iexec, operatorAddress, protectedDataAddress, signature, nonce, orders) {
  console.log('\n📝 Creating request order...');
  
  const requestOrderToSign = await iexec.order.createRequestorder({
    app: APP_ADDRESS,
    appmaxprice: orders.appOrder.appprice,
    dataset: protectedDataAddress,
    datasetmaxprice: orders.datasetOrder.datasetprice,
    workerpool: orders.workerpoolOrder.workerpool,
    workerpoolmaxprice: orders.workerpoolOrder.workerpoolprice,
    category: 0,
    volume: 1,
    tag: ['tee'],
    params: {
      iexec_args: `${operatorAddress} ${signature} ${protectedDataAddress} ${nonce}`,
    },
  });

  const signedRequestOrder = await iexec.order.signRequestorder(requestOrderToSign);
  console.log('✅ Request order signed');
  
  return signedRequestOrder;
}

/**
 * Match orders and create a deal
 */
async function matchOrders(iexec, orders, requestOrder) {
  console.log('\n🤝 Matching orders...');
  
  const { dealid, txHash } = await iexec.order.matchOrders({
    apporder: orders.appOrder,
    datasetorder: orders.datasetOrder,
    workerpoolorder: orders.workerpoolOrder,
    requestorder: requestOrder,
  });

  console.log('✅ Deal created:', dealid);
  console.log('✅ Transaction hash:', txHash);
  
  return dealid;
}

/**
 * Compute task ID from deal ID
 */
function computeTaskId(dealid, taskIndex = 0) {
  return ethers.utils.solidityKeccak256(
    ['bytes32', 'uint256'],
    [dealid, taskIndex]
  );
}

/**
 * Monitor task execution
 */
async function monitorTask(iexec, taskId) {
  console.log('\n👀 Monitoring task execution...');
  console.log('Task ID:', taskId);
  
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Task monitoring timeout (10 minutes)'));
    }, 600000); // 10 minutes

    iexec.task.obsTask(taskId).subscribe({
      next: (taskUpdate) => {
        console.log(`Status: ${taskUpdate.statusName}`);
        
        if (taskUpdate.statusName === 'COMPLETED') {
          clearTimeout(timeout);
          resolve(taskUpdate);
        } else if (taskUpdate.statusName === 'FAILED' || taskUpdate.statusName === 'TIMEOUT') {
          clearTimeout(timeout);
          reject(new Error(`Task ${taskUpdate.statusName}`));
        }
      },
      error: (error) => {
        clearTimeout(timeout);
        reject(error);
      },
    });
  });
}

/**
 * Fetch task results
 */
async function fetchTaskResults(iexec, taskId) {
  console.log('\n📥 Fetching task results...');
  
  const result = await iexec.task.fetchResults(taskId);
  console.log('✅ Results fetched');
  
  return result;
}

/**
 * Main execution flow
 */
async function main() {
  const args = process.argv.slice(2);
  
  if (args.length < 2) {
    console.log(`
Usage: node trigger-agent.js <operator_private_key> <protected_data_address> [user_op_base64]

Arguments:
  operator_private_key    - Private key of the operator (0x...)
  protected_data_address  - Address of the protected data containing the private key
  user_op_base64          - (Optional) Base64 encoded UserOperation JSON

Example:
  node trigger-agent.js 0xabcd... 0x1234... eyJzZW5kZXIiOiI...
    `);
    process.exit(1);
  }

  const [operatorPrivateKey, protectedDataAddress, userOpBase64] = args;

  try {
    // Initialize wallet
    const wallet = new ethers.Wallet(operatorPrivateKey);
    const operatorAddress = wallet.address;
    console.log('🔑 Operator Address:', operatorAddress);

    // Generate nonce
    const nonce = ethers.utils.hexlify(ethers.utils.randomBytes(32));
    console.log('🎲 Nonce:', nonce);

    // Generate operator signature
    console.log('\n✍️  Generating operator signature...');
    const signature = await generateOperatorSignature(
      wallet,
      operatorAddress,
      protectedDataAddress,
      nonce
    );
    console.log('✅ Signature:', signature);

    // Initialize iExec
    const iexec = new IExec({
      ethProvider: wallet,
    }, {
      hubAddress: 'bellecour',
      isNative: false,
      useGas: true,
    });

    // Initialize DataProtector
    const dataProtector = new IExecDataProtector(wallet, {
      dataProtectorSubgraph: 'bellecour',
      allowExperimentalNetworks: true,
    });

    // Grant access to protected data
    await grantProtectedDataAccess(dataProtector, protectedDataAddress, APP_ADDRESS);

    // Fetch marketplace orders
    const orders = await fetchMarketplaceOrders(iexec, APP_ADDRESS, protectedDataAddress);

    // Create and sign request order
    const requestOrder = await createRequestOrder(
      iexec,
      operatorAddress,
      protectedDataAddress,
      signature,
      nonce,
      orders,
      userOpBase64
    );

    // Match orders and create deal
    const dealid = await matchOrders(iexec, orders, requestOrder);

    // Compute task ID
    const taskId = computeTaskId(dealid, 0);

    // Monitor task execution
    const taskResult = await monitorTask(iexec, taskId);

    // Fetch results
    const results = await fetchTaskResults(iexec, taskId);

    console.log('\n🎉 SUCCESS! Task completed.');
    console.log('\n📋 Task Summary:');
    console.log('  Deal ID:', dealid);
    console.log('  Task ID:', taskId);
    console.log('  Status:', taskResult.statusName);
    console.log('  Results:', JSON.stringify(results, null, 2));

  } catch (error) {
    console.error('\n❌ Error:', error.message);
    if (error.stack) {
      console.error('\nStack trace:', error.stack);
    }
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  main();
}

module.exports = {
  generateOperatorSignature,
  grantProtectedDataAccess,
  fetchMarketplaceOrders,
  createRequestOrder,
  matchOrders,
  computeTaskId,
  monitorTask,
  fetchTaskResults,
};
