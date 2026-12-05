import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Building2, Plus, Search, RefreshCw, Eye, Edit3, Trash2, Copy, Check,
  X, Phone, Mail, MapPin, Landmark, FileSpreadsheet, ShieldCheck, Download,
  PlusCircle, CreditCard,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/api/client';

interface VendorRecord {
  _id?: string;
  vendor_code: string;
  vendor_name: string;
  business_name: string;
  category: string;
  phone: string;
  alternate_phones: string[];
  email: string;
  website: string;
  gstin: string;
  pan: string;
  msme_udyam: string;
  address: {
    address_line_1: string;
    address_line_2: string;
    city: string;
    state: string;
    pincode: string;
    country: string;
  };
  bank_details: {
    account_holder_name: string;
    bank_name: string;
    account_number: string;
    ifsc_code: string;
    branch_name: string;
    account_type: 'Current' | 'Savings';
    upi_id: string;
  };
  payment_terms: string;
  opening_balance: number;
  notes: string;
  is_active: boolean;
  created_at?: string;
}

const VENDOR_CATEGORIES = [
  'Raw Material',
  'Motors & Electrical',
  'Stainless Steel / Blades',
  'Packaging & Boxes',
  'Logistics & Courier',
  'Job Work / Assembly',
  'Marketing / Ads',
  'Other',
];

const PAYMENT_TERMS = ['Immediate', 'Advance', 'Net 7', 'Net 15', 'Net 30', 'Net 45', 'Custom'];

const EMPTY_FORM = (): VendorRecord => ({
  vendor_code: 'VND-0001',
  vendor_name: '',
  business_name: '',
  category: 'Raw Material',
  phone: '',
  alternate_phones: [],
  email: '',
  website: '',
  gstin: '',
  pan: '',
  msme_udyam: '',
  address: {
    address_line_1: '',
    address_line_2: '',
    city: '',
    state: 'Maharashtra',
    pincode: '',
    country: 'India',
  },
  bank_details: {
    account_holder_name: '',
    bank_name: '',
    account_number: '',
    ifsc_code: '',
    branch_name: '',
    account_type: 'Current',
    upi_id: '',
  },
  payment_terms: 'Immediate',
  opening_balance: 0,
  notes: '',
  is_active: true,
});

function CopyBtn({ value, label }: { value?: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  if (!value) return null;
  const copy = (e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(value);
    setCopied(true);
    toast.success(`Copied ${label || value}`);
    setTimeout(() => setCopied(false), 1800);
  };
  return (
    <button
      type="button"
      onClick={copy}
      className="p-1 rounded hover:bg-zinc-200/70 text-zinc-400 hover:text-zinc-700 transition-colors"
      title={`Copy ${label || value}`}
    >
      {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
    </button>
  );
}

export default function AdminVendors() {
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<VendorRecord>(EMPTY_FORM());
  const [saving, setSaving] = useState(false);

  const [viewing, setViewing] = useState<VendorRecord | null>(null);

  const fetchVendors = useCallback(async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (categoryFilter !== 'all') params.category = categoryFilter;
      if (statusFilter !== 'all') params.status = statusFilter;
      const res: any = await apiClient.get('/vendors', { params });
      setVendors(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load vendors');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, categoryFilter, statusFilter]);

  useEffect(() => {
    fetchVendors();
  }, [fetchVendors]);

  const stats = useMemo(() => {
    const total = vendors.length;
    const active = vendors.filter((v) => v.is_active).length;
    const gstRegistered = vendors.filter((v) => Boolean(v.gstin && v.gstin.trim())).length;
    const bankReady = vendors.filter(
      (v) => Boolean(v.bank_details?.account_number?.trim() || v.bank_details?.upi_id?.trim())
    ).length;
    return { total, active, gstRegistered, bankReady };
  }, [vendors]);

  const openAddModal = async () => {
    setEditingId(null);
    const fresh = EMPTY_FORM();
    setForm(fresh);
    setModalOpen(true);
    try {
      const res: any = await apiClient.get('/vendors/next-code');
      if (res?.data?.vendor_code) {
        setForm((p) => ({ ...p, vendor_code: res.data.vendor_code }));
      }
    } catch {}
  };

  const openEditModal = (v: VendorRecord) => {
    setEditingId(v._id || null);
    setForm({
      ...EMPTY_FORM(),
      ...v,
      alternate_phones: Array.isArray(v.alternate_phones) ? v.alternate_phones : [],
      address: { ...EMPTY_FORM().address, ...(v.address || {}) },
      bank_details: { ...EMPTY_FORM().bank_details, ...(v.bank_details || {}) },
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.vendor_name.trim()) {
      toast.error('Vendor Name is required');
      return;
    }
    if (!form.phone.trim()) {
      toast.error('Phone Number is required');
      return;
    }
    if (form.gstin.trim() && form.gstin.trim().length !== 15) {
      toast.warning('Note: Standard Indian GSTIN is 15 characters');
    }

    const payload = {
      ...form,
      vendor_name: form.vendor_name.trim(),
      business_name: form.business_name.trim(),
      phone: form.phone.trim(),
      alternate_phones: form.alternate_phones.map((p) => p.trim()).filter(Boolean),
      gstin: form.gstin.trim().toUpperCase(),
      pan: form.pan.trim().toUpperCase(),
      bank_details: {
        ...form.bank_details,
        ifsc_code: form.bank_details.ifsc_code.trim().toUpperCase(),
      },
    };

    try {
      setSaving(true);
      if (editingId) {
        await apiClient.put(`/vendors/${editingId}`, payload);
        toast.success(`Vendor "${payload.vendor_name}" updated!`);
      } else {
        await apiClient.post('/vendors', payload);
        toast.success(`Vendor "${payload.vendor_name}" added!`);
      }
      setModalOpen(false);
      fetchVendors();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save vendor');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (v: VendorRecord) => {
    if (!v._id) return;
    try {
      await apiClient.put(`/vendors/${v._id}`, { is_active: !v.is_active });
      toast.success(`${v.vendor_name} marked ${!v.is_active ? 'Active' : 'Inactive'}`);
      fetchVendors();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update status');
    }
  };

  const handleDelete = async (v: VendorRecord) => {
    if (!v._id) return;
    if (!window.confirm(`Delete vendor "${v.vendor_name}" (${v.business_name || v.vendor_code})?`)) return;
    try {
      await apiClient.delete(`/vendors/${v._id}`);
      toast.success('Vendor deleted');
      if (viewing?._id === v._id) setViewing(null);
      fetchVendors();
    } catch (err: any) {
      toast.error(err.message || 'Failed to delete vendor');
    }
  };

  const handleExportCsv = () => {
    if (vendors.length === 0) {
      toast.info('No vendors to export');
      return;
    }
    const header = [
      'Code', 'Vendor Name', 'Business Name', 'Category', 'Phone', 'Email',
      'GSTIN', 'PAN', 'Address', 'City', 'State', 'Pincode',
      'Account Holder', 'Bank Name', 'Account Number', 'IFSC', 'UPI ID', 'Payment Terms', 'Status',
    ];
    const rows = vendors.map((v) =>
      [
        v.vendor_code,
        v.vendor_name,
        v.business_name,
        v.category,
        v.phone,
        v.email,
        v.gstin,
        v.pan,
        `${v.address?.address_line_1 || ''} ${v.address?.address_line_2 || ''}`.trim(),
        v.address?.city || '',
        v.address?.state || '',
        v.address?.pincode || '',
        v.bank_details?.account_holder_name || '',
        v.bank_details?.bank_name || '',
        v.bank_details?.account_number || '',
        v.bank_details?.ifsc_code || '',
        v.bank_details?.upi_id || '',
        v.payment_terms || '',
        v.is_active ? 'Active' : 'Inactive',
      ]
        .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csv = 'data:text/csv;charset=utf-8,' + [header.join(','), ...rows].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `Waves_Wires_Vendors_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.success('Vendors exported as CSV');
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header Card */}
      <div className="bg-white rounded-3xl p-6 border border-zinc-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-zinc-900 tracking-tight">Vendors &amp; Suppliers</h1>
            <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-200">
              {stats.total} Total
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            Manage supplier business info, GSTIN, billing addresses, contact numbers, and bank / UPI details
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={fetchVendors}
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
            <Plus className="h-4 w-4" /> Add Vendor
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-zinc-200/80 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Total Vendors</p>
          <p className="text-2xl font-black text-zinc-900 mt-1">{stats.total}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-emerald-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600">Active Suppliers</p>
          <p className="text-2xl font-black text-emerald-700 mt-1">{stats.active}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-amber-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">GST Registered</p>
          <p className="text-2xl font-black text-amber-700 mt-1">{stats.gstRegistered}</p>
        </div>
        <div className="bg-white rounded-2xl p-4 border border-blue-200/70 shadow-xs">
          <p className="text-[11px] font-bold uppercase tracking-wider text-blue-600">Bank / UPI Added</p>
          <p className="text-2xl font-black text-blue-700 mt-1">{stats.bankReady}</p>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="bg-white rounded-3xl p-4 border border-zinc-200/80 shadow-sm flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by vendor name, business name, GSTIN, phone, city, or bank A/C..."
            className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-amber-400 focus:bg-white"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs font-bold text-zinc-700"
        >
          <option value="all">All Categories</option>
          {VENDOR_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs font-bold text-zinc-700"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Vendors Table */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <div className="h-8 w-8 rounded-full border-3 border-amber-400 border-t-transparent animate-spin" />
            <p className="text-xs font-semibold text-zinc-500">Loading vendors...</p>
          </div>
        ) : vendors.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <div className="bg-zinc-100 p-4 rounded-full w-14 h-14 mx-auto flex items-center justify-center text-zinc-400">
              <Building2 className="h-7 w-7" />
            </div>
            <p className="text-sm font-bold text-zinc-800">No Vendors Found</p>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto">
              Add your suppliers, manufacturers, packaging vendors, and logistics partners with GST &amp; bank details.
            </p>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
            >
              <Plus className="h-4 w-4" /> Add First Vendor
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold text-zinc-600 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Vendor &amp; Business</th>
                  <th className="py-3.5 px-4">Contact Number</th>
                  <th className="py-3.5 px-4">GSTIN &amp; PAN</th>
                  <th className="py-3.5 px-4">Address</th>
                  <th className="py-3.5 px-4">Bank Account &amp; UPI</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {vendors.map((v) => (
                  <tr key={v._id} className="hover:bg-zinc-50/70 transition-colors">
                    {/* Vendor & Business */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-start gap-2.5">
                        <div className="h-9 w-9 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 font-black text-xs shrink-0">
                          {(v.business_name || v.vendor_name || 'V')[0].toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-zinc-900">{v.vendor_name}</span>
                            <span className="text-[10px] font-mono bg-zinc-100 text-zinc-600 px-1.5 py-0.5 rounded">
                              {v.vendor_code}
                            </span>
                          </div>
                          {v.business_name && (
                            <p className="text-[11px] font-semibold text-amber-700 mt-0.5">{v.business_name}</p>
                          )}
                          <span className="inline-block text-[10px] text-zinc-500 mt-0.5">{v.category}</span>
                        </div>
                      </div>
                    </td>

                    {/* Contact */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-1 font-mono font-semibold text-zinc-800">
                        <Phone className="h-3 w-3 text-emerald-600" />
                        <span>{v.phone}</span>
                        <CopyBtn value={v.phone} label="Phone" />
                      </div>
                      {v.alternate_phones?.length > 0 && (
                        <p className="text-[10.5px] text-zinc-400 font-mono mt-0.5">
                          Alt: {v.alternate_phones.join(', ')}
                        </p>
                      )}
                      {v.email && (
                        <p className="text-[11px] text-zinc-500 flex items-center gap-1 mt-0.5">
                          <Mail className="h-3 w-3 text-zinc-400" /> {v.email}
                        </p>
                      )}
                    </td>

                    {/* GSTIN & PAN */}
                    <td className="py-3.5 px-4">
                      {v.gstin ? (
                        <div className="flex items-center gap-1 font-mono font-bold text-zinc-800">
                          <span>{v.gstin}</span>
                          <CopyBtn value={v.gstin} label="GSTIN" />
                        </div>
                      ) : (
                        <span className="text-zinc-400 text-[11px]">Unregistered</span>
                      )}
                      {v.pan && (
                        <p className="text-[10.5px] font-mono text-zinc-500 mt-0.5">PAN: {v.pan}</p>
                      )}
                    </td>

                    {/* Address */}
                    <td className="py-3.5 px-4 max-w-[220px]">
                      {v.address?.address_line_1 || v.address?.city ? (
                        <div className="text-[11px] text-zinc-600 leading-snug">
                          {v.address?.address_line_1 && (
                            <p className="truncate font-medium text-zinc-800">{v.address.address_line_1}</p>
                          )}
                          <p>
                            {[v.address?.city, v.address?.state].filter(Boolean).join(', ')}
                            {v.address?.pincode ? ` - ${v.address.pincode}` : ''}
                          </p>
                        </div>
                      ) : (
                        <span className="text-zinc-400 text-[11px]">—</span>
                      )}
                    </td>

                    {/* Bank Account & UPI */}
                    <td className="py-3.5 px-4">
                      {v.bank_details?.account_number ? (
                        <div className="space-y-0.5">
                          <p className="font-bold text-zinc-800 text-[11px]">
                            {v.bank_details.bank_name || 'Bank'} ({v.bank_details.account_type || 'Current'})
                          </p>
                          <div className="flex items-center gap-1 font-mono text-[11px] text-zinc-700">
                            <span>A/C: {v.bank_details.account_number}</span>
                            <CopyBtn value={v.bank_details.account_number} label="Account Number" />
                          </div>
                          {v.bank_details.ifsc_code && (
                            <div className="flex items-center gap-1 font-mono text-[10.5px] text-zinc-500">
                              <span>IFSC: {v.bank_details.ifsc_code}</span>
                              <CopyBtn value={v.bank_details.ifsc_code} label="IFSC" />
                            </div>
                          )}
                        </div>
                      ) : v.bank_details?.upi_id ? (
                        <div className="flex items-center gap-1 font-mono text-[11px] text-blue-700 font-semibold">
                          <span>UPI: {v.bank_details.upi_id}</span>
                          <CopyBtn value={v.bank_details.upi_id} label="UPI ID" />
                        </div>
                      ) : (
                        <span className="text-zinc-400 text-[11px]">No bank details</span>
                      )}
                    </td>

                    {/* Status */}
                    <td className="py-3.5 px-4">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(v)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-colors ${
                          v.is_active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                            : 'bg-zinc-100 text-zinc-500 border-zinc-200 hover:bg-zinc-200'
                        }`}
                      >
                        {v.is_active ? 'Active' : 'Inactive'}
                      </button>
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewing(v)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:bg-amber-50 hover:text-amber-700"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(v)}
                          className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                          title="Edit Vendor"
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(v)}
                          className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete Vendor"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ADD / EDIT VENDOR MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50/70">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 rounded-xl bg-amber-400 flex items-center justify-center text-black">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-black text-zinc-900">
                    {editingId ? `Edit Vendor — ${form.vendor_code}` : 'Add New Vendor'}
                  </h2>
                  <p className="text-[11px] text-zinc-500">Enter business, GST, address, contact &amp; bank details</p>
                </div>
              </div>
              <button onClick={() => setModalOpen(false)} className="p-2 rounded-xl hover:bg-zinc-200/70 text-zinc-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="overflow-y-auto p-6 space-y-6 flex-1 text-xs">
              {/* 1. Basic & Business Details */}
              <div className="space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <Building2 className="h-3.5 w-3.5 text-amber-500" /> Basic &amp; Business Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Vendor Code</label>
                    <input
                      value={form.vendor_code}
                      onChange={(e) => setForm((p) => ({ ...p, vendor_code: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono font-bold bg-zinc-50"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">
                      Vendor Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      placeholder="e.g. Rajesh Sharma"
                      value={form.vendor_name}
                      onChange={(e) => setForm((p) => ({ ...p, vendor_name: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 focus:ring-2 focus:ring-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Business / Company Name</label>
                    <input
                      placeholder="e.g. Shree Motors Pvt Ltd"
                      value={form.business_name}
                      onChange={(e) => setForm((p) => ({ ...p, business_name: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 focus:ring-2 focus:ring-amber-400 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Category</label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    >
                      {VENDOR_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">
                      Mobile / Phone <span className="text-red-500">*</span>
                    </label>
                    <input
                      required
                      placeholder="e.g. 9820012345"
                      value={form.phone}
                      onChange={(e) => setForm((p) => ({ ...p, phone: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Email</label>
                    <input
                      type="email"
                      placeholder="vendor@company.com"
                      value={form.email}
                      onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                    />
                  </div>
                </div>

                {/* Alternate Phones */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-zinc-700">Alternate Numbers (Optional)</label>
                    <button
                      type="button"
                      onClick={() => setForm((p) => ({ ...p, alternate_phones: [...p.alternate_phones, ''] }))}
                      className="text-amber-700 font-bold hover:underline inline-flex items-center gap-1"
                    >
                      <PlusCircle className="h-3.5 w-3.5" /> Add Alternate Number
                    </button>
                  </div>
                  {form.alternate_phones.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {form.alternate_phones.map((ap, idx) => (
                        <div key={idx} className="flex items-center gap-1">
                          <input
                            placeholder="Alternate phone"
                            value={ap}
                            onChange={(e) =>
                              setForm((p) => ({
                                ...p,
                                alternate_phones: p.alternate_phones.map((x, i) => (i === idx ? e.target.value : x)),
                              }))
                            }
                            className="h-8 w-40 px-2.5 rounded-lg border border-zinc-300 font-mono text-xs"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setForm((p) => ({
                                ...p,
                                alternate_phones: p.alternate_phones.filter((_, i) => i !== idx),
                              }))
                            }
                            className="text-zinc-400 hover:text-red-500"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* 2. Tax & GST Compliance */}
              <div className="pt-4 border-t border-zinc-100 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-500" /> Tax &amp; GST Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-zinc-700 mb-1">GSTIN (15 Characters)</label>
                    <input
                      maxLength={15}
                      placeholder="e.g. 27AABCU9603R1ZM"
                      value={form.gstin}
                      onChange={(e) => setForm((p) => ({ ...p, gstin: e.target.value.toUpperCase() }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">PAN Number</label>
                    <input
                      maxLength={10}
                      placeholder="e.g. AABCU9603R"
                      value={form.pan}
                      onChange={(e) => setForm((p) => ({ ...p, pan: e.target.value.toUpperCase() }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Payment Terms</label>
                    <select
                      value={form.payment_terms}
                      onChange={(e) => setForm((p) => ({ ...p, payment_terms: e.target.value }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    >
                      {PAYMENT_TERMS.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* 3. Address Details */}
              <div className="pt-4 border-t border-zinc-100 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-amber-500" /> Address Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-zinc-700 mb-1">Address Line 1</label>
                    <input
                      placeholder="Shop / Gala / Plot / Building No."
                      value={form.address.address_line_1}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, address: { ...p.address, address_line_1: e.target.value } }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Address Line 2 / Area</label>
                    <input
                      placeholder="Industrial Estate / Road"
                      value={form.address.address_line_2}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, address: { ...p.address, address_line_2: e.target.value } }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">City</label>
                    <input
                      placeholder="e.g. Mumbai"
                      value={form.address.city}
                      onChange={(e) => setForm((p) => ({ ...p, address: { ...p.address, city: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">State</label>
                    <input
                      placeholder="e.g. Maharashtra"
                      value={form.address.state}
                      onChange={(e) => setForm((p) => ({ ...p, address: { ...p.address, state: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Pincode</label>
                    <input
                      placeholder="e.g. 400063"
                      value={form.address.pincode}
                      onChange={(e) => setForm((p) => ({ ...p, address: { ...p.address, pincode: e.target.value } }))}
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* 4. Bank Account & UPI Details */}
              <div className="pt-4 border-t border-zinc-100 space-y-3">
                <h3 className="text-xs font-black uppercase tracking-wider text-zinc-500 flex items-center gap-1.5">
                  <Landmark className="h-3.5 w-3.5 text-amber-500" /> Bank Account &amp; UPI Details
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-zinc-50 p-4 rounded-2xl border border-zinc-200/80">
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Account Holder Name</label>
                    <input
                      placeholder="Beneficiary Name"
                      value={form.bank_details.account_holder_name}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          bank_details: { ...p.bank_details, account_holder_name: e.target.value },
                        }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Bank Name</label>
                    <input
                      placeholder="e.g. HDFC Bank / SBI"
                      value={form.bank_details.bank_name}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, bank_details: { ...p.bank_details, bank_name: e.target.value } }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Account Type</label>
                    <select
                      value={form.bank_details.account_type}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          bank_details: { ...p.bank_details, account_type: e.target.value as 'Current' | 'Savings' },
                        }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    >
                      <option value="Current">Current Account</option>
                      <option value="Savings">Savings Account</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Bank Account Number</label>
                    <input
                      placeholder="e.g. 50200012345678"
                      value={form.bank_details.account_number}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, bank_details: { ...p.bank_details, account_number: e.target.value } }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">IFSC Code</label>
                    <input
                      maxLength={11}
                      placeholder="e.g. HDFC0000123"
                      value={form.bank_details.ifsc_code}
                      onChange={(e) =>
                        setForm((p) => ({
                          ...p,
                          bank_details: { ...p.bank_details, ifsc_code: e.target.value.toUpperCase() },
                        }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono uppercase"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-zinc-700 mb-1">Branch Name</label>
                    <input
                      placeholder="e.g. Goregaon East"
                      value={form.bank_details.branch_name}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, bank_details: { ...p.bank_details, branch_name: e.target.value } }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block font-bold text-zinc-700 mb-1">UPI ID (Optional)</label>
                    <input
                      placeholder="e.g. vendor@okicici"
                      value={form.bank_details.upi_id}
                      onChange={(e) =>
                        setForm((p) => ({ ...p, bank_details: { ...p.bank_details, upi_id: e.target.value } }))
                      }
                      className="w-full h-9 px-3 rounded-xl border border-zinc-300 bg-white font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* 5. Notes & Status */}
              <div className="pt-4 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
                <div className="sm:col-span-2">
                  <label className="block font-bold text-zinc-700 mb-1">Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Product supplied, pricing agreement, delivery lead time, etc."
                    value={form.notes}
                    onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                    className="w-full p-3 rounded-xl border border-zinc-300"
                  />
                </div>
                <div>
                  <label className="block font-bold text-zinc-700 mb-2">Vendor Status</label>
                  <label className="inline-flex items-center gap-2.5 cursor-pointer bg-zinc-50 px-3.5 py-2.5 rounded-xl border border-zinc-200 w-full">
                    <input
                      type="checkbox"
                      checked={form.is_active}
                      onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
                    />
                    <span className="font-bold text-zinc-800">{form.is_active ? 'Active Supplier' : 'Inactive'}</span>
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-4 border-t border-zinc-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-zinc-200 bg-white hover:bg-zinc-50 font-bold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-black shadow-sm disabled:opacity-50"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* VIEW VENDOR DETAILS MODAL */}
      {viewing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-3xl border border-zinc-200 shadow-2xl w-full max-w-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-100 bg-zinc-50/70">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-black text-zinc-900">{viewing.vendor_name}</h2>
                  <span className="text-xs font-mono bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full font-bold">
                    {viewing.vendor_code}
                  </span>
                </div>
                {viewing.business_name && <p className="text-xs font-semibold text-zinc-500">{viewing.business_name}</p>}
              </div>
              <button onClick={() => setViewing(null)} className="p-2 rounded-xl hover:bg-zinc-200/70 text-zinc-500">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs max-h-[80vh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-zinc-200 bg-zinc-50/60 space-y-2">
                  <p className="text-[10.5px] font-black uppercase tracking-wider text-zinc-400">Contact &amp; Tax</p>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Phone:</span>
                    <span className="font-mono font-bold text-zinc-900 flex items-center gap-1">
                      {viewing.phone} <CopyBtn value={viewing.phone} label="Phone" />
                    </span>
                  </div>
                  {viewing.alternate_phones?.length > 0 && (
                    <div className="flex items-center justify-between">
                      <span className="text-zinc-500">Alt Phone:</span>
                      <span className="font-mono text-zinc-800">{viewing.alternate_phones.join(', ')}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Email:</span>
                    <span className="text-zinc-800">{viewing.email || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">GSTIN:</span>
                    <span className="font-mono font-bold text-zinc-900 flex items-center gap-1">
                      {viewing.gstin || 'Unregistered'} <CopyBtn value={viewing.gstin} label="GSTIN" />
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">PAN:</span>
                    <span className="font-mono text-zinc-800">{viewing.pan || '—'}</span>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-zinc-200 bg-zinc-50/60 space-y-2">
                  <p className="text-[10.5px] font-black uppercase tracking-wider text-zinc-400">Bank Account &amp; UPI</p>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Holder:</span>
                    <span className="font-bold text-zinc-900">{viewing.bank_details?.account_holder_name || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Bank:</span>
                    <span className="text-zinc-800">{viewing.bank_details?.bank_name || '—'}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Account #:</span>
                    <span className="font-mono font-bold text-zinc-900 flex items-center gap-1">
                      {viewing.bank_details?.account_number || '—'}
                      <CopyBtn value={viewing.bank_details?.account_number} label="Account Number" />
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">IFSC:</span>
                    <span className="font-mono font-bold text-zinc-900 flex items-center gap-1">
                      {viewing.bank_details?.ifsc_code || '—'}
                      <CopyBtn value={viewing.bank_details?.ifsc_code} label="IFSC" />
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">UPI ID:</span>
                    <span className="font-mono font-bold text-blue-700 flex items-center gap-1">
                      {viewing.bank_details?.upi_id || '—'}
                      <CopyBtn value={viewing.bank_details?.upi_id} label="UPI ID" />
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 rounded-2xl border border-zinc-200 bg-zinc-50/60">
                <p className="text-[10.5px] font-black uppercase tracking-wider text-zinc-400 mb-1">Full Address</p>
                <p className="text-zinc-800 font-medium">
                  {[
                    viewing.address?.address_line_1,
                    viewing.address?.address_line_2,
                    viewing.address?.city,
                    viewing.address?.state,
                    viewing.address?.pincode,
                    viewing.address?.country,
                  ]
                    .filter(Boolean)
                    .join(', ') || 'No address added'}
                </p>
              </div>

              {viewing.notes && (
                <div className="p-4 rounded-2xl border border-zinc-200 bg-amber-50/40">
                  <p className="text-[10.5px] font-black uppercase tracking-wider text-amber-700 mb-1">Notes</p>
                  <p className="text-zinc-800 whitespace-pre-wrap">{viewing.notes}</p>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 border-t border-zinc-100 flex justify-end gap-2 bg-zinc-50">
              <button
                type="button"
                onClick={() => {
                  const target = viewing;
                  setViewing(null);
                  openEditModal(target);
                }}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-xs"
              >
                Edit Vendor
              </button>
              <button
                type="button"
                onClick={() => setViewing(null)}
                className="px-4 py-2 rounded-xl border border-zinc-200 bg-white text-zinc-700 font-semibold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
