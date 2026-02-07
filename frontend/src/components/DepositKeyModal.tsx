"use client";

import React, { useState } from 'react';
import { IExecDataProtector, IExecDataProtectorCore } from '@iexec/dataprotector';
import { getBrowserEthProvider, ensureChain, ARBITRUM_SEPOLIA_CHAIN_ID } from '@/lib/iexec';
import { ethers } from 'ethers';

interface DepositKeyModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: (dataAddress: string) => void;
}

export const DepositKeyModal: React.FC<DepositKeyModalProps> = ({ isOpen, onClose, onSuccess }) => {
    const [privateKey, setPrivateKey] = useState('');
    const [isProtecting, setIsProtecting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    if (!isOpen) return null;

    const handleProtect = async () => {
        setErrorMsg(null);
        try {
            setIsProtecting(true);
            
            // 1. Force Chain Switch First
            await ensureChain(ARBITRUM_SEPOLIA_CHAIN_ID);
            
            // Wait a bit for the provider to settle
            await new Promise(r => setTimeout(r, 500));

            const ethProvider = getBrowserEthProvider();
            const provider = new ethers.providers.Web3Provider(
              ethProvider as unknown as ethers.providers.ExternalProvider,
            );
            
            console.log("Initializing DataProtector on chain:", ARBITRUM_SEPOLIA_CHAIN_ID);
            const net = await provider.getNetwork();
            console.log("Current Provider Chain ID:", net.chainId);

            // Revert to raw provider as SDK v2 beta likely demands EIP-1193
            const dataProtectorCore = new IExecDataProtectorCore(ethProvider, {
                allowExperimentalNetworks: true,
            });
            
            console.log("Calling protectData...");
            const { address } = await dataProtectorCore.protectData({
                data: { private_key: privateKey },
                name: "Unshakable Hand Private Key",
            });
            
            console.log("Protected Data Address:", address);
            onSuccess(address);
            onClose();
        } catch (error: any) {
            console.error("Protection failed detailed:", error);
            console.dir(error); // Show full error object in console
            
            let message = "Encryption failed";
            if (error instanceof Error) {
                message = error.message;
            }
            
            // Extract nested error from SDK WorkflowError
            if (error.cause) {
                console.error("Underlying cause:", error.cause);
                message += ` (Cause: ${error.cause.message || JSON.stringify(error.cause)})`;
            }
            
            // Special handling for common iExec errors
            if (message.includes("smart contract") || message.includes("RLC")) {
                message += " (Check if you need Testnet RLC from the iExec Faucet)";
            }
            
            setErrorMsg(message);
        } finally {
            setIsProtecting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-white/90 backdrop-blur-md flex items-center justify-center z-50 p-4">
            <div className="bg-white border-2 border-black p-8 md:p-12 max-w-xl w-full shadow-2xl relative">
                <button 
                    onClick={onClose} 
                    className="absolute top-4 right-4 text-3xl font-light hover:text-[var(--color-accent)]"
                >
                    ✕
                </button>
                
                <h2 className="text-4xl font-black tracking-tighter mb-4">Secure Injection</h2>
                <div className="h-2 w-16 bg-black mb-8"></div>
                
                <p className="text-sm font-medium text-gray-600 mb-8 leading-relaxed">
                    Enter your private key. The value will be encrypted locally using the iExec DataProtector protocol. It never leaves your machine in plaintext.
                </p>
                
                <div className="flex flex-col gap-6">
                    <input 
                        type="password" 
                        placeholder="Private Key (Hex Format)" 
                        className="text-lg"
                        value={privateKey}
                        onChange={(e) => setPrivateKey(e.target.value)}
                    />
                    
                    {errorMsg && (
                        <div className="text-sm text-[var(--color-primary-red)] font-bold bg-[#F4F4F0] p-2 border-l-4 border-[var(--color-primary-red)]">
                            ERROR: {errorMsg}
                        </div>
                    )}

                    <button 
                        onClick={handleProtect}
                        disabled={isProtecting || !privateKey}
                        className="w-full py-6 text-xl"
                    >
                        {isProtecting ? 'Encrypting...' : 'Confirm Injection'}
                    </button>
                    
                    <div className="text-center text-xs font-bold text-[var(--color-subtle)] my-2">- OR -</div>

                    <div className="flex gap-2">
                        <input 
                            type="text" 
                            placeholder="Existing Vault Address (0x...)" 
                            className="text-sm p-2 flex-grow"
                            onChange={(e) => {
                                if (e.target.value.length === 42) {
                                    onSuccess(e.target.value);
                                    onClose();
                                }
                            }}
                        />
                    </div>

                    <div className="text-[10px] text-gray-400 font-bold uppercase text-center tracking-widest">
                        Protocol: Intel SGX // iExec V2
                    </div>
                </div>
            </div>
        </div>
    );
};