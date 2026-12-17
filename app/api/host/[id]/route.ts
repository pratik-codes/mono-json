import { NextRequest, NextResponse } from "next/server";
import { fetchBlob, updateBlob } from "@/lib/jsonstorage";
import { hostedUrl, previewHostUrl, requestOrigin } from "@/lib/hostUrl";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;
    const res = await fetchBlob(id);

    if (!res.ok) {
      return NextResponse.json(
        { error: "Blob not found or expired." },
        { status: res.status === 404 ? 404 : res.status },
      );
    }

    const body = await res.text();
    return new NextResponse(body, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60",
        "Access-Control-Allow-Origin": "*",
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
    const payload = await request.json();

    // Accept either raw JSON body, or { data, key } wrapper from the client.
    let body: unknown = payload;
    let key =
      request.headers.get("x-bin-key") ??
      request.headers.get("x-edit-key") ??
      "";

    if (
      payload &&
      typeof payload === "object" &&
      !Array.isArray(payload) &&
      "data" in payload &&
      "key" in payload
    ) {
      const wrapped = payload as { data: unknown; key?: unknown };
      body = wrapped.data;
      if (typeof wrapped.key === "string") key = wrapped.key;
    }

    await updateBlob(id, body, key);

    const origin = requestOrigin(request);
    return NextResponse.json({
      id,
      url: hostedUrl(id),
      previewUrl: previewHostUrl(id, origin),
    });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Update failed.";
    const status =
      message.includes("no longer exists") || message.includes("Missing edit key")
        ? 404
        : message.includes("invalid")
          ? 403
          : 500;
    return NextResponse.json({ detail: message }, { status });
  }
}
