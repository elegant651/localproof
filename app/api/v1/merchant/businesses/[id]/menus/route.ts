import { NextResponse } from "next/server";
import { addMenu, deleteMenu, menuSchema } from "@/lib/merchant";
import { StoreError } from "@/lib/store";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const parsed = menuSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid menu", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  try {
    const menu = await addMenu(id, parsed.data);
    return NextResponse.json({ menu }, { status: 201 });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not add menu" }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const menuId = searchParams.get("menu_id");
  if (!menuId) {
    return NextResponse.json({ error: "menu_id required" }, { status: 400 });
  }
  try {
    await deleteMenu(id, menuId);
    return NextResponse.json({ deleted: menuId });
  } catch (err) {
    if (err instanceof StoreError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Could not delete menu" }, { status: 500 });
  }
}
