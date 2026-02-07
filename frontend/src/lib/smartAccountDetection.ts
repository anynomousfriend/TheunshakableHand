"use client";

import { ethers } from "ethers";

/**
 * Smart Account Detection & Nonce Fetching
 * 
 * This module provides utilities to:
 * 1. Detect if an EOA has a deployed smart account (Safe, Biconomy, SimpleAccount)
 * 2. Fetch the nonce from the smart account contract
 * 
 * Supports ERC-4337 Account Abstraction on Arbitrum Sepolia.
 */

// Common ERC-4337 EntryPoint on most chains
const ENTRYPOINT_V06 = "0x5FF137D4b0FDCD49DcA30c7CF57E578a026d2789";

// Common factory addresses on Arbitrum Sepolia (add more as needed)
// These can be used in future iterations for CREATE2 address computation
// const KNOWN_FACTORIES = {
//   safe: "0xa6B71E26C5e0845f74c812102Ca7114b6a896AB2", // Safe v1.4.1
//   biconomy: "0x000000a56Aaca3e9a4C479ea6b6CD0DbcB6634F5", // Biconomy v2
//   simpleAccount: "0x9406Cc6185a346906296840746125a0E44976454", // SimpleAccountFactory
// };

/**
 * Attempts to compute the deterministic smart account address for a given EOA.
 * This uses common patterns for Safe, Biconomy, and SimpleAccount factories.
 */
export async function detectSmartAccountAddress(
  eoaAddress: string,
  provider: ethers.providers.Provider
): Promise<{ address: string; type: string } | null> {
  console.log(`[Smart Account Detection] Checking for smart account for EOA: ${eoaAddress}`);

  // Strategy 1: Check if the EOA itself is a contract (some wallets use the smart account as primary)
  const code = await provider.getCode(eoaAddress);
  if (code && code !== "0x") {
    console.log(`[Smart Account Detection] EOA is a contract, using it as smart account`);
    return { address: eoaAddress, type: "contract-wallet" };
  }

  // Strategy 2: Try common factory patterns
  // For SimpleAccountFactory: address = CREATE2(factory, salt=0, initCode)
  // For Safe: Similar CREATE2 pattern
  // For Biconomy: Uses their specific factory

  // Note: Computing CREATE2 addresses requires knowing the exact initCode,
  // which varies by factory implementation. For production, you'd either:
  // a) Query a registry contract that maps EOA -> Smart Account
  // b) Use the factory's getAddress() view function
  // c) Have the user connect with their smart account wallet directly

  // Strategy 3: Check for a registry or ask the user
  // For now, we'll return null and let the user input manually,
  // but provide a helpful detection UI

  console.log(`[Smart Account Detection] No smart account auto-detected. User may need to provide address manually.`);
  return null;
}

/**
 * Fetches the nonce from a smart account contract.
 * Uses the ERC-4337 EntryPoint's getNonce() function.
 */
export async function fetchSmartAccountNonce(
  smartAccountAddress: string,
  provider: ethers.providers.Provider,
  entryPointAddress: string = ENTRYPOINT_V06
): Promise<string> {
  console.log(`[Nonce Fetch] Fetching nonce for smart account: ${smartAccountAddress}`);

  try {
    // EntryPoint.getNonce(address sender, uint192 key) returns uint256
    const entryPoint = new ethers.Contract(
      entryPointAddress,
      [
        "function getNonce(address sender, uint192 key) external view returns (uint256 nonce)"
      ],
      provider
    );

    const nonce = await entryPoint.getNonce(smartAccountAddress, 0);
    const nonceHex = "0x" + nonce.toHexString().slice(2).padStart(2, "0");
    
    console.log(`[Nonce Fetch] Nonce retrieved: ${nonceHex} (decimal: ${nonce.toString()})`);
    return nonceHex;
  } catch (error) {
    console.error(`[Nonce Fetch] Failed to fetch nonce from EntryPoint:`, error);
    
    // Fallback: Try reading nonce directly from the smart account (some contracts have a nonce() function)
    try {
      const account = new ethers.Contract(
        smartAccountAddress,
        ["function nonce() external view returns (uint256)"],
        provider
      );
      const nonce = await account.nonce();
      const nonceHex = "0x" + nonce.toHexString().slice(2).padStart(2, "0");
      console.log(`[Nonce Fetch] Nonce retrieved from account contract: ${nonceHex}`);
      return nonceHex;
    } catch (fallbackError) {
      console.error(`[Nonce Fetch] Fallback nonce fetch also failed:`, fallbackError);
      throw new Error("Unable to fetch nonce. Ensure the smart account is deployed.");
    }
  }
}

/**
 * Validates if an address is a deployed smart account.
 */
export async function isSmartAccountDeployed(
  address: string,
  provider: ethers.providers.Provider
): Promise<boolean> {
  try {
    const code = await provider.getCode(address);
    return !!(code && code !== "0x");
  } catch (error) {
    console.error(`[Smart Account Validation] Error checking deployment:`, error);
    return false;
  }
}
