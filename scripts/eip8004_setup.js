const ethers = require('ethers');
const fs = require('fs');
const solc = require('solc');
const path = require('path');
require('dotenv').config();

// Configuration
const RPC_URL = "https://sepolia-rollup.arbitrum.io/rpc";
const PRIVATE_KEY = process.env.IAPP_WALLET_PRIVATE_KEY;

if (!PRIVATE_KEY) {
    console.error("❌ Error: IAPP_WALLET_PRIVATE_KEY not found in .env");
    process.exit(1);
}

const CONTRACT_PATH = path.join(__dirname, '../contracts/EIP8004Registries.sol');

async function main() {
    console.log("🔒 TEE-Agent: Initializing EIP-8004 Registration Sequence...");

    // 1. Compile Contracts
    console.log("🛠️  Compiling Registry Contracts...");
    const source = fs.readFileSync(CONTRACT_PATH, 'utf8');
    const input = {
        language: 'Solidity',
        sources: {
            'EIP8004Registries.sol': {
                content: source,
            },
        },
        settings: {
            outputSelection: {
                '*': {
                    '*': ['*'],
                },
            },
        },
    };

    const output = JSON.parse(solc.compile(JSON.stringify(input)));

    if (output.errors) {
        output.errors.forEach((err) => {
            console.error(err.formattedMessage);
        });
        if (output.errors.some(e => e.severity === 'error')) process.exit(1);
    }

    const identityContractData = output.contracts['EIP8004Registries.sol']['AgentIdentityRegistry'];
    const validatorContractData = output.contracts['EIP8004Registries.sol']['AgentValidatorRegistry'];

    // 2. Connect to Network
    const provider = new ethers.providers.JsonRpcProvider(RPC_URL);
    const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
    console.log(`🔌 Connected to Arbitrum Sepolia as: ${wallet.address}`);

    // 3. Deploy Identity Registry
    console.log("🚀 Deploying Identity Registry...");
    const IdentityFactory = new ethers.ContractFactory(
        identityContractData.abi,
        identityContractData.evm.bytecode.object,
        wallet
    );
    const identityRegistry = await IdentityFactory.deploy();
    await identityRegistry.deployed();
    console.log(`✅ Identity Registry Deployed: ${identityRegistry.address}`);

    // 4. Deploy Validator Registry
    console.log("🚀 Deploying Validator Registry...");
    const ValidatorFactory = new ethers.ContractFactory(
        validatorContractData.abi,
        validatorContractData.evm.bytecode.object,
        wallet
    );
    const validatorRegistry = await ValidatorFactory.deploy();
    await validatorRegistry.deployed();
    console.log(`✅ Validator Registry Deployed: ${validatorRegistry.address}`);

    // 5. Register Agent (Self)
    console.log("📝 Registering Agent Identity...");
    // Metadata could be IPFS hash, we use a placeholder string
    const tx1 = await identityRegistry.registerAgent("did:iexec:tee-agent-v1");
    console.log(`   Tx Hash: ${tx1.hash}`);
    await tx1.wait();
    console.log("✅ Agent Registered.");

    // 6. Assign Validator (The TEE Enclave)
    // In a real scenario, this comes from the SCONE attestation.
    // For this demo, we verify the 'Lead-Lined' status by assigning a dedicated validator address.
    const TEE_ENCLAVE_VALIDATOR = "0x0000000000000000000000000000000000000001"; // Valid 20-byte address
    console.log("🛡️  Assigning TEE Validator Proof...");
    const tx2 = await validatorRegistry.assignValidator(wallet.address, TEE_ENCLAVE_VALIDATOR);
    console.log(`   Tx Hash: ${tx2.hash}`);
    await tx2.wait();
    console.log(`✅ Validator Assigned: ${TEE_ENCLAVE_VALIDATOR}`);

    // Output for Frontend
    const config = {
        network: "arbitrum-sepolia",
        identityRegistry: identityRegistry.address,
        validatorRegistry: validatorRegistry.address,
        agentAddress: wallet.address,
        validatorAddress: TEE_ENCLAVE_VALIDATOR
    };

    fs.writeFileSync(
        path.join(__dirname, '../frontend/src/lib/eip8004_config.json'),
        JSON.stringify(config, null, 2)
    );
    console.log("\n📄 Config written to frontend/src/lib/eip8004_config.json");
    console.log("🎉 EIP-8004 Setup Complete. The Trust Handshake is ready.");
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
