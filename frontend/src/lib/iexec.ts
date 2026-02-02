"use client";

import { IExec } from "iexec";

export const ARBITRUM_SEPOLIA_CHAIN_ID = 421614;

type Eip1193RequestArgs = { method: string; params?: unknown[] | Record<string, unknown> };

type Eip1193Provider = {
  // Minimal EIP-1193 surface we use in this app.
  request: (args: Eip1193RequestArgs) => Promise<unknown>;
};

function getRawBrowserEthProvider(): Eip1193Provider {
  const eth = (globalThis as { ethereum?: unknown }).ethereum;
  if (!eth) {
    throw new Error("No injected wallet found (window.ethereum)");
  }
  return eth as unknown as Eip1193Provider;
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null;
}

function parseHexToBigInt(hex: unknown): bigint | null {
  if (typeof hex !== "string") return null;
  if (!hex.startsWith("0x")) return null;
  try {
    return BigInt(hex);
  } catch {
    return null;
  }
}

function parseDecToBigInt(dec: unknown): bigint | null {
  if (typeof dec !== "string") return null;
  // accept only unsigned decimal quantities
  if (!/^[0-9]+$/.test(dec)) return null;
  try {
    return BigInt(dec);
  } catch {
    return null;
  }
}

function toBigIntStrict(v: unknown): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number" && Number.isFinite(v) && Number.isInteger(v) && v >= 0) return BigInt(v);

  const hex = parseHexToBigInt(v);
  if (hex !== null) return hex;

  const dec = parseDecToBigInt(v);
  if (dec !== null) return dec;

  throw new Error(`Cannot convert value to bigint: ${String(v)}`);
}

function toHexQuantity(v: unknown): string {
  // EVM JSON-RPC quantity hex encoding (0x0, no leading zeros)
  const bi = toBigIntStrict(v);
  if (bi < BigInt(0)) throw new Error("Quantity must be non-negative");
  return "0x" + bi.toString(16);
}

async function getPendingBaseFeePerGas(eth: Eip1193Provider): Promise<bigint | null> {
  // Prefer pending block baseFeePerGas to avoid race conditions.
  // Some RPCs/wallets may not support "pending" reliably, so fallback to "latest".
  const tryBlock = async (tag: "pending" | "latest") => {
    const block = await eth.request({
      method: "eth_getBlockByNumber",
      params: [tag, false],
    });
    if (!isObject(block)) return null;
    return parseHexToBigInt(block.baseFeePerGas);
  };

  try {
    return await tryBlock("pending");
  } catch {
    // ignore
  }

  try {
    return await tryBlock("latest");
  } catch {
    return null;
  }
}

async function getPriorityFeePerGas(eth: Eip1193Provider): Promise<bigint | null> {
  // Wallet/RPC best-effort. If not supported, return null and let wallet decide.
  try {
    const v = await eth.request({ method: "eth_maxPriorityFeePerGas" });
    return parseHexToBigInt(v);
  } catch {
    return null;
  }
}

function parseBaseFeeFromRpcErrorMessage(message: string): bigint | null {
  // Example: "max fee per gas less than block base fee: maxFeePerGas: 20016000 baseFee: 20018000"
  const m = message.match(/baseFee:\s*(\d+)/i);
  if (!m) return null;
  try {
    return BigInt(m[1]);
  } catch {
    return null;
  }
}

function withEip1559FeeBump(raw: Eip1193Provider): Eip1193Provider {
  return {
    request: async (args: Eip1193RequestArgs) => {
      if (args?.method !== "eth_sendTransaction") {
        return raw.request(args);
      }

      const params = Array.isArray(args.params) ? args.params : null;
      const tx = params && params[0] && isObject(params[0]) ? ({ ...(params[0] as Record<string, unknown>) } as Record<string, unknown>) : null;
      if (!tx) {
        return raw.request(args);
      }

      // If wallet/provider already set fee fields, keep them.
      const existingMaxFee = parseHexToBigInt(tx.maxFeePerGas);
      const existingMaxPrio = parseHexToBigInt(tx.maxPriorityFeePerGas);

      const attemptSend = async (patchedTx: Record<string, unknown>) => {
        const nextParams = [...(params as unknown[])];
        nextParams[0] = patchedTx;
        return raw.request({ ...args, params: nextParams });
      };

      const patchFeesIfMissing = async (): Promise<Record<string, unknown>> => {
        // If wallet already provided both fees, do nothing.
        if (existingMaxFee !== null && existingMaxPrio !== null) return tx;

        const baseFee = await getPendingBaseFeePerGas(raw);
        const prio = await getPriorityFeePerGas(raw);

        // If we cannot compute fees, leave tx unchanged and let wallet handle.
        if (baseFee === null) return tx;

        // Conservative policy:
        //   maxPriorityFeePerGas = RPC suggestion (or 1 gwei fallback)
        //   maxFeePerGas = 2 * baseFee + priority
        const priorityFee = prio ?? BigInt(1_000_000_000); // 1 gwei fallback
        const maxFee = baseFee * BigInt(2) + priorityFee;

        return {
          ...tx,
          maxPriorityFeePerGas: toHexQuantity(priorityFee),
          maxFeePerGas: toHexQuantity(maxFee),
        };
      };

      // First attempt: patch fees if missing.
      const patched = await patchFeesIfMissing();
      try {
        return await attemptSend(patched);
      } catch (e: unknown) {
        // One retry: if the baseFee jumped and wallet complains, bump maxFeePerGas above that baseFee.
        const msg = e instanceof Error ? e.message : typeof (e as { message?: unknown } | null)?.message === "string" ? String((e as { message?: unknown }).message) : "";
        if (msg.toLowerCase().includes("max fee per gas less than block base fee")) {
          const baseFeeFromErr = parseBaseFeeFromRpcErrorMessage(msg);
          const prio =
            parseHexToBigInt(patched.maxPriorityFeePerGas) ??
            (await getPriorityFeePerGas(raw)) ??
            BigInt(1_000_000_000);
          if (baseFeeFromErr !== null) {
            // Add a small safety buffer (10%) to avoid another race.
            const bumped = (baseFeeFromErr * BigInt(110)) / BigInt(100) + prio;
            const retryTx = {
              ...patched,
              maxPriorityFeePerGas: toHexQuantity(prio),
              maxFeePerGas: toHexQuantity(bumped),
            };
            console.warn("[fee-bump] retrying tx with fees", {
              maxPriorityFeePerGas: retryTx.maxPriorityFeePerGas,
              maxFeePerGas: retryTx.maxFeePerGas,
              originalError: msg,
            });
            return await attemptSend(retryTx);
          }
        }
        throw e;
      }
    },
  };
}

export function getBrowserEthProvider(): Eip1193Provider {
  // Always return a wrapped provider so *all* tx senders (DataProtector + iExec SDK)
  // get EIP-1559 fee fields when the wallet/provider fails to populate them.
  const raw = getRawBrowserEthProvider();
  return withEip1559FeeBump(raw);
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
