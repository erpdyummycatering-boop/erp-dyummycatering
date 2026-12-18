import fs from "node:fs";
import path from "node:path";
import xlsx from "xlsx";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

if (typeof WebSocket === "undefined") {
  neonConfig.webSocketConstructor = ws;
}

function loadEnv() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseQty(val) {
  if (typeof val === "number" && Number.isFinite(val)) return Math.max(0, Math.round(val));
  if (typeof val === "string") {
    const cleaned = val.replace(/[^0-9-]/g, "");
    const n = parseInt(cleaned, 10);
    return Number.isFinite(n) ? Math.max(0, n) : 0;
  }
  return 0;
}

function slugify(str) {
  return String(str || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function excelDateToString(val) {
  if (typeof val === "number" && val > 20000) {
    const date = new Date(Math.round((val - 25569) * 86400 * 1000));
    return date.toISOString().slice(0, 10);
  }
  return String(val || "").trim();
}

function parseExcelAssets(filePath) {
  const wb = xlsx.readFile(filePath);
  const assets = [];

  // 1. Sheet1: Gudang Prasmanan (Umum)
  if (wb.SheetNames.includes("Sheet1")) {
    const rows = xlsx.utils.sheet_to_json(wb.Sheets["Sheet1"], { header: 1, defval: "" });
    for (let i = 1; i < rows.length; i++) {
      const [no, nama, lokasi, jumlah, noInv] = rows[i];
      const nameStr = String(nama || "").trim();
      if (!nameStr) continue;
      const idx = String(no || i).trim();
      assets.push({
        asset_code: `S1-${idx.padStart(3, "0")}-${slugify(nameStr).slice(0, 20)}`,
        name: nameStr,
        category: "Gudang Prasmanan (Umum)",
        location: String(lokasi || "Gudang Prasmanan").trim(),
        qty: parseQty(jumlah),
        unit: "pcs",
        condition: "Baik",
        inventory_no: String(noInv || "").trim() || null,
        source_sheet: "Sheet1",
        metadata: { excel_no: no },
      });
    }
  }

  // 2. SERAGAM: Grouped by Warna + Size
  if (wb.SheetNames.includes("SERAGAM")) {
    const rows = xlsx.utils.sheet_to_json(wb.Sheets["SERAGAM"], { header: 1, defval: "" });
    let currentProduk = "Seragam";
    let currentWarna = "";
    const grouped = new Map();

    for (let i = 3; i < rows.length; i++) {
      const [produk, warna, , size, jumlah, kode] = rows[i];
      if (String(produk || "").trim()) currentProduk = String(produk).trim();
      if (String(warna || "").trim()) currentWarna = String(warna).trim();

      const sizeStr = String(size || "").trim();
      const kodeStr = String(kode || "").trim();
      // Skip summary rows that don't have size
      if (!sizeStr) continue;

      const key = `${currentProduk}|${currentWarna}|${sizeStr}`;
      if (!grouped.has(key)) {
        grouped.set(key, {
          produk: currentProduk,
          warna: currentWarna,
          size: sizeStr,
          qty: 0,
          kodes: [],
        });
      }
      const entry = grouped.get(key);
      entry.qty += parseQty(jumlah) || 1;
      if (kodeStr) entry.kodes.push(kodeStr);
    }

    for (const entry of grouped.values()) {
      const name = `${entry.produk} ${entry.warna} - Size ${entry.size}`.trim();
      assets.push({
        asset_code: `SRG-${slugify(entry.warna)}-${slugify(entry.size)}`,
        name,
        category: "Seragam",
        location: "Gudang Seragam",
        qty: entry.qty,
        unit: "pcs",
        condition: "Baik",
        inventory_no: entry.kodes.length > 0 ? `${entry.kodes[0]}..${entry.kodes[entry.kodes.length - 1]}` : null,
        source_sheet: "SERAGAM",
        metadata: {
          warna: entry.warna,
          size: entry.size,
          kodes: entry.kodes,
        },
      });
    }
  }

  // 3. Inventaris  Gudang Barang (6 side-by-side blocks)
  const gudangSheetName = wb.SheetNames.find((s) => s.trim().toLowerCase().includes("inventaris  gudang") || s.trim().toLowerCase().includes("inventaris gudang"));
  if (gudangSheetName) {
    const rows = xlsx.utils.sheet_to_json(wb.Sheets[gudangSheetName], { header: 1, defval: "" });
    const blockStarts = [0, 6, 12, 18, 24, 30];

    for (const colStart of blockStarts) {
      for (let i = 2; i < rows.length; i++) {
        const row = rows[i];
        const no = row[colStart];
        const jenis = String(row[colStart + 1] || "").trim();
        const nama = String(row[colStart + 2] || "").trim();
        const qty = row[colStart + 3];
        const kondisi = String(row[colStart + 4] || "Baik").trim() || "Baik";

        if (!nama) continue;
        const cat = jenis || `Blok-${colStart}`;
        const idx = String(no || i).trim();

        assets.push({
          asset_code: `IGB-${slugify(cat).slice(0, 15)}-${idx.padStart(3, "0")}-${slugify(nama).slice(0, 20)}`,
          name: nama,
          category: cat,
          location: cat,
          qty: parseQty(qty),
          unit: "pcs",
          condition: kondisi,
          inventory_no: null,
          source_sheet: gudangSheetName,
          metadata: { excel_no: no, block_col: colStart },
        });
      }
    }
  }

  // 4. KENDARAAN DYUMMY
  if (wb.SheetNames.includes("KENDARAAN DYUMMY")) {
    const rows = xlsx.utils.sheet_to_json(wb.Sheets["KENDARAAN DYUMMY"], { header: 1, defval: "" });
    for (let i = 2; i < rows.length; i++) {
      const r = rows[i];
      // Mobil (cols 0..7)
      const mobilNo = r[0];
      const mobilJenis = String(r[1] || "").trim();
      if (mobilJenis) {
        const plat = String(r[2] || "").trim();
        assets.push({
          asset_code: `KND-MOBIL-${String(mobilNo || i).padStart(2, "0")}-${slugify(plat || mobilJenis).slice(0, 15)}`,
          name: mobilJenis,
          category: "Kendaraan Mobil",
          location: "Pool Kendaraan",
          qty: 1,
          unit: "unit",
          condition: "Baik",
          inventory_no: plat || null,
          source_sheet: "KENDARAAN DYUMMY",
          metadata: {
            plat,
            pajak: excelDateToString(r[3]),
            bpkb: String(r[4] || "").trim(),
            kunci_serep: String(r[5] || "").trim(),
            atas_nama: String(r[6] || "").trim(),
            asal_kendaraan: String(r[7] || "").trim(),
          },
        });
      }

      // Motor (cols 9..16)
      const motorNo = r[9];
      const motorJenis = String(r[10] || "").trim();
      if (motorJenis) {
        const plat = String(r[11] || "").trim();
        assets.push({
          asset_code: `KND-MOTOR-${String(motorNo || i).padStart(2, "0")}-${slugify(plat || motorJenis).slice(0, 15)}`,
          name: motorJenis,
          category: "Kendaraan Motor",
          location: "Pool Kendaraan",
          qty: 1,
          unit: "unit",
          condition: "Baik",
          inventory_no: plat || null,
          source_sheet: "KENDARAAN DYUMMY",
          metadata: {
            plat,
            pajak: excelDateToString(r[12]),
            bpkb: String(r[13] || "").trim(),
            kunci_serep: String(r[14] || "").trim(),
            atas_nama: String(r[15] || "").trim(),
            asal_kendaraan: String(r[16] || "").trim(),
          },
        });
      }

      // Kendaraan Direktur (col 18)
      const dirKendaraan = String(r[18] || "").trim();
      if (dirKendaraan) {
        assets.push({
          asset_code: `KND-DIR-${String(i).padStart(2, "0")}-${slugify(dirKendaraan).slice(0, 15)}`,
          name: dirKendaraan,
          category: "Kendaraan Direktur",
          location: "Direktur",
          qty: 1,
          unit: "unit",
          condition: "Baik",
          inventory_no: null,
          source_sheet: "KENDARAAN DYUMMY",
          metadata: {},
        });
      }
    }
  }

  return assets;
}

async function main() {
  loadEnv();
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL / POSTGRES_URL not found in environment or .env.local");
  }

  const pool = new Pool({ connectionString });

  try {
    // 1. Run idempotent schema
    const sqlPath = path.resolve(process.cwd(), "refs/assets_management.sql");
    const schemaSql = fs.readFileSync(sqlPath, "utf8");
    await pool.query(schemaSql);
    console.log("Schema applied idempotently.");

    // 2. Parse Excel
    const excelPath = process.argv[2] || "/Users/irvan/Downloads/Data inventaris Dyummy.xlsx";
    const assets = parseExcelAssets(excelPath);
    console.log(`Parsed ${assets.length} asset rows from Excel.`);

    // 3. Idempotent insert
    let inserted = 0;
    let skipped = 0;
    for (const item of assets) {
      const res = await pool.query(
        `INSERT INTO assets (
          asset_code, name, category, location, qty, unit, condition, inventory_no, source_sheet, metadata
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb)
        ON CONFLICT (asset_code) DO NOTHING
        RETURNING id`,
        [
          item.asset_code,
          item.name,
          item.category,
          item.location,
          item.qty,
          item.unit,
          item.condition,
          item.inventory_no,
          item.source_sheet,
          JSON.stringify(item.metadata || {}),
        ]
      );
      if (res.rowCount > 0) inserted++;
      else skipped++;
    }

    console.log(`Seed complete: ${inserted} inserted, ${skipped} already existed (skipped).`);
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
