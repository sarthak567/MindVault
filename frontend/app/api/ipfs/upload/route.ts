import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const token = process.env.IPFS_UPLOAD_TOKEN;
  if (!token) {
    return NextResponse.json(
      { error: "Missing IPFS_UPLOAD_TOKEN on server" },
      { status: 500 }
    );
  }

  const url = new URL(req.url);
  const filename = url.searchParams.get("filename") ?? "mindvault.bin";
  const body = await req.arrayBuffer();

  const res = await fetch("https://api.web3.storage/upload", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-NAME": filename,
    },
    body,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    return NextResponse.json(
      { error: `IPFS upload failed: ${res.status} ${text}` },
      { status: 502 }
    );
  }

  const json = (await res.json()) as { cid: string };
  return NextResponse.json({ cid: json.cid });
}

