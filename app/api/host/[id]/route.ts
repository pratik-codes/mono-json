import { NextRequest, NextResponse } from "next/server";
import { fetchBlob, updateBlob } from "@/lib/jsonblob";
import { jsonblobUrl, previewHostUrl, requestOrigin } from "@/lib/hostUrl";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const res = await fetchBlob(id);

    if (!res.ok) {
      return NextResponse.json(
        { error: "Blob not found or expired on jsonblob.com." },
        { status: res.status === 404 ? 404 : res.status },
      );
    }

    const body = await res.text();
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Fetch failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    await updateBlob(id, body);

    const origin = requestOrigin(request);
    return NextResponse.json({
      id,
      url: jsonblobUrl(id),
      previewUrl: previewHostUrl(id, origin),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Update failed.";
    const status = message.includes("no longer exists") ? 404 : 500;
    return NextResponse.json({ detail: message }, { status });
  }
}
