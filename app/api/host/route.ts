import { NextRequest, NextResponse } from "next/server";
import { createBlob } from "@/lib/jsonblob";
import { jsonblobUrl, previewHostUrl, requestOrigin } from "@/lib/hostUrl";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id } = await createBlob(body);
    const origin = requestOrigin(request);

    return NextResponse.json({
      id,
      url: jsonblobUrl(id),
      previewUrl: previewHostUrl(id, origin),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Upload failed.";
    return NextResponse.json({ detail: message }, { status: 500 });
  }
}
