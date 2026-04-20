"use client";

import "@rainbow-me/rainbowkit/styles.css";
import React from "react";
import { RainbowKitProvider, getDefaultConfig } from "@rainbow-me/rainbowkit";
import { WagmiProvider, createConfig, http, injected } from "wagmi";
import { hardhat, sepolia } from "wagmi/chains";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { contracts } from "./lib/contracts";

const rpcUrl =
  process.env.NEXT_PUBLIC_SEPOLIA_RPC_URL ?? "https://ethereum-sepolia.publicnode.com";
const hardhatRpcUrl = process.env.NEXT_PUBLIC_HARDHAT_RPC_URL ?? "http://127.0.0.1:8545";
const projectId = process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID?.trim();

const targetChainId = Number(contracts.chainId);
const configuredChains = [sepolia, hardhat] as const;
const chains = configuredChains.some((c) => c.id === targetChainId)
  ? (configuredChains as unknown as [typeof sepolia, typeof hardhat])
  : ([sepolia] as unknown as [typeof sepolia]);

const config = projectId
  ? getDefaultConfig({
      appName: "MindVault",
      projectId,
      chains,
      transports: {
        [sepolia.id]: http(rpcUrl),
        [hardhat.id]: http(hardhatRpcUrl),
      },
      ssr: true,
    })
  : createConfig({
      chains,
      connectors: [injected()],
      transports: {
        [sepolia.id]: http(rpcUrl),
        [hardhat.id]: http(hardhatRpcUrl),
      },
      ssr: true,
    });

const queryClient = new QueryClient();

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider>{children}</RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

