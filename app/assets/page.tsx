"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Package,
  Search,
  Plus,
  ClipboardCheck,
  History,
  Edit3,
  Trash2,
  X,
  CheckCircle2,
  AlertTriangle,
  BarChart3,
  PieChart as PieChartIcon,
  Download,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { PageHeader } from "@/components/ui/PageHeader";
import { Pagination } from "@/components/ui/Pagination";
import * as XLSX from "xlsx";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";

interface Asset {
  id: number;
  asset_code: string;
  name: string;
  category: string;
  location: string | null;
  qty: number;
  unit: string;
  condition: string;
  inventory_no: string | null;
  source_sheet: string | null;
  notes: string | null;
  last_opname_at: string | null;
}

interface CategorySummary {
  category: string;
  item_count: number;
  total_qty: number;
}

interface OpnameSession {
  id: number;
  opname_code: string;
  title: string;
  opname_date: string;
  conducted_by: string;
  notes: string | null;
  total_items: number;
  total_diff: number;
  created_at: string;
}

const CONDITIONS = ["Baik", "Rusak Ringan", "Rusak Berat", "Hilang"];
const CONDITION_COLORS: Record<string, string> = {
  Baik: "#639922",
  "Rusak Ringan": "#BA7517",
  "Rusak Berat": "#E24B4A",
  Hilang: "#6B7280",
};

export default function AssetsPage() {
  return (
    <Suspense fallback={<div className="p-6 text-sm text-gray-500">Memuat...</div>}>
      <AssetsContent />
    </Suspense>
  );
}

function AssetsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tabParam = searchParams?.get("tab");
  const initialTab =
    tabParam === "opname" || tabParam === "history" || tabParam === "categories"
      ? tabParam
      : "list";
  const [activeTab, setActiveTab] = useState<"list" | "categories" | "opname" | "history">(
    initialTab
  );

  useEffect(() => {
    if (tabParam === "opname" || tabParam === "history" || tabParam === "categories") {
      setActiveTab(tabParam);
    } else {
      setActiveTab("list");
    }
  }, [tabParam]);

  const switchTab = (tab: "list" | "categories" | "opname" | "history") => {
    setActiveTab(tab);
    router.push(tab === "list" ? "/assets" : `/assets?tab=${tab}`);
  };
  const [assets, setAssets] = useState<Asset[]>([]);
  const [categories, setCategories] = useState<CategorySummary[]>([]);
  const [summary, setSummary] = useState({
    total_items: 0,
    total_qty: 0,
    baik_count: 0,
    non_baik_count: 0,
  });
  const [opnames, setOpnames] = useState<OpnameSession[]>([]);
  const [categoryRows, setCategoryRows] = useState<
    { id: number; name: string; description: string | null; item_count: number; total_qty: number }[]
  >([]);
  const [showCatModal, setShowCatModal] = useState(false);
  const [editingCat, setEditingCat] = useState<{ id: number; name: string; description: string | null } | null>(null);
  const [catForm, setCatForm] = useState({ name: "", description: "" });
  const [loading, setLoading] = useState(true);

  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [selectedCondition, setSelectedCondition] = useState("ALL");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Add / Edit Modal
  const [showModal, setShowModal] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [isNewCategory, setIsNewCategory] = useState(false);
  const [form, setForm] = useState({
    asset_code: "",
    name: "",
    category: "",
    location: "",
    qty: 0,
    unit: "pcs",
    condition: "Baik",
    inventory_no: "",
    notes: "",
  });

  // Stock Opname State
  const [opnameTitle, setOpnameTitle] = useState(
    `Stock Opname ${new Date().toLocaleDateString("id-ID")}`
  );
  const [opnameBy, setOpnameBy] = useState("Admin");
  const [opnameNotes, setOpnameNotes] = useState("");
  const [opnameInputs, setOpnameInputs] = useState<
    Record<number, { physical_qty: number; physical_condition: string; notes: string }>
  >({});
  const [savingOpname, setSavingOpname] = useState(false);

  const fetchAssets = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedCategory !== "ALL") params.set("category", selectedCategory);
      if (selectedCondition !== "ALL") params.set("condition", selectedCondition);
      if (search.trim()) params.set("search", search.trim());

      const res = await fetch(`/api/assets?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setAssets(data.assets || []);
        setCategories(data.categories || []);
        setSummary(
          data.summary || {
            total_items: 0,
            total_qty: 0,
            baik_count: 0,
            non_baik_count: 0,
          }
        );

        // Initialize opname inputs for loaded assets
        const initial: Record<
          number,
          { physical_qty: number; physical_condition: string; notes: string }
        > = {};
        for (const a of data.assets || []) {
          initial[a.id] = {
            physical_qty: a.qty,
            physical_condition: a.condition || "Baik",
            notes: "",
          };
        }
        setOpnameInputs(initial);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedCategory, selectedCondition, search]);

  const fetchOpnames = useCallback(async () => {
    const res = await fetch("/api/assets/opname");
    const data = await res.json();
    if (res.ok) setOpnames(data.opnames || []);
  }, []);

  const fetchCategoryRows = useCallback(async () => {
    const res = await fetch("/api/assets/categories");
    const data = await res.json();
    if (res.ok) setCategoryRows(data.categories || []);
  }, []);

  useEffect(() => {
    setPage(1);
    fetchAssets();
  }, [fetchAssets]);

  useEffect(() => {
    if (activeTab === "history") {
      fetchOpnames();
    } else if (activeTab === "categories") {
      fetchCategoryRows();
    }
  }, [activeTab, fetchOpnames, fetchCategoryRows]);

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const method = editingCat ? "PUT" : "POST";
    const payload = editingCat ? { id: editingCat.id, ...catForm } : catForm;
    const res = await fetch("/api/assets/categories", {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setShowCatModal(false);
      fetchCategoryRows();
      fetchAssets();
    } else {
      const err = await res.json();
      alert(err.error || "Gagal menyimpan kategori");
    }
  };

  const handleDeleteCategory = async (cat: { id: number; name: string }) => {
    if (!confirm(`Hapus kategori "${cat.name}"?`)) return;
    const res = await fetch(`/api/assets/categories?id=${cat.id}`, { method: "DELETE" });
    if (res.ok) {
      fetchCategoryRows();
      fetchAssets();
    } else {
      const err = await res.json();
      alert(err.error || "Gagal menghapus kategori");
    }
  };

  const openAddModal = () => {
    setEditingAsset(null);
    setIsNewCategory(false);
    setForm({
      asset_code: "",
      name: "",
      category:
        selectedCategory !== "ALL"
          ? selectedCategory
          : categories[0]?.category || "Gudang Prasmanan (Umum)",
      location: "",
      qty: 1,
      unit: "pcs",
      condition: "Baik",
      inventory_no: "",
      notes: "",
    });
    setShowModal(true);
  };

  const openEditModal = (asset: Asset) => {
    setEditingAsset(asset);
    setIsNewCategory(false);
    setForm({
      asset_code: asset.asset_code,
      name: asset.name,
      category: asset.category,
      location: asset.location || "",
      qty: asset.qty,
      unit: asset.unit,
      condition: asset.condition,
      inventory_no: asset.inventory_no || "",
      notes: asset.notes || "",
    });
    setShowModal(true);
  };

  const handleExportExcel = () => {
    const rows = assets.map((a, idx) => ({
      No: idx + 1,
      Kode: a.asset_code,
      "Nama Aset": a.name,
      Kategori: a.category,
      Lokasi: a.location || "-",
      Qty: a.qty,
      Satuan: a.unit,
      Kondisi: a.condition,
      "No. Inventaris / Plat": a.inventory_no || "-",
      "Terakhir Opname": a.last_opname_at
        ? new Date(a.last_opname_at).toLocaleDateString("id-ID")
        : "-",
      Catatan: a.notes || "",
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Data Aset");
    XLSX.writeFile(wb, `Asset_Dyummy_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleSaveAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingAsset ? `/api/assets/${editingAsset.id}` : "/api/assets";
    const method = editingAsset ? "PUT" : "POST";

    const res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });

    if (res.ok) {
      setShowModal(false);
      fetchAssets();
    } else {
      const err = await res.json();
      alert(err.error || "Gagal menyimpan aset");
    }
  };

  const handleDeleteAsset = async (asset: Asset) => {
    if (!confirm(`Hapus aset "${asset.name}"?`)) return;
    const res = await fetch(`/api/assets/${asset.id}`, { method: "DELETE" });
    if (res.ok) fetchAssets();
  };

  const handleSubmitOpname = async () => {
    if (assets.length === 0) return;
    setSavingOpname(true);
    try {
      const items = assets.map((a) => {
        const inp = opnameInputs[a.id] || {
          physical_qty: a.qty,
          physical_condition: a.condition,
          notes: "",
        };
        return {
          asset_id: a.id,
          system_qty: a.qty,
          physical_qty: Number(inp.physical_qty) || 0,
          previous_condition: a.condition,
          physical_condition: inp.physical_condition,
          notes: inp.notes,
        };
      });

      const res = await fetch("/api/assets/opname", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: opnameTitle,
          conducted_by: opnameBy,
          notes: opnameNotes,
          items,
        }),
      });

      if (res.ok) {
        alert("Stock Opname berhasil disimpan! Master aset telah diperbarui.");
        setActiveTab("list");
        fetchAssets();
      } else {
        const err = await res.json();
        alert(err.error || "Gagal menyimpan stock opname");
      }
    } finally {
      setSavingOpname(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Asset Management & Stock Opname"
        subtitle="Pencatatan inventaris per kategori, kondisi barang, dan stock opname fisik."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => switchTab("list")}
              className={`btn btn-sm ${activeTab === "list" ? "btn-primary" : "btn-secondary"}`}
            >
              Daftar Aset
            </button>
            <button
              onClick={() => switchTab("categories")}
              className={`btn btn-sm ${activeTab === "categories" ? "btn-primary" : "btn-secondary"}`}
            >
              Kategori Aset
            </button>
            <button
              onClick={() => switchTab("opname")}
              className={`btn btn-sm ${activeTab === "opname" ? "btn-primary" : "btn-secondary"}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <ClipboardCheck className="w-4 h-4" />
              Stock Opname
            </button>
            <button
              onClick={() => switchTab("history")}
              className={`btn btn-sm ${activeTab === "history" ? "btn-primary" : "btn-secondary"}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <History className="w-4 h-4" />
              Riwayat Opname
            </button>
          </div>
        }
      />

      {/* KPI Scorecards */}
      {(() => {
        const baikPct =
          summary.total_items > 0
            ? Math.round((summary.baik_count / summary.total_items) * 100)
            : 0;
        const nonBaikPct =
          summary.total_items > 0
            ? Math.round((summary.non_baik_count / summary.total_items) * 100)
            : 0;
        const opnamedCount = assets.filter((a) => Boolean(a.last_opname_at)).length;

        return (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 mb-5">
            <div className="erp-card" style={{ padding: "16px 20px" }}>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Total Jenis Aset
              </p>
              <p className="text-2xl font-semibold text-gray-900 mt-1.5">{summary.total_items}</p>
              <p className="text-xs text-gray-400 mt-1">{categories.length} kategori aktif</p>
            </div>
            <div className="erp-card" style={{ padding: "16px 20px" }}>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Total Qty Tercatat
              </p>
              <p className="text-2xl font-semibold text-[#5005A6] mt-1.5">
                {summary.total_qty.toLocaleString("id-ID")}
              </p>
              <p className="text-xs text-gray-400 mt-1">Unit / pcs fisik</p>
            </div>
            <div className="erp-card" style={{ padding: "16px 20px" }}>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Kondisi Baik
              </p>
              <p className="text-2xl font-semibold text-[#639922] mt-1.5 flex items-center gap-1.5">
                <CheckCircle2 className="w-5 h-5" />
                {summary.baik_count}
              </p>
              <p className="text-xs text-gray-400 mt-1">{baikPct}% dari total jenis</p>
            </div>
            <div className="erp-card" style={{ padding: "16px 20px" }}>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Perlu Perhatian
              </p>
              <p className="text-2xl font-semibold text-[#BA7517] mt-1.5 flex items-center gap-1.5">
                <AlertTriangle className="w-5 h-5" />
                {summary.non_baik_count}
              </p>
              <p className="text-xs text-gray-400 mt-1">{nonBaikPct}% rusak / hilang</p>
            </div>
            <div className="erp-card col-span-2 lg:col-span-1" style={{ padding: "16px 20px" }}>
              <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                Cakupan Opname
              </p>
              <p className="text-2xl font-semibold text-[#378ADD] mt-1.5">
                {opnamedCount} / {assets.length}
              </p>
              <p className="text-xs text-gray-400 mt-1">Item sudah di-opname</p>
            </div>
          </div>
        );
      })()}

      {/* Charts Section */}
      {activeTab === "list" && categories.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-5">
          <div className="lg:col-span-2 erp-card" style={{ padding: "16px 20px" }}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[#5005A6]" />
                Distribusi Qty & Jenis Aset per Kategori
              </h2>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={categories}
                  margin={{ top: 8, right: 16, left: 0, bottom: 24 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                  <XAxis
                    dataKey="category"
                    tick={{ fontSize: 11, fill: "#6b7280" }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                    height={50}
                  />
                  <YAxis tick={{ fontSize: 11, fill: "#6b7280" }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="total_qty" name="Total Qty" fill="#5005A6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="item_count" name="Jenis Item" fill="#378ADD" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="erp-card" style={{ padding: "16px 20px" }}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                <PieChartIcon className="w-4 h-4 text-[#5005A6]" />
                Komposisi Kondisi Aset
              </h2>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={(() => {
                      const map: Record<string, number> = {};
                      for (const a of assets) {
                        const key = a.condition?.trim() || "Baik";
                        map[key] = (map[key] || 0) + 1;
                      }
                      return Object.entries(map).map(([name, value]) => ({ name, value }));
                    })()}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="45%"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={2}
                  >
                    {(() => {
                      const map: Record<string, number> = {};
                      for (const a of assets) {
                        const key = a.condition?.trim() || "Baik";
                        map[key] = (map[key] || 0) + 1;
                      }
                      return Object.keys(map).map((cond) => (
                        <Cell
                          key={cond}
                          fill={CONDITION_COLORS[cond] || "#5005A6"}
                        />
                      ));
                    })()}
                  </Pie>
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {(activeTab === "list" || activeTab === "opname") && (
        <div className="erp-card" style={{ marginBottom: 12, padding: "12px 16px" }}>
          <div className="flex flex-wrap gap-3 items-center">
            <div className="flex-1 min-w-[240px] flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-lg bg-white focus-within:ring-2 focus-within:ring-[#5005A6]/20 focus-within:border-[#5005A6]">
              <Search className="w-4 h-4 text-gray-400 shrink-0" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama aset, kode, lokasi, atau plat/no. inventaris..."
                className="w-full text-sm text-gray-800 placeholder:text-gray-400 outline-none bg-transparent"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white w-52 shrink-0"
            >
              <option value="ALL">Semua Kategori ({summary.total_items})</option>
              {categories.map((cat) => (
                <option key={cat.category} value={cat.category}>
                  {cat.category} ({cat.item_count})
                </option>
              ))}
            </select>

            <select
              value={selectedCondition}
              onChange={(e) => setSelectedCondition(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white md:w-44"
            >
              <option value="ALL">Semua Kondisi</option>
              {CONDITIONS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            {activeTab === "list" && (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={handleExportExcel}
                  className="btn btn-secondary btn-sm"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <Download className="w-4 h-4" />
                  Export Excel
                </button>
                <button
                  onClick={openAddModal}
                  className="btn btn-primary btn-sm"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                >
                  <Plus className="w-4 h-4" />
                  Tambah Aset
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: Daftar Aset */}
      {activeTab === "list" && (() => {
        const totalPages = Math.max(1, Math.ceil(assets.length / pageSize));
        const safePage = Math.min(page, totalPages);
        const startIdx = (safePage - 1) * pageSize;
        const paginatedAssets = assets.slice(startIdx, startIdx + pageSize);

        return (
          <div className="erp-card-flush">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-600 border-b border-gray-200 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 font-semibold w-12 text-center">No</th>
                    <th className="px-4 py-3 font-semibold">Kode</th>
                    <th className="px-4 py-3 font-semibold">Nama Aset</th>
                    <th className="px-4 py-3 font-semibold">Kategori</th>
                    <th className="px-4 py-3 font-semibold">Lokasi</th>
                    <th className="px-4 py-3 font-semibold text-right">Qty</th>
                    <th className="px-4 py-3 font-semibold">Kondisi</th>
                    <th className="px-4 py-3 font-semibold">No. Inv / Plat</th>
                    <th className="px-4 py-3 font-semibold">Opname Terakhir</th>
                    <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                        Memuat data aset...
                      </td>
                    </tr>
                  ) : paginatedAssets.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                        Tidak ada data aset yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    paginatedAssets.map((asset, idx) => (
                      <tr key={asset.id} className="hover:bg-gray-50/80 transition-colors">
                        <td className="px-4 py-3 text-center text-xs text-gray-500 font-medium">
                          {startIdx + idx + 1}
                        </td>
                        <td
                          className="px-4 py-3 font-mono text-xs text-gray-500 max-w-[160px] truncate"
                          title={asset.asset_code}
                        >
                          {asset.asset_code}
                        </td>
                        <td className="px-4 py-3 font-medium text-gray-900">{asset.name}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className="px-2.5 py-0.5 text-xs rounded-md bg-purple-50 text-[#5005A6] font-medium">
                            {asset.category}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-600">{asset.location || "-"}</td>
                        <td className="px-4 py-3 text-right font-medium text-gray-900 whitespace-nowrap">
                          {asset.qty.toLocaleString("id-ID")}{" "}
                          <span className="text-xs text-gray-400 font-normal">{asset.unit}</span>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-0.5 text-xs rounded-full font-medium ${
                              asset.condition.toLowerCase().startsWith("baik")
                                ? "bg-green-50 text-[#639922]"
                                : asset.condition === "Rusak Ringan"
                                ? "bg-amber-50 text-[#BA7517]"
                                : "bg-red-50 text-[#E24B4A]"
                            }`}
                          >
                            {asset.condition}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-gray-600 text-xs">
                          {asset.inventory_no || "-"}
                        </td>
                        <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                          {asset.last_opname_at
                            ? new Date(asset.last_opname_at).toLocaleDateString("id-ID")
                            : "-"}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => openEditModal(asset)}
                              className="p-1.5 text-gray-500 hover:text-[#5005A6] hover:bg-purple-50 rounded transition"
                              title="Edit"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteAsset(asset)}
                              className="p-1.5 text-gray-500 hover:text-[#E24B4A] hover:bg-red-50 rounded transition"
                              title="Hapus"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <Pagination
              page={safePage}
              totalPages={totalPages}
              total={assets.length}
              limit={pageSize}
              onChange={(p) => setPage(p)}
              onLimitChange={(lim) => {
                setPageSize(lim);
                setPage(1);
              }}
            />
          </div>
        );
      })()}

      {/* TAB 2: Stock Opname */}
      {activeTab === "opname" && (() => {
        const totalPages = Math.max(1, Math.ceil(assets.length / pageSize));
        const safePage = Math.min(page, totalPages);
        const startIdx = (safePage - 1) * pageSize;
        const paginatedOpnameAssets = assets.slice(startIdx, startIdx + pageSize);

        return (
        <div className="space-y-4">
          <div className="erp-card grid grid-cols-1 sm:grid-cols-3 gap-4" style={{ padding: "16px 20px" }}>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Judul Sesi Opname
              </label>
              <input
                type="text"
                value={opnameTitle}
                onChange={(e) => setOpnameTitle(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Petugas Opname
              </label>
              <input
                type="text"
                value={opnameBy}
                onChange={(e) => setOpnameBy(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                Catatan Sesi
              </label>
              <input
                type="text"
                value={opnameNotes}
                onChange={(e) => setOpnameNotes(e.target.value)}
                placeholder="Opsional..."
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg"
              />
            </div>
          </div>

          <div className="erp-card-flush">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-600 border-b border-gray-200 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 font-semibold w-12 text-center">No</th>
                    <th className="px-4 py-3 font-semibold">Nama Aset</th>
                    <th className="px-4 py-3 font-semibold">Kategori</th>
                    <th className="px-4 py-3 font-semibold text-right">Qty Sistem</th>
                    <th className="px-4 py-3 font-semibold w-28">Qty Fisik</th>
                    <th className="px-4 py-3 font-semibold text-right">Selisih</th>
                    <th className="px-4 py-3 font-semibold w-40">Kondisi Fisik</th>
                    <th className="px-4 py-3 font-semibold">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {paginatedOpnameAssets.map((asset, idx) => {
                    const inp = opnameInputs[asset.id] || {
                      physical_qty: asset.qty,
                      physical_condition: asset.condition,
                      notes: "",
                    };
                    const diff = (Number(inp.physical_qty) || 0) - asset.qty;

                    return (
                      <tr key={asset.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2.5 text-center text-xs text-gray-500 font-medium">
                          {startIdx + idx + 1}
                        </td>
                        <td className="px-4 py-2.5 font-medium text-gray-900">{asset.name}</td>
                        <td className="px-4 py-2.5 text-xs text-gray-500">{asset.category}</td>
                        <td className="px-4 py-2.5 text-right text-gray-600">{asset.qty}</td>
                        <td className="px-4 py-2.5">
                          <input
                            type="number"
                            min={0}
                            value={inp.physical_qty}
                            onChange={(e) =>
                              setOpnameInputs((prev) => ({
                                ...prev,
                                [asset.id]: {
                                  ...inp,
                                  physical_qty: Number(e.target.value),
                                },
                              }))
                            }
                            className="w-24 px-2 py-1 text-sm border border-gray-300 rounded text-right"
                          />
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-medium ${
                            diff === 0
                              ? "text-gray-400"
                              : diff > 0
                              ? "text-[#639922]"
                              : "text-[#E24B4A]"
                          }`}
                        >
                          {diff > 0 ? `+${diff}` : diff}
                        </td>
                        <td className="px-4 py-2.5">
                          <select
                            value={inp.physical_condition}
                            onChange={(e) =>
                              setOpnameInputs((prev) => ({
                                ...prev,
                                [asset.id]: {
                                  ...inp,
                                  physical_condition: e.target.value,
                                },
                              }))
                            }
                            className="w-full px-2 py-1 text-sm border border-gray-300 rounded bg-white"
                          >
                            {CONDITIONS.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-2.5">
                          <input
                            type="text"
                            value={inp.notes}
                            placeholder="Catatan..."
                            onChange={(e) =>
                              setOpnameInputs((prev) => ({
                                ...prev,
                                [asset.id]: {
                                  ...inp,
                                  notes: e.target.value,
                                },
                              }))
                            }
                            className="w-full px-2 py-1 text-sm border border-gray-200 rounded"
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <Pagination
              page={safePage}
              totalPages={totalPages}
              total={assets.length}
              limit={pageSize}
              onChange={(p) => setPage(p)}
              onLimitChange={(lim) => {
                setPageSize(lim);
                setPage(1);
              }}
            />

            <div className="p-4 bg-gray-50 border-t border-gray-200 flex items-center justify-between">
              <p className="text-xs text-gray-500">
                Menampilkan {assets.length} item. Menyimpan opname akan langsung memperbarui Qty & Kondisi di master aset.
              </p>
              <button
                onClick={handleSubmitOpname}
                disabled={savingOpname || assets.length === 0}
                className="btn btn-primary btn-sm disabled:opacity-50"
              >
                {savingOpname ? "Menyimpan..." : "Simpan Hasil Stock Opname"}
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      {/* TAB: Kategori Aset CRUD */}
      {activeTab === "categories" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              onClick={() => {
                setEditingCat(null);
                setCatForm({ name: "", description: "" });
                setShowCatModal(true);
              }}
              className="btn btn-primary btn-sm"
              style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
            >
              <Plus className="w-4 h-4" />
              Tambah Kategori
            </button>
          </div>
          <div className="erp-card-flush">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-600 border-b border-gray-200 text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-4 py-3 font-semibold w-12 text-center">No</th>
                    <th className="px-4 py-3 font-semibold">Nama Kategori</th>
                    <th className="px-4 py-3 font-semibold">Deskripsi</th>
                    <th className="px-4 py-3 font-semibold text-right">Jenis Aset</th>
                    <th className="px-4 py-3 font-semibold text-right">Total Qty</th>
                    <th className="px-4 py-3 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {categoryRows.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Belum ada kategori aset.
                      </td>
                    </tr>
                  ) : (
                    categoryRows.map((cat, idx) => (
                      <tr key={cat.id} className="hover:bg-gray-50/80">
                        <td className="px-4 py-3 text-center text-xs text-gray-500 font-medium">
                          {idx + 1}
                        </td>
                        <td className="px-4 py-3 font-medium text-gray-900">{cat.name}</td>
                        <td className="px-4 py-3 text-gray-500">{cat.description || "-"}</td>
                        <td className="px-4 py-3 text-right font-medium">{cat.item_count}</td>
                        <td className="px-4 py-3 text-right font-medium text-[#5005A6]">
                          {cat.total_qty.toLocaleString("id-ID")}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              onClick={() => {
                                setEditingCat(cat);
                                setCatForm({ name: cat.name, description: cat.description || "" });
                                setShowCatModal(true);
                              }}
                              className="p-1.5 text-gray-500 hover:text-[#5005A6] hover:bg-purple-50 rounded"
                              title="Edit"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteCategory(cat)}
                              className="p-1.5 text-gray-500 hover:text-[#E24B4A] hover:bg-red-50 rounded"
                              title="Hapus"
                            >
                              <Trash2 className="w-4 h-4" />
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
        </div>
      )}

      {/* TAB 3: Riwayat Opname */}
      {activeTab === "history" && (
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <table className="w-full text-sm text-left">
            <thead className="bg-gray-50 text-gray-600 border-b border-gray-200">
              <tr>
                <th className="px-4 py-3 font-medium">Kode Opname</th>
                <th className="px-4 py-3 font-medium">Judul</th>
                <th className="px-4 py-3 font-medium">Tanggal</th>
                <th className="px-4 py-3 font-medium">Petugas</th>
                <th className="px-4 py-3 font-medium text-right">Total Item</th>
                <th className="px-4 py-3 font-medium text-right">Total Selisih</th>
                <th className="px-4 py-3 font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {opnames.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                    Belum ada riwayat stock opname.
                  </td>
                </tr>
              ) : (
                opnames.map((op) => (
                  <tr key={op.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-mono text-xs text-gray-600">
                      {op.opname_code}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900">{op.title}</td>
                    <td className="px-4 py-3 text-gray-600">
                      {new Date(op.opname_date).toLocaleDateString("id-ID")}
                    </td>
                    <td className="px-4 py-3 text-gray-600">{op.conducted_by || "-"}</td>
                    <td className="px-4 py-3 text-right">{op.total_items}</td>
                    <td className="px-4 py-3 text-right font-medium text-[#BA7517]">
                      {op.total_diff}
                    </td>
                    <td className="px-4 py-3 text-gray-500">{op.notes || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal Tambah/Edit Aset */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div
            className="bg-white rounded-xl max-w-lg w-full shadow-xl"
            style={{ padding: 24 }}
          >
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <h2 className="text-lg font-semibold text-gray-900">
                {editingAsset ? "Edit Aset" : "Tambah Aset Baru"}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAsset} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Nama Aset *
                  </label>
                  <input
                    required
                    type="text"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: Meja Kotak Prasmanan"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Kode Aset
                  </label>
                  <input
                    type="text"
                    value={form.asset_code}
                    disabled={Boolean(editingAsset)}
                    onChange={(e) => setForm({ ...form, asset_code: e.target.value })}
                    placeholder="Auto jika kosong"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg disabled:bg-gray-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Kategori *
                  </label>
                  {!isNewCategory ? (
                    <select
                      value={form.category}
                      onChange={(e) => {
                        if (e.target.value === "__NEW__") {
                          setIsNewCategory(true);
                          setForm({ ...form, category: "" });
                        } else {
                          setForm({ ...form, category: e.target.value });
                        }
                      }}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                    >
                      {categories.map((c) => (
                        <option key={c.category} value={c.category}>
                          {c.category}
                        </option>
                      ))}
                      <option value="__NEW__">+ Buat Kategori Baru...</option>
                    </select>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        required
                        type="text"
                        value={form.category}
                        onChange={(e) => setForm({ ...form, category: e.target.value })}
                        placeholder="Nama kategori baru..."
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewCategory(false);
                          setForm({
                            ...form,
                            category: categories[0]?.category || "Gudang Prasmanan (Umum)",
                          });
                        }}
                        className="px-2.5 py-2 text-xs border border-gray-300 rounded-lg hover:bg-gray-50"
                      >
                        Batal
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">
                    Lokasi
                  </label>
                  <input
                    type="text"
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    placeholder="Contoh: Gudang Prasmanan"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Qty</label>
                  <input
                    type="number"
                    min={0}
                    value={form.qty}
                    onChange={(e) => setForm({ ...form, qty: Number(e.target.value) })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Satuan</label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-700 mb-1">Kondisi</label>
                  <select
                    value={form.condition}
                    onChange={(e) => setForm({ ...form, condition: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                  >
                    {CONDITIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  No. Inventaris / Plat Nomor
                </label>
                <input
                  type="text"
                  value={form.inventory_no}
                  onChange={(e) => setForm({ ...form, inventory_no: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Catatan</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn btn-secondary btn-sm"
                  style={{ padding: "8px 16px" }}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  style={{ padding: "8px 16px" }}
                >
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Modal Tambah/Edit Kategori */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div
            className="bg-white rounded-xl max-w-md w-full shadow-xl"
            style={{ padding: 24 }}
          >
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-100">
              <h2 className="text-lg font-semibold text-gray-900">
                {editingCat ? "Edit Kategori" : "Tambah Kategori Baru"}
              </h2>
              <button
                onClick={() => setShowCatModal(false)}
                className="text-gray-400 hover:text-gray-600 p-1"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Nama Kategori *
                </label>
                <input
                  required
                  type="text"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  placeholder="Contoh: Elektronik Dapur"
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Deskripsi
                </label>
                <textarea
                  rows={2}
                  value={catForm.description}
                  onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                  placeholder="Opsional..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCatModal(false)}
                  className="btn btn-secondary btn-sm"
                >
                  Batal
                </button>
                <button type="submit" className="btn btn-primary btn-sm">
                  Simpan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
