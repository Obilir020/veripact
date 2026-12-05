import { http, createConfig, injected } from "wagmi";
import { baseSepolia, arbitrumSepolia, hardhat, base, arbitrum } from "wagmi/chains";
import { Hex } from "viem";

export const DEFAULT_BASE_BUILDER_CODE = "bc_92rmymio";
export const BASE_BUILDER_SUFFIX: Hex =
  (process.env.NEXT_PUBLIC_BASE_BUILDER_CODE as Hex | undefined) ||
  "0x62635f3932726d796d696f0b0080218021802180218021802180218021";

export const wagmiConfig = createConfig({
  chains: [baseSepolia, arbitrumSepolia, hardhat, base, arbitrum],
  connectors: [injected()],
  dataSuffix: BASE_BUILDER_SUFFIX,
  transports: {
    [baseSepolia.id]: http("https://sepolia.base.org"),
    [arbitrumSepolia.id]: http("https://sepolia-rollup.arbitrum.io/rpc"),
    [hardhat.id]: http("http://127.0.0.1:8545"),
    [base.id]: http("https://mainnet.base.org"),
    [arbitrum.id]: http("https://arb1.arbitrum.io/rpc"),
  },
  ssr: true,
});
