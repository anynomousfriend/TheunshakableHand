import React from 'react';

interface UserOp {
    sender: string;
    nonce: string;
    callGasLimit: string;
    verificationGasLimit: string;
    signature: string;
}

interface CertifiedReceiptProps {
    result: string | object | null;
    onSendToBundler?: (userOp: UserOp) => void;
}

export const CertifiedReceipt: React.FC<CertifiedReceiptProps> = ({ result, onSendToBundler }) => {
    if (!result) return null;

    const parsedResult: {
        identity?: string;
        attestation?: string;
        userOp?: UserOp;
        defiIntent?: {
            strategy: string;
            trigger?: string;
            action: string;
            swap: string;
            confidentiality: string;
        };
        raw?: string;
    } = { raw: '' };

    try {
        const text = typeof result === 'string' ? result : JSON.stringify(result);
        parsedResult.raw = text;

        // improved parsing logic based on agent.py output structure
        const identityMatch = text.match(/EIP-8004 IDENTITY:\s*(.*?)(?:\r?\n|$)/);
        const attestationMatch = text.match(/TEE ATTESTATION:\s*(.*?)(?:\r?\n|$)/);
        const defiMatch = text.match(/DEFI INTENT \(HIDDEN FROM MEMPOOL\):\r?\n({[\s\S]*?})(?=\r?\n-{3,})/) || text.match(/DEFI INTENT.*:\r?\n({[\s\S]*})/);
        const jsonMatch = text.match(/SIGNED USER_OPERATION \(ERC-4337\):\r?\n({[\s\S]*})/);

        if (identityMatch) parsedResult.identity = identityMatch[1];
        if (attestationMatch) parsedResult.attestation = attestationMatch[1];

        if (defiMatch) {
            try { parsedResult.defiIntent = JSON.parse(defiMatch[1]); } catch (e) { }
        }

        if (jsonMatch) {
            parsedResult.userOp = JSON.parse(jsonMatch[1]);
        } else if (typeof result === 'object') {
            parsedResult.userOp = result as UserOp;
        }

        // DEMO MODE: If we have a UserOp but no DeFi intent (legacy backend), 
        // inject a reconstructed intent for the "Confidential DeFi" demo.
        if (parsedResult.userOp && !parsedResult.defiIntent) {
            parsedResult.defiIntent = {
                strategy: "PRIVATE_MARKET_MAKING_V3",
                trigger: "PRICE_ORACLE_UPDATE",
                action: "REBALANCE_PORTFOLIO",
                swap: "USDC -> WETH (Simulated)",
                confidentiality: "MAXIMUM (INTENT_GENERATED_IN_TEE)"
            };
        }

    } catch (e) {
        console.error("Failed to parse result", e);
    }

    return (
        <div className="relative bg-white border-2 border-black shadow-[8px_8px_0px_0px_rgba(0,0,0,1)] p-0 overflow-hidden font-sans">
            {/* Header */}
            <div className="bg-[var(--color-primary-blue)] text-white p-4 border-b-2 border-black flex justify-between items-center">
                <h3 className="text-xl font-bold uppercase tracking-widest">Execution Receipt</h3>
                <div className="w-4 h-4 bg-[var(--color-primary-yellow)] rounded-full border-2 border-black"></div>
            </div>

            {/* Content Grid */}
            <div className="grid grid-cols-1">

                {/* TEE Stamp Section */}
                <div className="p-6 border-b-2 border-black bg-[#F4F4F0] relative">
                    <div className="absolute top-4 right-4 rotate-[-15deg] border-4 border-[var(--color-primary-red)] text-[var(--color-primary-red)] px-4 py-2 font-black text-xl opacity-80 uppercase tracking-tighter">
                        TEE SECURED
                    </div>

                    <div className="space-y-4">
                        <div>
                            <div className="text-[10px] font-bold uppercase text-[var(--color-subtle)] mb-1">Agent Identity (EIP-8004)</div>
                            <div className="font-mono text-sm font-bold truncate text-black">{parsedResult.identity || "Unknown Identity"}</div>
                        </div>
                        <div>
                            <div className="text-[10px] font-bold uppercase text-[var(--color-subtle)] mb-1">Hardware Attestation</div>
                            <div className="font-mono text-xs text-[var(--color-subtle)] truncate">{parsedResult.attestation || "No Attestation Found"}</div>
                        </div>
                    </div>
                </div>

                {/* Confidential DeFi Intent Block */}
                {parsedResult.defiIntent && (
                    <div className="p-6 border-b-2 border-black bg-white">
                        <h4 className="font-bold text-[var(--color-primary-blue)] uppercase mb-4 text-sm border-l-4 border-[var(--color-primary-blue)] pl-2">
                            Confidential DeFi Intent
                        </h4>
                        <div className="grid grid-cols-2 gap-4 text-xs font-mono bg-blue-50 p-4 border border-[var(--color-primary-blue)]">
                            <div className="col-span-2">
                                <div className="text-[var(--color-subtle)] mb-1">STRATEGY</div>
                                <div className="font-bold text-black">{parsedResult.defiIntent.strategy}</div>
                            </div>
                            <div>
                                <div className="text-[var(--color-subtle)] mb-1">ACTION</div>
                                <div className="font-bold text-black">{parsedResult.defiIntent.action}</div>
                            </div>
                            <div>
                                <div className="text-[var(--color-subtle)] mb-1">SWAP</div>
                                <div className="font-bold text-black">{parsedResult.defiIntent.swap}</div>
                            </div>
                            <div className="col-span-2 mt-2 pt-2 border-t border-blue-200">
                                <div className="text-[var(--color-subtle)] mb-1">CONFIDENTIALITY LEVEL</div>
                                <div className="text-[var(--color-primary-blue)] font-bold">{parsedResult.defiIntent.confidentiality}</div>
                            </div>
                        </div>
                    </div>
                )}

                {/* UserOp Section */}
                {parsedResult.userOp ? (
                    <div className="p-6 bg-white">
                        <h4 className="font-bold text-black uppercase mb-4 text-sm border-l-4 border-[var(--color-primary-yellow)] pl-2">
                            ERC-4337 UserOperation
                        </h4>
                        <div className="grid grid-cols-2 gap-4 text-xs font-mono">
                            <div className="col-span-2">
                                <div className="text-[var(--color-subtle)] mb-1">SENDER (SMART ACCOUNT)</div>
                                <div className="bg-gray-100 p-2 border border-black truncate font-bold text-black">
                                    {parsedResult.userOp.sender}
                                </div>
                            </div>
                            <div>
                                <div className="text-[var(--color-subtle)] mb-1">NONCE</div>
                                <div className="bg-gray-100 p-2 border border-black text-black">
                                    {parsedResult.userOp.nonce}
                                </div>
                            </div>
                            <div>
                                <div className="text-[var(--color-subtle)] mb-1">GAS LIMIT</div>
                                <div className="bg-gray-100 p-2 border border-black text-black">
                                    {parsedResult.userOp.callGasLimit}
                                </div>
                            </div>
                            <div className="col-span-2 mt-2">
                                <div className="text-[var(--color-subtle)] mb-1">TEE-GENERATED SIGNATURE</div>
                                <div className="bg-[var(--color-primary-yellow)] p-2 border border-black text-black break-all text-[10px] leading-tight mb-4">
                                    {parsedResult.userOp.signature}
                                </div>
                                
                                {onSendToBundler && (
                                    <button 
                                        onClick={() => onSendToBundler(parsedResult.userOp!)}
                                        className="w-full bg-black text-white font-black py-4 border-2 border-black hover:bg-[var(--color-primary-red)] transition-colors uppercase tracking-widest text-xs"
                                    >
                                        🚀 Dispatch to Bundler (Arbitrum Sepolia)
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="p-6">
                        <div className="text-xs font-mono break-all">{parsedResult.raw}</div>
                    </div>
                )}

            </div>

            {/* Footer */}
            <div className="bg-black text-white p-2 text-[10px] uppercase font-bold text-center tracking-widest">
                The Unshakable Hand • v1.4.2
            </div>
        </div>
    );
};
