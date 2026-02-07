"use client";

import { IExec } from "iexec";

export const ARBITRUM_SEPOLIA_CHAIN_ID = 421614;

type Eip1193RequestArgs = { method: string; params?: unknown[] | Record<string, unknown> };

type Eip1193Provider = {
  // Minimal EIP-1193 surface we use in this app.
  request: (args: Eip1193RequestArgs) => Promise<unknown>;
};

let cachedProvider: any = null;

function getRawBrowserEthProvider(): Eip1193Provider {
  if (typeof window === "undefined") {
    throw new Error("WINDOW_UNDEFINED");
  }
  
  if (cachedProvider) return cachedProvider;

  // Direct access to window.ethereum
  let eth = (window as any).ethereum;
  
  if (!eth) {
    throw new Error("METAMASK_NOT_FOUND");
  }

  // Handle multiple providers
  if (eth.providers?.length) {
    console.log("Multiple providers detected, selecting MetaMask...");
    eth = eth.providers.find((p: any) => p.isMetaMask) || eth.providers[0];
  }

  console.log("Provider detected:", {
    isMetaMask: !!eth.isMetaMask,
    isStatus: !!eth.isStatus,
    isCoinbase: !!eth.isCoinbaseWallet
  });

  cachedProvider = eth;
  return cachedProvider;
}

export function getBrowserEthProvider(): Eip1193Provider {
  const raw = getRawBrowserEthProvider();
  
  // Wrap the provider to handle Arbitrum Sepolia gas price spikes
  return {
    request: async (args: Eip1193RequestArgs) => {
      // Only intercept transaction sending
      if (args.method === "eth_sendTransaction") {
        const params = args.params as any[];
        if (params && params[0]) {
          try {
            // Get fresh fee data from the network
            const block: any = await raw.request({ method: "eth_getBlockByNumber", params: ["latest", false] });
            const baseFee = BigInt(block.baseFeePerGas || "0x0");
            
            // Set maxFeePerGas = (2 * baseFee) + priorityFee
            // This is a safe buffer for Arbitrum Sepolia
            const priorityFee = BigInt(100000000); // 0.1 gwei
            const maxFee = (baseFee * BigInt(2)) + priorityFee;
            
            params[0].maxFeePerGas = "0x" + maxFee.toString(16);
            params[0].maxPriorityFeePerGas = "0x" + priorityFee.toString(16);
            
            console.log("Applying Arbitrum Gas Buffer:", {
              baseFee: baseFee.toString(),
              maxFee: maxFee.toString()
            });
          } catch (e) {
            console.warn("Gas buffer injection failed, proceeding with wallet defaults", e);
          }
        }
      }
      return raw.request(args);
    }
  };
}

export async function connectWallet(): Promise<string> {
  console.log("Requesting account connection...");
  const eth = getRawBrowserEthProvider();
  try {
    const accounts = await eth.request({ method: "eth_requestAccounts" }) as string[];
    if (!accounts || accounts.length === 0) {
      throw new Error("NO_ACCOUNTS_RETURNED");
    }
    console.log("Connected account:", accounts[0]);
    return accounts[0];
  } catch (e: any) {
    console.error("Connection request failed:", e);
    if (e.code === 4001 || e.message?.includes("rejected")) {
      throw new Error("USER_REJECTED");
    }
    throw e;
  }
}

export async function getConnectedAccount(): Promise<string | null> {
  try {
    if (typeof window === "undefined" || !(window as any).ethereum) return null;
    const eth = getRawBrowserEthProvider();
    const accounts = await eth.request({ method: "eth_accounts" }) as string[];
    return accounts && accounts.length > 0 ? accounts[0] : null;
  } catch (e) {
    console.warn("Silent account check failed:", e);
    return null;
  }
}

export async function ensureChain(chainId: number) {
  const eth = getBrowserEthProvider();

  const getChainId = async () => {
    const hex = String(await eth.request({ method: "eth_chainId" }));
    return Number.parseInt(hex, 16);
  };

  const currentChainId = await getChainId();
  if (currentChainId === chainId) return;

  console.log(`Switching chain from ${currentChainId} to ${chainId}...`);

  try {
    await eth.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: `0x${chainId.toString(16)}` }],
    });

    // Poll for update (up to 2 seconds)
    for (let i = 0; i < 20; i++) {
      const updatedId = await getChainId();
      if (updatedId === chainId) {
        console.log("Chain switch verified.");
        return;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
  } catch (e: unknown) {
    // Error code 4902 means the chain has not been added to the wallet.
    const err = e as { code?: unknown } | null;
    if (err?.code === 4902) {
      console.log("Chain not found, attempting to add Arbitrum Sepolia...");
      try {
        await eth.request({
          method: "wallet_addEthereumChain",
          params: [
            {
              chainId: `0x${chainId.toString(16)}`,
              chainName: "Arbitrum Sepolia",
              nativeCurrency: {
                name: "Ethereum",
                symbol: "ETH",
                decimals: 18,
              },
              rpcUrls: ["https://sepolia-rollup.arbitrum.io/rpc"],
              blockExplorerUrls: ["https://sepolia.arbiscan.io"],
            },
          ],
        });
        // Try switching again after adding
        return ensureChain(chainId);
      } catch (addError) {
        console.error("Failed to add chain", addError);
        throw addError;
      }
    }
    console.error("Chain switch failed detailed:", e);
    throw e;
  }
}

export function getIExec() {
  const ethProvider = getBrowserEthProvider();
  return new IExec({ ethProvider });
}
