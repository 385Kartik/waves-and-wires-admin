import { useState, useEffect, useCallback } from 'react';
import {
  Layers, Plus, Search, RefreshCw, Edit3, Trash2, X, Building2,
  ArrowUpRight, ArrowDownRight, Download, PackagePlus, MinusCircle, History, AlertTriangle,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/api/client';

interface RawMaterial {
  _id: string;
  material_code: string;
  name: string;
  sku: string;
  hsn_code: string;
  category: string;
  vendor_id?: string;
  vendor_name: string;
  vendor_business_name: string;
  unit: string;
  unit_price: number;
  gst_rate: number;
  stock_qty: number;
  min_stock: number;
  total_purchased_qty: number;
  total_purchased_amount: number;
  total_used_qty: number;
  total_used_amount: number;
  last_bill_no?: string;
  last_purchase_date?: string;
  notes?: string;
  is_active: boolean;
}

interface VendorOption {
  _id: string;
  vendor_code: string;
  vendor_name: string;
  business_name: string;
  phone: string;
}

const MATERIAL_CATEGORIES = [
  'Motors & Electrical',
  'Stainless Steel / Blades',
  'ABS Body / Plastics',
  'Vacuum Suction Base',
  'Wire / Cord & Plug',
  'Packaging & Boxes',
  'Fasteners / Hardware',
  'Raw Material',
  'Other',
];

const UNITS = ['pcs', 'kg', 'box', 'set', 'mtr', 'ltr', 'roll'];

const formatINR = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function AdminRawMaterials() {
  const [activeTab, setActiveTab] = useState<'catalog' | 'ledger'>('catalog');
  const [materials, setMaterials] = useState<RawMaterial[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [summary, setSummary] = useState({
    total_materials: 0,
    total_purchased_amount: 0,
    total_used_amount: 0,
    current_stock_value: 0,
    low_stock_count: 0,
  });

  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [vendorFilter, setVendorFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Add / Edit Material Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    material_code: 'RM-0001',
    name: '',
    sku: '',
    hsn_code: '8509',
    category: 'Motors & Electrical',
    vendor_id: '',
    vendor_name: '',
    vendor_business_name: '',
    unit: 'pcs',
    unit_price: 0,
    gst_rate: 18,
    stock_qty: 1,
    min_stock: 5,
    last_bill_no: '',
    last_purchase_date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  // Restock / Usage Modal
  const [txModal, setTxModal] = useState<{
    mode: 'restock' | 'use';
    material: RawMaterial;
  } | null>(null);
  const [txQty, setTxQty] = useState(1);
  const [txPrice, setTxPrice] = useState(0);
  const [txGst, setTxGst] = useState(18);
  const [txVendorId, setTxVendorId] = useState('');
  const [txBillNo, setTxBillNo] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().split('T')[0]);
  const [txNotes, setTxNotes] = useState('');
  const [txSubmitting, setTxSubmitting] = useState(false);

  const fetchMaterials = useCallback(async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (vendorFilter !== 'all') params.vendor_id = vendorFilter;
      if (categoryFilter !== 'all') params.category = categoryFilter;

      const res: any = await apiClient.get('/raw-materials', { params });
      setMaterials(Array.isArray(res?.data) ? res.data : []);
      if (res?.summary) setSummary(res.summary);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load raw materials');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, vendorFilter, categoryFilter]);

  const fetchLogs = useCallback(async () => {
    try {
      const params: any = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (vendorFilter !== 'all') params.vendor_id = vendorFilter;
      const res: any = await apiClient.get('/raw-materials/logs', { params });
      setLogs(Array.isArray(res?.data) ? res.data : []);
    } catch {}
  }, [searchQuery, vendorFilter]);

  useEffect(() => {
    fetchMaterials();
    fetchLogs();
  }, [fetchMaterials, fetchLogs]);

  useEffect(() => {
    apiClient
      .get('/vendors')
      .then((res: any) => {
        setVendors(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {});
  }, []);

  const openAddModal = async () => {
    setEditingId(null);
    setForm({
      material_code: 'RM-0001',
      name: '',
      sku: '',
      hsn_code: '8509',
      category: 'Motors & Electrical',
      vendor_id: vendors[0]?._id || '',
      vendor_name: vendors[0]?.vendor_name || '',
      vendor_business_name: vendors[0]?.business_name || '',
      unit: 'pcs',
      unit_price: 0,
      gst_rate: 18,
      stock_qty: 1,
      min_stock: 5,
      last_bill_no: '',
      last_purchase_date: new Date().toISOString().split('T')[0],
      notes: '',
    });
    setModalOpen(true);
    try {
      const res: any = await apiClient.get('/raw-materials/next-code');
      if (res?.data?.material_code) {
        setForm((p) => ({ ...p, material_code: res.data.material_code }));
      }
    } catch {}
  };

  const openEditModal = (m: RawMaterial) => {
    setEditingId(m._id);
    setForm({
      material_code: m.material_code,
      name: m.name,
      sku: m.sku || '',
      hsn_code: m.hsn_code || '8509',
      category: m.category || 'Raw Material',
      vendor_id: m.vendor_id || '',
      vendor_name: m.vendor_name || '',
      vendor_business_name: m.vendor_business_name || '',
      unit: m.unit || 'pcs',
      unit_price: Number(m.unit_price || 0),
      gst_rate: Number(m.gst_rate ?? 18),
      stock_qty: Number(m.stock_qty || 0),
      min_stock: Number(m.min_stock ?? 5),
      last_bill_no: m.last_bill_no || '',
      last_purchase_date: m.last_purchase_date
        ? new Date(m.last_purchase_date).toISOString().split('T')[0]
        : new Date().toISOString().split('T')[0],
      notes: m.notes || '',
    });
    setModalOpen(true);
  };

  const handleSaveMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Material name is required');
      return;
    }
    try {
      setSaving(true);
      if (editingId) {
        await apiClient.put(`/raw-materials/${editingId}`, form);
        toast.success(`"${form.name}" updated!`);
      } else {
        await apiClient.post('/raw-materials', form);
        toast.success(`"${form.name}" added & purchase recorded!`);
      }
      setModalOpen(false);
      fetchMaterials();
      fetchLogs();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save material');
    } finally {
      setSaving(false);
    }
  };

  const openTxModal = (mode: 'restock' | 'use', material: RawMaterial) => {
    setTxModal({ mode, material });
    setTxQty(1);
    setTxPrice(Number(material.unit_price || 0));
    setTxGst(Number(material.gst_rate ?? 18));
    setTxVendorId(material.vendor_id || '');
    setTxBillNo('');
    setTxDate(new Date().toISOString().split('T')[0]);
    setTxNotes('');
  };

  const handleTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!txModal) return;
    if (txQty <= 0) {
      toast.error('Quantity must be greater than 0');
      return;
    }
    try {
      setTxSubmitting(true);
      if (txModal.mode === 'restock') {
        await apiClient.post(`/raw-materials/${txModal.material._id}/restock`, {
          quantity: txQty,
          unit_price: txPrice,
          gst_rate: txGst,
          vendor_id: txVendorId || undefined,
          bill_number: txBillNo,
          date: txDate,
          notes: txNotes,
        });
        toast.success(`Purchased +${txQty} ${txModal.material.unit} of ${txModal.material.name}`);
      } else {
        await apiClient.post(`/raw-materials/${txModal.material._id}/use`, {
          quantity: txQty,
          unit_price: txPrice,
          date: txDate,
          notes: txNotes || 'Used in production',
          reference: txBillNo || 'Production / Manual Usage',
        });
        toast.success(`Logged usage of ${txQty} ${txModal.material.unit}`);
      }
      setTxModal(null);
      fetchMaterials();
      fetchLogs();
    } catch (err: any) {
      toast.error(err.message || 'Failed to record transaction');
    } finally {
      setTxSubmitting(false);
    }
  };

  const handleDelete = async (m: RawMaterial) => {
    if (!window.confirm(`Delete "${m.name}" (${m.material_code}) and its history?`)) return;
    try {
      await apiClient.delete(`/raw-materials/${m._id}`);
      toast.success('Material deleted');
      fetchMaterials();
      fetchLogs();
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    }
  };

  const handleExportCsv = () => {
    if (materials.length === 0) {
      toast.info('No materials to export');
      return;
    }
    const header = [
      'Code', 'Material Name', 'Category', 'Vendor', 'Business Name',
      'Unit', 'Rate (₹)', 'GST %', 'Stock Qty', 'Total Purchased Qty',
      'Total Purchased Cost (₹)', 'Total Used Qty', 'Total Used Cost (₹)', 'Last Bill#',
    ];
    const rows = materials.map((m) =>
      [
        m.material_code, m.name, m.category, m.vendor_name, m.vendor_business_name,
        m.unit, m.unit_price, m.gst_rate, m.stock_qty, m.total_purchased_qty,
        m.total_purchased_amount, m.total_used_qty, m.total_used_amount, m.last_bill_no || '',
      ]
        .map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = 'data:text/csv;charset=utf-8,' + [header.join(','), ...rows].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `Waves_Wires_Raw_Materials_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Exported raw materials CSV');
  };

  const initialPreviewTotal = (() => {
    const base = Number(form.stock_qty || 0) * Number(form.unit_price || 0);
    return base + (base * Number(form.gst_rate || 0)) / 100;
  })();

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header */}
      <div className="bg-white rounded-3xl p-6 border border-zinc-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-zinc-900 tracking-tight">Raw Materials (Maal) &amp; Purchases</h1>
            <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-200">
              {summary.total_materials} Items
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            Track raw materials bought from vendors, pricing &amp; GST, usage in Challans/Production, and auto-deduct from Dashboard Revenue
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => { fetchMaterials(); fetchLogs(); }}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black shadow-sm"
          >
            <Plus className="h-4 w-4" /> Add Maal / Purchase
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-zinc-200/80 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Total Maal Items</p>
          <p className="text-2xl font-black text-zinc-900 mt-1">{summary.total_materials}</p>
          {summary.low_stock_count > 0 && (
            <p className="text-[11px] text-amber-600 font-semibold mt-1 flex items-center gap-1">
              <AlertTriangle className="h-3 w-3" /> {summary.low_stock_count} low stock
            </p>
          )}
        </div>
        <div className="bg-white rounded-2xl p-4 border border-red-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-red-600">Total Maal Spend (Purchased)</p>
          <p className="text-2xl font-black text-red-700 mt-1 font-mono">{formatINR(summary.total_purchased_amount)}</p>
          <p className="text-[11px] text-zinc-400 mt-1">Subtracted from Dashboard Revenue</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-blue-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Used / Issued Value</p>
          <p className="text-2xl font-black text-blue-700 mt-1 font-mono">{formatINR(summary.total_used_amount)}</p>
          <p className="text-[11px] text-zinc-400 mt-1">Used in production &amp; Challans</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Current Stock Value</p>
          <p className="text-2xl font-black text-emerald-700 mt-1 font-mono">{formatINR(summary.current_stock_value)}</p>
          <p className="text-[11px] text-zinc-400 mt-1">Available in warehouse (excl. GST)</p>
        </div>
      </div>

      {/* Tabs + Search Bar */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-3">
        <div className="bg-zinc-100 p-1.5 rounded-2xl flex items-center gap-1.5 border border-zinc-200">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'catalog' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <Layers className="h-3.5 w-3.5 text-amber-500" /> Maal / Stock Catalog ({materials.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('ledger')}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
              activeTab === 'ledger' ? 'bg-white text-zinc-900 shadow-sm' : 'text-zinc-600 hover:text-zinc-900'
            }`}
          >
            <History className="h-3.5 w-3.5 text-blue-500" /> Purchase &amp; Usage History ({logs.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto flex-1 lg:justify-end">
          <div className="relative flex-1 min-w-[240px] max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search material name, vendor, bill#, SKU..."
              className="w-full pl-10 pr-8 py-2 rounded-2xl bg-white border border-zinc-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={vendorFilter}
            onChange={(e) => setVendorFilter(e.target.value)}
            className="px-3 py-2 rounded-2xl bg-white border border-zinc-200 text-xs font-bold text-zinc-700"
          >
            <option value="all">All Vendors</option>
            {vendors.map((v) => (
              <option key={v._id} value={v._id}>
                {v.business_name ? `${v.business_name} (${v.vendor_name})` : v.vendor_name}
              </option>
            ))}
          </select>

          {activeTab === 'catalog' && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="px-3 py-2 rounded-2xl bg-white border border-zinc-200 text-xs font-bold text-zinc-700"
            >
              <option value="all">All Categories</option>
              {MATERIAL_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Main Content */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <div className="h-8 w-8 rounded-full border-3 border-amber-400 border-t-transparent animate-spin" />
            <p className="text-xs font-semibold text-zinc-500">Loading raw materials...</p>
          </div>
        ) : activeTab === 'catalog' ? (
          materials.length === 0 ? (
            <div className="py-20 text-center space-y-3">
              <div className="bg-zinc-100 p-4 rounded-full w-14 h-14 mx-auto flex items-center justify-center text-zinc-400">
                <Layers className="h-7 w-7" />
              </div>
              <p className="text-sm font-bold text-zinc-800">No Raw Materials (Maal) Added Yet</p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Add motors, blades, packaging boxes, or any component bought from a vendor. They will also show up inside Delivery Challans!
              </p>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
              >
                <Plus className="h-4 w-4" /> Add First Maal
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold text-zinc-600 uppercase tracking-wider">
                    <th className="py-3.5 px-4">Maal / Item</th>
                    <th className="py-3.5 px-4">Vendor</th>
                    <th className="py-3.5 px-4">Rate &amp; GST</th>
                    <th className="py-3.5 px-4">In Stock</th>
                    <th className="py-3.5 px-4">Total Purchased</th>
                    <th className="py-3.5 px-4">Total Used</th>
                    <th className="py-3.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {materials.map((m) => {
                    const isLow = m.stock_qty <= (m.min_stock ?? 5);
                    return (
                      <tr key={m._id} className="hover:bg-zinc-50/70 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-zinc-900">{m.name}</span>
                            <span className="text-[10px] font-mono bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded">
                              {m.material_code}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500 mt-0.5">
                            {m.category} · HSN: {m.hsn_code}
                            {m.last_bill_no ? ` · Bill #${m.last_bill_no}` : ''}
                          </p>
                        </td>

                        <td className="py-3.5 px-4">
                          {m.vendor_name || m.vendor_business_name ? (
                            <div className="flex items-start gap-1.5">
                              <Building2 className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
                              <div>
                                <p className="font-bold text-zinc-800">{m.vendor_business_name || m.vendor_name}</p>
                                {m.vendor_business_name && m.vendor_name && (
                                  <p className="text-[10.5px] text-zinc-500">{m.vendor_name}</p>
                                )}
                              </div>
                            </div>
                          ) : (
                            <span className="text-zinc-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono">
                          <p className="font-bold text-zinc-900">
                            {formatINR(m.unit_price)} <span className="font-sans font-normal text-zinc-400">/ {m.unit}</span>
                          </p>
                          <p className="text-[10.5px] text-zinc-500">GST {m.gst_rate}%</p>
                        </td>

                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                              isLow
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {m.stock_qty} {m.unit}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 font-mono">
                          <p className="font-bold text-red-700">{formatINR(m.total_purchased_amount)}</p>
                          <p className="text-[10.5px] text-zinc-500">
                            {m.total_purchased_qty} {m.unit}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 font-mono">
                          <p className="font-bold text-blue-700">{formatINR(m.total_used_amount)}</p>
                          <p className="text-[10.5px] text-zinc-500">
                            {m.total_used_qty} {m.unit}
                          </p>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openTxModal('restock', m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100"
                              title="Purchase / Add Stock"
                            >
                              <PackagePlus className="h-3.5 w-3.5" /> + Buy
                            </button>
                            <button
                              type="button"
                              onClick={() => openTxModal('use', m)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100"
                              title="Log Usage"
                            >
                              <MinusCircle className="h-3.5 w-3.5" /> Use
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(m)}
                              className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                              title="Edit"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(m)}
                              className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : (
          /* LEDGER HISTORY TAB */
          logs.length === 0 ? (
            <div className="py-20 text-center space-y-2">
              <History className="h-10 w-10 text-zinc-300 mx-auto" />
              <p className="text-sm font-bold text-zinc-800">No purchase or usage transactions yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold text-zinc-600 uppercase tracking-wider">
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Type</th>
                    <th className="py-3.5 px-4">Material</th>
                    <th className="py-3.5 px-4">Vendor</th>
                    <th className="py-3.5 px-4">Bill / Ref #</th>
                    <th className="py-3.5 px-4">Qty</th>
                    <th className="py-3.5 px-4">Rate</th>
                    <th className="py-3.5 px-4">Total (incl. GST)</th>
                    <th className="py-3.5 px-4">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {logs.map((l) => {
                    const isPurchase = l.type === 'purchase';
                    return (
                      <tr key={l._id} className="hover:bg-zinc-50/70">
                        <td className="py-3 px-4 font-mono text-[11px] text-zinc-600 whitespace-nowrap">
                          {l.date ? new Date(l.date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                        </td>
                        <td className="py-3 px-4">
                          {isPurchase ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-red-50 text-red-700 border border-red-200">
                              <ArrowUpRight className="h-3 w-3" /> PURCHASE
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                              <ArrowDownRight className="h-3 w-3" /> USED
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-bold text-zinc-900">
                          {l.material_name} <span className="text-[10px] font-mono text-zinc-400">({l.material_code})</span>
                        </td>
                        <td className="py-3 px-4 text-zinc-700">{l.vendor_business_name || l.vendor_name || '—'}</td>
                        <td className="py-3 px-4 font-mono text-zinc-600">{l.bill_number || l.reference || '—'}</td>
                        <td className="py-3 px-4 font-mono font-bold">
                          {isPurchase ? `+${l.quantity}` : `-${l.quantity}`} {l.unit}
                        </td>
                        <td className="py-3 px-4 font-mono">{formatINR(l.unit_price)}</td>
                        <td className={`py-3 px-4 font-mono font-black ${isPurchase ? 'text-red-700' : 'text-blue-700'}`}>
                          {formatINR(l.total_amount)}
                        </td>
                        <td className="py-3 px-4 text-zinc-500 max-w-[220px] truncate">{l.notes || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* ADD / EDIT MATERIAL MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50/70">
              <div>
                <h2 className="text-base font-black text-zinc-900">
                  {editingId ? `Edit Raw Material — ${form.material_code}` : 'Add New Maal / Raw Material Purchase'}
                </h2>
                <p className="text-[11px] text-zinc-500">Vendor se aaya hua saaman, quantity, rate aur GST add karo</p>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-2 rounded-xl hover:bg-zinc-200/70 text-zinc-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveMaterial} className="overflow-y-auto p-6 space-y-5 flex-1 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Material Code</label>
                  <input
                    value={form.material_code}
                    onChange={(e) => setForm((p) => ({ ...p, material_code: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono font-bold bg-zinc-50"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-zinc-700 mb-1">
                    Maal / Material Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    required
                    placeholder="e.g. 150W Copper Motor, SS 304 Blade, Outer Carton Box"
                    value={form.name}
                    onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 focus:ring-2 focus:ring-amber-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-zinc-700 mb-1">Kis Vendor Se Aaya? (Select Vendor)</label>
                  <select
                    value={form.vendor_id}
                    onChange={(e) => {
                      const v = vendors.find((x) => x._id === e.target.value);
                      setForm((p) => ({
                        ...p,
                        vendor_id: e.target.value,
                        vendor_name: v?.vendor_name || '',
                        vendor_business_name: v?.business_name || '',
                      }));
                    }}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                  >
                    <option value="">-- Select Vendor --</option>
                    {vendors.map((v) => (
                      <option key={v._id} value={v._id}>
                        {v.business_name ? `${v.business_name} (${v.vendor_name})` : v.vendor_name} — {v.phone}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                  >
                    {MATERIAL_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              {!form.vendor_id && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    placeholder="Or type Vendor Name manually"
                    value={form.vendor_name}
                    onChange={(e) => setForm((p) => ({ ...p, vendor_name: e.target.value }))}
                    className="h-9 px-3 rounded-xl border border-zinc-300"
                  />
                  <input
                    placeholder="Vendor Business Name (optional)"
                    value={form.vendor_business_name}
                    onChange={(e) => setForm((p) => ({ ...p, vendor_business_name: e.target.value }))}
                    className="h-9 px-3 rounded-xl border border-zinc-300"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-zinc-50 p-4 rounded-2xl border border-zinc-200/80">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Unit</label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    {editingId ? 'Current Stock Qty' : 'Purchase Qty'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.stock_qty}
                    onChange={(e) => setForm((p) => ({ ...p, stock_qty: Number(e.target.value) }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Rate / Unit (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.unit_price}
                    onChange={(e) => setForm((p) => ({ ...p, unit_price: Number(e.target.value) }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">GST %</label>
                  <select
                    value={form.gst_rate}
                    onChange={(e) => setForm((p) => ({ ...p, gst_rate: Number(e.target.value) }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                  >
                    {[0, 5, 12, 18, 28].map((g) => (
                      <option key={g} value={g}>{g}%</option>
                    ))}
                  </select>
                </div>

                {!editingId && (
                  <div className="col-span-2 sm:col-span-4 flex items-center justify-between pt-2 border-t border-zinc-200 text-xs">
                    <span className="font-semibold text-zinc-600">Total Purchase Cost (incl. GST):</span>
                    <span className="font-mono font-black text-base text-red-700">{formatINR(initialPreviewTotal)}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Vendor Bill / Invoice #</label>
                  <input
                    placeholder="e.g. INV-884"
                    value={form.last_bill_no}
                    onChange={(e) => setForm((p) => ({ ...p, last_bill_no: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Purchase Date</label>
                  <input
                    type="date"
                    value={form.last_purchase_date}
                    onChange={(e) => setForm((p) => ({ ...p, last_purchase_date: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">HSN Code</label>
                  <input
                    value={form.hsn_code}
                    onChange={(e) => setForm((p) => ({ ...p, hsn_code: e.target.value }))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  placeholder="Specification, color, quality grade, transport note..."
                  value={form.notes}
                  onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                  className="w-full p-3 rounded-xl border border-zinc-300"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-zinc-200 bg-white font-bold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black shadow-sm disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Save & Add Purchase'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RESTOCK / LOG USAGE MODAL */}
      {txModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50">
              <div>
                <h3 className="text-sm font-black text-zinc-900">
                  {txModal.mode === 'restock' ? `Purchase More — ${txModal.material.name}` : `Log Usage — ${txModal.material.name}`}
                </h3>
                <p className="text-[11px] text-zinc-500">
                  Available Stock: <strong>{txModal.material.stock_qty} {txModal.material.unit}</strong>
                </p>
              </div>
              <button onClick={() => setTxModal(null)} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleTxSubmit} className="p-6 space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    Quantity ({txModal.material.unit}) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={txQty}
                    onChange={(e) => setTxQty(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Rate / {txModal.material.unit} (₹)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={txPrice}
                    onChange={(e) => setTxPrice(Number(e.target.value))}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
              </div>

              {txModal.mode === 'restock' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Vendor</label>
                    <select
                      value={txVendorId}
                      onChange={(e) => setTxVendorId(e.target.value)}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    >
                      <option value="">Same Vendor</option>
                      {vendors.map((v) => (
                        <option key={v._id} value={v._id}>{v.business_name || v.vendor_name}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">GST %</label>
                    <select
                      value={txGst}
                      onChange={(e) => setTxGst(Number(e.target.value))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    >
                      {[0, 5, 12, 18, 28].map((g) => (
                        <option key={g} value={g}>{g}%</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">
                    {txModal.mode === 'restock' ? 'Vendor Bill #' : 'Batch / Ref #'}
                  </label>
                  <input
                    placeholder={txModal.mode === 'restock' ? 'Bill No.' : 'e.g. Batch #12'}
                    value={txBillNo}
                    onChange={(e) => setTxBillNo(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-zinc-700 mb-1">Notes</label>
                <input
                  placeholder="Optional notes..."
                  value={txNotes}
                  onChange={(e) => setTxNotes(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                />
              </div>

              <div className="bg-zinc-50 rounded-xl p-3 flex items-center justify-between border border-zinc-200">
                <span className="font-semibold text-zinc-600">
                  {txModal.mode === 'restock' ? 'Total Purchase Amount:' : 'Total Used Value:'}
                </span>
                <span className={`font-mono font-black text-sm ${txModal.mode === 'restock' ? 'text-red-700' : 'text-blue-700'}`}>
                  {formatINR(txQty * txPrice * (1 + txGst / 100))}
                </span>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTxModal(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-200 bg-white font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={txSubmitting}
                  className={`px-5 py-2 rounded-xl font-bold text-white shadow-sm disabled:opacity-50 ${
                    txModal.mode === 'restock' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {txSubmitting ? 'Saving...' : txModal.mode === 'restock' ? 'Record Purchase' : 'Record Usage'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
