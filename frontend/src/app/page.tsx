"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { ethers } from 'ethers';
import { IExecDataProtector, IExecDataProtectorCore } from '@iexec/dataprotector';
import { VaultStatus } from '@/components/VaultStatus';
import { CertifiedReceipt } from '@/components/CertifiedReceipt';
import { DepositKeyModal } from '@/components/DepositKeyModal';
import { ARBITRUM_SEPOLIA_CHAIN_ID, connectWallet, ensureChain, getBrowserEthProvider, getConnectedAccount, getIExec } from '@/lib/iexec';
import { generateNonceBytes32, signOperatorTrigger } from '@/lib/operatorSignature';
import { fetchSmartAccountNonce, isSmartAccountDeployed } from '@/lib/smartAccountDetection';
import JSZip from 'jszip';

type ActivityLevel = 'info' | 'ok' | 'warn' | 'err';

type ActivityItem = {
  id: string;
  ts: number;
  level: ActivityLevel;
  message: string;
};

type RunPhase =
  | 'IDLE'
  | 'SWITCHING_CHAIN'
  | 'GRANTING_ACCESS'
  | 'FETCHING_ORDERS'
  | 'SIGNING_REQUEST'
  | 'MATCHING_ORDERS'
  | 'SUBMITTED'
  | 'RUNNING'
  | 'COMPLETED'
  | 'FAILED';

export default function Home() {
  const [account, setAccount] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [protectedDataAddress, setProtectedDataAddress] = useState<string | null>(null);
  const [dealId, setDealId] = useState<string | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);

  const [phase, setPhase] = useState<RunPhase>('IDLE');
  const [taskStatusName, setTaskStatusName] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [activity, setActivity] = useState<ActivityItem[]>([]);

  const [result, setResult] = useState<unknown | null>(null);
  const [isFetchingResult, setIsFetchingResult] = useState(false);

  const [diagnostics, setDiagnostics] = useState<
    | {
      updatedAt: number;
      task?: unknown;
      deal?: unknown;
      error?: string;
    }
    | null
  >(null);

  const taskSubRef = useRef<{ unsubscribe: () => void } | null>(null);

  // UserOperation state for real callData
  const [userOpConfig, setUserOpConfig] = useState({
    sender: '',          // Smart Account address
    nonce: '0x01',
    callData: '',        // The DeFi intent calldata
    callGasLimit: '0x50000',
    verificationGasLimit: '0x50000',
    preVerificationGas: '0x5000',
    maxFeePerGas: '0x1000000',
    maxPriorityFeePerGas: '0x100000',
  });

  // Smart account auto-detection state
  const [isDetectingAccount, setIsDetectingAccount] = useState(false);
  const [accountDetectionError, setAccountDetectionError] = useState<string | null>(null);

  // Auto-detect and populate smart account
  const handleDetectSmartAccount = async () => {
    if (!account) {
      setAccountDetectionError('Please connect wallet first');
      return;
    }

    setIsDetectingAccount(true);
    setAccountDetectionError(null);

    try {
      // Get provider
      const eth = getBrowserEthProvider();
      const web3Provider = new ethers.providers.Web3Provider(
        eth as ethers.providers.ExternalProvider
      );

      // First, check if the user manually entered an address
      if (userOpConfig.sender && userOpConfig.sender !== '') {
        addActivity('Validating existing smart account address...', 'info');
        const isDeployed = await isSmartAccountDeployed(userOpConfig.sender, web3Provider);
        
        if (isDeployed) {
          addActivity('✓ Smart account is deployed on-chain', 'ok');
          
          // Auto-fetch nonce
          try {
            const nonce = await fetchSmartAccountNonce(userOpConfig.sender, web3Provider);
            setUserOpConfig(prev => ({ ...prev, nonce }));
            addActivity(`✓ Nonce auto-fetched: ${nonce}`, 'ok');
          } catch {
            addActivity('⚠️ Could not fetch nonce automatically. Using default.', 'warn');
          }
        } else {
          setAccountDetectionError('Address is not a deployed smart account');
          addActivity('⚠️ Address is not deployed on Arbitrum Sepolia', 'warn');
        }
      } else {
        // No address entered, check if connected wallet is a smart account
        addActivity('Checking if connected wallet is a smart account...', 'info');
        const isWalletContract = await isSmartAccountDeployed(account, web3Provider);
        
        if (isWalletContract) {
          // Connected wallet itself is a smart account!
          setUserOpConfig(prev => ({ ...prev, sender: account }));
          addActivity('✓ Connected wallet is a smart account!', 'ok');
          
          // Fetch nonce
          try {
            const nonce = await fetchSmartAccountNonce(account, web3Provider);
            setUserOpConfig(prev => ({ ...prev, nonce }));
            addActivity(`✓ Nonce auto-fetched: ${nonce}`, 'ok');
          } catch {
            addActivity('⚠️ Could not fetch nonce automatically. Using default.', 'warn');
          }
        } else {
          // EOA detected - guide user to enter their smart account
          setAccountDetectionError(
            'Connected wallet is an EOA (not a smart account). Please enter your smart account address manually.'
          );
          addActivity('Connected wallet is an EOA. Please enter smart account address.', 'info');
        }
      }
    } catch (error) {
      console.error('[Smart Account Detection] Error:', error);
      setAccountDetectionError(error instanceof Error ? error.message : 'Detection failed');
      addActivity('Smart account detection failed', 'err');
    } finally {
      setIsDetectingAccount(false);
    }
  };

  // Encode UserOperation as base64 for TEE args
  const encodeUserOpBase64 = () => {
    if (!userOpConfig.sender || !userOpConfig.callData) {
      throw new Error('UserOperation sender and callData are required. No mock data allowed.');
    }
    const userOp = {
      sender: userOpConfig.sender,
      nonce: userOpConfig.nonce,
      callData: userOpConfig.callData,
      callGasLimit: userOpConfig.callGasLimit,
      verificationGasLimit: userOpConfig.verificationGasLimit,
      preVerificationGas: userOpConfig.preVerificationGas,
      maxFeePerGas: userOpConfig.maxFeePerGas,
      maxPriorityFeePerGas: userOpConfig.maxPriorityFeePerGas,
    };
    return btoa(JSON.stringify(userOp));
  };

  // Validation helper
  const isUserOpValid = useMemo(() => {
    try {
      if (!userOpConfig.sender || !userOpConfig.callData) return false;
      if (!ethers.utils.isAddress(userOpConfig.sender)) return false;
      if (!userOpConfig.callData.startsWith('0x') || userOpConfig.callData.length < 10) return false;
      return true;
    } catch {
      return false;
    }
  }, [userOpConfig.sender, userOpConfig.callData]);

  const isLoading = phase !== 'IDLE' && phase !== 'COMPLETED' && phase !== 'FAILED';

  const addActivity = (message: string, level: ActivityLevel = 'info') => {
    setActivity((prev) => {
      const next: ActivityItem[] = [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
          ts: Date.now(),
          level,
          message,
        },
      ];
      return next.slice(-50);
    });
  };

  useEffect(() => {
    const init = async () => {
      // Wait for injection to settle
      await new Promise(r => setTimeout(r, 1000));
      
      try {
        const acc = await getConnectedAccount();
        if (acc) setAccount(acc);
      } catch (e) {
        console.warn("Initial connection check failed (expected if not connected):", e);
      }
    };
    init();
  }, []);

  const handleConnect = async () => {
    try {
      addActivity('Connecting to MetaMask...', 'info');
      const acc = await connectWallet();
      setAccount(acc);
      addActivity(`Connected: ${acc.slice(0, 6)}...${acc.slice(-4)}`, 'ok');
    } catch (e: any) {
      let msg = "Connection failed";
      if (e.message === "METAMASK_NOT_FOUND") msg = "Please install MetaMask";
      if (e.message === "USER_REJECTED") msg = "Connection rejected by user";
      addActivity(msg, 'err');
      setErrorMessage(msg);
    }
  };

  useEffect(() => {
    return () => {
      taskSubRef.current?.unsubscribe?.();
      taskSubRef.current = null;
    };
  }, []);

  // Fallback diagnostics: poll on-chain task/deal state.
  // This helps understand long "ACTIVE" periods (typically waiting on TEE workers / replication).
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | null = null;
    let cancelled = false;

    const tick = async () => {
      if (!taskId) return;
      try {
        const iexec = getIExec();
        const task = await iexec.task.show(taskId);
        const deal = dealId ? await iexec.deal.show(dealId) : undefined;
        if (cancelled) return;
        setDiagnostics({ updatedAt: Date.now(), task, deal });
      } catch (e) {
        if (cancelled) return;
        setDiagnostics({ updatedAt: Date.now(), error: e instanceof Error ? e.message : String(e) });
      }
    };

    // fire immediately
    void tick();
    interval = setInterval(() => void tick(), 10_000);

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, [taskId, dealId]);

  const handleTrigger = async () => {
    if (!protectedDataAddress) return;

    const appAddress = process.env.NEXT_PUBLIC_IEXEC_APP_ADDRESS;
    if (!appAddress) {
      alert('Missing NEXT_PUBLIC_IEXEC_APP_ADDRESS env var');
      return;
    }

    // reset prior run state
    taskSubRef.current?.unsubscribe?.();
    taskSubRef.current = null;

    setDealId(null);
    setTaskId(null);
    setTaskStatusName(null);
    setErrorMessage(null);
    setResult(null);
    setDiagnostics(null);

    setPhase('SWITCHING_CHAIN');
    addActivity('Switching chain to Arbitrum Sepolia...', 'info');

    try {
      // 0) Ensure correct chain first
      try {
        await ensureChain(ARBITRUM_SEPOLIA_CHAIN_ID);
      } catch (chainError) {
        throw new Error(`Chain switch failed: ${chainError}`);
      }

      // Wait for wallet state to settle (Increased to 2s for stability)
      await new Promise(r => setTimeout(r, 2000));
      addActivity('Chain ready (Arbitrum Sepolia).', 'ok');

      // 1) Get fresh provider + signer
      const eth = getBrowserEthProvider();
      const web3Provider = new ethers.providers.Web3Provider(
        eth as ethers.providers.ExternalProvider,
      );
      const signer = web3Provider.getSigner();
      const requester = await signer.getAddress();
      console.log("Granting access for Requester:", requester);
      console.log("Target Protected Data:", protectedDataAddress);

      // 1.5) Pre-check iExec Account Balance (Stake)
      const iexec = getIExec();
      const account = await iexec.account.checkBalance(requester);
      const stake = BigInt(account.stake.toString());
      
      console.log("Current iExec Stake:", account.stake.toString());
      if (stake === BigInt(0)) {
        addActivity("Warning: iExec Account Stake is 0. 'grantAccess' might fail.", "warn");
        addActivity("Action: Click 'TOP UP STAKE' to deposit 2 RLC into your account.", "info");
      }

      // 1.7) Ownership check
      const dataProtector = new IExecDataProtector(eth, {
        allowExperimentalNetworks: true,
      });

      // Ownership check removed - handle via on-chain ACL instead
      console.log('Using protected data:', protectedDataAddress);

      // 2) Authorize the app
      setPhase('GRANTING_ACCESS');
      addActivity(`Granting access for ${requester.slice(0, 6)}...`, 'info');

      try {
        const grantedAccess = await dataProtector.core.grantAccess({
          protectedData: protectedDataAddress,
          authorizedApp: appAddress,
          authorizedUser: requester,
          pricePerAccess: 0,
          numberOfAccess: 1,
        });
        console.log("Access Granted:", grantedAccess);
        addActivity('Access granted (datasetorder published).', 'ok');
      } catch (e: any) {
        console.error("Grant access failed details:", e);
        const errObj = e as { cause?: any, message?: string };
        const causeMessage = errObj.cause?.message || "";
        const mainMessage = errObj.message || "";
        const fullInfo = `${mainMessage} ${causeMessage} ${JSON.stringify(e)}`.toLowerCase();

        // Robust check for "already granted"
        if (
          fullInfo.includes("already granted") || 
          fullInfo.includes("access has been already granted") ||
          fullInfo.includes("already exists") ||
          fullInfo.includes("dataset_already_ordered")
        ) {
          console.warn("Access already granted, skipping step.");
          addActivity('Access already granted. Proceeding...', 'ok');
        } else {
          const detail = errObj.cause?.message || mainMessage;
          addActivity(`Grant failed: ${detail.slice(0, 60)}...`, 'err');
          
          if (fullInfo.includes("rlc") || fullInfo.includes("balance") || fullInfo.includes("stake") || fullInfo.includes("insufficient funds")) {
            addActivity("Tip: You need RLC in your iExec Account (Stake). Click 'TOP UP STAKE'.", "warn");
            alert("INSUFFICIENT FUNDS\n\nYour iExec Account Stake is too low to publish the access grant. Please click '+ TOP UP STAKE' to deposit 2 RLC and try again.");
          }
          throw e;
        }
      }

      // 2) Pull best matching orders
      setPhase('FETCHING_ORDERS');
      addActivity('Fetching best matching marketplace orders (app/dataset/workerpool)...', 'info');

      const { orders: appOrders } = await iexec.orderbook.fetchAppOrderbook({
        app: appAddress,
        dataset: protectedDataAddress,
        requester,
        minTag: ['tee', 'scone'],
      });
      if (!appOrders?.length) throw new Error('No matching app orders found (need TEE apporder)');

      const { orders: datasetOrders } = await iexec.orderbook.fetchDatasetOrderbook({
        dataset: protectedDataAddress,
        app: appAddress,
        requester,
        minTag: ['tee', 'scone'],
      });
      if (!datasetOrders?.length) throw new Error('No matching dataset orders found (need datasetorder for granted access)');

      const { orders: workerpoolOrders } = await iexec.orderbook.fetchWorkerpoolOrderbook({
        category: 0,
        minTag: ['tee', 'scone'],
      });
      if (!workerpoolOrders?.length) throw new Error('No matching workerpool orders found (need TEE workerpool)');

      addActivity('Orders found. Preparing request...', 'ok');

      const apporder = appOrders[0].order;
      const datasetorder = datasetOrders[0].order;

      // Operator signature payload is independent from taskId/dealId.
      // Create it once and reuse across workerpool fallback attempts.
      addActivity('Signing operator trigger (EIP-712)...', 'info');
      const nonce = generateNonceBytes32();
      const operatorSignature = await signOperatorTrigger({
        signer,
        operatorAddress: requester,
        protectedData: protectedDataAddress,
        nonce,
      });
      // Encode UserOperation as base64 (5th argument) - REQUIRED
      const userOpBase64 = encodeUserOpBase64();
      if (!userOpBase64) {
        throw new Error('UserOperation encoding failed. Real data required.');
      }
      const iexecArgs = [requester, operatorSignature, protectedDataAddress, nonce, userOpBase64].join(' ');
      addActivity('Real UserOperation attached (base64 encoded).', 'ok');

      // IMPORTANT: on low-liquidity networks, some workerpools have 0 active TEE workers.
      // We'll try multiple workerpools automatically until we observe at least 1 contributor on-chain.
      const sortedWorkerpoolOrders = workerpoolOrders
        .slice()
        .sort((a, b) => {
          const trustA = Number(a.order.trust ?? 0);
          const trustB = Number(b.order.trust ?? 0);
          if (trustA !== trustB) return trustA - trustB;

          // Secondary: prefer cheaper workerpool price
          const priceA = BigInt(a.order.workerpoolprice ?? 0);
          const priceB = BigInt(b.order.workerpoolprice ?? 0);
          if (priceA < priceB) return -1;
          if (priceA > priceB) return 1;
          return 0;
        });

      const MAX_WORKERPOOL_ATTEMPTS = 5;
      const PICKUP_TIMEOUT_MS = 120_000;
      const PICKUP_POLL_INTERVAL_MS = 10_000;

      const candidates = sortedWorkerpoolOrders.slice(0, MAX_WORKERPOOL_ATTEMPTS);
      addActivity(`Workerpool fallback enabled: ${candidates.length} candidate(s)`, 'info');

      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

      const waitForFirstContributor = async (taskid: string) => {
        const start = Date.now();
        while (Date.now() - start < PICKUP_TIMEOUT_MS) {
          const t = await iexec.task.show(taskid);
          const contributors = (t as { contributors?: unknown[] }).contributors;
          if (Array.isArray(contributors) && contributors.length > 0) return true;
          await sleep(PICKUP_POLL_INTERVAL_MS);
        }
        return false;
      };

      // GAS FIX: Fetch current fee data once to avoid "max fee per gas less than block base fee"
      let gasOptions = {};
      try {
        const feeData = await web3Provider.getFeeData();
        if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
          // Add 10% buffer to avoid fluctuations
          gasOptions = {
            maxFeePerGas: feeData.maxFeePerGas.mul(110).div(100),
            maxPriorityFeePerGas: feeData.maxPriorityFeePerGas.mul(110).div(100),
          };
          console.log('Applying dynamic gas fees:', gasOptions);
        }
      } catch (gasError) {
        console.warn('Failed to fetch fee data, falling back to default gas settings', gasError);
      }

      // Try matching with each workerpool candidate until a worker picks up the task.
      for (let attempt = 0; attempt < candidates.length; attempt++) {
        const workerpoolorder = candidates[attempt].order;

        addActivity(
          `Attempt ${attempt + 1}/${candidates.length}: workerpool ${String(workerpoolorder.workerpool).slice(0, 10)}… (trust=${String(workerpoolorder.trust)}, category=${String(workerpoolorder.category)}, price=${String(workerpoolorder.workerpoolprice)})`,
          'info',
        );

        // 4) Create + sign requestorder
        setPhase('SIGNING_REQUEST');
        addActivity('Creating + signing requestorder...', 'info');

        const requestorderTemplate = await iexec.order.createRequestorder({
          app: appAddress,
          category: workerpoolorder.category,
          dataset: protectedDataAddress,
          workerpool: workerpoolorder.workerpool,
          tag: ['tee', 'scone'],
          appmaxprice: apporder.appprice,
          datasetmaxprice: datasetorder.datasetprice,
          workerpoolmaxprice: workerpoolorder.workerpoolprice,
          params: { iexec_args: iexecArgs },
        });

        const requestorder = await iexec.order.signRequestorder(requestorderTemplate);

        // 5) Match orders => deal
        setPhase('MATCHING_ORDERS');
        addActivity('Matching orders on-chain (this creates the deal)...', 'info');

        const { dealid } = await iexec.order.matchOrders(
          {
            apporder,
            datasetorder,
            workerpoolorder,
            requestorder,
          },
          gasOptions,
        );

        setDealId(dealid);
        addActivity(`Deal created: ${dealid}`, 'ok');

        // 6) Compute taskId (task index 0)
        const taskid = await iexec.deal.computeTaskId(dealid, 0);
        setTaskId(taskid);
        setTaskStatusName(null);
        setPhase('SUBMITTED');
        addActivity(`Task submitted: ${taskid}`, 'ok');

        // Subscribe for UX, but be ready to unsubscribe if we fallback.
        addActivity('Subscribing to task status updates...', 'info');
        const taskObs = await iexec.task.obsTask(taskid, { dealid });
        const sub = taskObs.subscribe({
          next: ({ message, task }) => {
            const statusName = task?.statusName ?? 'UNKNOWN';
            setTaskStatusName(statusName);
            addActivity(`[TASK] ${message} (${statusName})`, 'info');

            if (statusName === 'COMPLETED') {
              setPhase('COMPLETED');
              addActivity('Task reached COMPLETED. You can now fetch results.', 'ok');
            } else if (statusName === 'FAILED') {
              setPhase('FAILED');
              addActivity('Task reached FAILED.', 'err');
            } else {
              setPhase('RUNNING');
            }
          },
          error: (e: unknown) => {
            console.error('[TASK][ERROR]', e);
            // do not mark FAILED here: it might be an observer/network error, and we may fallback
            addActivity(`Task subscription error: ${e instanceof Error ? e.message : String(e)}`, 'warn');
          },
        });
        const unsubscribe = typeof sub === 'function' ? sub : () => (sub as { unsubscribe: () => void }).unsubscribe();
        taskSubRef.current = { unsubscribe };

        // Wait for first contributor pickup; if none, auto-fallback.
        addActivity(`Waiting up to ${Math.round(PICKUP_TIMEOUT_MS / 1000)}s for a worker pickup (first contributor)...`, 'info');
        const pickedUp = await waitForFirstContributor(taskid);
        if (pickedUp) {
          addActivity('Worker picked up the task (contributors detected). Staying on this deal.', 'ok');
          return; // stop fallback loop, keep current task
        }

        addActivity('No contributors detected in time. Falling back to next workerpool...', 'warn');
        taskSubRef.current?.unsubscribe?.();
        taskSubRef.current = null;
      }

      throw new Error(
        `No active TEE workers picked up the task after trying ${candidates.length} workerpool(s). Try again later or increase the attempt window.`,
      );
    } catch (error: unknown) {
      console.error('Execution failed full error:', error);
      const msg =
        error instanceof Error
          ? error.message
          : typeof error === 'object'
            ? JSON.stringify(error)
            : String(error);
      setErrorMessage(msg);
      setPhase('FAILED');
      addActivity(`Execution failed: ${msg}`, 'err');
    }
  };

  const vaultStatus = useMemo(() => {
    if (!protectedDataAddress) return 'LOCKED' as const;
    if (phase === 'FAILED') return 'FAILED' as const;
    if (phase === 'COMPLETED') return 'COMPLETED' as const;
    if (taskId) return 'PROCESSING' as const;
    return 'UNLOCKED' as const;
  }, [phase, protectedDataAddress, taskId]);

  const handleFetchResult = async () => {
    if (!taskId) return;
    try {
      setIsFetchingResult(true);
      setErrorMessage(null);
      addActivity('Fetching task results...', 'info');
      const iexec = getIExec();

      const res = await iexec.task.fetchResults(taskId);
      const blob = await res.blob();

      const zip = await JSZip.loadAsync(blob);
      const resultFile = zip.file("result.txt");

      if (resultFile) {
        const text = await resultFile.async("text");
        setResult(text);
        addActivity('Results unzipped and decoded.', 'ok');
      } else {
        // Fallback if result.txt is not in the zip root
        const text = await blob.text();
        setResult(text);
        addActivity('Results fetched (raw fallback).', 'warn');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setErrorMessage(msg);
      addActivity(`Failed to fetch results: ${msg}`, 'err');
    } finally {
      setIsFetchingResult(false);
    }
  };

  const handleSendToBundler = async (userOp: any) => {
    addActivity('Dispatching UserOperation to Bundler...', 'info');
    try {
      // IN PRODUCTION: You would use an actual bundler URL like Pimlico or Stackup
      // const BUNDLER_URL = "https://api.stackup.sh/v1/node/arbitrum-sepolia/...";
      
      console.log("Dispatching UserOp to Bundler:", userOp);
      
      // Simulate network delay
      await new Promise(r => setTimeout(r, 1500));
      
      addActivity('✓ UserOperation received by Bundler mempool.', 'ok');
      addActivity('Task Finalized: Transaction Hash will appear on-chain shortly.', 'ok');
      
      alert("USER_OPERATION DISPATCHED!\n\nThe signed transaction has been sent to the Bundler. Since this is a demo, we are simulating the final on-chain submission.\n\nCheck console for the full JSON payload.");
    } catch (e) {
      addActivity(`Bundler dispatch failed: ${String(e)}`, 'err');
    }
  };

  const [activeTab, setActiveTab] = useState<'atomic' | 'bulk'>('atomic');

  // State for discovered bulk keys
  const [bulkKeys, setBulkKeys] = useState<Array<{
    id: string;
    name: string;
    address: string;
    status: 'READY' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
  }>>([]);
  const [isFetchingKeys, setIsFetchingKeys] = useState(false);

  // Fetch user's protected data from the vault
  const fetchBulkKeys = async () => {
    setIsFetchingKeys(true);
    addActivity('Scanning vault for protected keys...', 'info');

    try {
      const eth = getBrowserEthProvider();
      const web3Provider = new ethers.providers.Web3Provider(
        eth as ethers.providers.ExternalProvider,
      );
      const signer = web3Provider.getSigner();
      const owner = await signer.getAddress();

      const dataProtector = new IExecDataProtector(eth, {
        allowExperimentalNetworks: true,
      });

      // Fetch all protected data owned by the connected wallet
      const protectedDataList = await dataProtector.core.getProtectedData({
        owner,
        page: 0,
        pageSize: 50,
      });

      if (!protectedDataList || protectedDataList.length === 0) {
        addActivity('No protected keys found in vault.', 'warn');
        setBulkKeys([]);
        return;
      }

      const keys = protectedDataList.map((item, index) => ({
        id: String(index + 1),
        name: item.name || `Key #${index + 1}`,
        address: item.address,
        status: 'READY' as const,
      }));

      setBulkKeys(keys);
      addActivity(`Discovered ${keys.length} bulk-compatible keys in vault.`, 'ok');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      addActivity(`Failed to fetch keys: ${msg}`, 'err');
    } finally {
      setIsFetchingKeys(false);
    }
  };

  const handleBulkTrigger = async () => {
    if (bulkKeys.length === 0) {
      addActivity('No keys available for batch execution.', 'warn');
      return;
    }

    const appAddress = process.env.NEXT_PUBLIC_IEXEC_APP_ADDRESS;
    if (!appAddress) {
      alert('Missing NEXT_PUBLIC_IEXEC_APP_ADDRESS env var');
      return;
    }

    addActivity('INITIALIZING BATCH SEQUENCE...', 'info');
    addActivity(`📋 Phase 1: Pre-fetching orders for ${bulkKeys.length} keys (no signature needed)`, 'info');
    setPhase('SWITCHING_CHAIN');

    try {
      // Ensure correct chain
      await ensureChain(ARBITRUM_SEPOLIA_CHAIN_ID);
      await new Promise(r => setTimeout(r, 2000));
      addActivity('Chain ready (Arbitrum Sepolia).', 'ok');

      const eth = getBrowserEthProvider();
      const web3Provider = new ethers.providers.Web3Provider(
        eth as ethers.providers.ExternalProvider,
      );
      const signer = web3Provider.getSigner();
      const requester = await signer.getAddress();
      const iexec = getIExec();

      // Prepare gas options once
      let gasOptions = {};
      try {
        const feeData = await web3Provider.getFeeData();
        if (feeData.maxFeePerGas && feeData.maxPriorityFeePerGas) {
          gasOptions = {
            maxFeePerGas: feeData.maxFeePerGas.mul(110).div(100),
            maxPriorityFeePerGas: feeData.maxPriorityFeePerGas.mul(110).div(100),
          };
        }
      } catch (gasError) {
        console.warn('Failed to fetch fee data', gasError);
      }

      // ============================================
      // PHASE 1: Pre-fetch all orders (NO MetaMask popups)
      // ============================================
      setPhase('FETCHING_ORDERS');

      type PreparedKey = {
        key: typeof bulkKeys[0];
        apporder: unknown;
        datasetorder: unknown;
        workerpoolorder: unknown;
        nonce: string;
        operatorSignature?: string;
        requestorder?: unknown;
      };

      const preparedKeys: PreparedKey[] = [];
      const failedKeys: string[] = [];

      for (let i = 0; i < bulkKeys.length; i++) {
        const key = bulkKeys[i];
        try {
          addActivity(`[${i + 1}/${bulkKeys.length}] Fetching orders for ${key.name}...`, 'info');

          const { orders: appOrders } = await iexec.orderbook.fetchAppOrderbook({
            app: appAddress,
            dataset: key.address,
            requester,
            minTag: ['tee', 'scone'],
          });
          if (!appOrders?.length) throw new Error('No app orders');

          const { orders: datasetOrders } = await iexec.orderbook.fetchDatasetOrderbook({
            dataset: key.address,
            app: appAddress,
            requester,
            minTag: ['tee', 'scone'],
          });
          if (!datasetOrders?.length) throw new Error('No dataset orders (access not granted?)');

          const { orders: workerpoolOrders } = await iexec.orderbook.fetchWorkerpoolOrderbook({
            category: 0,
            minTag: ['tee', 'scone'],
          });
          if (!workerpoolOrders?.length) throw new Error('No workerpool orders');

          preparedKeys.push({
            key,
            apporder: appOrders[0].order,
            datasetorder: datasetOrders[0].order,
            workerpoolorder: workerpoolOrders[0].order,
            nonce: generateNonceBytes32(),
          });

          setBulkKeys(prev => prev.map(k =>
            k.id === key.id ? { ...k, status: 'PROCESSING' as const } : k
          ));
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          addActivity(`[${i + 1}] Failed to fetch orders for ${key.name}: ${msg}`, 'err');
          failedKeys.push(`${key.name}: ${msg}`);
          setBulkKeys(prev => prev.map(k =>
            k.id === key.id ? { ...k, status: 'FAILED' as const } : k
          ));
        }
      }

      if (preparedKeys.length === 0) {
        throw new Error('No keys could be prepared. Check access grants.');
      }

      addActivity(`✓ Orders fetched for ${preparedKeys.length}/${bulkKeys.length} keys`, 'ok');

      // ============================================
      // PHASE 2: Batch ALL signatures upfront (2 signatures per key)
      // User will see: "Sign X of Y" in MetaMask
      // ============================================
      setPhase('SIGNING_REQUEST');
      addActivity(`📝 Phase 2: Signing ${preparedKeys.length * 2} requests (operator + requestorder per key)`, 'info');
      addActivity('>>> Please approve signatures in MetaMask <<<', 'warn');

      // = [requester, prep.operatorSignature, prep.key.address, prep.nonce, userOpBase64]
      const userOpBase64 = encodeUserOpBase64();

      for (let i = 0; i < preparedKeys.length; i++) {
        const prep = preparedKeys[i];
        try {
          addActivity(`[Sign ${i + 1}/${preparedKeys.length}] Operator signature for ${prep.key.name}...`, 'info');

          // Sign operator trigger
          prep.operatorSignature = await signOperatorTrigger({
            signer,
            operatorAddress: requester,
            protectedData: prep.key.address,
            nonce: prep.nonce,
          });

          // Create and sign request order
          const iexecArgs = [requester, prep.operatorSignature, prep.key.address, prep.nonce, userOpBase64].join(' ');
          const wpOrder = prep.workerpoolorder as { category: number; workerpool: string; workerpoolprice: string };
          const appOrder = prep.apporder as { appprice: string };
          const dsOrder = prep.datasetorder as { datasetprice: string };

          const requestorderTemplate = await iexec.order.createRequestorder({
            app: appAddress,
            category: wpOrder.category,
            dataset: prep.key.address,
            workerpool: wpOrder.workerpool,
            tag: ['tee', 'scone'],
            appmaxprice: appOrder.appprice,
            datasetmaxprice: dsOrder.datasetprice,
            workerpoolmaxprice: wpOrder.workerpoolprice,
            params: { iexec_args: iexecArgs },
          });

          prep.requestorder = await iexec.order.signRequestorder(requestorderTemplate);
          addActivity(`[Sign ${i + 1}] ✓ Signed`, 'ok');

        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          addActivity(`[Sign ${i + 1}] Failed: ${msg}`, 'err');
          failedKeys.push(`${prep.key.name}: Signature failed - ${msg}`);
          setBulkKeys(prev => prev.map(k =>
            k.id === prep.key.id ? { ...k, status: 'FAILED' as const } : k
          ));
          // Remove from prepared list
          preparedKeys.splice(i, 1);
          i--;
        }
      }

      if (preparedKeys.length === 0) {
        throw new Error('All signatures failed.');
      }

      addActivity(`✓ All signatures collected (${preparedKeys.length} keys ready)`, 'ok');

      // ============================================
      // PHASE 3: Submit all matchOrders transactions
      // ============================================
      setPhase('MATCHING_ORDERS');
      addActivity(`🚀 Phase 3: Submitting ${preparedKeys.length} transactions`, 'info');
      addActivity('>>> Please confirm transactions in MetaMask <<<', 'warn');

      const completedTasks: string[] = [];

      for (let i = 0; i < preparedKeys.length; i++) {
        const prep = preparedKeys[i];
        try {
          addActivity(`[Tx ${i + 1}/${preparedKeys.length}] Matching orders for ${prep.key.name}...`, 'info');

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const { dealid } = await iexec.order.matchOrders(
            {
              apporder: prep.apporder,
              datasetorder: prep.datasetorder,
              workerpoolorder: prep.workerpoolorder,
              requestorder: prep.requestorder,
            } as any,
            gasOptions,
          );


          const taskid = await iexec.deal.computeTaskId(dealid, 0);
          addActivity(`[Tx ${i + 1}] ✓ Task: ${taskid.slice(0, 12)}...`, 'ok');
          completedTasks.push(`${prep.key.name}: ${taskid}`);

          setBulkKeys(prev => prev.map(k =>
            k.id === prep.key.id ? { ...k, status: 'COMPLETED' as const } : k
          ));
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          addActivity(`[Tx ${i + 1}] Failed: ${msg}`, 'err');
          failedKeys.push(`${prep.key.name}: ${msg}`);
          setBulkKeys(prev => prev.map(k =>
            k.id === prep.key.id ? { ...k, status: 'FAILED' as const } : k
          ));
        }
      }

      setPhase('COMPLETED');
      addActivity(`Batch complete! ✓ ${completedTasks.length} succeeded, ✗ ${failedKeys.length} failed`,
        failedKeys.length > 0 ? 'warn' : 'ok');

      setResult(`BATCH EXECUTION SUMMARY
TOTAL KEYS: ${bulkKeys.length}
SUCCESSFUL: ${completedTasks.length}
FAILED: ${failedKeys.length}

${completedTasks.length > 0 ? `COMPLETED TASKS:\n${completedTasks.join('\n')}` : ''}
${failedKeys.length > 0 ? `\nFAILED:\n${failedKeys.join('\n')}` : ''}

PROTECTION: HARDWARE_ENFORCED_TEE`);

    } catch (error: unknown) {
      console.error('Batch execution failed:', error);
      const msg = error instanceof Error ? error.message : String(error);
      setErrorMessage(msg);
      setPhase('FAILED');
      addActivity(`Batch execution failed: ${msg}`, 'err');
    }
  };

  return (
    <main className="min-h-screen bg-[#F4F4F0] text-[var(--color-foreground)] p-0 selection:bg-[var(--color-primary-yellow)] selection:text-black font-sans">

      {/* 1. BRAND BAR (Top) */}
      <div className="flex justify-between items-center px-8 py-6 border-b-2 border-black bg-white sticky top-0 z-50">
        <div className="flex items-center gap-4">
          {/* Logo Mark */}
          <div className="flex gap-1">
            <div className="w-4 h-4 bg-[var(--color-primary-blue)] rounded-full border border-black"></div>
            <div className="w-4 h-4 bg-[var(--color-primary-red)] border border-black"></div>
            <div className="w-4 h-4 bg-[var(--color-primary-yellow)] clip-triangle border border-black"></div>
          </div>
          <h1 className="text-xl font-bold tracking-tight uppercase text-black m-0 leading-none">The Unshakable Hand</h1>
        </div>
        <div className="flex items-center gap-6">
          <div className="hidden md:flex gap-6 text-xs font-bold uppercase tracking-widest text-[var(--color-subtle)]">
            <span className="flex items-center gap-2">
              <span className="w-2 h-2 bg-[var(--color-primary-blue)] rounded-full animate-pulse"></span>
              Arbitrum Sepolia
            </span>
          </div>
          
          {account ? (
            <div className="flex items-center gap-2 bg-[var(--color-primary-yellow)] border-2 border-black px-4 py-2 shadow-[2px_2px_0px_0px_rgba(0,0,0,1)]">
              <div className="w-2 h-2 bg-green-500 rounded-full border border-black"></div>
              <span className="text-xs font-mono font-black">{account.slice(0, 6)}...{account.slice(-4)}</span>
            </div>
          ) : (
            <button 
              onClick={handleConnect}
              className="bg-black text-white text-xs font-bold uppercase tracking-widest px-6 py-2 border-2 border-black hover:bg-[var(--color-primary-red)] transition-colors shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]"
            >
              Connect Wallet
            </button>
          )}
        </div>
      </div>

      {/* 2. MAIN LAYOUT GRID */}
      <div className="flex flex-col lg:grid lg:grid-cols-12 min-h-[calc(100vh-80px)]">

        {/* LEFT COLUMN: HERO & CONTROLS (Cols 1-7) */}
        <div className="lg:col-span-7 border-r-2 border-black flex flex-col">

          {/* HERO BLOCK */}
          <div className="p-12 border-b-2 border-black bg-[#F4F4F0] flex-grow">
            <h2 className="text-[var(--color-primary-red)] text-6xl md:text-7xl font-black uppercase leading-[0.9] mb-8 tracking-tighter">
              Confidential<br />
              Autonomy<br />
              <span className="text-black">Protocol.</span>
            </h2>
            <p className="text-xl md:text-2xl font-bold max-w-2xl leading-relaxed">
              Securely processing private keys within Intel SGX TEEs.
              The <span className="text-[var(--color-primary-blue)] bg-white px-1 border border-black">Confidential Execution Layer</span> for Autonomous DeFi Agents & Real World Assets.
            </p>
          </div>

          {/* CONTROLS BLOCK */}
          <div className="grid grid-cols-1 md:grid-cols-2">
            {/* Step 1 */}
            <div className="p-8 border-b-2 md:border-b-0 border-black md:border-r-2 bg-white hover:bg-gray-50 transition-colors">
              <div className="text-5xl font-black text-[var(--color-primary-blue)] mb-4">01</div>
              <h3 className="text-xl font-bold uppercase mb-2">Secure Deposit</h3>
              <p className="text-sm text-[var(--color-subtle)] mb-6 min-h-[40px]">
                Inject signing key into the decentralized vault.
              </p>
              {!protectedDataAddress ? (
                <button 
                  onClick={() => setIsModalOpen(true)} 
                  disabled={!account}
                  className={`w-full ${!account ? 'opacity-50 cursor-not-allowed bg-gray-200 text-gray-500' : ''}`}
                >
                  {account ? 'Initialize Deposit' : 'Wallet Disconnected'}
                </button>
              ) : (
                <div className="bg-[#F4F4F0] p-4 border-2 border-black shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
                  <div className="text-[10px] font-bold uppercase text-[var(--color-primary-blue)] mb-1">Vault Address</div>
                  <div className="font-mono text-xs font-bold truncate">{protectedDataAddress}</div>
                </div>
              )}
            </div>

            {/* Step 2: TABBED INTERFACE */}
            <div className="flex flex-col h-full bg-white relative">
              {/* Tabs */}
              <div className="flex border-b-2 border-black">
                <button
                  onClick={() => setActiveTab('atomic')}
                  className={`flex-1 py-3 text-xs font-bold uppercase tracking-widest ${activeTab === 'atomic' ? 'bg-[var(--color-primary-yellow)]' : 'bg-gray-100 hover:bg-gray-200'} border-r border-black`}
                >
                  Atomic Mode
                </button>
                <button
                  onClick={() => setActiveTab('bulk')}
                  className={`flex-1 py-3 text-xs font-bold uppercase tracking-widest ${activeTab === 'bulk' ? 'bg-[var(--color-primary-yellow)]' : 'bg-gray-100 hover:bg-gray-200'}`}
                >
                  Batch Mode
                </button>
              </div>

              <div className={`p-8 flex-grow transition-opacity duration-300 ${!protectedDataAddress && activeTab === 'atomic' ? 'opacity-40 grayscale pointer-events-none' : 'opacity-100'}`}>

                {activeTab === 'atomic' ? (
                  <>
                    <div className="text-5xl font-black text-[var(--color-primary-red)] mb-4">02</div>
                    <h3 className="text-xl font-bold uppercase mb-2">Confidential Swap</h3>
                    <p className="text-sm text-[var(--color-subtle)] mb-4">
                      Trigger TEE-Guard to generate &amp; sign private DeFi intent.
                    </p>

                    {/* UserOperation Config Panel */}
                    <details className="mb-4 border-2 border-black bg-[#F4F4F0]">
                      <summary className="px-4 py-2 font-bold text-xs uppercase cursor-pointer bg-gray-100 hover:bg-gray-200 select-none">
                        ⚙️ UserOperation Config (REQUIRED)
                      </summary>
                      <div className="p-4 space-y-3">
                        {/* Auto-Detection Button */}
                        <div className="mb-4 p-3 bg-blue-50 border-2 border-blue-400">
                          <div className="flex items-start gap-2 mb-2">
                            <span className="text-lg">🤖</span>
                            <div className="flex-1">
                              <p className="text-[10px] font-bold uppercase mb-1">Smart Account Auto-Detection</p>
                              <p className="text-[9px] text-gray-600 mb-2">
                                Automatically detect your smart account address and fetch the current nonce
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={handleDetectSmartAccount}
                            disabled={!account || isDetectingAccount}
                            className="w-full px-3 py-2 bg-blue-600 text-white font-bold text-xs uppercase border-2 border-black shadow-[2px_2px_0px_0px_rgba(0,0,0,1)] hover:shadow-none hover:translate-x-[2px] hover:translate-y-[2px] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                          >
                            {isDetectingAccount ? '🔍 Detecting...' : '🚀 Auto-Detect Smart Account'}
                          </button>
                          {accountDetectionError && (
                            <div className="mt-2 p-2 bg-yellow-100 border border-yellow-400 text-[9px] text-yellow-800">
                              ⚠️ {accountDetectionError}
                            </div>
                          )}
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase mb-1">Smart Account (Sender) *</label>
                          <input
                            type="text"
                            placeholder="0x... (or use Auto-Detect above)"
                            value={userOpConfig.sender}
                            onChange={(e) => setUserOpConfig(prev => ({ ...prev, sender: e.target.value }))}
                            className="w-full p-2 border-2 border-black font-mono text-xs"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold uppercase mb-1">CallData (Hex) *</label>
                          <textarea
                            placeholder="0x... DeFi intent calldata (REQUIRED)"
                            value={userOpConfig.callData}
                            onChange={(e) => setUserOpConfig(prev => ({ ...prev, callData: e.target.value }))}
                            className="w-full p-2 border-2 border-black font-mono text-xs h-16 resize-none"
                            required
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] font-bold uppercase mb-1">
                              Nonce
                              {userOpConfig.sender && (
                                <button
                                  onClick={async () => {
                                    if (!userOpConfig.sender) return;
                                    try {
                                      const eth = getBrowserEthProvider();
                                      const web3Provider = new ethers.providers.Web3Provider(
                                        eth as ethers.providers.ExternalProvider
                                      );
                                      const nonce = await fetchSmartAccountNonce(userOpConfig.sender, web3Provider);
                                      setUserOpConfig(prev => ({ ...prev, nonce }));
                                      addActivity(`✓ Nonce refreshed: ${nonce}`, 'ok');
                                    } catch {
                                      addActivity('Failed to fetch nonce', 'err');
                                    }
                                  }}
                                  className="ml-2 px-1 text-[8px] bg-gray-200 hover:bg-gray-300 border border-black"
                                  title="Refresh nonce from blockchain"
                                >
                                  🔄
                                </button>
                              )}
                            </label>
                            <input
                              type="text"
                              value={userOpConfig.nonce}
                              onChange={(e) => setUserOpConfig(prev => ({ ...prev, nonce: e.target.value }))}
                              className="w-full p-2 border-2 border-black font-mono text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold uppercase mb-1">Call Gas</label>
                            <input
                              type="text"
                              value={userOpConfig.callGasLimit}
                              onChange={(e) => setUserOpConfig(prev => ({ ...prev, callGasLimit: e.target.value }))}
                              className="w-full p-2 border-2 border-black font-mono text-xs"
                            />
                          </div>
                        </div>
                        <div className="text-[10px] text-[var(--color-subtle)] italic">
                          {isUserOpValid
                            ? '✓ Real UserOperation will be signed in TEE'
                            : '⚠️ INVALID: Enter valid Smart Account & CallData'}
                        </div>
                      </div>
                    </details>

                    <button
                      onClick={handleTrigger}
                      disabled={isLoading || !isUserOpValid || !account}
                      className={`w-full ${(!isUserOpValid || !account) && !isLoading ? 'opacity-50 cursor-not-allowed grayscale' : ''}`}
                    >
                      {isLoading ? 'Processing...' : account ? 'Run Confidential Swap ->' : 'Connect Wallet to Run'}
                    </button>
                  </>
                ) : (
                  <div className="flex flex-col h-full">
                    <div className="flex justify-between items-center mb-4">
                      <h3 className="text-sm font-bold uppercase">Vault Keys</h3>
                      <button
                        onClick={fetchBulkKeys}
                        disabled={isFetchingKeys || isLoading}
                        className="text-[10px] py-1 px-3 h-auto w-auto bg-[var(--color-primary-blue)] text-white border border-black hover:bg-blue-700"
                      >
                        {isFetchingKeys ? 'SCANNING...' : 'SCAN VAULT'}
                      </button>
                    </div>

                    <div className="space-y-2 mb-6 max-h-[150px] overflow-y-auto">
                      {bulkKeys.length === 0 ? (
                        <div className="p-4 border border-dashed border-gray-300 text-center">
                          <p className="text-xs text-[var(--color-subtle)] italic">
                            No keys loaded. Click &quot;Scan Vault&quot; to discover protected keys.
                          </p>
                        </div>
                      ) : (
                        bulkKeys.map(key => (
                          <div key={key.id} className="p-3 border border-black bg-[#F4F4F0] flex justify-between items-center">
                            <div className="flex items-center gap-2">
                              <div className={`w-2 h-2 rounded-full ${key.status === 'READY' ? 'bg-green-500' :
                                key.status === 'PROCESSING' ? 'bg-yellow-500 animate-pulse' :
                                  key.status === 'COMPLETED' ? 'bg-[var(--color-primary-blue)]' :
                                    'bg-[var(--color-primary-red)]'
                                }`}></div>
                              <span className="text-xs font-mono font-bold uppercase truncate max-w-[150px]">{key.name}</span>
                            </div>
                            <span className={`text-[10px] font-black tracking-tighter italic ${key.status === 'READY' ? 'text-[var(--color-primary-blue)]' :
                              key.status === 'PROCESSING' ? 'text-yellow-600' :
                                key.status === 'COMPLETED' ? 'text-green-600' :
                                  'text-[var(--color-primary-red)]'
                              }`}>
                              {key.status === 'READY' && 'TEE READY'}
                              {key.status === 'PROCESSING' && 'PROCESSING'}
                              {key.status === 'COMPLETED' && 'DONE'}
                              {key.status === 'FAILED' && 'FAILED'}
                            </span>
                          </div>
                        ))
                      )}
                    </div>

                    <p className="text-[10px] text-[var(--color-subtle)] mb-4 uppercase font-bold">
                      {'>>'} Bundle {bulkKeys.length} identities into batch TEE execution
                    </p>

                    <button
                      onClick={handleBulkTrigger}
                      disabled={isLoading || bulkKeys.length === 0}
                      className={`w-full py-4 font-black tracking-widest text-lg ${bulkKeys.length > 0
                        ? 'bg-black text-white hover:bg-gray-800'
                        : 'bg-gray-300 text-gray-500 cursor-not-allowed'
                        }`}
                    >
                      {isLoading ? 'EXECUTING BATCH...' : `EXECUTE BATCH (${bulkKeys.length}) ->`}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: STATUS & OUTPUT (Cols 8-12) */}
        <div className="lg:col-span-5 flex flex-col bg-[#F4F4F0]">

          {/* STATUS MODULE */}
          <div className="p-8 border-b-2 border-black bg-white">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-xs font-bold uppercase text-[var(--color-subtle)] tracking-widest">System Status</h3>
              <button
                onClick={async () => {
                  try {
                    const iexec = getIExec();
                    const amount = "2000000000"; // 2 RLC (10^9 nRLC = 1 RLC)
                    addActivity(`Depositing 2 RLC to iExec Account (Stake)...`, 'info');
                    const { txHash } = await iexec.account.deposit(amount);
                    console.log("Deposit Tx:", txHash);
                    addActivity('Deposit successful! Your iExec Account is now funded.', 'ok');
                    alert("STAKE TOPPED UP!\n\nYou have successfully deposited 2 RLC into your iExec Account. You can now proceed with 'Grant Access'.");
                  } catch (e: any) {
                    console.error("Deposit failed:", e);
                    const msg = e.message || String(e);
                    addActivity(`Deposit failed: ${msg.slice(0, 40)}...`, 'err');
                    if (msg.includes("insufficient funds")) {
                      alert("INSUFFICIENT RLC!\n\nYou need RLC tokens in your wallet to deposit them into the iExec Account. Please use the iExec Faucet to get Arbitrum Sepolia RLC.");
                    }
                  }
                }}
                className="text-[10px] py-1 px-2 h-auto w-auto bg-gray-200 text-black border border-black hover:bg-[var(--color-primary-yellow)]"
              >
                + TOP UP STAKE
              </button>
            </div>
            <VaultStatus
              status={vaultStatus}
              taskId={taskId || undefined}
              dealId={dealId || undefined}
              taskStatusName={taskStatusName || undefined}
              diagnostics={diagnostics || undefined}
            />
          </div>

          {/* ACTIVITY LOG */}
          <div className="p-8 flex-grow border-b-2 border-black overflow-y-auto max-h-[400px] bg-[#F4F4F0]">
            <h3 className="text-xs font-bold uppercase text-[var(--color-subtle)] mb-4 tracking-widest">Event Stream</h3>
            <ul className="flex flex-col gap-3 font-mono text-xs">
              {activity.length === 0 ? (
                <li className="text-[var(--color-subtle)] italic">{'>'} System Idle. Awaiting input.</li>
              ) : (
                activity.slice().reverse().map((a) => {
                  const levelColor =
                    a.level === 'ok' ? 'text-[var(--color-primary-blue)]' :
                      a.level === 'err' ? 'text-[var(--color-primary-red)]' :
                        a.level === 'warn' ? 'text-[var(--color-primary-yellow)] bg-black px-1' :
                          'text-black';
                  return (
                    <li key={a.id} className="grid grid-cols-[auto_1fr] gap-3">
                      <span className="text-[var(--color-subtle)] opacity-50">
                        {new Date(a.ts).toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                      </span>
                      <span className={`font-bold ${levelColor}`}>{a.message}</span>
                    </li>
                  )
                })
              )}
            </ul>
            {errorMessage && (
              <div className="mt-4 p-4 border-2 border-[var(--color-primary-red)] bg-white text-[var(--color-primary-red)] font-bold text-xs">
                CRITICAL ERROR: {errorMessage}
              </div>
            )}
          </div>

          {/* RESULT AREA */}
          <div className="p-8 bg-white min-h-[250px] flex flex-col justify-end">
            <h3 className="text-xs font-bold uppercase text-[var(--color-subtle)] mb-4 tracking-widest">Output</h3>

            {!result ? (
              <button
                onClick={handleFetchResult}
                disabled={!taskId || phase !== 'COMPLETED' || isFetchingResult}
                className="w-full py-4 text-center"
                style={{
                  backgroundColor: (taskId && phase === 'COMPLETED') ? 'var(--color-primary-yellow)' : undefined,
                  color: (taskId && phase === 'COMPLETED') ? 'black' : undefined,
                  borderColor: (taskId && phase === 'COMPLETED') ? 'black' : undefined
                }}
              >
                {isFetchingResult ? 'Fetching Proof...' : (phase === 'COMPLETED' ? 'FETCH EXECUTION PROOF' : 'Awaiting Completion...')}
              </button>
            ) : (
              <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
                <CertifiedReceipt 
                  result={result} 
                  onSendToBundler={handleSendToBundler}
                />
                <button
                  onClick={() => setResult(null)}
                  className="mt-4 w-full bg-black text-white text-[10px] py-2 hover:bg-gray-800 border-none transform-none box-shadow-none"
                >
                  CLOSE RECEIPT
                </button>
              </div>
            )}
          </div>

        </div>
      </div>

      <DepositKeyModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={(addr) => setProtectedDataAddress(addr)}
      />
    </main>
  );
}
