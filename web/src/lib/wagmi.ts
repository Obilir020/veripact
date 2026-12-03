import { http, createConfig, injected } from "wagmi";
import { baseSepolia, arbitrumSepolia, hardhat, base, arbitrum } from "wagmi/chains";
import { Hex } from "viem";

const builderCodeSuffix = process.env.NEXT_PUBLIC_BASE_BUILDER_CODE as
  | Hex
  | undefined;

export const wagmiConfig = createConfig({
  chains: [baseSepolia, arbitrumSepolia, hardhat, base, arbitrum],
  connectors: [injected()],
  dataSuffix:
    builderCodeSuffix && builderCodeSuffix.startsWith("0x")
      ? builderCodeSuffix
      : undefined,
  transports: {
    [baseSepolia.id]: http("https://sepolia.base.org"),
    [arbitrumSepolia.id]: http("https://sepolia-rollup.arbitrum.io/rpc"),
    [hardhat.id]: http("http://127.0.0.1:8545"),
    [base.id]: http("https://mainnet.base.org"),
    [arbitrum.id]: http("https://arb1.arbitrum.io/rpc"),
  },
  ssr: true,
});
