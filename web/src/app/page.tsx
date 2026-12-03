"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useChainId,
  useSwitchChain,
  useReadContract,
  useWriteContract,
  usePublicClient,
} from "wagmi";
import {
  Address,
  Hex,
  formatEther,
  formatUnits,
  keccak256,
  parseEther,
  parseUnits,
  toHex,
  zeroAddress,
} from "viem";
import {
  ShieldCheck,
  Sparkles,
  Coins,
  Scale,
  Flame,
  Wallet,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  Lock,
  Cpu,
  Gift,
  RefreshCw,
  FileCode2,
  Globe,
} from "lucide-react";
import {
  ESCROW_ABI,
  ERC20_ABI,
  JUDGE_FAUCET_ABI,
  STAKING_ABI,
  getContractsForChain,
  isChainDeployed,
} from "@/lib/contracts";
import type { AIVerificationResponse } from "./api/verify/route";

type Lang = "en" | "tr";
type TabKey = "escrow" | "create" | "staking" | "sandbox";

interface ParsedDeal {
  id: number;
  client: Address;
  provider: Address;
  paymentToken: Address;
  amount: bigint;
  specHash: Hex;
  title: string;
  specification: string;
  deliverableHash: Hex;
  deliverableText: string;
  deadline: number;
  minAiScore: number;
  aiScore: number;
  aiEvaluated: boolean;
  aiReportURI: string;
  status: number;
}

const STATUS_LABELS: Record<Lang, string[]> = {
  en: ["None", "Funded", "Submitted", "Disputed", "Released", "Refunded"],
  tr: [
    "Yok",
    "Fonlandı",
    "Teslim Edildi",
    "İtirazda",
    "Ödeme Aktarıldı",
    "İade Edildi",
  ],
};

const COPY = {
  en: {
    subtitle: "AI-Verified Onchain Escrow & Real Yield Arbitration",
    connect: "Connect Wallet",
    disconnect: "Disconnect",
    faucetBtn: "Judge Faucet (+2,500 VPACT & 1,000 USDC)",
    tabs: {
      escrow: "Active Escrows",
      create: "New Escrow Deal",
      staking: "$VPACT Real Yield & Jury",
      sandbox: "Live AI Oracle Sandbox",
    },
    stats: {
      staked: "Total $VPACT Staked",
      usdcYield: "Real Yield Distributed (USDC)",
      burned: "$VPACT Permanently Burned",
      yourDiscount: "Your Protocol Fee Tier",
    },
    discountActive: "0.50% (50% Staker Discount)",
    discountStandard: "1.00% (Stake 500 VPACT for 0.50%)",
  },
  tr: {
    subtitle: "AI-Doğrulamalı Zincir Üstü Emanet ve Gerçek Gelir Protokolü",
    connect: "Cüzdan Bağla",
    disconnect: "Çıkış",
    faucetBtn: "Test Musluğu (+2.500 VPACT & 1.000 USDC)",
    tabs: {
      escrow: "Aktif Emanetler",
      create: "Yeni Emanet Oluştur",
      staking: "$VPACT Staking & Hakemlik",
      sandbox: "Canlı AI Doğrulama Testi",
    },
    stats: {
      staked: "Toplam Stake Edilen $VPACT",
      usdcYield: "Dağıtılan Gerçek Gelir (USDC)",
      burned: "Kalıcı Yakılan $VPACT",
      yourDiscount: "Komisyon Oranınız",
    },
    discountActive: "%0.50 (%50 Staker İndirimi Aktif)",
    discountStandard: "%1.00 (%0.50 için 500 VPACT Stake Edin)",
  },
};

const PRESET_TEMPLATES = [
  {
    name: "ERC-4337 Paymaster SDK (Pass Demo)",
    title: "Build TypeScript SDK for Base ERC-4337 Gas Paymaster",
    spec: "Deliver a TypeScript module exporting sponsorUserOperation() with viem types, fallback error handling, and unit test suite covering valid sponsorship and signature verification.",
    goodDeliverable: `Repository PR: https://github.com/veripact-labs/paymaster-sdk/pull/14\n\nexport async function sponsorUserOperation(userOp: UserOperation, entryPoint: Address) {\n  if (!userOp.sender) throw new Error("Invalid sender");\n  return await verifyAndSignPaymasterData(userOp, entryPoint);\n}\n\nUnit Test Suite (12/12 passed): expect(result.paymasterAndData).toMatch(/^0x/); verified signature recovery & gas limits.`,
    weakDeliverable: `Here is a rough draft of the file, I will add unit tests and viem types later next week.`,
  },
  {
    name: "Autonomous Trading Agent Webhook (Audit)",
    title: "Implement Signed Webhook Receiver for Arbitrum Perp Signals",
    spec: "Create an HMAC-verified webhook handler validating timestamp replay windows (<60s), parsing JSON order payloads, and logging rejected signatures with unit test assertions.",
    goodDeliverable: `Artifact: https://github.com/veripact-labs/arb-agent-hook/commit/8a91f2\n\nexport function verifyWebhook(payload: string, sig: string, ts: number) {\n  if (Math.abs(Date.now()/1000 - ts) > 60) throw new Error("Replay window exceeded");\n  const expected = createHmac("sha256", SECRET).update(ts + "." + payload).digest("hex");\n  assert(timingSafeEqual(Buffer.from(sig), Buffer.from(expected)));\n}\n\nTests passed: replay protection verified, invalid HMAC rejected with 401.`,
    weakDeliverable: `Webhook endpoint receives POST JSON body and prints it to console.`,
  },
];

function shortAddr(addr?: string) {
  if (!addr) return "";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

export default function VeriPactApp() {
  const [lang, setLang] = useState<Lang>("en");
  const [activeTab, setActiveTab] = useState<TabKey>("sandbox");
  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [txError, setTxError] = useState<string | null>(null);

  const t = COPY[lang];

  const { address, isConnected } = useAccount();
  const { connect, connectors } = useConnect();
  const { disconnect } = useDisconnect();
  const chainId = useChainId();
  const { switchChain } = useSwitchChain();
  const publicClient = usePublicClient();
  const { writeContractAsync, isPending: isWriting } = useWriteContract();

  const contracts = useMemo(() => getContractsForChain(chainId), [chainId]);
  const deployed = useMemo(() => isChainDeployed(chainId), [chainId]);

  // Protocol & User Reads
  const { data: totalStakedRaw, refetch: refetchStaking } = useReadContract({
    address: contracts.RealYieldStaking,
    abi: STAKING_ABI,
    functionName: "totalStaked",
    query: { enabled: deployed },
  });

  const { data: usdcDistributedRaw } = useReadContract({
    address: contracts.RealYieldStaking,
    abi: STAKING_ABI,
    functionName: "totalDistributed",
    args: [contracts.MockUSDC],
    query: { enabled: deployed && contracts.MockUSDC !== zeroAddress },
  });

  const { data: totalBurnedRaw, refetch: refetchBurned } = useReadContract({
    address: contracts.PactToken,
    abi: ERC20_ABI,
    functionName: "totalBurned",
    query: { enabled: deployed },
  });

  const { data: userPactBal, refetch: refetchBalances } = useReadContract({
    address: contracts.PactToken,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [address ?? zeroAddress],
    query: { enabled: deployed && !!address },
  });

  const { data: userUsdcBal } = useReadContract({
    address: contracts.MockUSDC,
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [address ?? zeroAddress],
    query: { enabled: deployed && !!address },
  });

  const { data: userStakedRaw } = useReadContract({
    address: contracts.RealYieldStaking,
    abi: STAKING_ABI,
    functionName: "stakedBalance",
    args: [address ?? zeroAddress],
    query: { enabled: deployed && !!address },
  });

  const { data: hasDiscount } = useReadContract({
    address: contracts.RealYieldStaking,
    abi: STAKING_ABI,
    functionName: "hasFeeDiscount",
    args: [address ?? zeroAddress],
    query: { enabled: deployed && !!address },
  });

  const { data: isJuror } = useReadContract({
    address: contracts.RealYieldStaking,
    abi: STAKING_ABI,
    functionName: "isEligibleJuror",
    args: [address ?? zeroAddress],
    query: { enabled: deployed && !!address },
  });

  const { data: earnedUsdcRaw } = useReadContract({
    address: contracts.RealYieldStaking,
    abi: STAKING_ABI,
    functionName: "earned",
    args: [address ?? zeroAddress, contracts.MockUSDC],
    query: { enabled: deployed && !!address },
  });

  const { data: earnedEthRaw } = useReadContract({
    address: contracts.RealYieldStaking,
    abi: STAKING_ABI,
    functionName: "earned",
    args: [address ?? zeroAddress, zeroAddress],
    query: { enabled: deployed && !!address },
  });

  const { data: nextDealIdRaw, refetch: refetchNextDealId } = useReadContract({
    address: contracts.VeriPactEscrow,
    abi: ESCROW_ABI,
    functionName: "nextDealId",
    query: { enabled: deployed },
  });

  // Load On-Chain Deals
  const [deals, setDeals] = useState<ParsedDeal[]>([]);
  const [loadingDeals, setLoadingDeals] = useState(false);

  const loadDeals = async () => {
    if (!deployed || !publicClient || !nextDealIdRaw) {
      setDeals([]);
      return;
    }
    setLoadingDeals(true);
    try {
      const count = Number(nextDealIdRaw);
      const loaded: ParsedDeal[] = [];
      for (let i = count - 1; i >= 1 && loaded.length < 15; i--) {
        const raw = await publicClient.readContract({
          address: contracts.VeriPactEscrow,
          abi: ESCROW_ABI,
          functionName: "getDeal",
          args: [BigInt(i)],
        });
        let title = `Escrow Deal #${i}`;
        let specification = raw.metadataURI;
        try {
          const parsedMeta = JSON.parse(raw.metadataURI);
          title = parsedMeta.title || title;
          specification = parsedMeta.specification || raw.metadataURI;
        } catch {
          // plain string URI
        }
        loaded.push({
          id: i,
          client: raw.client,
          provider: raw.provider,
          paymentToken: raw.paymentToken,
          amount: raw.amount,
          specHash: raw.specHash,
          title,
          specification,
          deliverableHash: raw.deliverableHash,
          deliverableText: raw.deliverableURI,
          deadline: Number(raw.deadline),
          minAiScore: Number(raw.minAiScore),
          aiScore: Number(raw.aiScore),
          aiEvaluated: raw.aiEvaluated,
          aiReportURI: raw.aiReportURI,
          status: Number(raw.status),
        });
      }
      setDeals(loaded);
    } catch {
      // ignore transient RPC errors
    } finally {
      setLoadingDeals(false);
    }
  };

  useEffect(() => {
    loadDeals();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deployed, chainId, nextDealIdRaw]);

  const refreshAll = () => {
    refetchStaking();
    refetchBurned();
    refetchBalances();
    refetchNextDealId();
    loadDeals();
  };

  // Create Deal Form State
  const [providerInput, setProviderInput] = useState(
    "0x70997970C51812dc3A010C7d01b50e0d17dc79C8"
  );
  const [assetChoice, setAssetChoice] = useState<"USDC" | "VPACT" | "ETH">(
    "USDC"
  );
  const [amountInput, setAmountInput] = useState("250");
  const [minScoreInput, setMinScoreInput] = useState("85");
  const [dealTitle, setDealTitle] = useState(PRESET_TEMPLATES[0].title);
  const [dealSpec, setDealSpec] = useState(PRESET_TEMPLATES[0].spec);

  // Deliverable & AI Audit Modal/Inline State
  const [deliverableInputs, setDeliverableInputs] = useState<
    Record<number, string>
  >({});
  const [aiReports, setAiReports] = useState<
    Record<number, AIVerificationResponse>
  >({});
  const [verifyingDealId, setVerifyingDealId] = useState<number | null>(null);

  // Staking Form State
  const [stakeInput, setStakeInput] = useState("1000");
  const [unstakeInput, setUnstakeInput] = useState("500");

  // Sandbox Interactive State (Zero-Wallet Instant Demo)
  const [sandboxTitle, setSandboxTitle] = useState(PRESET_TEMPLATES[0].title);
  const [sandboxSpec, setSandboxSpec] = useState(PRESET_TEMPLATES[0].spec);
  const [sandboxDeliv, setSandboxDeliv] = useState(
    PRESET_TEMPLATES[0].goodDeliverable
  );
  const [sandboxLoading, setSandboxLoading] = useState(false);
  const [sandboxResult, setSandboxResult] =
    useState<AIVerificationResponse | null>(null);

  const runSandboxVerification = async () => {
    setSandboxLoading(true);
    setTxError(null);
    try {
      const specHash = keccak256(toHex(sandboxSpec));
      const deliverableHash = keccak256(toHex(sandboxDeliv));
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId: 101,
          chainId: chainId || 84532,
          escrowAddress:
            contracts.VeriPactEscrow !== zeroAddress
              ? contracts.VeriPactEscrow
              : "0x5FC8d32690cc91D4c39d9d3abcBD16989F875707",
          specHash,
          deliverableHash,
          specification: `${sandboxTitle}\n${sandboxSpec}`,
          deliverable: sandboxDeliv,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification failed");
      setSandboxResult(data);
    } catch (e: unknown) {
      setTxError(e instanceof Error ? e.message : "Sandbox error");
    } finally {
      setSandboxLoading(false);
    }
  };

  // On-Chain Actions
  const handleClaimFaucet = async () => {
    setTxError(null);
    setTxStatus(
      lang === "tr"
        ? "Test token paketi talep ediliyor..."
        : "Claiming Judge Starter Pack..."
    );
    try {
      const hash = await writeContractAsync({
        address: contracts.JudgeFaucet,
        abi: JUDGE_FAUCET_ABI,
        functionName: "claimStarterPack",
      });
      await publicClient?.waitForTransactionReceipt({ hash });
      setTxStatus(
        lang === "tr"
          ? "2.500 VPACT + 1.000 USDC cüzdanınıza aktarıldı!"
          : "2,500 VPACT + 1,000 USDC credited to your wallet!"
      );
      refreshAll();
    } catch (e: unknown) {
      setTxStatus(null);
      setTxError(e instanceof Error ? e.message.split("\n")[0] : "Tx failed");
    }
  };

  const handleStake = async () => {
    if (!address) return;
    setTxError(null);
    try {
      const amt = parseEther(stakeInput || "0");
      setTxStatus(
        lang === "tr" ? "1/2 VPACT harcama izni veriliyor..." : "1/2 Approving VPACT..."
      );
      const appHash = await writeContractAsync({
        address: contracts.PactToken,
        abi: ERC20_ABI,
        functionName: "approve",
        args: [contracts.RealYieldStaking, amt],
      });
      await publicClient?.waitForTransactionReceipt({ hash: appHash });

      setTxStatus(
        lang === "tr" ? "2/2 VPACT stake ediliyor..." : "2/2 Staking VPACT..."
      );
      const stakeHash = await writeContractAsync({
        address: contracts.RealYieldStaking,
        abi: STAKING_ABI,
        functionName: "stake",
        args: [amt],
      });
      await publicClient?.waitForTransactionReceipt({ hash: stakeHash });
      setTxStatus(
        lang === "tr"
          ? "Stake işlemi tamamlandı! İndirim ve Gerçek Gelir aktif."
          : "Staked successfully! Fee discount & Real Yield active."
      );
      refreshAll();
    } catch (e: unknown) {
      setTxStatus(null);
      setTxError(e instanceof Error ? e.message.split("\n")[0] : "Stake failed");
    }
  };

  const handleWithdrawStake = async () => {
    setTxError(null);
    try {
      const amt = parseEther(unstakeInput || "0");
      setTxStatus(
        lang === "tr" ? "Stake çekiliyor..." : "Withdrawing staked VPACT..."
      );
      const hash = await writeContractAsync({
        address: contracts.RealYieldStaking,
        abi: STAKING_ABI,
        functionName: "withdraw",
        args: [amt],
      });
      await publicClient?.waitForTransactionReceipt({ hash });
      setTxStatus(lang === "tr" ? "VPACT cüzdana çekildi." : "Withdrawn!");
      refreshAll();
    } catch (e: unknown) {
      setTxStatus(null);
      setTxError(e instanceof Error ? e.message.split("\n")[0] : "Withdraw failed");
    }
  };

  const handleClaimYield = async () => {
    setTxError(null);
    try {
      setTxStatus(
        lang === "tr"
          ? "Biriken ETH & USDC gerçek gelirleri toplanıyor..."
          : "Claiming ETH & USDC Real Yield..."
      );
      const hash = await writeContractAsync({
        address: contracts.RealYieldStaking,
        abi: STAKING_ABI,
        functionName: "claimRewards",
      });
      await publicClient?.waitForTransactionReceipt({ hash });
      setTxStatus(
        lang === "tr"
          ? "Gerçek gelir ödülleri cüzdanınıza aktarıldı!"
          : "Real Yield rewards claimed!"
      );
      refreshAll();
    } catch (e: unknown) {
      setTxStatus(null);
      setTxError(e instanceof Error ? e.message.split("\n")[0] : "Claim failed");
    }
  };

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    setTxError(null);
    try {
      const tokenAddr =
        assetChoice === "ETH"
          ? zeroAddress
          : assetChoice === "USDC"
          ? contracts.MockUSDC
          : contracts.PactToken;
      const parsedAmt =
        assetChoice === "USDC"
          ? parseUnits(amountInput, 6)
          : parseEther(amountInput);

      if (tokenAddr !== zeroAddress) {
        setTxStatus(
          lang === "tr"
            ? `1/2 ${assetChoice} kontrat onayı veriliyor...`
            : `1/2 Approving ${assetChoice}...`
        );
        const appHash = await writeContractAsync({
          address: tokenAddr,
          abi: ERC20_ABI,
          functionName: "approve",
          args: [contracts.VeriPactEscrow, parsedAmt],
        });
        await publicClient?.waitForTransactionReceipt({ hash: appHash });
      }

      const metadataPayload = JSON.stringify({
        title: dealTitle,
        specification: dealSpec,
      });
      const specHash = keccak256(toHex(metadataPayload));
      const deadline = BigInt(Math.floor(Date.now() / 1000) + 7 * 86400);

      setTxStatus(
        lang === "tr"
          ? "2/2 Emanet kontratına fon kilitleniyor..."
          : "2/2 Locking funds in VeriPact Escrow..."
      );
      const createHash = await writeContractAsync({
        address: contracts.VeriPactEscrow,
        abi: ESCROW_ABI,
        functionName: "createDeal",
        args: [
          providerInput as Address,
          tokenAddr,
          parsedAmt,
          deadline,
          Number(minScoreInput),
          specHash,
          metadataPayload,
        ],
        value: tokenAddr === zeroAddress ? parsedAmt : 0n,
      });
      await publicClient?.waitForTransactionReceipt({ hash: createHash });
      setTxStatus(
        lang === "tr"
          ? "Emanet anlaşması başarıyla oluşturuldu!"
          : "Escrow deal created on-chain!"
      );
      refreshAll();
      setActiveTab("escrow");
    } catch (err: unknown) {
      setTxStatus(null);
      setTxError(
        err instanceof Error ? err.message.split("\n")[0] : "Create deal failed"
      );
    }
  };

  const handleSubmitDeliverable = async (dealId: number) => {
    const text =
      deliverableInputs[dealId] || PRESET_TEMPLATES[0].goodDeliverable;
    setTxError(null);
    try {
      setTxStatus(
        lang === "tr"
          ? "Teslimat kanıtı zincire kaydediliyor..."
          : "Submitting deliverable proof on-chain..."
      );
      const delivHash = keccak256(toHex(text));
      const hash = await writeContractAsync({
        address: contracts.VeriPactEscrow,
        abi: ESCROW_ABI,
        functionName: "submitDeliverable",
        args: [BigInt(dealId), delivHash, text],
      });
      await publicClient?.waitForTransactionReceipt({ hash });
      setTxStatus(
        lang === "tr"
          ? "Teslimat kaydedildi! Şimdi AI Doğrulamasını çalıştırabilirsiniz."
          : "Deliverable recorded! Ready for AI Oracle verification."
      );
      refreshAll();
    } catch (err: unknown) {
      setTxStatus(null);
      setTxError(
        err instanceof Error ? err.message.split("\n")[0] : "Submit failed"
      );
    }
  };

  const handleVerifyAndSettleAI = async (deal: ParsedDeal) => {
    setVerifyingDealId(deal.id);
    setTxError(null);
    try {
      setTxStatus(
        lang === "tr"
          ? "1/2 AI Oracle teslimatı denetliyor ve EIP-712 imzası üretiyor..."
          : "1/2 AI Oracle auditing deliverable & signing EIP-712 verdict..."
      );
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dealId: deal.id,
          chainId,
          escrowAddress: contracts.VeriPactEscrow,
          specHash: deal.specHash,
          deliverableHash: deal.deliverableHash,
          specification: `${deal.title}\n${deal.specification}`,
          deliverable: deal.deliverableText,
        }),
      });
      const report: AIVerificationResponse = await res.json();
      if (!res.ok) throw new Error("AI Oracle error");
      setAiReports((prev) => ({ ...prev, [deal.id]: report }));

      setTxStatus(
        lang === "tr"
          ? `2/2 AI Skoru (${report.score}/100) zincir üstünde doğrulanıyor...`
          : `2/2 Submitting signed AI Verdict (${report.score}/100) on-chain...`
      );
      const txHash = await writeContractAsync({
        address: contracts.VeriPactEscrow,
        abi: ESCROW_ABI,
        functionName: "verifyAndSettleWithAI",
        args: [
          BigInt(deal.id),
          report.score,
          report.reportURI,
          BigInt(report.sigDeadline),
          report.signature,
        ],
      });
      await publicClient?.waitForTransactionReceipt({ hash: txHash });
      setTxStatus(
        report.score >= deal.minAiScore
          ? lang === "tr"
            ? `AI Onayladı (${report.score}/100)! Ödeme aktarıldı ve komisyon $VPACT staker havuzuna dağıtıldı.`
            : `AI Passed (${report.score}/100)! Funds released & Real Yield distributed to $VPACT stakers.`
          : lang === "tr"
          ? `AI Skoru (${report.score}/100) barajın altında kaldı. Fonlar güvende, revizyon veya hakemlik bekleniyor.`
          : `AI Score (${report.score}/100) below threshold. Funds remain locked pending revision or dispute.`
      );
      refreshAll();
    } catch (err: unknown) {
      setTxStatus(null);
      setTxError(
        err instanceof Error
          ? err.message.split("\n")[0]
          : "AI Settlement failed"
      );
    } finally {
      setVerifyingDealId(null);
    }
  };

  const handleRaiseDispute = async (dealId: number) => {
    setTxError(null);
    try {
      setTxStatus(
        lang === "tr"
          ? "$VPACT Hakem Havuzuna itiraz açılıyor..."
          : "Escalating deal to $VPACT Juror Arbitration..."
      );
      const hash = await writeContractAsync({
        address: contracts.VeriPactEscrow,
        abi: ESCROW_ABI,
        functionName: "raiseDispute",
        args: [BigInt(dealId), "Manual arbitration requested by counterparty"],
      });
      await publicClient?.waitForTransactionReceipt({ hash });
      setTxStatus(
        lang === "tr"
          ? "İtiraz açıldı! >= 1.000 VPACT stake eden hakemler oy kullanabilir."
          : "Dispute opened! Eligible $VPACT jurors can now vote."
      );
      refreshAll();
    } catch (err: unknown) {
      setTxStatus(null);
      setTxError(
        err instanceof Error ? err.message.split("\n")[0] : "Dispute failed"
      );
    }
  };

  const handleVote = async (dealId: number, supportProvider: boolean) => {
    setTxError(null);
    try {
      setTxStatus(
        lang === "tr" ? "Hakem oyu gönderiliyor..." : "Casting juror vote..."
      );
      const hash = await writeContractAsync({
        address: contracts.VeriPactEscrow,
        abi: ESCROW_ABI,
        functionName: "castJurorVote",
        args: [BigInt(dealId), supportProvider],
      });
      await publicClient?.waitForTransactionReceipt({ hash });
      setTxStatus(
        lang === "tr" ? "Hakem oyunuz kaydedildi!" : "Juror vote recorded!"
      );
      refreshAll();
    } catch (err: unknown) {
      setTxStatus(null);
      setTxError(
        err instanceof Error ? err.message.split("\n")[0] : "Vote failed"
      );
    }
  };

  const formatDealAmount = (d: ParsedDeal) => {
    if (d.paymentToken === zeroAddress) {
      return `${Number(formatEther(d.amount)).toFixed(4)} ETH`;
    }
    if (d.paymentToken.toLowerCase() === contracts.MockUSDC.toLowerCase()) {
      return `${Number(formatUnits(d.amount, 6)).toLocaleString()} USDC`;
    }
    return `${Number(formatEther(d.amount)).toLocaleString()} VPACT`;
  };

  return (
    <div className="min-h-screen bg-[#06090f] text-slate-100">
      {/* Top Ambient Gradient */}
      <div className="pointer-events-none fixed inset-x-0 top-0 h-80 bg-gradient-to-b from-emerald-500/10 via-cyan-500/5 to-transparent" />

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#06090f]/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-slate-950 shadow-lg shadow-emerald-500/20">
              <ShieldCheck className="h-6 w-6 stroke-[2.2]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-white">
                  VeriPact
                </span>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                  $VPACT
                </span>
              </div>
              <p className="text-xs text-slate-400">{t.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Language Switcher */}
            <button
              onClick={() => setLang(lang === "en" ? "tr" : "en")}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700/80 bg-slate-900/80 px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-slate-600 hover:text-white"
            >
              <Globe className="h-3.5 w-3.5 text-emerald-400" />
              {lang === "en" ? "TR / Türkçe" : "EN / English"}
            </button>

            {/* Network Switcher */}
            {isConnected && (
              <select
                value={chainId}
                onChange={(e) =>
                  switchChain({ chainId: Number(e.target.value) })
                }
                className="rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 outline-none focus:border-emerald-500"
              >
                <option value={31337}>Localhost (Hardhat 31337)</option>
                <option value={84532}>Base Sepolia (84532)</option>
                <option value={421614}>Arbitrum Sepolia (421614)</option>
                <option value={8453}>Base Mainnet</option>
                <option value={42161}>Arbitrum One</option>
              </select>
            )}

            {/* One-Click Judge Faucet */}
            {isConnected && deployed && contracts.JudgeFaucet !== zeroAddress && (
              <button
                onClick={handleClaimFaucet}
                disabled={isWriting}
                className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
              >
                <Gift className="h-3.5 w-3.5" />
                {t.faucetBtn}
              </button>
            )}

            {/* Wallet Button */}
            {!isConnected ? (
              <button
                onClick={() =>
                  connectors[0] && connect({ connector: connectors[0] })
                }
                className="flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:bg-emerald-400"
              >
                <Wallet className="h-4 w-4" />
                {t.connect}
              </button>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900/90 px-3 py-1.5 text-xs">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                <span className="font-mono text-slate-200">
                  {shortAddr(address)}
                </span>
                {deployed && (
                  <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-emerald-300">
                    {userPactBal
                      ? `${Number(formatEther(userPactBal)).toLocaleString(
                          undefined,
                          { maximumFractionDigits: 0 }
                        )} VPACT`
                      : "0 VPACT"}
                  </span>
                )}
                <button
                  onClick={() => disconnect()}
                  className="ml-1 text-slate-400 hover:text-rose-400"
                >
                  {t.disconnect}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-6 py-8">
        {/* Notifications */}
        {txStatus && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            <div className="flex items-center gap-2.5">
              <Sparkles className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>{txStatus}</span>
            </div>
            <button
              onClick={() => setTxStatus(null)}
              className="text-xs text-emerald-300 hover:underline"
            >
              ✕
            </button>
          </div>
        )}

        {txError && (
          <div className="mb-6 flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
              <span>{txError}</span>
            </div>
            <button
              onClick={() => setTxError(null)}
              className="text-xs text-rose-300 hover:underline"
            >
              ✕
            </button>
          </div>
        )}

        {/* Protocol Telemetry Bar */}
        <section className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t.stats.staked}</span>
              <Lock className="h-4 w-4 text-emerald-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-white">
              {totalStakedRaw
                ? `${Number(formatEther(totalStakedRaw)).toLocaleString()} VPACT`
                : "0 VPACT"}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {lang === "tr"
                ? "Sabit Maks. Arz: 100,000,000 VPACT"
                : "Fixed Max Supply: 100,000,000 VPACT"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t.stats.usdcYield}</span>
              <Coins className="h-4 w-4 text-cyan-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-cyan-300">
              {usdcDistributedRaw
                ? `$${Number(formatUnits(usdcDistributedRaw, 6)).toLocaleString()}`
                : "$0.00"}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {lang === "tr"
                ? "Protokol gelirinin %80'i doğrudan staker'lara gider"
                : "80% of protocol fees routed directly to stakers"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t.stats.burned}</span>
              <Flame className="h-4 w-4 text-orange-400" />
            </div>
            <p className="mt-2 text-2xl font-bold text-orange-300">
              {totalBurnedRaw
                ? `${Number(formatEther(totalBurnedRaw)).toLocaleString()} VPACT`
                : "0 VPACT"}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {lang === "tr"
                ? "$VPACT işlemlerinde %20 otomatik kontrat yakımı"
                : "Automated 20% on-chain burn on $VPACT fees"}
            </p>
          </div>

          <div className="rounded-2xl border border-slate-800/90 bg-slate-900/60 p-5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>{t.stats.yourDiscount}</span>
              <Scale className="h-4 w-4 text-purple-400" />
            </div>
            <p className="mt-2 text-base font-semibold text-white">
              {hasDiscount ? t.discountActive : t.discountStandard}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {isJuror
                ? lang === "tr"
                  ? "✓ Yetkili Uyuşmazlık Hakemi (>= 1.000 VPACT)"
                  : "✓ Eligible Dispute Juror (>= 1,000 VPACT)"
                : lang === "tr"
                ? "Hakemlik için 1.000 VPACT stake gerekir"
                : "Stake 1,000 VPACT to unlock Juror voting"}
            </p>
          </div>
        </section>

        {/* Navigation Tabs */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex flex-wrap gap-2">
            {(["sandbox", "escrow", "create", "staking"] as TabKey[]).map(
              (key) => (
                <button
                  key={key}
                  onClick={() => setActiveTab(key)}
                  className={`rounded-xl px-4 py-2.5 text-xs font-semibold transition ${
                    activeTab === key
                      ? "bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/20"
                      : "bg-slate-900/80 text-slate-300 hover:bg-slate-800 hover:text-white"
                  }`}
                >
                  {t.tabs[key]}
                </button>
              )
            )}
          </div>

          {deployed && (
            <button
              onClick={refreshAll}
              className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-xs text-slate-300 hover:border-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              {lang === "tr" ? "Verileri Yenile" : "Refresh Onchain State"}
            </button>
          )}
        </div>

        {/* TAB 1: LIVE AI ORACLE SANDBOX (Instant Zero-Friction Demo for Judges) */}
        {activeTab === "sandbox" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 lg:col-span-7">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                    <Cpu className="h-3.5 w-3.5" />
                    {lang === "tr"
                      ? "Cüzdan Gerekmeden Anında Deneyin"
                      : "Zero-Wallet Instant Judge Sandbox"}
                  </span>
                  <h2 className="mt-2 text-lg font-bold text-white">
                    {lang === "tr"
                      ? "AI Teslimat Denetçisi & EIP-712 Kriptografik İmza Motoru"
                      : "AI Deliverable Auditor & EIP-712 Cryptographic Verdict Signer"}
                  </h2>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSandboxTitle(PRESET_TEMPLATES[0].title);
                      setSandboxSpec(PRESET_TEMPLATES[0].spec);
                      setSandboxDeliv(PRESET_TEMPLATES[0].goodDeliverable);
                    }}
                    className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs text-emerald-300 hover:bg-emerald-500/20"
                  >
                    {lang === "tr" ? "✓ Başarılı Teslimat Örneği" : "✓ Passing Sample"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSandboxTitle(PRESET_TEMPLATES[0].title);
                      setSandboxSpec(PRESET_TEMPLATES[0].spec);
                      setSandboxDeliv(PRESET_TEMPLATES[0].weakDeliverable);
                    }}
                    className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20"
                  >
                    {lang === "tr" ? "✕ Eksik Teslimat Örneği" : "✕ Failing Sample"}
                  </button>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {lang === "tr" ? "Görev Başlığı" : "Deal Title"}
                  </label>
                  <input
                    value={sandboxTitle}
                    onChange={(e) => setSandboxTitle(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {lang === "tr"
                      ? "İşveren Şartnamesi (Kabul Kriterleri)"
                      : "Client Specification (Locked in Escrow SpecHash)"}
                  </label>
                  <textarea
                    rows={3}
                    value={sandboxSpec}
                    onChange={(e) => setSandboxSpec(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-200 outline-none focus:border-emerald-500"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-300">
                    {lang === "tr"
                      ? "Üretici / Ajan Teslimat Kanıtı (Kod, PR veya Çıktı)"
                      : "Provider / Agent Deliverable Submission"}
                  </label>
                  <textarea
                    rows={5}
                    value={sandboxDeliv}
                    onChange={(e) => setSandboxDeliv(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-emerald-100 outline-none focus:border-emerald-500"
                  />
                </div>

                <button
                  onClick={runSandboxVerification}
                  disabled={sandboxLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition hover:opacity-95 disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {sandboxLoading
                    ? lang === "tr"
                      ? "AI Denetliyor ve EIP-712 İmzası Üretiliyor..."
                      : "Evaluating Deliverable & Signing EIP-712 Verdict..."
                    : lang === "tr"
                    ? "AI Denetimini Çalıştır ve Zincir Üstü İmza Üret"
                    : "Run AI Audit & Generate EIP-712 Verdict Signature"}
                </button>
              </div>
            </div>

            {/* Right Column: Live Audit Report & EIP-712 Payload */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-6 lg:col-span-5">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-400">
                {lang === "tr"
                  ? "Denetim Raporu & Akıllı Kontrat Kanıtı"
                  : "Verification Verdict & Onchain Proof"}
              </h3>

              {!sandboxResult ? (
                <div className="mt-8 flex flex-col items-center justify-center py-12 text-center text-slate-500">
                  <FileCode2 className="mb-3 h-12 w-12 stroke-[1.4] text-slate-600" />
                  <p className="max-w-xs text-sm">
                    {lang === "tr"
                      ? "Soldaki butona tıklayarak AI denetim puanını, kriter kontrol listesini ve kontratın doğrulayacağı EIP-712 imzasını canlı üretin."
                      : "Click Run AI Audit to inspect the live rubric score, criterion breakdown, and real EIP-712 oracle signature."}
                  </p>
                </div>
              ) : (
                <div className="mt-4 space-y-4">
                  <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950 p-4">
                    <div>
                      <span className="text-xs text-slate-400">
                        {lang === "tr" ? "AI Güven Skoru" : "AI Verdict Score"}
                      </span>
                      <div className="flex items-baseline gap-2">
                        <span
                          className={`text-3xl font-extrabold ${
                            sandboxResult.score >= 85
                              ? "text-emerald-400"
                              : "text-amber-400"
                          }`}
                        >
                          {sandboxResult.score}/100
                        </span>
                        <span className="text-xs text-slate-400">
                          (Min: 85)
                        </span>
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        sandboxResult.score >= 85
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-amber-500/15 text-amber-300"
                      }`}
                    >
                      {sandboxResult.score >= 85
                        ? lang === "tr"
                          ? "OTOMATİK ÖDEME ONAYI"
                          : "AUTO-RELEASE APPROVED"
                        : lang === "tr"
                        ? "REVİZYON / HAKEMLİK GEREKLİ"
                        : "HOLD / NEEDS REVISION"}
                    </span>
                  </div>

                  {/* Sub-metrics */}
                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="text-slate-400">Scope</div>
                      <div className="mt-0.5 font-bold text-white">
                        {sandboxResult.completeness}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="text-slate-400">Technical</div>
                      <div className="mt-0.5 font-bold text-white">
                        {sandboxResult.technicalQuality}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-2.5">
                      <div className="text-slate-400">Security</div>
                      <div className="mt-0.5 font-bold text-white">
                        {sandboxResult.securityAndEdgeCases}%
                      </div>
                    </div>
                  </div>

                  <p className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-3 text-xs leading-relaxed text-slate-300">
                    {sandboxResult.verdictSummary}
                  </p>

                  {/* Checklist */}
                  <div className="space-y-2">
                    {sandboxResult.checklist.map((item, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-2 rounded-lg border border-slate-800/60 bg-slate-950/40 p-2.5 text-xs"
                      >
                        <CheckCircle2
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            item.passed ? "text-emerald-400" : "text-rose-400"
                          }`}
                        />
                        <div>
                          <div className="font-semibold text-slate-200">
                            {item.criterion}
                          </div>
                          <div className="text-slate-400">{item.note}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Cryptographic EIP-712 Proof */}
                  <div className="rounded-xl border border-emerald-500/20 bg-slate-950 p-3 font-mono text-[11px]">
                    <div className="mb-1 flex items-center justify-between text-emerald-400">
                      <span>EIP-712 Signed AIVerdict</span>
                      <span>{sandboxResult.engineMode}</span>
                    </div>
                    <div className="truncate text-slate-400">
                      Signer: {sandboxResult.oracleAddress}
                    </div>
                    <div className="truncate text-slate-400">
                      Sig: {sandboxResult.signature}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: ACTIVE ESCROWS */}
        {activeTab === "escrow" && (
          <div className="space-y-4">
            {!deployed ? (
              <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-8 text-center">
                <h3 className="text-base font-bold text-amber-300">
                  {lang === "tr"
                    ? "Seçili Ağda Kontrat Henüz Yayınlanmadı"
                    : "Contracts Not Yet Deployed on Current Network"}
                </h3>
                <p className="mx-auto mt-2 max-w-xl text-xs text-slate-300">
                  {lang === "tr"
                    ? "Yerel test için Localhost (31337) ağına geçebilir veya tek komutla Base Sepolia / Arbitrum Sepolia ağlarına ücretsiz deploy edebilirsiniz."
                    : "Switch to Localhost (31337) for local testing or run npm run deploy:base-sepolia to deploy live on testnet."}
                </p>
              </div>
            ) : loadingDeals ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Loading on-chain escrows...
              </div>
            ) : deals.length === 0 ? (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-10 text-center">
                <p className="text-sm text-slate-300">
                  {lang === "tr"
                    ? "Henüz oluşturulmuş bir emanet anlaşması yok."
                    : "No on-chain escrow deals yet."}
                </p>
                <button
                  onClick={() => setActiveTab("create")}
                  className="mt-4 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-bold text-slate-950"
                >
                  {t.tabs.create}
                </button>
              </div>
            ) : (
              deals.map((deal) => (
                <div
                  key={deal.id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="rounded-md bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
                          #{deal.id}
                        </span>
                        <h3 className="text-base font-bold text-white">
                          {deal.title}
                        </h3>
                        <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                          {STATUS_LABELS[lang][deal.status]}
                        </span>
                      </div>
                      <p className="mt-2 max-w-3xl text-xs text-slate-300">
                        {deal.specification}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-400">
                        <span>Client: {shortAddr(deal.client)}</span>
                        <span>Provider: {shortAddr(deal.provider)}</span>
                        <span>Min AI Score: {deal.minAiScore}/100</span>
                        {deal.aiEvaluated && (
                          <span className="font-semibold text-emerald-300">
                            Last AI Score: {deal.aiScore}/100
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-xl font-extrabold text-emerald-400">
                        {formatDealAmount(deal)}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Locked in VeriPactEscrow
                      </div>
                    </div>
                  </div>

                  {/* Provider Deliverable Box when Funded (1) or Submitted (2) */}
                  {(deal.status === 1 || deal.status === 2) && (
                    <div className="mt-5 border-t border-slate-800 pt-4">
                      {deal.status === 2 && (
                        <div className="mb-3 rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-300">
                          <div className="mb-1 text-[11px] font-sans font-semibold text-emerald-400">
                            {lang === "tr"
                              ? "Teslim Edilen Kanıt:"
                              : "Submitted Deliverable:"}
                          </div>
                          {deal.deliverableText}
                        </div>
                      )}

                      <div className="flex flex-col gap-3 sm:flex-row">
                        <input
                          placeholder={
                            lang === "tr"
                              ? "GitHub PR linki, çıktı veya doğrulama kanıtı yapıştırın..."
                              : "Paste GitHub PR, code proof, or deliverable artifact..."
                          }
                          value={deliverableInputs[deal.id] ?? ""}
                          onChange={(e) =>
                            setDeliverableInputs((prev) => ({
                              ...prev,
                              [deal.id]: e.target.value,
                            }))
                          }
                          className="flex-1 rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2 text-xs text-white outline-none focus:border-emerald-500"
                        />
                        <button
                          onClick={() => handleSubmitDeliverable(deal.id)}
                          disabled={isWriting}
                          className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700"
                        >
                          {lang === "tr"
                            ? "Teslimat Gönder (Provider)"
                            : "Submit Deliverable"}
                        </button>

                        {deal.status === 2 && (
                          <>
                            <button
                              onClick={() => handleVerifyAndSettleAI(deal)}
                              disabled={verifyingDealId === deal.id || isWriting}
                              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                              {verifyingDealId === deal.id
                                ? "Auditing..."
                                : lang === "tr"
                                ? "AI Doğrula & Ödemeyi Çöz"
                                : "Verify with AI & Settle"}
                            </button>

                            <button
                              onClick={() => handleRaiseDispute(deal.id)}
                              disabled={isWriting}
                              className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                            >
                              {lang === "tr" ? "İtiraz Aç" : "Raise Dispute"}
                            </button>
                          </>
                        )}
                      </div>

                      {aiReports[deal.id] && (
                        <div className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-xs text-slate-200">
                          <strong>
                            AI Verdict ({aiReports[deal.id].score}/100):
                          </strong>{" "}
                          {aiReports[deal.id].verdictSummary}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Juror Voting Controls when Disputed (3) */}
                  {deal.status === 3 && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-500/30 bg-purple-500/10 p-4">
                      <div className="text-xs text-purple-200">
                        {lang === "tr"
                          ? "Bu anlaşma $VPACT Hakem Oylamasında. En az 1.000 VPACT stake eden bağımsız hakemler oy kullanabilir."
                          : "Deal is in $VPACT Juror Arbitration. Independent stakers (>= 1,000 VPACT) may vote."}
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleVote(deal.id, true)}
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950"
                        >
                          {lang === "tr"
                            ? "Üretici Lehine Oy Ver"
                            : "Vote for Provider"}
                        </button>
                        <button
                          onClick={() => handleVote(deal.id, false)}
                          className="rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          {lang === "tr"
                            ? "İşveren İadesine Oy Ver"
                            : "Vote for Client Refund"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* TAB 3: CREATE NEW ESCROW DEAL */}
        {activeTab === "create" && (
          <form
            onSubmit={handleCreateDeal}
            className="mx-auto max-w-2xl space-y-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-7"
          >
            <div>
              <h2 className="text-lg font-bold text-white">
                {lang === "tr"
                  ? "Yeni Zincir Üstü Emanet Oluştur"
                  : "Create AI-Verified Escrow Deal"}
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {lang === "tr"
                  ? "Ödeme akıllı kontrata kilitlenir; şartname kriterleri sağlandığında AI imzasıyla otomatik serbest bırakılır."
                  : "Funds lock in VeriPactEscrow and auto-settle once an EIP-712 AI Oracle audit meets your minimum score."}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {lang === "tr"
                  ? "Karşı Taraf (Provider / Freelancer / Agent Cüzdan Adresi)"
                  : "Provider / Agent Wallet Address"}
              </label>
              <input
                required
                value={providerInput}
                onChange={(e) => setProviderInput(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 font-mono text-xs text-white outline-none focus:border-emerald-500"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {lang === "tr" ? "Ödeme Varlığı" : "Payment Asset"}
                </label>
                <select
                  value={assetChoice}
                  onChange={(e) =>
                    setAssetChoice(e.target.value as "USDC" | "VPACT" | "ETH")
                  }
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-sm text-white outline-none"
                >
                  <option value="USDC">USDC (Real Yield)</option>
                  <option value="VPACT">VPACT (20% Fee Burn)</option>
                  <option value="ETH">Native ETH</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {lang === "tr" ? "Tutar" : "Amount"}
                </label>
                <input
                  required
                  type="number"
                  step="any"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-300">
                  {lang === "tr"
                    ? "Minimum AI Geçme Puanı"
                    : "Min AI Pass Score (50-100)"}
                </label>
                <input
                  required
                  type="number"
                  min={50}
                  max={100}
                  value={minScoreInput}
                  onChange={(e) => setMinScoreInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {lang === "tr" ? "İş Başlığı" : "Milestone Title"}
              </label>
              <input
                required
                value={dealTitle}
                onChange={(e) => setDealTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-300">
                {lang === "tr"
                  ? "Teknik Şartname ve Kabul Kriterleri"
                  : "Detailed Acceptance Criteria (Evaluated by AI Oracle)"}
              </label>
              <textarea
                required
                rows={4}
                value={dealSpec}
                onChange={(e) => setDealSpec(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-200 outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={!isConnected || !deployed || isWriting}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {lang === "tr"
                ? "Kontrata Kilitle ve Emaneti Başlat"
                : "Lock Funds & Create Onchain Escrow"}
            </button>
          </form>
        )}

        {/* TAB 4: $VPACT REAL YIELD STAKING & ARBITRATION */}
        {activeTab === "staking" && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="text-base font-bold text-white">
                {lang === "tr" ? "$VPACT Stake Et" : "Stake $VPACT"}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {lang === "tr"
                  ? "500 VPACT -> %50 Komisyon İndirimi | 1.000 VPACT -> Uyuşmazlık Hakemliği + USDC/ETH Gerçek Gelir"
                  : "500 VPACT -> 50% Fee Discount | 1,000 VPACT -> Juror Eligibility + Multi-Asset Real Yield"}
              </p>

              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Wallet Balance:</span>
                  <span className="font-mono text-white">
                    {userPactBal
                      ? Number(formatEther(userPactBal)).toLocaleString()
                      : "0"}{" "}
                    VPACT
                  </span>
                </div>
                <div className="mt-1 flex justify-between text-slate-400">
                  <span>USDC Balance:</span>
                  <span className="font-mono text-cyan-300">
                    {userUsdcBal
                      ? Number(formatUnits(userUsdcBal, 6)).toLocaleString()
                      : "0"}{" "}
                    USDC
                  </span>
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <input
                  type="number"
                  value={stakeInput}
                  onChange={(e) => setStakeInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none"
                />
                <button
                  onClick={handleStake}
                  disabled={!isConnected || !deployed || isWriting}
                  className="w-full rounded-xl bg-emerald-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
                >
                  {lang === "tr"
                    ? "Onayla ve $VPACT Stake Et"
                    : "Approve & Stake $VPACT"}
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="text-base font-bold text-white">
                {lang === "tr"
                  ? "Biriken Gerçek Gelir (Real Yield)"
                  : "Claimable Real Yield"}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {lang === "tr"
                  ? "Enflasyonist token basımı yok. Doğrudan emanet komisyonlarından kesilen gerçek USDC ve ETH geliridir."
                  : "Zero inflation. Pure protocol fee revenue accrued in USDC and Native ETH."}
              </p>

              <div className="mt-5 space-y-2.5 rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Claimable USDC</span>
                  <span className="font-mono text-base font-bold text-cyan-300">
                    {earnedUsdcRaw
                      ? Number(formatUnits(earnedUsdcRaw, 6)).toFixed(4)
                      : "0.0000"}{" "}
                    USDC
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Claimable ETH</span>
                  <span className="font-mono text-base font-bold text-emerald-300">
                    {earnedEthRaw
                      ? Number(formatEther(earnedEthRaw)).toFixed(6)
                      : "0.000000"}{" "}
                    ETH
                  </span>
                </div>
              </div>

              <button
                onClick={handleClaimYield}
                disabled={!isConnected || !deployed || isWriting}
                className="mt-5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-cyan-400 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
              >
                <ArrowUpRight className="h-4 w-4" />
                {lang === "tr"
                  ? "Tüm Gerçek Gelirleri Cüzdana Çek"
                  : "Claim All Real Yield Rewards"}
              </button>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
              <h3 className="text-base font-bold text-white">
                {lang === "tr" ? "Stake Pozisyonunuz" : "Your Staked Position"}
              </h3>
              <p className="mt-1 text-xs text-slate-400">
                {lang === "tr"
                  ? "Aktif bir uyuşmazlık oylamasında oyunuz yoksa istediğiniz an çekebilirsiniz."
                  : "Withdraw anytime unless locked in an active dispute vote."}
              </p>

              <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-4">
                <div className="text-xs text-slate-400">Currently Staked</div>
                <div className="mt-1 text-xl font-extrabold text-white">
                  {userStakedRaw
                    ? Number(formatEther(userStakedRaw)).toLocaleString()
                    : "0"}{" "}
                  VPACT
                </div>
              </div>

              <div className="mt-4 space-y-3">
                <input
                  type="number"
                  value={unstakeInput}
                  onChange={(e) => setUnstakeInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-white outline-none"
                />
                <button
                  onClick={handleWithdrawStake}
                  disabled={!isConnected || !deployed || isWriting}
                  className="w-full rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-slate-200 hover:bg-slate-700 disabled:opacity-50"
                >
                  {lang === "tr" ? "Stake Çek (Unstake)" : "Withdraw $VPACT"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
