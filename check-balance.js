#!/usr/bin/env node
/**
 * Check RLC Balance on Arbitrum Sepolia
 * 
 * Usage: node check-balance.js <your_wallet_address>
 */

import { IExec } from 'iexec';
import { JsonRpcProvider, Contract, formatEther } from './node_modules/iexec/node_modules/ethers/lib.esm/index.js';
// Mock ethers object for compatibility
const ethers = { 
  providers: { JsonRpcProvider }, 
  Contract, 
  utils: { formatEther } 
};

async function checkBalance(address) {
  try {
    console.log('\n🔍 Checking RLC balance on Arbitrum Sepolia...\n');
    console.log('Address:', address);
    
    // Connect to Arbitrum Sepolia RPC
    const provider = new ethers.providers.JsonRpcProvider(
      'https://sepolia-rollup.arbitrum.io/rpc'
    );
    const network = await provider.getNetwork();
    console.log(`🌐 Connected to network: ${network.name} (Chain ID: ${network.chainId})`);
    
    // Initialize iExec (just for utils, we'll use provider directly)
    const iexec = new IExec(
      { ethProvider: provider },
      { hubAddress: 'bellecour' }
    );
    
    // Get ETH balance
    const ethBalance = await provider.getBalance(address);
    const ethBalanceFormatted = ethers.utils.formatEther(ethBalance);
    console.log('💰 ETH Balance:', ethBalanceFormatted, 'ETH');

    // RLC Token contract on Arbitrum Sepolia
    const RLC_ADDRESS = '0x8aacd193ec8b5a504187b6cd3ee1b79ee19a2cca'; // Arbitrum Sepolia RLC
    
    // ERC20 ABI (balanceOf only)
    const abi = ['function balanceOf(address) view returns (uint256)'];
    const rlcContract = new ethers.Contract(RLC_ADDRESS, abi, provider);
    
    // Get balance
    const balance = await rlcContract.balanceOf(address);
    const balanceInRLC = ethers.utils.formatEther(balance);
    
    console.log('─────────────────────────────────────────');
    console.log('💰 RLC Balance:', balanceInRLC, 'RLC');
    console.log('─────────────────────────────────────────\n');
    
    if (parseFloat(balanceInRLC) > 0) {
      console.log('✅ You have RLC tokens! Ready to run tasks.\n');
      
      if (parseFloat(balanceInRLC) >= 5) {
        console.log('🎉 Great! You have enough for multiple tests.\n');
      } else if (parseFloat(balanceInRLC) >= 1) {
        console.log('👍 Good! You have enough for at least one test.\n');
      } else {
        console.log('⚠️  Low balance. Consider getting more from https://faucet.iex.ec/\n');
      }
      
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('🚀 READY TO RUN THE AGENT!');
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
      console.log('Next steps:');
      console.log('1. node scripts/upload-secret.js 0xYOUR_TEST_KEY');
      console.log('2. cd client-tools');
      console.log('3. node trigger-agent.js 0xYOUR_KEY 0xPROTECTED_DATA\n');
      
      return true;
    } else {
      console.log('❌ No RLC tokens found.\n');
      console.log('Get RLC tokens from: https://faucet.iex.ec/\n');
      return false;
    }
    
  } catch (error) {
    console.error('❌ Error checking balance:', error.message);
    console.log('\nMake sure you provided a valid Ethereum address.\n');
    return false;
  }
}

// Main
const address = process.argv[2];

if (!address) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  RLC Balance Checker');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('Usage:');
  console.log('  node check-balance.js <your_wallet_address>\n');
  console.log('Example:');
  console.log('  node check-balance.js 0x1234567890123456789012345678901234567890\n');
  process.exit(1);
}

if (!address.startsWith('0x') || address.length !== 42) {
  console.error('\n❌ Invalid Ethereum address format.\n');
  console.log('Address must start with 0x and be 42 characters long.\n');
  process.exit(1);
}

checkBalance(address).then(hasBalance => {
  process.exit(hasBalance ? 0 : 1);
});

export { checkBalance };
