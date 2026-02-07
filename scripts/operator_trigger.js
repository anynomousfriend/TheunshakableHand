const { ethers } = require("ethers");

async function generateTrigger(privateKey, operatorAddress, protectedDataAddress, nonce) {
    const wallet = new ethers.Wallet(privateKey);
    
    const domain = {
        name: "TheUnshakableHand",
        version: "1",
        chainId: 421614,
        verifyingContract: "0x0000000000000000000000000000000000000000"
    };

    const types = {
        OperatorTrigger: [
            { name: "operator", type: "address" },
            { name: "protectedData", type: "address" },
            { name: "nonce", type: "bytes32" }
        ]
    };

    const value = {
        operator: operatorAddress,
        protectedData: protectedDataAddress,
        nonce: nonce
    };

    const signature = await wallet._signTypedData(domain, types, value);
    
    console.log(JSON.stringify({
        operator: operatorAddress,
        protectedData: protectedDataAddress,
        nonce: nonce,
        signature: signature
    }, null, 2));
}

// Correcting:
const pk_arg = process.argv[2];
const op_arg = process.argv[3];
const data_arg = process.argv[4];
const nonce_arg = process.argv[5];

if (!pk_arg || !op_arg || !data_arg || !nonce_arg) {
    console.log("Usage: node operator_trigger.js <private_key> <operator_address> <protected_data_address> <nonce>");
    process.exit(1);
}

generateTrigger(pk_arg, op_arg, data_arg, nonce_arg);
