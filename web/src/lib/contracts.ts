import deploymentsData from "./deployments.json";
import { Address, zeroAddress } from "viem";

export interface NetworkContracts {
  PactToken: Address;
  MockUSDC: Address;
  JudgeFaucet: Address;
  RealYieldStaking: Address;
  VeriPactEscrow: Address;
}

export function getContractsForChain(chainId: number): NetworkContracts {
  const map = deploymentsData as Record<
    string,
    { contracts: NetworkContracts }
  >;
  const entry = map[String(chainId)];
  if (!entry) {
    return {
      PactToken: zeroAddress,
      MockUSDC: zeroAddress,
      JudgeFaucet: zeroAddress,
      RealYieldStaking: zeroAddress,
      VeriPactEscrow: zeroAddress,
    };
  }
  return entry.contracts;
}

export function isChainDeployed(chainId: number): boolean {
  const c = getContractsForChain(chainId);
  return c.VeriPactEscrow !== zeroAddress;
}

export const ERC20_ABI = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "totalSupply",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalBurned",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export const JUDGE_FAUCET_ABI = [
  {
    type: "function",
    name: "claimStarterPack",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
  {
    type: "function",
    name: "lastClaimedAt",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export const STAKING_ABI = [
  {
    type: "function",
    name: "stake",
    stateMutability: "nonpayable",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "withdraw",
    stateMutability: "nonpayable",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "claimRewards",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
  {
    type: "function",
    name: "stakedBalance",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalStaked",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "earned",
    stateMutability: "view",
    inputs: [
      { name: "account", type: "address" },
      { name: "rewardToken", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalDistributed",
    stateMutability: "view",
    inputs: [{ name: "rewardToken", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "hasFeeDiscount",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    type: "function",
    name: "isEligibleJuror",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

export const ESCROW_ABI = [
  {
    type: "function",
    name: "nextDealId",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "totalDealsSettled",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "getDeal",
    stateMutability: "view",
    inputs: [{ name: "dealId", type: "uint256" }],
    outputs: [
      {
        type: "tuple",
        components: [
          { name: "client", type: "address" },
          { name: "provider", type: "address" },
          { name: "paymentToken", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "specHash", type: "bytes32" },
          { name: "metadataURI", type: "string" },
          { name: "deliverableHash", type: "bytes32" },
          { name: "deliverableURI", type: "string" },
          { name: "createdAt", type: "uint64" },
          { name: "deadline", type: "uint64" },
          { name: "submittedAt", type: "uint64" },
          { name: "minAiScore", type: "uint8" },
          { name: "aiScore", type: "uint8" },
          { name: "aiEvaluated", type: "bool" },
          { name: "aiReportURI", type: "string" },
          { name: "status", type: "uint8" },
        ],
      },
    ],
  },
  {
    type: "function",
    name: "disputes",
    stateMutability: "view",
    inputs: [{ name: "dealId", type: "uint256" }],
    outputs: [
      { name: "initiator", type: "address" },
      { name: "reasonURI", type: "string" },
      { name: "votingEndsAt", type: "uint64" },
      { name: "votesForProvider", type: "uint256" },
      { name: "votesForClient", type: "uint256" },
      { name: "voterCount", type: "uint32" },
      { name: "resolved", type: "bool" },
    ],
  },
  {
    type: "function",
    name: "createDeal",
    stateMutability: "payable",
    inputs: [
      { name: "provider", type: "address" },
      { name: "paymentToken", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "deadline", type: "uint64" },
      { name: "minAiScore", type: "uint8" },
      { name: "specHash", type: "bytes32" },
      { name: "metadataURI", type: "string" },
    ],
    outputs: [{ name: "dealId", type: "uint256" }],
  },
  {
    type: "function",
    name: "submitDeliverable",
    stateMutability: "nonpayable",
    inputs: [
      { name: "dealId", type: "uint256" },
      { name: "deliverableHash", type: "bytes32" },
      { name: "deliverableURI", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "verifyAndSettleWithAI",
    stateMutability: "nonpayable",
    inputs: [
      { name: "dealId", type: "uint256" },
      { name: "score", type: "uint8" },
      { name: "reportURI", type: "string" },
      { name: "sigDeadline", type: "uint256" },
      { name: "signature", type: "bytes" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "approveAndRelease",
    stateMutability: "nonpayable",
    inputs: [{ name: "dealId", type: "uint256" }],
    outputs: [],
  },
  {
    type: "function",
    name: "raiseDispute",
    stateMutability: "nonpayable",
    inputs: [
      { name: "dealId", type: "uint256" },
      { name: "reasonURI", type: "string" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "castJurorVote",
    stateMutability: "nonpayable",
    inputs: [
      { name: "dealId", type: "uint256" },
      { name: "supportProvider", type: "bool" },
    ],
    outputs: [],
  },
  {
    type: "function",
    name: "resolveDispute",
    stateMutability: "nonpayable",
    inputs: [{ name: "dealId", type: "uint256" }],
    outputs: [],
  },
] as const;
