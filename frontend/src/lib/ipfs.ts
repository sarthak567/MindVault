export async function uploadToWeb3Storage(params: {
  token: string;
  filename: string;
  bytes: Uint8Array;
}) {
  const bodyBytes = new Uint8Array(params.bytes);
  const res = await fetch("https://api.web3.storage/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.token}`,
      "X-NAME": params.filename,
    },
    body: new Blob([bodyBytes]),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`IPFS upload failed: ${res.status} ${text}`);
  }
  const json = (await res.json()) as { cid: string };
  return json.cid;
}

export async function fetchFromGateway(gatewayBase: string, cid: string) {
  const url = `${gatewayBase.replace(/\/+$/, "")}/${cid}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`IPFS fetch failed: ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

