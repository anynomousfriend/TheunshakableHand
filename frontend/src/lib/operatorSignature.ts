"use client";

import { ethers } from "ethers";
import { ARBITRUM_SEPOLIA_CHAIN_ID } from "./iexec";

const DOMAIN = {
  name: "TheUnshakableHand",
  version: "1",
  chainId: ARBITRUM_SEPOLIA_CHAIN_ID,
  verifyingContract: "0x0000000000000000000000000000000000000000",
} as const;

const TYPES = {
  OperatorTrigger: [
    { name: "operator", type: "address" },
    { name: "protectedData", type: "address" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;

export async function signOperatorTrigger(args: {
  signer: ethers.Signer;
  operatorAddress: string;
  protectedData: string;
  nonce: string; // bytes32 hex
}) {
  const value = {
    operator: args.operatorAddress,
    protectedData: args.protectedData,
    nonce: args.nonce,
  };

  // ethers v5 signer supports _signTypedData
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sig = await (args.signer as any)._signTypedData(DOMAIN, TYPES, value);
  return sig as string;
}

export function generateNonceBytes32(): string {
  return ethers.utils.hexlify(ethers.utils.randomBytes(32));
}
