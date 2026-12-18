import { NextResponse } from "next/server";
import pool from "@/lib/db";

async function ensureTabunganTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS hr_tabungan_penarikan (
      id BIGSERIAL PRIMARY KEY,
      employee_id BIGINT NOT NULL,
      tanggal DATE NOT NULL DEFAULT CURRENT_DATE,
      nominal BIGINT NOT NULL CHECK (nominal > 0),
      kategori VARCHAR(50) NOT NULL DEFAULT 'LAINNYA',
      keterangan TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

export async function GET() {
  try {
    await ensureTabunganTable();

    const empRes = await pool.query(`
      WITH setoran AS (
        SELECT
          pd.employee_id,
          COALESCE(SUM(pd.potongan_tabungan), 0)::BIGINT AS total_setoran
        FROM hr_payroll_details pd
        JOIN hr_payrolls p ON p.id = pd.payroll_id
        WHERE pd.potongan_tabungan > 0
        GROUP BY pd.employee_id
      ),
      penarikan AS (
        SELECT
          employee_id,
          COALESCE(SUM(nominal), 0)::BIGINT AS total_penarikan
        FROM hr_tabungan_penarikan
        GROUP BY employee_id
      )
      SELECT
        e.id AS employee_id,
        e.kode_karyawan,
        e.nama_lengkap,
        COALESCE(NULLIF(TRIM(d.nama), ''), 'Lainnya') AS divisi,
        COALESCE(NULLIF(TRIM(pos.nama), ''), '-') AS jabatan,
        COALESCE(e.status, '-') AS status_karyawan,
        COALESCE(s.total_setoran, 0)::BIGINT AS total_setoran,
        COALESCE(p.total_penarikan, 0)::BIGINT AS total_penarikan,
        (COALESCE(s.total_setoran, 0) - COALESCE(p.total_penarikan, 0))::BIGINT AS saldo
      FROM hr_employees e
      LEFT JOIN hr_departments d ON d.id = e.department_id
      LEFT JOIN hr_positions pos ON pos.id = e.position_id
      LEFT JOIN setoran s ON s.employee_id = e.id
      LEFT JOIN penarikan p ON p.employee_id = e.id
      WHERE COALESCE(s.total_setoran, 0) > 0 OR COALESCE(p.total_penarikan, 0) > 0
      ORDER BY divisi ASC, e.nama_lengkap ASC
    `);

    const runsRes = await pool.query(`
      SELECT
        p.id AS payroll_id,
        p.nama_periode,
        p.tanggal_mulai,
        p.tanggal_selesai,
        p.status,
        COALESCE(SUM(pd.potongan_tabungan), 0)::BIGINT AS total_tabungan
      FROM hr_payrolls p
      JOIN hr_payroll_details pd ON pd.payroll_id = p.id
      WHERE pd.potongan_tabungan > 0
      GROUP BY p.id, p.nama_periode, p.tanggal_mulai, p.tanggal_selesai, p.status
      ORDER BY p.tanggal_selesai DESC, p.id DESC
    `);

    const runDetailsRes = await pool.query(`
      SELECT
        pd.payroll_id,
        pd.employee_id,
        e.nama_lengkap,
        COALESCE(NULLIF(TRIM(d.nama), ''), 'Lainnya') AS divisi,
        COALESCE(NULLIF(TRIM(pos.nama), ''), '-') AS jabatan,
        pd.potongan_tabungan::BIGINT AS nominal
      FROM hr_payroll_details pd
      JOIN hr_employees e ON e.id = pd.employee_id
      LEFT JOIN hr_departments d ON d.id = e.department_id
      LEFT JOIN hr_positions pos ON pos.id = e.position_id
      WHERE pd.potongan_tabungan > 0
      ORDER BY pd.payroll_id DESC, divisi ASC, e.nama_lengkap ASC
    `);

    return NextResponse.json({
      employees: empRes.rows,
      runs: runsRes.rows,
      runDetails: runDetailsRes.rows,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memuat data tabungan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    await ensureTabunganTable();
    const body = await req.json();
    const employeeId = Number(body.employee_id);
    const nominal = Math.round(Number(body.nominal));
    const tanggal = body.tanggal || new Date().toISOString().slice(0, 10);
    const kategori = String(body.kategori || "LAINNYA").toUpperCase();
    const keterangan = body.keterangan ? String(body.keterangan).trim() : null;

    if (!employeeId || Number.isNaN(employeeId)) {
      return NextResponse.json({ error: "Karyawan wajib dipilih" }, { status: 400 });
    }
    if (!nominal || Number.isNaN(nominal) || nominal <= 0) {
      return NextResponse.json({ error: "Nominal penarikan harus lebih dari 0" }, { status: 400 });
    }
    if (!["LEBARAN", "RESIGN", "LAINNYA"].includes(kategori)) {
      return NextResponse.json({ error: "Kategori penarikan tidak valid" }, { status: 400 });
    }

    const saldoRes = await pool.query(
      `
      SELECT
        COALESCE((SELECT SUM(potongan_tabungan) FROM hr_payroll_details WHERE employee_id = $1 AND potongan_tabungan > 0), 0)::BIGINT AS total_setoran,
        COALESCE((SELECT SUM(nominal) FROM hr_tabungan_penarikan WHERE employee_id = $1), 0)::BIGINT AS total_penarikan
      `,
      [employeeId]
    );

    const totalSetoran = Number(saldoRes.rows[0]?.total_setoran || 0);
    const totalPenarikan = Number(saldoRes.rows[0]?.total_penarikan || 0);
    const saldoSaatIni = totalSetoran - totalPenarikan;

    if (nominal > saldoSaatIni) {
      return NextResponse.json(
        { error: `Nominal penarikan (Rp ${nominal.toLocaleString("id-ID")}) melebihi saldo saat ini (Rp ${saldoSaatIni.toLocaleString("id-ID")})` },
        { status: 400 }
      );
    }

    const insertRes = await pool.query(
      `
      INSERT INTO hr_tabungan_penarikan (employee_id, tanggal, nominal, kategori, keterangan)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
      `,
      [employeeId, tanggal, nominal, kategori, keterangan]
    );

    return NextResponse.json({
      success: true,
      data: insertRes.rows[0],
      saldo_terbaru: saldoSaatIni - nominal,
    }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal menyimpan penarikan tabungan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
