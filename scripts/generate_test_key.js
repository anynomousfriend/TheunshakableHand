const ethers = require('ethers');
const wallet = ethers.Wallet.createRandom();

console.log("\n🔑  TEST IDENTITY GENERATED");
console.log("---------------------------------------------------");
console.log("Use this PRIVATE KEY to deposit into the Vault:");
console.log(`\x1b[33m${wallet.privateKey}\x1b[0m`);
console.log("---------------------------------------------------");
console.log("This key corresponds to the Smart Account Owner:");
console.log(`Address: ${wallet.address}`);
console.log("---------------------------------------------------\n");
