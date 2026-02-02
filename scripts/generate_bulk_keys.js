const { IExecDataProtector, getWeb3Provider } = require('@iexec/dataprotector');
const { ethers } = require('ethers');
require('dotenv').config();

// Configuration
// Use the private key from .env to sign the transactions
const PRIVATE_KEY = process.env.IAPP_WALLET_PRIVATE_KEY;
// The Agent Address to grant access to (TEE app address from deployed.json)
// This MUST be a TEE-enabled app with proper appMREnclave
const APP_ADDRESS = "0x4484084BEF34A9cA97D8d21c42970a8Cc574D2CF"; // TEE app from frontend 

const COUNT = 10; // Start with 10 for safety/speed. Increase to 50 if needed.

async function main() {
    if (!PRIVATE_KEY) {
        console.error("❌ IAPP_WALLET_PRIVATE_KEY is missing in .env");
        process.exit(1);
    }

    console.log(`🚀 Generating ${COUNT} Bulk Keys for Agent: ${APP_ADDRESS}`);

    // Initialize DataProtector with the wallet and experimental networks flag
    const web3Provider = getWeb3Provider(PRIVATE_KEY);
    const dataProtector = new IExecDataProtector(web3Provider, {
        allowExperimentalNetworks: true, // Required for Arbitrum Sepolia
    });

    for (let i = 0; i < COUNT; i++) {
        const randomWallet = ethers.Wallet.createRandom();
        console.log(`\n[${i+1}/${COUNT}] Protecting Key: ${randomWallet.address.slice(0,6)}...`);

        try {
            // 1. Protect Data
            const { address: protectedDataAddress } = await dataProtector.core.protectData({
                data: { private_key: randomWallet.privateKey },
                name: `Bulk Key #${i+1} (${new Date().toISOString()})`,
            });
            console.log(`   📦 Protected at: ${protectedDataAddress}`);

            // 2. Grant Access (simplified - match frontend pattern)
            const access = await dataProtector.core.grantAccess({
                protectedData: protectedDataAddress,
                authorizedApp: APP_ADDRESS,
                authorizedUser: "0xD42c6b567B35325eF292858a70B590450b3304D6",
                pricePerAccess: 0,
                numberOfAccess: 100, // Allow multiple uses
            });
            console.log(`   🔑 Access Granted: ${access.txHash}`);

        } catch (e) {
            console.error(`   ❌ Failed: ${e.message}`, e);
        }
    }

    console.log("\n✅ Bulk Generation Complete!");
}

main();
