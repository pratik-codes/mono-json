import { NextRequest, NextResponse } from "next/server";
import { createBlob } from "@/lib/jsonstorage";
import { hostedUrl, previewHostUrl, requestOrigin } from "@/lib/hostUrl";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, key } = await createBlob(body);
    const origin = requestOrigin(request);

    return NextResponse.json({
      id,
      key,
      url: hostedUrl(id),
      previewUrl: previewHostUrl(id, origin),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Upload failed.";
    return NextResponse.json({ detail: message }, { status: 500 });
  }
}
