#!/usr/bin/env node

/**
 * upload-secret.js
 * 
 * Securely protect a user's private key using iExec DataProtector SDK.
 * The protected data is uploaded to iExec SMS (Secret Management Service)
 * and can only be accessed by authorized TEE applications.
 * 
 * Usage:
 *   node scripts/upload-secret.js <private_key>
 *   node scripts/upload-secret.js (reads from USER_PRIVATE_KEY env var)
 */

import { IExecDataProtector } from '@iexec/dataprotector';
import dotenv from 'dotenv';
import { Wallet, JsonRpcProvider } from '../node_modules/iexec/node_modules/ethers/lib.esm/index.js';
// Mock ethers object for compatibility with existing code
const ethers = { Wallet, JsonRpcProvider };

dotenv.config();

// Configuration
const ARBITRUM_SEPOLIA_CHAIN_ID = 421614;
const DEPLOYED_APP_ADDRESS = '0x504cCeEBA6D536E4cde4c117aC3b6CF9bB5cc5Df';
const PROTECTED_DATA_NAME = 'VaultKey_Agent_v1';

// ANSI color codes for terminal output
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
  cyan: '\x1b[36m',
};

function log(message, color = colors.reset) {
  console.log(`${color}${message}${colors.reset}`);
}

function logSection(title) {
  console.log('\n' + '='.repeat(60));
  log(`  ${title}`, colors.bright + colors.cyan);
  console.log('='.repeat(60));
}

function logSuccess(message) {
  log(`✓ ${message}`, colors.green);
}

function logError(message) {
  log(`✗ ${message}`, colors.red);
}

function logWarning(message) {
  log(`⚠ ${message}`, colors.yellow);
}

function logInfo(message) {
  log(`ℹ ${message}`, colors.blue);
}

/**
 * Validate Ethereum private key format
 */
function validatePrivateKey(key) {
  if (!key) {
    return { valid: false, error: 'Private key is empty or undefined' };
  }

  // Remove 0x prefix if present
  const cleanKey = key.startsWith('0x') ? key.slice(2) : key;

  // Check if it's a valid hex string of correct length (64 chars = 32 bytes)
  if (!/^[0-9a-fA-F]{64}$/.test(cleanKey)) {
    return { 
      valid: false, 
      error: 'Private key must be a 64-character hexadecimal string (32 bytes)' 
    };
  }

  try {
    // Verify it creates a valid wallet
    new ethers.Wallet('0x' + cleanKey);
    return { valid: true, key: '0x' + cleanKey };
  } catch (error) {
    return { 
      valid: false, 
      error: `Invalid private key: ${error.message}` 
    };
  }
}

/**
 * Get the private key to protect from CLI args or environment
 */
function getPrivateKeyToProtect() {
  // Priority 1: Command-line argument
  const cliArg = process.argv[2];
  if (cliArg) {
    logInfo('Using private key from command-line argument');
    return cliArg;
  }

  // Priority 2: TARGET_PRIVATE_KEY environment variable (the key to protect)
  if (process.env.TARGET_PRIVATE_KEY) {
    logInfo('Using private key from TARGET_PRIVATE_KEY environment variable');
    return process.env.TARGET_PRIVATE_KEY;
  }

  return null;
}

/**
 * Get the wallet owner's private key (who will own the protected data)
 */
function getOwnerPrivateKey() {
  if (!process.env.USER_PRIVATE_KEY) {
    throw new Error(
      'USER_PRIVATE_KEY not found in environment. This is the wallet that will own the protected data.'
    );
  }
  return process.env.USER_PRIVATE_KEY;
}

/**
 * Main execution function
 */
async function main() {
  try {
    logSection('THE UNSHAKABLE HAND - Secret Upload Tool');
    
    // Step 1: Get and validate the private key to protect
    logInfo('Step 1: Retrieving private key to protect...');
    const targetPrivateKey = getPrivateKeyToProtect();
    
    if (!targetPrivateKey) {
      logError('No private key provided!');
      console.log('\nUsage:');
      console.log('  1. Command-line: node scripts/upload-secret.js <private_key>');
      console.log('  2. Environment:  Set TARGET_PRIVATE_KEY in .env file\n');
      process.exit(1);
    }

    const validation = validatePrivateKey(targetPrivateKey);
    if (!validation.valid) {
      logError(validation.error);
      process.exit(1);
    }
    logSuccess('Private key validated');

    // Step 2: Initialize owner wallet
    logInfo('\nStep 2: Initializing owner wallet...');
    const ownerPrivateKey = getOwnerPrivateKey();
    const provider = new ethers.JsonRpcProvider('https://sepolia-rollup.arbitrum.io/rpc');
    const ownerWallet = new ethers.Wallet(ownerPrivateKey, provider);
    logSuccess(`Owner address: ${ownerWallet.address}`);

    // Step 3: Initialize DataProtector SDK
    logInfo('\nStep 3: Initializing iExec DataProtector SDK...');
    const dataProtector = new IExecDataProtector(ownerWallet, {
      iexecOptions: {
        smsURL: 'https://sms.scone-prod.v8-bellecour.iex.ec',
      },
      // Enable Arbitrum Sepolia support
      allowExperimentalNetworks: true,
    });
    logSuccess('DataProtector initialized with experimental networks enabled');
    logInfo(`Target network: Arbitrum Sepolia (Chain ID: ${ARBITRUM_SEPOLIA_CHAIN_ID})`);

    // Step 4: Protect the private key
    logInfo('\nStep 4: Protecting private key data...');
    logWarning('This operation will upload encrypted data to iExec SMS...');
    
    const protectedData = await dataProtector.protectData({
      data: {
        private_key: validation.key,
      },
      name: PROTECTED_DATA_NAME,
    });

    logSuccess('Private key protected successfully!');
    console.log('\n' + '-'.repeat(60));
    log(`Protected Data Address: ${colors.bright}${protectedData.address}${colors.reset}`, colors.green);
    console.log('-'.repeat(60));

    // Step 5: Grant access to the deployed TEE app
    logInfo('\nStep 5: Granting access to TEE application...');
    logInfo(`App address: ${DEPLOYED_APP_ADDRESS}`);

    try {
      const grantResult = await dataProtector.grantAccess({
        protectedData: protectedData.address,
        authorizedApp: DEPLOYED_APP_ADDRESS,
        authorizedUser: ownerWallet.address,
      });

      logSuccess('Access granted successfully!');
      logInfo(`Transaction hash: ${grantResult.txHash}`);
    } catch (grantError) {
      logWarning('Failed to grant access automatically');
      logError(grantError.message);
      console.log('\nYou can grant access manually later using:');
      console.log(`  dataProtector.core.grantAccess({`);
      console.log(`    protectedData: "${protectedData.address}",`);
      console.log(`    authorizedApp: "${DEPLOYED_APP_ADDRESS}",`);
      console.log(`    authorizedUser: "${ownerWallet.address}"`);
      console.log(`  })`);
    }

    // Step 6: Summary
    logSection('Summary');
    console.log(`${colors.bright}Protected Data Details:${colors.reset}`);
    console.log(`  Name:              ${PROTECTED_DATA_NAME}`);
    console.log(`  Address:           ${colors.green}${protectedData.address}${colors.reset}`);
    console.log(`  Owner:             ${ownerWallet.address}`);
    console.log(`  Network:           Arbitrum Sepolia (${ARBITRUM_SEPOLIA_CHAIN_ID})`);
    console.log(`  Authorized App:    ${DEPLOYED_APP_ADDRESS}`);
    console.log(`  Schema:            { private_key: "string" }`);
    
    console.log(`\n${colors.bright}Next Steps:${colors.reset}`);
    console.log(`  1. Save the Protected Data Address: ${colors.cyan}${protectedData.address}${colors.reset}`);
    console.log(`  2. Use this address when triggering your TEE agent`);
    console.log(`  3. The agent will securely access the private key inside the enclave\n`);

    logSuccess('Upload complete! Your private key is now secured by iExec SMS.');

  } catch (error) {
    logError('\nFatal error occurred:');
    console.error(error);
    
    if (error.message?.includes('insufficient funds')) {
      logWarning('\nInsufficient RLC balance. Get testnet RLC from:');
      console.log('  https://faucet.iex.ec/');
    }
    
    process.exit(1);
  }
}

// Execute
main();
