import { NextResponse } from "next/server";
import pool from "@/lib/db";

export async function GET(
  _req: Request,
  context: { params: Promise<{ employeeId: string }> }
) {
  try {
    const { employeeId } = await context.params;
    const empId = Number(employeeId);
    if (!empId || Number.isNaN(empId)) {
      return NextResponse.json({ error: "ID karyawan tidak valid" }, { status: 400 });
    }

    const empRes = await pool.query(
      `SELECT e.id, e.kode_karyawan, e.nama_lengkap,
              COALESCE(NULLIF(TRIM(d.nama), ''), 'Lainnya') AS divisi,
              COALESCE(NULLIF(TRIM(pos.nama), ''), '-') AS jabatan,
              COALESCE(e.status, '-') AS status_karyawan
       FROM hr_employees e
       LEFT JOIN hr_departments d ON d.id = e.department_id
       LEFT JOIN hr_positions pos ON pos.id = e.position_id
       WHERE e.id = $1`,
      [empId]
    );
    if (empRes.rows.length === 0) {
      return NextResponse.json({ error: "Karyawan tidak ditemukan" }, { status: 404 });
    }

    const mutasiRes = await pool.query(
      `
      SELECT
        'SETORAN' AS jenis,
        p.tanggal_selesai::TEXT AS tanggal,
        pd.potongan_tabungan::BIGINT AS nominal,
        'PAYROLL' AS kategori,
        p.nama_periode AS keterangan,
        pd.created_at
      FROM hr_payroll_details pd
      JOIN hr_payrolls p ON p.id = pd.payroll_id
      WHERE pd.employee_id = $1 AND pd.potongan_tabungan > 0

      UNION ALL

      SELECT
        'PENARIKAN' AS jenis,
        tp.tanggal::TEXT AS tanggal,
        tp.nominal::BIGINT AS nominal,
        tp.kategori,
        COALESCE(tp.keterangan, tp.kategori) AS keterangan,
        tp.created_at
      FROM hr_tabungan_penarikan tp
      WHERE tp.employee_id = $1

      ORDER BY tanggal DESC, created_at DESC
      `,
      [empId]
    );

    return NextResponse.json({
      employee: empRes.rows[0],
      mutasi: mutasiRes.rows,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memuat mutasi tabungan";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
