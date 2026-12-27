import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { isSlAccountingMode } from "@/lib/sekar-langit/constants";
import { getSlSettings, setSlAccountingMode } from "@/lib/sekar-langit/settings";

export async function GET() {
  const client = await pool.connect();
  try {
    const settings = await getSlSettings(client);
    return NextResponse.json(settings);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PUT(req: NextRequest) {
  const body = await req.json();
  const mode = body.accountingMode || body.sl_dp_accounting_mode;
  if (!isSlAccountingMode(mode)) {
    return NextResponse.json({ error: "Mode akuntansi harus accrual atau deferred_liability." }, { status: 400 });
  }
  const client = await pool.connect();
  try {
    await setSlAccountingMode(client, mode);
    const settings = await getSlSettings(client);
    return NextResponse.json(settings);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
