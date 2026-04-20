"use client";

import { createCofheClient, createCofheConfig } from "@cofhe/sdk/web";
import { WagmiAdapter } from "@cofhe/sdk/adapters";
import { hardhat as cofheHardhat, sepolia as cofheSepolia } from "@cofhe/sdk/chains";

let connectionKey = "";
let cofheClient: ReturnType<typeof createCofheClient> | null = null;

function getCofheClient() {
  if (typeof window === "undefined") {
    throw new Error("CoFHE client is only available in the browser.");
  }

  if (!cofheClient) {
    cofheClient = createCofheClient(
      createCofheConfig({
        supportedChains: [cofheSepolia, cofheHardhat],
        useWorkers: true,
      })
    );
  }

  return cofheClient;
}

export async function connectCofhe(publicClient: any, walletClient: any) {
  const client = getCofheClient();
  const account = walletClient.account?.address ?? "";
  const chainId = publicClient.chain?.id ?? 0;
  const nextKey = `${chainId}:${account}`;

  if (!client.connected || connectionKey !== nextKey) {
    const adapted = await WagmiAdapter(walletClient as never, publicClient as never);
    await client.connect(adapted.publicClient as never, adapted.walletClient as never);
    connectionKey = nextKey;
  }

  return client;
}

export { getCofheClient };
