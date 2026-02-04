const { ethers } = require("ethers");
require("dotenv").config({ path: require("path").resolve(__dirname, "../.env") });

// Configuration
const PRIVATE_KEY = process.env.IAPP_WALLET_PRIVATE_KEY;
const L1_RPC = "https://ethereum-sepolia-rpc.publicnode.com";
const INBOX_ADDRESS = "0xaAe29B0366299461418F5324a79Afc425BE5ae21"; // Arbitrum Sepolia Inbox

async function bridge() {
    if (!PRIVATE_KEY) {
        console.error("❌ Error: IAPP_WALLET_PRIVATE_KEY not found in .env");
        process.exit(1);
    }
    
    const provider = new ethers.providers.JsonRpcProvider(L1_RPC);
    const wallet = new ethers.Wallet(PRIVATE_KEY, provider);

    const balance = await wallet.getBalance();
    console.log(`L1 Balance: ${ethers.utils.formatEther(balance)} ETH`);

    if (balance.lt(ethers.utils.parseEther("0.01"))) {
        console.error("Insufficient L1 balance to bridge safely.");
        process.exit(1);
    }

    // Amount to bridge: Balance - 0.005 ETH (gas buffer)
    const amountToBridge = balance.sub(ethers.utils.parseEther("0.005"));
    console.log(`Bridging ${ethers.utils.formatEther(amountToBridge)} ETH to Arbitrum Sepolia...`);

    // The method to deposit ETH via the Inbox is 'depositEth()'
    // It's a payable function.
    const abi = ["function depositEth() public payable"];
    const inboxContract = new ethers.Contract(INBOX_ADDRESS, abi, wallet);

    try {
        const tx = await inboxContract.depositEth({
            value: amountToBridge
        });
        console.log(`Transaction Sent: ${tx.hash}`);
        console.log("Waiting for confirmation...");
        
        await tx.wait();
        console.log("✅ Bridge Transaction Confirmed on L1.");
        console.log("Funds should arrive on L2 (Arbitrum Sepolia) in ~10-15 minutes.");
    } catch (error) {
        console.error("Bridging Failed:", error);
    }
}

bridge();
