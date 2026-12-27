import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import * as fs from "fs";
import * as path from "path";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";
import { getSlSettings } from "@/lib/sekar-langit/settings";

function fmtDate(value: string | Date | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function fmtRp(n: number) {
  return Number(n || 0).toLocaleString("id-ID");
}

function wrapText(text: string, maxWidth: number, font: any, size: number): string[] {
  const result: string[] = [];
  const paragraphs = String(text || "").split(/\r?\n/);
  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidth) {
        line = test;
      } else {
        if (line) result.push(line);
        line = word;
      }
    }
    if (line) result.push(line);
  }
  return result.length ? result : [""];
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await pool.connect();
  try {
    const orderRes = await client.query(
      `SELECT o.*, c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       WHERE o.id = $1 AND o.lini = $2`,
      [Number(id), SL_LINI]
    );
    if (!orderRes.rows[0]) {
      return NextResponse.json({ error: "Invoice tidak ditemukan" }, { status: 404 });
    }
    const order = orderRes.rows[0];

    const itemsRes = await client.query(
      `SELECT oi.*, p.name AS product_name, p.description AS product_description
       FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = $1
       ORDER BY oi.id`,
      [Number(id)]
    );
    const settings = await getSlSettings(client);
    const items = itemsRes.rows;

    const total = Number(order.grand_total || 0);
    const paid = Number(order.paid_amount || 0);
    const sisa = Math.max(0, total - paid);
    const invoiceNo = order.invoice_no || order.no_struk || `INV-${order.id}`;

    // Build A4 PDF (595.28 x 841.89 pt)
    const pdfDoc = await PDFDocument.create();
    const pageWidth = 595.28;
    const pageHeight = 841.89;
    const marginX = 40;
    const contentWidth = pageWidth - marginX * 2;
    let page = pdfDoc.addPage([pageWidth, pageHeight]);

    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const black = rgb(0, 0, 0);
    const navy = rgb(0.05, 0.12, 0.24);
    const grayBg = rgb(0.9, 0.91, 0.92);

    let y = pageHeight - 38;

    // ── Header: Logo (left) & Invoice meta (right) ──
    try {
      const logoPath = path.resolve(process.cwd(), "public/images/sekar-langit-logo.png");
      if (fs.existsSync(logoPath)) {
        const logoBytes = fs.readFileSync(logoPath);
        const logoImg = await pdfDoc.embedPng(logoBytes);
        const targetH = 54;
        const targetW = (logoImg.width / logoImg.height) * targetH;
        page.drawImage(logoImg, { x: marginX, y: y - targetH + 8, width: targetW, height: targetH });
      }
    } catch {
      // Fallback text logo if image missing
      page.drawText(settings.companyName, { x: marginX, y: y - 24, size: 18, font: fontBold, color: rgb(0, 0.47, 0.71) });
    }

    const drawRightText = (text: string, topY: number, size: number, font: any, color = navy) => {
      const w = font.widthOfTextAtSize(text, size);
      page.drawText(text, { x: pageWidth - marginX - w, y: topY, size, font, color });
    };

    drawRightText("Invoice", y - 10, 22, fontBold, navy);
    drawRightText(`Nomor : ${invoiceNo}`, y - 27, 10, fontBold, navy);
    drawRightText(`Tanggal : ${fmtDate(order.order_date)}`, y - 40, 9.5, fontRegular, navy);
    drawRightText(`Tgl. Jatuh Tempo : ${fmtDate(order.due_date)}`, y - 53, 9.5, fontRegular, navy);

    y -= 78;

    // ── Two Boxed Info Cards ──
    const boxGap = 16;
    const boxW = (contentWidth - boxGap) / 2;
    const boxH = 74;

    page.drawText("Informasi Perusahaan :", { x: marginX, y, size: 9, font: fontRegular, color: black });
    page.drawText("Tagihan Kepada :", { x: marginX + boxW + boxGap, y, size: 9, font: fontRegular, color: black });
    y -= 6;

    // Left box
    page.drawRectangle({ x: marginX, y: y - boxH, width: boxW, height: boxH, borderColor: black, borderWidth: 0.8 });
    let ly = y - 15;
    page.drawText(settings.companyName, { x: marginX + 10, y: ly, size: 10, font: fontBold, color: black });
    ly -= 13;
    for (const ln of wrapText(settings.companyAddress, boxW - 20, fontRegular, 8.8)) {
      page.drawText(ln, { x: marginX + 10, y: ly, size: 8.8, font: fontRegular, color: black });
      ly -= 11;
    }
    page.drawText(`Telp: ${settings.companyPhone}`, { x: marginX + 10, y: ly, size: 8.8, font: fontRegular, color: black });
    ly -= 11;
    page.drawText(`Email: ${settings.companyEmail}`, { x: marginX + 10, y: ly, size: 8.8, font: fontRegular, color: black });

    // Right box
    const rx = marginX + boxW + boxGap;
    page.drawRectangle({ x: rx, y: y - boxH, width: boxW, height: boxH, borderColor: black, borderWidth: 0.8 });
    let ry = y - 15;
    page.drawText(order.customer_name || "-", { x: rx + 10, y: ry, size: 10, font: fontBold, color: black });
    ry -= 13;
    for (const ln of wrapText(order.venue || order.customer_address || "-", boxW - 20, fontRegular, 8.8).slice(0, 4)) {
      page.drawText(ln, { x: rx + 10, y: ry, size: 8.8, font: fontRegular, color: black });
      ry -= 11;
    }

    y -= boxH + 18;

    // ── Table ──
    const cols = [
      { label: "Produk", width: contentWidth * 0.26, align: "left" },
      { label: "Deskripsi", width: contentWidth * 0.36, align: "left" },
      { label: "Kuantitas", width: contentWidth * 0.13, align: "center" },
      { label: "Harga", width: contentWidth * 0.12, align: "center" },
      { label: "Jumlah", width: contentWidth * 0.13, align: "center" },
    ];

    const drawHeaderRow = (topY: number) => {
      const h = 20;
      let cx = marginX;
      for (const c of cols) {
        page.drawRectangle({ x: cx, y: topY - h, width: c.width, height: h, borderColor: black, borderWidth: 0.8 });
        const tw = fontBold.widthOfTextAtSize(c.label, 9);
        const tx = c.align === "center" ? cx + (c.width - tw) / 2 : cx + 7;
        page.drawText(c.label, { x: tx, y: topY - 13.5, size: 9, font: fontBold, color: black });
        cx += c.width;
      }
      return topY - h;
    };

    y = drawHeaderRow(y);

    const fontSizeRow = 8.8;
    const lineH = 11;

    const allRows: { product: string; desc: string; qty: string; price: string; amount: string }[] = items.map((it: any) => ({
      product: String(it.product_name || "-"),
      desc: String(it.custom_menu || it.product_description || "-"),
      qty: String(it.quantity),
      price: fmtRp(it.price),
      amount: fmtRp(it.subtotal),
    }));

    if (Number(order.shipping_fee || 0) > 0) {
      allRows.push({
        product: "Biaya Kirim",
        desc: "",
        qty: "1",
        price: fmtRp(order.shipping_fee),
        amount: fmtRp(order.shipping_fee),
      });
    }

    for (const row of allRows) {
      const prodLines = wrapText(row.product, cols[0].width - 14, fontRegular, fontSizeRow);
      const descLines = wrapText(row.desc, cols[1].width - 14, fontRegular, fontSizeRow);
      const maxLines = Math.max(prodLines.length, descLines.length, 1);
      const rowH = Math.max(20, maxLines * lineH + 10);

      // Keep footer space on last page
      if (y - rowH < 160) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        y = drawHeaderRow(pageHeight - 40);
      }

      let cx = marginX;
      for (const c of cols) {
        page.drawRectangle({ x: cx, y: y - rowH, width: c.width, height: rowH, borderColor: black, borderWidth: 0.8 });
        cx += c.width;
      }

      // Col 0: Produk (vertically centered)
      const prodBlockH = prodLines.length * lineH;
      let py = y - (rowH - prodBlockH) / 2 - 8;
      for (const ln of prodLines) {
        page.drawText(ln, { x: marginX + 7, y: py, size: fontSizeRow, font: fontRegular, color: black });
        py -= lineH;
      }

      // Col 1: Deskripsi (top aligned)
      let dy = y - 13;
      for (const ln of descLines) {
        page.drawText(ln, { x: marginX + cols[0].width + 7, y: dy, size: fontSizeRow, font: fontRegular, color: black });
        dy -= lineH;
      }

      // Col 2: Kuantitas (centered)
      const midY = y - rowH / 2 - 3;
      const c2x = marginX + cols[0].width + cols[1].width;
      const qw = fontRegular.widthOfTextAtSize(row.qty, fontSizeRow);
      page.drawText(row.qty, { x: c2x + (cols[2].width - qw) / 2, y: midY, size: fontSizeRow, font: fontRegular, color: black });

      // Col 3: Harga (right)
      const c3x = c2x + cols[2].width;
      const pw = fontRegular.widthOfTextAtSize(row.price, fontSizeRow);
      page.drawText(row.price, { x: c3x + cols[3].width - pw - 7, y: midY, size: fontSizeRow, font: fontRegular, color: black });

      // Col 4: Jumlah (right)
      const c4x = c3x + cols[3].width;
      const aw = fontRegular.widthOfTextAtSize(row.amount, fontSizeRow);
      page.drawText(row.amount, { x: c4x + cols[4].width - aw - 7, y: midY, size: fontSizeRow, font: fontRegular, color: black });

      y -= rowH;
    }

    // ── Footer + Signature (always kept together on same page) ──
    if (y < 165) {
      page = pdfDoc.addPage([pageWidth, pageHeight]);
      y = pageHeight - 60;
    }

    y -= 16;

    // Left: Pesan & Rekening
    let fy = y;
    page.drawText("Pesan", { x: marginX, y: fy, size: 9.5, font: fontBold, color: black });
    fy -= 16;
    page.drawText("Pembayaran :", { x: marginX, y: fy, size: 9, font: fontRegular, color: black });
    fy -= 15;
    page.drawText("BCA : ", { x: marginX, y: fy, size: 9, font: fontRegular, color: black });
    page.drawText(settings.bankBca, { x: marginX + fontRegular.widthOfTextAtSize("BCA : ", 9), y: fy, size: 9, font: fontBold, color: black });
    fy -= 14;
    page.drawText("Mandiri : ", { x: marginX, y: fy, size: 9, font: fontRegular, color: black });
    page.drawText(settings.bankMandiri, { x: marginX + fontRegular.widthOfTextAtSize("Mandiri : ", 9), y: fy, size: 9, font: fontBold, color: black });
    fy -= 15;
    page.drawText(`A.n.${settings.companyPt}`, { x: marginX, y: fy, size: 9, font: fontRegular, color: black });

    // Right: Totals
    const totX = pageWidth - marginX - 220;
    const totW = 220;
    const drawTotRow = (label: string, val: string, rowY: number, bold = false, shaded = false) => {
      if (shaded) {
        page.drawRectangle({ x: totX, y: rowY - 4, width: totW, height: 16, color: grayBg });
      }
      const f = bold ? fontBold : fontRegular;
      page.drawText(label, { x: totX + 6, y: rowY, size: 9, font: f, color: black });
      const vw = f.widthOfTextAtSize(val, 9);
      page.drawText(val, { x: totX + totW - vw - 6, y: rowY, size: 9, font: f, color: black });
    };

    let ty = y;
    drawTotRow("Subtotal", `Rp ${fmtRp(total)}`, ty);
    ty -= 14;
    drawTotRow("Total", `Rp ${fmtRp(total)}`, ty);
    ty -= 14;
    drawTotRow("Pembayaran Diterima", `Rp ${fmtRp(paid)}`, ty);
    ty -= 15;
    drawTotRow("Sisa Tagihan", `Rp ${fmtRp(sisa)}`, ty, true, true);

    // Signature block bottom right (same page)
    const sigCenterX = pageWidth - marginX - 80;
    let sy = Math.min(fy, ty) - 28;
    const drawCentered = (text: string, syPos: number, size: number, font: any, underline = false) => {
      const w = font.widthOfTextAtSize(text, size);
      const sx = sigCenterX - w / 2;
      page.drawText(text, { x: sx, y: syPos, size, font, color: black });
      if (underline) {
        page.drawLine({ start: { x: sx, y: syPos - 1.5 }, end: { x: sx + w, y: syPos - 1.5 }, thickness: 0.7, color: black });
      }
    };

    drawCentered("Dengan Hormat,", sy, 9, fontRegular);
    sy -= 54;
    drawCentered(settings.signatoryName, sy, 9, fontBold, true);
    sy -= 12;
    drawCentered(settings.signatoryTitle, sy, 9, fontRegular);

    const pdfBytes = await pdfDoc.save();
    const safeName = invoiceNo.replace(/[^a-zA-Z0-9_-]/g, "_");
    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="Invoice_${safeName}.pdf"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: any) {
    console.error("Gagal membuat PDF invoice Sekar Langit:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
