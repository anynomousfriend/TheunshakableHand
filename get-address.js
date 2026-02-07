#!/usr/bin/env node
/**
 * Derive Wallet Address from Private Key
 * 
 * Usage: node get-address.js <private_key>
 */

import { ethers } from 'ethers';

function getAddress(privateKey) {
  try {
    // Remove 0x if present, then add it back
    const cleanKey = privateKey.startsWith('0x') ? privateKey : '0x' + privateKey;
    
    // Create wallet from private key
    const wallet = new ethers.Wallet(cleanKey);
    
    console.log('\n✅ Wallet Information:\n');
    console.log('─────────────────────────────────────────────────────────');
    console.log('Address:', wallet.address);
    console.log('─────────────────────────────────────────────────────────\n');
    console.log('💡 This is your PUBLIC address - safe to share!\n');
    
    return wallet.address;
  } catch (error) {
    console.error('\n❌ Error:', error.message);
    console.log('\nMake sure you provided a valid private key.\n');
    return null;
  }
}

// Main
const privateKey = process.argv[2];

if (!privateKey) {
  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('  Get Wallet Address from Private Key');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log('Usage:');
  console.log('  node get-address.js <your_private_key>\n');
  console.log('Example:');
  console.log('  node get-address.js 0xabcd1234...\n');
  console.log('⚠️  SECURITY: This only derives the address.');
  console.log('   Your private key is NOT stored or sent anywhere.\n');
  process.exit(1);
}

const address = getAddress(privateKey);

if (address) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🔍 Now check your RLC balance:');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  console.log(`  node check-balance.js ${address}\n`);
  process.exit(0);
} else {
  process.exit(1);
}

export { getAddress };
