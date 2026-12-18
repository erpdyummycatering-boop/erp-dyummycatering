"use client";

import { useEffect, useMemo, useState } from "react";
import MainLayout from "@/components/MainLayout";
import {
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  Search,
  History,
  Banknote,
  FileSpreadsheet,
  X,
} from "lucide-react";
import * as XLSX from "xlsx";

interface EmployeeTabungan {
  employee_id: number;
  kode_karyawan: string | null;
  nama_lengkap: string;
  divisi: string;
  jabatan: string;
  status_karyawan: string;
  total_setoran: number;
  total_penarikan: number;
  saldo: number;
}

interface PayrollRunSummary {
  payroll_id: number;
  nama_periode: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status: string;
  total_tabungan: number;
}

interface RunDetailItem {
  payroll_id: number;
  employee_id: number;
  nama_lengkap: string;
  divisi: string;
  jabatan: string;
  nominal: number;
}

interface MutasiItem {
  jenis: "SETORAN" | "PENARIKAN";
  tanggal: string;
  nominal: number;
  kategori: string;
  keterangan: string;
}

const formatRp = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

export default function HrTabunganPage() {
  const [employees, setEmployees] = useState<EmployeeTabungan[]>([]);
  const [runs, setRuns] = useState<PayrollRunSummary[]>([]);
  const [runDetails, setRunDetails] = useState<RunDetailItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<"saldo" | "rekap">("saldo");
  const [search, setSearch] = useState("");
  const [selectedRunId, setSelectedRunId] = useState<number | "ALL">("ALL");

  // Modal Mutasi
  const [mutasiEmp, setMutasiEmp] = useState<EmployeeTabungan | null>(null);
  const [mutasiList, setMutasiList] = useState<MutasiItem[]>([]);
  const [loadingMutasi, setLoadingMutasi] = useState(false);

  // Modal Penarikan
  const [tarikEmp, setTarikEmp] = useState<EmployeeTabungan | null>(null);
  const [tarikTanggal, setTarikTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [tarikKategori, setTarikKategori] = useState<"LEBARAN" | "RESIGN" | "LAINNYA">("LEBARAN");
  const [tarikNominal, setTarikNominal] = useState("");
  const [tarikKeterangan, setTarikKeterangan] = useState("");
  const [submittingTarik, setSubmittingTarik] = useState(false);
  const [tarikError, setTarikError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/hr/tabungan");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat data tabungan");
      setEmployees(data.employees || []);
      setRuns(data.runs || []);
      setRunDetails(data.runDetails || []);
      if (data.runs?.length > 0 && selectedRunId === "ALL") {
        setSelectedRunId(Number(data.runs[0].payroll_id));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const summary = useMemo(() => {
    return employees.reduce(
      (acc, e) => {
        acc.setoran += Number(e.total_setoran || 0);
        acc.penarikan += Number(e.total_penarikan || 0);
        acc.saldo += Number(e.saldo || 0);
        return acc;
      },
      { setoran: 0, penarikan: 0, saldo: 0 }
    );
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.nama_lengkap.toLowerCase().includes(q) ||
        e.divisi.toLowerCase().includes(q) ||
        (e.kode_karyawan || "").toLowerCase().includes(q)
    );
  }, [employees, search]);

  const openMutasiModal = async (emp: EmployeeTabungan) => {
    setMutasiEmp(emp);
    setMutasiList([]);
    setLoadingMutasi(true);
    try {
      const res = await fetch(`/api/hr/tabungan/${emp.employee_id}`);
      const data = await res.json();
      if (res.ok) {
        setMutasiList(data.mutasi || []);
      }
    } finally {
      setLoadingMutasi(false);
    }
  };

  const openTarikModal = (emp: EmployeeTabungan) => {
    setTarikEmp(emp);
    setTarikTanggal(new Date().toISOString().slice(0, 10));
    setTarikKategori("LEBARAN");
    setTarikNominal(String(emp.saldo || 0));
    setTarikKeterangan("");
    setTarikError(null);
  };

  const handleSubmitTarik = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tarikEmp) return;
    setSubmittingTarik(true);
    setTarikError(null);
    try {
      const res = await fetch("/api/hr/tabungan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: tarikEmp.employee_id,
          tanggal: tarikTanggal,
          kategori: tarikKategori,
          nominal: Number(tarikNominal),
          keterangan: tarikKeterangan,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan penarikan");
      setTarikEmp(null);
      await fetchData();
    } catch (err: unknown) {
      setTarikError(err instanceof Error ? err.message : "Gagal menyimpan penarikan");
    } finally {
      setSubmittingTarik(false);
    }
  };

  // Rekap per run grouped by divisi
  const currentRun = useMemo(
    () => runs.find((r) => Number(r.payroll_id) === Number(selectedRunId)) || null,
    [runs, selectedRunId]
  );

  const groupedRunDetails = useMemo(() => {
    const items =
      selectedRunId === "ALL"
        ? runDetails
        : runDetails.filter((d) => Number(d.payroll_id) === Number(selectedRunId));

    const groups: Record<string, { items: RunDetailItem[]; subtotal: number }> = {};
    for (const item of items) {
      const key = item.divisi || "Lainnya";
      if (!groups[key]) groups[key] = { items: [], subtotal: 0 };
      groups[key].items.push(item);
      groups[key].subtotal += Number(item.nominal || 0);
    }
    return groups;
  }, [runDetails, selectedRunId]);

  const handleExportRekapExcel = () => {
    const rows: Record<string, string | number>[] = [];
    Object.entries(groupedRunDetails).forEach(([divisi, group]) => {
      group.items.forEach((item, idx) => {
        rows.push({
          No: idx + 1,
          Divisi: divisi,
          Nama: item.nama_lengkap,
          Jabatan: item.jabatan,
          Nominal: Number(item.nominal),
        });
      });
      rows.push({
        No: "",
        Divisi: `JUMLAH TAB. ${divisi.toUpperCase()}`,
        Nama: "",
        Jabatan: "",
        Nominal: group.subtotal,
      });
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap Tabungan");
    const fileName = currentRun
      ? `Rekap_Tabungan_${currentRun.nama_periode.replace(/\s+/g, "_")}.xlsx`
      : "Rekap_Tabungan_Payroll.xlsx";
    XLSX.writeFile(wb, fileName);
  };

  return (
    <MainLayout>
      <div className="p-6 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Tabungan Karyawan</h1>
            <p className="text-sm text-gray-500 mt-1">
              Akumulasi potongan tabungan dari payroll mingguan dan pencatatan penarikan (Lebaran / Resign).
            </p>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-[#5005A6]/10 text-[#5005A6]">
              <Wallet size={22} />
            </div>
            <div>
              <div className="text-xs text-gray-500">Total Saldo Tabungan Aktif</div>
              <div className="text-xl font-semibold text-gray-900">{formatRp(summary.saldo)}</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-[#639922]/10 text-[#639922]">
              <ArrowDownCircle size={22} />
            </div>
            <div>
              <div className="text-xs text-gray-500">Total Setoran (Dari Payroll)</div>
              <div className="text-xl font-semibold text-gray-900">{formatRp(summary.setoran)}</div>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-4 flex items-center gap-4">
            <div className="p-3 rounded-lg bg-[#BA7517]/10 text-[#BA7517]">
              <ArrowUpCircle size={22} />
            </div>
            <div>
              <div className="text-xs text-gray-500">Total Penarikan</div>
              <div className="text-xl font-semibold text-gray-900">{formatRp(summary.penarikan)}</div>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-2 border-b border-gray-200">
          <button
            onClick={() => setActiveTab("saldo")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "saldo"
                ? "border-[#5005A6] text-[#5005A6]"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            Saldo & Penarikan Karyawan
          </button>
          <button
            onClick={() => setActiveTab("rekap")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              activeTab === "rekap"
                ? "border-[#5005A6] text-[#5005A6]"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            Rekap Per Run Payroll
          </button>
        </div>

        {error && (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        {activeTab === "saldo" && (
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
            <div className="p-4 border-b border-gray-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative w-full sm:w-72">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Cari nama atau divisi..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#5005A6]/20 focus:border-[#5005A6]"
                />
              </div>
              <div className="text-xs text-gray-500">
                Menampilkan {filteredEmployees.length} karyawan dengan riwayat tabungan
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-600 text-xs uppercase border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3">Karyawan</th>
                    <th className="px-4 py-3">Divisi</th>
                    <th className="px-4 py-3 text-right">Total Setoran</th>
                    <th className="px-4 py-3 text-right">Total Penarikan</th>
                    <th className="px-4 py-3 text-right">Saldo Saat Ini</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Memuat data tabungan...
                      </td>
                    </tr>
                  ) : filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Belum ada data potongan tabungan dari payroll.
                      </td>
                    </tr>
                  ) : (
                    filteredEmployees.map((emp) => (
                      <tr key={emp.employee_id} className="hover:bg-gray-50/60">
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900">{emp.nama_lengkap}</div>
                          <div className="text-xs text-gray-500">
                            {emp.kode_karyawan || "-"} • {emp.status_karyawan}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-600">{emp.divisi}</td>
                        <td className="px-4 py-3 text-right text-[#639922]">
                          {formatRp(emp.total_setoran)}
                        </td>
                        <td className="px-4 py-3 text-right text-[#BA7517]">
                          {formatRp(emp.total_penarikan)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-gray-900">
                          {formatRp(emp.saldo)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() => openMutasiModal(emp)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                            >
                              <History size={14} /> Mutasi
                            </button>
                            <button
                              onClick={() => openTarikModal(emp)}
                              disabled={emp.saldo <= 0}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#5005A6] hover:bg-[#3b047a] disabled:opacity-40 rounded-lg"
                            >
                              <Banknote size={14} /> Tarik
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === "rekap" && (
          <div className="space-y-4">
            <div className="bg-white rounded-xl border border-gray-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <label className="text-sm font-medium text-gray-700">Periode Payroll:</label>
                <select
                  value={selectedRunId}
                  onChange={(e) =>
                    setSelectedRunId(e.target.value === "ALL" ? "ALL" : Number(e.target.value))
                  }
                  className="px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#5005A6]/20"
                >
                  {runs.map((r) => (
                    <option key={r.payroll_id} value={r.payroll_id}>
                      {r.nama_periode} ({formatRp(r.total_tabungan)})
                    </option>
                  ))}
                </select>
              </div>
              <button
                onClick={handleExportRekapExcel}
                disabled={Object.keys(groupedRunDetails).length === 0}
                className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium text-white bg-[#639922] hover:bg-[#52801b] disabled:opacity-40 rounded-lg"
              >
                <FileSpreadsheet size={16} /> Export Excel
              </button>
            </div>

            {Object.keys(groupedRunDetails).length === 0 ? (
              <div className="bg-white rounded-xl border border-gray-200 p-8 text-center text-gray-500 text-sm">
                Belum ada data rekap tabungan pada periode payroll ini.
              </div>
            ) : (
              <div className="space-y-4">
                {Object.entries(groupedRunDetails).map(([divisi, group]) => (
                  <div key={divisi} className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                    <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                      <span className="font-semibold text-sm text-gray-800 uppercase">{divisi}</span>
                      <span className="text-sm font-semibold text-[#5005A6]">
                        Jumlah Tab. {divisi}: {formatRp(group.subtotal)}
                      </span>
                    </div>
                    <table className="w-full text-sm text-left">
                      <thead className="text-xs text-gray-500 border-b border-gray-100">
                        <tr>
                          <th className="px-4 py-2 w-12">No</th>
                          <th className="px-4 py-2">Nama Karyawan</th>
                          <th className="px-4 py-2">Jabatan</th>
                          <th className="px-4 py-2 text-right">Nominal Tabungan</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {group.items.map((item, idx) => (
                          <tr key={`${item.payroll_id}-${item.employee_id}-${idx}`}>
                            <td className="px-4 py-2 text-gray-500">{idx + 1}</td>
                            <td className="px-4 py-2 font-medium text-gray-900">{item.nama_lengkap}</td>
                            <td className="px-4 py-2 text-gray-600">{item.jabatan}</td>
                            <td className="px-4 py-2 text-right font-medium text-gray-900">
                              {formatRp(item.nominal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal Mutasi */}
      {mutasiEmp && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">Mutasi Tabungan — {mutasiEmp.nama_lengkap}</h3>
                <p className="text-xs text-gray-500">Saldo saat ini: {formatRp(mutasiEmp.saldo)}</p>
              </div>
              <button onClick={() => setMutasiEmp(null)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              {loadingMutasi ? (
                <div className="text-center py-8 text-sm text-gray-500">Memuat riwayat mutasi...</div>
              ) : mutasiList.length === 0 ? (
                <div className="text-center py-8 text-sm text-gray-500">Belum ada mutasi.</div>
              ) : (
                <div className="space-y-2">
                  {mutasiList.map((m, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-lg border border-gray-100 bg-gray-50/50"
                    >
                      <div>
                        <div className="text-sm font-medium text-gray-900">{m.keterangan}</div>
                        <div className="text-xs text-gray-500">
                          {m.tanggal?.slice(0, 10)} • {m.kategori}
                        </div>
                      </div>
                      <div
                        className={`text-sm font-semibold ${
                          m.jenis === "SETORAN" ? "text-[#639922]" : "text-[#E24B4A]"
                        }`}
                      >
                        {m.jenis === "SETORAN" ? "+" : "-"}
                        {formatRp(m.nominal)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tarik Tabungan */}
      {tarikEmp && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">Tarik Tabungan</h3>
                <p className="text-xs text-gray-500">
                  {tarikEmp.nama_lengkap} • Saldo: {formatRp(tarikEmp.saldo)}
                </p>
              </div>
              <button onClick={() => setTarikEmp(null)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmitTarik} className="p-5 space-y-4">
              {tarikError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {tarikError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Tanggal Penarikan</label>
                <input
                  type="date"
                  required
                  value={tarikTanggal}
                  onChange={(e) => setTarikTanggal(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Kategori</label>
                <select
                  value={tarikKategori}
                  onChange={(e) => setTarikKategori(e.target.value as "LEBARAN" | "RESIGN" | "LAINNYA")}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                >
                  <option value="LEBARAN">Lebaran (Tahunan)</option>
                  <option value="RESIGN">Resign</option>
                  <option value="LAINNYA">Lainnya</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-gray-700">Nominal Penarikan (Rp)</label>
                  <button
                    type="button"
                    onClick={() => setTarikNominal(String(tarikEmp.saldo))}
                    className="text-xs text-[#5005A6] hover:underline"
                  >
                    Tarik Semua
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min={1}
                  max={tarikEmp.saldo}
                  value={tarikNominal}
                  onChange={(e) => setTarikNominal(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Keterangan (Opsional)</label>
                <input
                  type="text"
                  placeholder="Misal: Pencairan tabungan Lebaran 2026"
                  value={tarikKeterangan}
                  onChange={(e) => setTarikKeterangan(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTarikEmp(null)}
                  className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingTarik}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#5005A6] hover:bg-[#3b047a] disabled:opacity-50 rounded-lg"
                >
                  {submittingTarik ? "Menyimpan..." : "Simpan Penarikan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </MainLayout>
  );
}
