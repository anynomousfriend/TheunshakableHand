"use client";

import React from 'react';
import eip8004Config from '../lib/eip8004_config.json';

interface VaultStatusProps {
    status: 'LOCKED' | 'UNLOCKED' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
    dealId?: string;
    taskId?: string;
    taskStatusName?: string;
    diagnostics?: {
        updatedAt: number;
        task?: unknown;
        deal?: unknown;
        error?: string;
    };
}

export const VaultStatus: React.FC<VaultStatusProps> = ({ status, dealId, taskId, taskStatusName, diagnostics }) => {
    const statusConfig = {
        LOCKED: { color: 'bg-black text-white', label: 'Vault Locked' },
        UNLOCKED: { color: 'bg-[var(--color-primary-blue)] text-white', label: 'Vault Ready' },
        PROCESSING: { color: 'bg-[var(--color-primary-yellow)] text-black', label: 'Protocol Active' },
        COMPLETED: { color: 'bg-[var(--color-primary-red)] text-white', label: 'Run Completed' },
        FAILED: { color: 'bg-gray-500 text-white', label: 'Run Failed' },
    } as const;

    const current = statusConfig[status];

    return (
        <div className="flex flex-col gap-6">
            <div className="flex items-center gap-4">
                {/* Geometric Indicator: Circle */}
                <div className={`w-8 h-8 rounded-full border-2 border-black ${current.color}`}></div>
                <div className="text-2xl font-bold uppercase tracking-tight">
                    {current.label}
                </div>
            </div>

            {/* EIP-8004 TRUST HANDSHAKE PANEL - Bauhaus Style */}
            <div className="border-2 border-black bg-white p-4 relative group shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                <div className="absolute -top-3 left-4 bg-[var(--color-primary-red)] text-white text-[10px] font-bold px-2 py-0.5 uppercase border border-black">
                    EIP-8004 COMPLIANT
                </div>
                
                <div className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-xs font-mono text-black">
                    <div className="font-bold text-[var(--color-primary-blue)]">REGISTRY:</div>
                    <div className="truncate">{eip8004Config.identityRegistry}</div>
                    
                    <div className="font-bold text-[var(--color-primary-blue)]">AGENT ID:</div>
                    <div className="truncate">{eip8004Config.agentAddress}</div>
                    
                    <div className="font-bold text-[var(--color-primary-blue)]">VALIDATOR:</div>
                    <div className="flex items-center gap-2">
                        <span className="truncate">{eip8004Config.validatorAddress}</span>
                        <span className="flex items-center gap-1 bg-[var(--color-primary-yellow)] text-black border border-black px-1.5 py-0.5 text-[9px] font-bold leading-none uppercase">
                            TEE Verified
                        </span>
                    </div>
                </div>
            </div>

            {(dealId || taskId || taskStatusName || diagnostics) && (
                <div className="bg-white border-2 border-black p-4">
                    <div className="text-[10px] font-bold text-gray-500 uppercase mb-3">Execution Data</div>
                    {taskStatusName && (
                      <div className="mb-3">
                        <div className="text-[10px] font-bold uppercase mb-1">Task Status (stream)</div>
                        <div className="font-mono text-xs break-all leading-relaxed bg-gray-100 p-1">{taskStatusName}</div>
                      </div>
                    )}
                    {dealId && (
                      <div className="mb-3">
                        <div className="text-[10px] font-bold uppercase mb-1">Deal ID</div>
                        <div className="font-mono text-xs break-all leading-relaxed bg-gray-100 p-1">{dealId}</div>
                      </div>
                    )}
                    {taskId && (
                      <div className="mb-3">
                        <div className="text-[10px] font-bold uppercase mb-1">Task ID</div>
                        <div className="font-mono text-xs break-all leading-relaxed bg-gray-100 p-1">{taskId}</div>
                      </div>
                    )}

                    {diagnostics && (
                      <div className="mt-4 border-t border-black/20 pt-3">
                        <div className="flex items-center justify-between mb-2">
                          <div className="text-[10px] font-bold uppercase">On-chain diagnostics</div>
                          <div className="text-[10px] font-mono text-gray-500">
                            {new Date(diagnostics.updatedAt).toLocaleTimeString([], { hour12: false })}
                          </div>
                        </div>

                        {diagnostics.error ? (
                          <div className="text-[10px] font-bold text-[var(--color-primary-red)]">
                            {diagnostics.error}
                          </div>
                        ) : (
                          <details className="text-xs">
                            <summary className="cursor-pointer select-none font-bold">
                              Show raw task/deal JSON
                            </summary>
                            <pre className="mt-2 max-h-48 overflow-auto bg-gray-100 p-2 text-[10px] leading-snug border border-black/10">
{JSON.stringify({ task: diagnostics.task, deal: diagnostics.deal }, null, 2)}
                            </pre>
                          </details>
                        )}
                      </div>
                    )}
                </div>
            )}
        </div>
    );
};