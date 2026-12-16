import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Truck, Plus, Search, RefreshCw, Eye, Edit3, Trash2, Settings,
  X, Upload, Paperclip, CheckCircle2, FileText, ChevronDown,
  GripVertical, Info, PlusCircle, PackageCheck, UserPlus,
} from 'lucide-react';
import { toast } from 'sonner';
import { apiClient } from '@/api/client';
import { isMotor } from '@/lib/business';

interface ChallanItem {
  id: string;
  product_id?: string;
  material_id?: string;
  item_name: string;
  description?: string;
  sku?: string;
  hsn_code: string;
  quantity: number;
  rate: number;
  tax_rate: number; // 0, 5, 12, 18, 28
  tax_amount: number;
  amount: number;
}

interface AttachmentFile {
  name: string;
  url: string;
  size: number;
  mimetype: string;
}

interface CustomerOption {
  id?: string;
  name: string;
  phone: string;
  email: string;
  gstin?: string;
  address?: {
    address_line_1?: string;
    address_line_2?: string;
    city?: string;
    state?: string;
    postal_code?: string;
    country?: string;
  };
}

interface ProductOption {
  id: string;
  name: string;
  sku?: string;
  price: number;
  kind?: 'product' | 'material';
  hsn_code?: string;
  tax_rate?: number;
  subtitle?: string;
}

const CHALLAN_TYPES = [
  'Supply of Liquid Gas',
  'Job Work',
  'Supply on Approval',
  'Stock Transfer / Warehouse',
  'Sample / Demo Unit',
  'Replacement / Return',
  'Others',
];

const TAX_OPTIONS = [
  { label: 'Select a Tax', value: 0 },
  { label: 'GST 0% (Exempt)', value: 0 },
  { label: 'GST 5%', value: 5 },
  { label: 'GST 12%', value: 12 },
  { label: 'GST 18%', value: 18 },
  { label: 'GST 28%', value: 28 },
];

const STATUS_STYLES: Record<string, string> = {
  draft: 'bg-zinc-100 text-zinc-700 border-zinc-200',
  open: 'bg-blue-50 text-blue-700 border-blue-200',
  delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  invoiced: 'bg-amber-50 text-amber-800 border-amber-200',
  returned: 'bg-violet-50 text-violet-700 border-violet-200',
  cancelled: 'bg-red-50 text-red-700 border-red-200',
};

const formatINR = (val: number) =>
  `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const newEmptyRow = (): ChallanItem => ({
  id: Math.random().toString(36).slice(2, 10),
  item_name: '',
  description: '',
  sku: '',
  hsn_code: isMotor() ? '8501' : '8509',
  quantity: 1,
  rate: 0,
  tax_rate: 0,
  tax_amount: 0,
  amount: 0,
});

export default function AdminDeliveryChallans() {
  const [challans, setChallans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  // Editor state
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Customers & Products catalog for dropdowns
  const [customers, setCustomers] = useState<CustomerOption[]>([]);
  const [products, setProducts] = useState<ProductOption[]>([]);

  // Form fields (Zoho Delivery Challan layout)
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerGstin, setCustomerGstin] = useState('');
  const [customerId, setCustomerId] = useState<string | undefined>(undefined);
  const [shippingAddr, setShippingAddr] = useState({
    address_line_1: '',
    address_line_2: '',
    city: '',
    state: 'Maharashtra',
    postal_code: '',
    country: 'India',
  });
  const [customerDropdownOpen, setCustomerDropdownOpen] = useState(false);
  const [showNewCustomerBox, setShowNewCustomerBox] = useState(false);

  const [challanNumber, setChallanNumber] = useState('DC-00001');
  const [autoNumbering, setAutoNumbering] = useState(true);
  const [referenceNumber, setReferenceNumber] = useState('');
  const [challanDate, setChallanDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [challanType, setChallanType] = useState('');

  const [items, setItems] = useState<ChallanItem[]>([newEmptyRow()]);
  const [activeProductRowId, setActiveProductRowId] = useState<string | null>(null);
  const [bulkMenuOpen, setBulkMenuOpen] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkSelectedIds, setBulkSelectedIds] = useState<string[]>([]);

  const [discountType, setDiscountType] = useState<'percentage' | 'fixed'>('percentage');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [adjustmentLabel, setAdjustmentLabel] = useState('Adjustment');
  const [adjustmentAmount, setAdjustmentAmount] = useState<number>(0);

  const [customerNotes, setCustomerNotes] = useState('');
  const [termsAndConditions, setTermsAndConditions] = useState('');
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  // Fetch Delivery Challans
  const fetchChallans = useCallback(async () => {
    try {
      setLoading(true);
      const params: any = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();
      if (statusFilter !== 'all') params.status = statusFilter;
      const res: any = await apiClient.get('/delivery-challans', { params });
      setChallans(Array.isArray(res?.data) ? res.data : []);
    } catch (err: any) {
      toast.error(err.message || 'Failed to load delivery challans');
    } finally {
      setLoading(false);
    }
  }, [searchQuery, statusFilter]);

  useEffect(() => {
    fetchChallans();
  }, [fetchChallans]);

  // Fetch Customers (from orders & profiles) and Products once
  useEffect(() => {
    async function loadCatalogs() {
      try {
        const [prodRes, ordRes, venRes, matRes]: any = await Promise.all([
          apiClient.get('/products').catch(() => ({ data: [] })),
          apiClient.get('/orders?limit=100').catch(() => ({ data: [] })),
          apiClient.get('/vendors').catch(() => ({ data: [] })),
          apiClient.get('/raw-materials').catch(() => ({ data: [] })),
        ]);
        const prodList = Array.isArray(prodRes?.data) ? prodRes.data : [];
        const matList = Array.isArray(matRes?.data) ? matRes.data : [];
        setProducts([
          ...matList.map((m: any) => ({
            id: m._id || m.id,
            name: m.name,
            sku: m.material_code || m.sku || 'RM',
            price: Number(m.unit_price || 0),
            kind: 'material' as const,
            hsn_code: m.hsn_code || (isMotor() ? '8501' : '8509'),
            tax_rate: Number(m.gst_rate ?? 18),
            subtitle: `Raw Material${m.vendor_business_name || m.vendor_name ? ` · ${m.vendor_business_name || m.vendor_name}` : ''} (${m.stock_qty ?? 0} ${m.unit || 'pcs'})`,
          })),
          ...prodList.map((p: any) => ({
            id: p._id || p.id,
            name: p.name,
            sku: p.sku || 'WW-CS-001',
            price: Number(p.price || 2300),
            kind: 'product' as const,
            hsn_code: isMotor() ? '8501' : '8509',
            tax_rate: 18,
            subtitle: `Product · SKU: ${p.sku || 'WW-CS-001'}`,
          })),
        ]);

        const custMap = new Map<string, CustomerOption>();
        const ordersList = Array.isArray(ordRes?.data) ? ordRes.data : [];
        ordersList.forEach((o: any) => {
          const addr = o.shipping_address || {};
          const name = addr.full_name || o.customer_name;
          const phone = addr.phone || o.customer_phone || '';
          if (!name) return;
          const key = `${name.toLowerCase()}|${phone}`;
          if (!custMap.has(key)) {
            custMap.set(key, {
              id: o.user_id,
              name,
              phone,
              email: addr.email || '',
              address: addr,
            });
          }
        });
        const vendorList = Array.isArray(venRes?.data) ? venRes.data : [];
        vendorList.forEach((v: any) => {
          const displayName = v.business_name ? `${v.business_name} (${v.vendor_name})` : v.vendor_name;
          if (!displayName) return;
          const key = `vendor|${v._id || displayName.toLowerCase()}`;
          custMap.set(key, {
            id: v._id,
            name: displayName,
            phone: v.phone || '',
            email: v.email || '',
            gstin: v.gstin || '',
            address: {
              address_line_1: v.address?.address_line_1 || '',
              address_line_2: v.address?.address_line_2 || '',
              city: v.address?.city || '',
              state: v.address?.state || '',
              postal_code: v.address?.pincode || '',
              country: v.address?.country || 'India',
            },
          });
        });
        setCustomers(Array.from(custMap.values()));
      } catch {}
    }
    loadCatalogs();
  }, []);

  // Totals calculation
  const calc = useMemo(() => {
    const subTotal = items.reduce((acc, it) => acc + Number(it.quantity || 0) * Number(it.rate || 0), 0);
    const discountAmount =
      discountType === 'percentage'
        ? (subTotal * Number(discountValue || 0)) / 100
        : Number(discountValue || 0);
    const safeDiscount = Math.min(subTotal, Math.max(0, discountAmount));
    const discountFactor = subTotal > 0 ? Math.max(0, (subTotal - safeDiscount) / subTotal) : 1;
    const taxTotal = items.reduce((acc, it) => {
      const lineAmt = Number(it.quantity || 0) * Number(it.rate || 0);
      const taxable = lineAmt * discountFactor;
      return acc + (taxable * Number(it.tax_rate || 0)) / 100;
    }, 0);
    const total = Math.max(0, subTotal - safeDiscount + taxTotal + Number(adjustmentAmount || 0));
    return {
      subTotal: Number(subTotal.toFixed(2)),
      discountAmount: Number(safeDiscount.toFixed(2)),
      taxTotal: Number(taxTotal.toFixed(2)),
      total: Number(total.toFixed(2)),
    };
  }, [items, discountType, discountValue, adjustmentAmount]);

  const openNewForm = async () => {
    setEditingId(null);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerEmail('');
    setCustomerGstin('');
    setCustomerId(undefined);
    setShippingAddr({ address_line_1: '', address_line_2: '', city: '', state: 'Maharashtra', postal_code: '', country: 'India' });
    setShowNewCustomerBox(false);
    setReferenceNumber('');
    setChallanDate(new Date().toISOString().split('T')[0]);
    setChallanType('');
    setItems([newEmptyRow()]);
    setDiscountType('percentage');
    setDiscountValue(0);
    setAdjustmentLabel('Adjustment');
    setAdjustmentAmount(0);
    setCustomerNotes('');
    setTermsAndConditions('');
    setAttachments([]);
    setAutoNumbering(true);
    setShowForm(true);

    try {
      const res: any = await apiClient.get('/delivery-challans/next-number');
      if (res?.data?.challan_number) setChallanNumber(res.data.challan_number);
    } catch {}
  };

  const openEditForm = (dc: any) => {
    setEditingId(dc._id || dc.id);
    setCustomerName(dc.customer_name || '');
    setCustomerPhone(dc.customer_phone || '');
    setCustomerEmail(dc.customer_email || '');
    setCustomerGstin(dc.customer_gstin || '');
    setCustomerId(dc.customer_id);
    setShippingAddr({
      address_line_1: dc.shipping_address?.address_line_1 || '',
      address_line_2: dc.shipping_address?.address_line_2 || '',
      city: dc.shipping_address?.city || '',
      state: dc.shipping_address?.state || 'Maharashtra',
      postal_code: dc.shipping_address?.postal_code || '',
      country: dc.shipping_address?.country || 'India',
    });
    setShowNewCustomerBox(false);
    setChallanNumber(dc.challan_number || 'DC-00001');
    setAutoNumbering(false);
    setReferenceNumber(dc.reference_number || '');
    setChallanDate(dc.challan_date ? new Date(dc.challan_date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
    setChallanType(dc.challan_type || 'Others');
    setItems(
      Array.isArray(dc.items) && dc.items.length > 0
        ? dc.items.map((it: any) => ({
            id: Math.random().toString(36).slice(2, 10),
            product_id: it.product_id,
            material_id: it.material_id,
            item_name: it.item_name || '',
            description: it.description || '',
            sku: it.sku || '',
            hsn_code: it.hsn_code || (isMotor() ? '8501' : '8509'),
            quantity: Number(it.quantity || 1),
            rate: Number(it.rate || 0),
            tax_rate: Number(it.tax_rate || 0),
            tax_amount: Number(it.tax_amount || 0),
            amount: Number(it.amount || 0),
          }))
        : [newEmptyRow()]
    );
    setDiscountType(dc.discount_type || 'percentage');
    setDiscountValue(Number(dc.discount_value || 0));
    setAdjustmentLabel(dc.adjustment_label || 'Adjustment');
    setAdjustmentAmount(Number(dc.adjustment_amount || 0));
    setCustomerNotes(dc.customer_notes || '');
    setTermsAndConditions(dc.terms_and_conditions || '');
    setAttachments(Array.isArray(dc.attachments) ? dc.attachments : []);
    setShowForm(true);
  };

  const handleSelectCustomer = (c: CustomerOption) => {
    setCustomerName(c.name);
    setCustomerPhone(c.phone || '');
    setCustomerEmail(c.email || '');
    setCustomerGstin(c.gstin || '');
    setCustomerId(c.id);
    if (c.address) {
      setShippingAddr({
        address_line_1: c.address.address_line_1 || '',
        address_line_2: c.address.address_line_2 || '',
        city: c.address.city || '',
        state: c.address.state || 'Maharashtra',
        postal_code: c.address.postal_code || '',
        country: c.address.country || 'India',
      });
    }
    setCustomerDropdownOpen(false);
    setShowNewCustomerBox(false);
  };

  const updateRow = (id: string, patch: Partial<ChallanItem>) => {
    setItems((prev) =>
      prev.map((row) => {
        if (row.id !== id) return row;
        const next = { ...row, ...patch };
        const qty = Number(next.quantity || 0);
        const rate = Number(next.rate || 0);
        const amt = Number((qty * rate).toFixed(2));
        const taxAmt = Number(((amt * Number(next.tax_rate || 0)) / 100).toFixed(2));
        return { ...next, amount: amt, tax_amount: taxAmt };
      })
    );
  };

  const selectProductForRow = (rowId: string, prod: ProductOption) => {
    updateRow(rowId, {
      product_id: prod.kind === 'material' ? undefined : prod.id,
      material_id: prod.kind === 'material' ? prod.id : undefined,
      item_name: prod.name,
      sku: prod.sku || 'WW-CS-001',
      rate: prod.price,
      hsn_code: prod.hsn_code || (isMotor() ? '8501' : '8509'),
      tax_rate: prod.tax_rate ?? 18,
    });
    setActiveProductRowId(null);
  };

  const handleAddBulkItems = () => {
    const picked = products.filter((p) => bulkSelectedIds.includes(p.id));
    if (picked.length === 0) {
      setShowBulkModal(false);
      return;
    }
    const newRows: ChallanItem[] = picked.map((p) => ({
      id: Math.random().toString(36).slice(2, 10),
      product_id: p.kind === 'material' ? undefined : p.id,
      material_id: p.kind === 'material' ? p.id : undefined,
      item_name: p.name,
      description: '',
      sku: p.sku || 'WW-CS-001',
      hsn_code: p.hsn_code || (isMotor() ? '8501' : '8509'),
      quantity: 1,
      rate: p.price,
      tax_rate: p.tax_rate ?? 18,
      tax_amount: Number(((p.price * (p.tax_rate ?? 18)) / 100).toFixed(2)),
      amount: p.price,
    }));
    setItems((prev) => {
      const nonEmpty = prev.filter((r) => r.item_name.trim() !== '' || r.rate > 0);
      return [...nonEmpty, ...newRows];
    });
    setBulkSelectedIds([]);
    setShowBulkModal(false);
    toast.success(`Added ${newRows.length} item(s) to challan`);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    if (attachments.length + fileList.length > 5) {
      toast.error('Maximum 5 files can be attached to a Delivery Challan');
      return;
    }

    const formData = new FormData();
    for (let i = 0; i < fileList.length; i++) {
      if (fileList[i].size > 10 * 1024 * 1024) {
        toast.error(`"${fileList[i].name}" exceeds 10MB limit`);
        return;
      }
      formData.append('files', fileList[i]);
    }

    try {
      setUploadingFiles(true);
      const res: any = await apiClient.post('/delivery-challans/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const uploaded = Array.isArray(res?.data) ? res.data : [];
      setAttachments((prev) => [...prev, ...uploaded]);
      toast.success(`${uploaded.length} file(s) attached`);
    } catch (err: any) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploadingFiles(false);
      e.target.value = '';
    }
  };

  const handleSave = async (statusToSave: 'draft' | 'open') => {
    if (!customerName.trim()) {
      toast.error('Please select or enter Customer Name');
      return;
    }
    if (!challanNumber.trim()) {
      toast.error('Delivery Challan # is required');
      return;
    }
    if (!challanType) {
      toast.error('Please choose a proper Challan Type');
      return;
    }
    const validItems = items.filter((r) => r.item_name.trim() !== '');
    if (validItems.length === 0) {
      toast.error('Please add at least one item to the Item Table');
      return;
    }

    const payload = {
      challan_number: challanNumber.trim(),
      reference_number: referenceNumber.trim(),
      challan_date: challanDate,
      challan_type: challanType,
      customer_id: customerId,
      customer_name: customerName.trim(),
      customer_phone: customerPhone.trim(),
      customer_email: customerEmail.trim(),
      customer_gstin: customerGstin.trim(),
      billing_address: shippingAddr,
      shipping_address: shippingAddr,
      items: validItems.map(({ id: _rowId, ...rest }) => rest),
      sub_total: calc.subTotal,
      discount_type: discountType,
      discount_value: Number(discountValue || 0),
      discount_amount: calc.discountAmount,
      adjustment_label: adjustmentLabel || 'Adjustment',
      adjustment_amount: Number(adjustmentAmount || 0),
      tax_total: calc.taxTotal,
      total: calc.total,
      customer_notes: customerNotes,
      terms_and_conditions: termsAndConditions,
      attachments,
      status: statusToSave,
    };

    try {
      setSaving(true);
      if (editingId) {
        await apiClient.put(`/delivery-challans/${editingId}`, payload);
        toast.success(`Delivery Challan ${challanNumber} updated!`);
      } else {
        await apiClient.post('/delivery-challans', payload);
        toast.success(`Delivery Challan ${challanNumber} saved as ${statusToSave === 'draft' ? 'Draft' : 'Open'}!`);
      }
      setShowForm(false);
      fetchChallans();
    } catch (err: any) {
      toast.error(err.message || 'Failed to save Delivery Challan');
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (dc: any, nextStatus: string) => {
    try {
      await apiClient.put(`/delivery-challans/${dc._id}`, { status: nextStatus });
      toast.success(`Challan ${dc.challan_number} marked as ${nextStatus}`);
      fetchChallans();
    } catch (err: any) {
      toast.error(err.message || 'Failed to update status');
    }
  };

  const handleDelete = async (dc: any) => {
    if (!window.confirm(`Delete Delivery Challan ${dc.challan_number}?`)) return;
    try {
      await apiClient.delete(`/delivery-challans/${dc._id}`);
      toast.success('Delivery Challan deleted');
      fetchChallans();
    } catch (err: any) {
      toast.error(err.message || 'Delete failed');
    }
  };

  const filteredCustomers = useMemo(() => {
    const q = customerName.trim().toLowerCase();
    if (!q) return customers.slice(0, 12);
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || (c.phone || '').includes(q)
    ).slice(0, 12);
  }, [customers, customerName]);

  // ── FORM VIEW (Zoho Delivery Challan Style) ────────────────────────────────
  if (showForm) {
    return (
      <div className="min-h-full bg-white flex flex-col">
        {/* Top Title Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-200 sticky top-0 bg-white z-20">
          <div className="flex items-center gap-2.5">
            <Truck className="h-5 w-5 text-zinc-700" />
            <h1 className="text-lg font-bold text-zinc-900">
              {editingId ? `Edit Delivery Challan — ${challanNumber}` : 'New Delivery Challan'}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setShowForm(false)}
            className="p-2 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="flex-1 pb-24">
          {/* Customer Name Band */}
          <div className="bg-zinc-50/80 border-b border-zinc-200 px-6 py-6">
            <div className="max-w-4xl grid grid-cols-1 sm:grid-cols-[180px_1fr] items-start gap-4">
              <label className="text-xs font-semibold text-red-600 pt-2.5">Customer Name*</label>
              <div className="space-y-2">
                <div className="flex items-center max-w-lg relative">
                  <input
                    type="text"
                    value={customerName}
                    onFocus={() => setCustomerDropdownOpen(true)}
                    onChange={(e) => {
                      setCustomerName(e.target.value);
                      setCustomerDropdownOpen(true);
                    }}
                    placeholder="Select or add a customer"
                    className="flex-1 h-9 px-3 rounded-l-lg border border-zinc-300 bg-white text-xs text-zinc-900 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => setCustomerDropdownOpen((v) => !v)}
                    className="h-9 px-2.5 border-y border-zinc-300 bg-white text-zinc-400 hover:text-zinc-700"
                    title="Toggle customer list"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerDropdownOpen(true)}
                    className="h-9 w-9 rounded-r-lg bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shrink-0"
                    title="Search customers"
                  >
                    <Search className="h-4 w-4" />
                  </button>

                  {customerDropdownOpen && (
                    <>
                      <div className="fixed inset-0 z-20" onClick={() => setCustomerDropdownOpen(false)} />
                      <div className="absolute left-0 top-10 w-full bg-white rounded-xl border border-zinc-200 shadow-xl z-30 max-h-64 overflow-y-auto">
                        {filteredCustomers.length > 0 ? (
                          filteredCustomers.map((c, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => handleSelectCustomer(c)}
                              className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50 border-b border-zinc-100 last:border-b-0 flex items-center justify-between"
                            >
                              <div>
                                <p className="text-xs font-bold text-zinc-900">{c.name}</p>
                                <p className="text-[11px] text-zinc-500">
                                  {c.phone} {c.address?.city ? `· ${c.address.city}` : ''}
                                </p>
                              </div>
                              <span className="text-[10px] font-semibold text-blue-600">Select</span>
                            </button>
                          ))
                        ) : (
                          <div className="p-3 text-xs text-zinc-500">No matching CRM customers.</div>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setCustomerDropdownOpen(false);
                            setShowNewCustomerBox(true);
                          }}
                          className="w-full text-left px-3.5 py-2.5 bg-zinc-50 hover:bg-amber-50 text-xs font-bold text-blue-600 flex items-center gap-1.5 border-t border-zinc-200"
                        >
                          <UserPlus className="h-3.5 w-3.5" /> + Add / Edit Customer Details
                        </button>
                      </div>
                    </>
                  )}
                </div>

                {/* Inline Customer Address / Phone / GSTIN */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-600">
                  {customerPhone && <span className="bg-white px-2 py-0.5 rounded border border-zinc-200">📞 {customerPhone}</span>}
                  {shippingAddr.city && (
                    <span className="bg-white px-2 py-0.5 rounded border border-zinc-200">
                      📍 {shippingAddr.address_line_1}, {shippingAddr.city}, {shippingAddr.state} {shippingAddr.postal_code}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowNewCustomerBox((v) => !v)}
                    className="text-blue-600 hover:underline font-semibold"
                  >
                    {showNewCustomerBox ? 'Hide Address / GSTIN' : '+ Add / Edit Address, Phone & GSTIN'}
                  </button>
                </div>

                {showNewCustomerBox && (
                  <div className="bg-white border border-zinc-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mt-2 shadow-xs">
                    <input
                      placeholder="Phone"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-zinc-300 text-xs"
                    />
                    <input
                      placeholder="Email (optional)"
                      value={customerEmail}
                      onChange={(e) => setCustomerEmail(e.target.value)}
                      className="h-8 px-2.5 rounded-lg border border-zinc-300 text-xs"
                    />
                    <input
                      placeholder="Customer GSTIN (optional)"
                      value={customerGstin}
                      onChange={(e) => setCustomerGstin(e.target.value.toUpperCase())}
                      className="h-8 px-2.5 rounded-lg border border-zinc-300 text-xs uppercase"
                    />
                    <input
                      placeholder="Address Line 1"
                      value={shippingAddr.address_line_1}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, address_line_1: e.target.value }))}
                      className="h-8 px-2.5 rounded-lg border border-zinc-300 text-xs sm:col-span-2"
                    />
                    <input
                      placeholder="Address Line 2"
                      value={shippingAddr.address_line_2}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, address_line_2: e.target.value }))}
                      className="h-8 px-2.5 rounded-lg border border-zinc-300 text-xs"
                    />
                    <input
                      placeholder="City"
                      value={shippingAddr.city}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, city: e.target.value }))}
                      className="h-8 px-2.5 rounded-lg border border-zinc-300 text-xs"
                    />
                    <input
                      placeholder="State"
                      value={shippingAddr.state}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, state: e.target.value }))}
                      className="h-8 px-2.5 rounded-lg border border-zinc-300 text-xs"
                    />
                    <input
                      placeholder="Pincode"
                      value={shippingAddr.postal_code}
                      onChange={(e) => setShippingAddr((p) => ({ ...p, postal_code: e.target.value }))}
                      className="h-8 px-2.5 rounded-lg border border-zinc-300 text-xs"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Core Challan Meta Fields */}
          <div className="px-6 py-6 max-w-4xl space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] items-center gap-3">
              <label className="text-xs font-semibold text-red-600">Delivery Challan#*</label>
              <div className="relative max-w-xs">
                <input
                  type="text"
                  value={challanNumber}
                  readOnly={autoNumbering && !editingId}
                  onChange={(e) => setChallanNumber(e.target.value)}
                  className={`w-full h-9 pl-3 pr-9 rounded-lg border border-zinc-300 text-xs font-mono font-semibold ${
                    autoNumbering && !editingId ? 'bg-zinc-50 text-zinc-800' : 'bg-white text-zinc-900'
                  } focus:outline-none focus:ring-2 focus:ring-blue-500`}
                />
                <button
                  type="button"
                  onClick={() => {
                    setAutoNumbering((v) => !v);
                    toast.info(autoNumbering ? 'Manual Challan# enabled' : 'Auto Challan# enabled');
                  }}
                  title="Toggle auto / manual Challan numbering"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-600 hover:text-blue-800"
                >
                  <Settings className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] items-center gap-3">
              <label className="text-xs font-medium text-zinc-700">Reference#</label>
              <input
                type="text"
                value={referenceNumber}
                onChange={(e) => setReferenceNumber(e.target.value)}
                placeholder="e.g. WW000006 or PO#"
                className="max-w-xs h-9 px-3 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] items-center gap-3">
              <label className="text-xs font-semibold text-red-600">Delivery Challan Date*</label>
              <input
                type="date"
                value={challanDate}
                onChange={(e) => setChallanDate(e.target.value)}
                className="max-w-xs h-9 px-3 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="pt-2 border-t border-zinc-100 grid grid-cols-1 sm:grid-cols-[180px_1fr] items-center gap-3">
              <label className="text-xs font-semibold text-red-600">Challan Type*</label>
              <select
                value={challanType}
                onChange={(e) => setChallanType(e.target.value)}
                className="max-w-xs h-9 px-3 rounded-lg border border-zinc-300 text-xs bg-white text-zinc-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Choose a proper challan type.</option>
                {CHALLAN_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Item Table */}
          <div className="px-6 py-4 max-w-5xl">
            <div className="border border-zinc-200 rounded-xl overflow-visible bg-white shadow-xs">
              <div className="flex items-center justify-between px-4 py-2.5 bg-zinc-50 border-b border-zinc-200 rounded-t-xl">
                <span className="text-xs font-bold text-zinc-800">Item Table</span>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setBulkMenuOpen((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-800"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Bulk Actions
                  </button>
                  {bulkMenuOpen && (
                    <>
                      <div className="fixed inset-0 z-20" onClick={() => setBulkMenuOpen(false)} />
                      <div className="absolute right-0 top-6 w-48 bg-white rounded-xl border border-zinc-200 shadow-lg z-30 py-1 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setItems((p) => p.map((r) => ({ ...r, tax_rate: 18, tax_amount: Number((r.amount * 0.18).toFixed(2)) })));
                            setBulkMenuOpen(false);
                            toast.success('Applied 18% GST to all rows');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-zinc-50"
                        >
                          Apply GST 18% to all rows
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setItems((p) => p.map((r) => ({ ...r, tax_rate: 0, tax_amount: 0 })));
                            setBulkMenuOpen(false);
                            toast.success('Cleared tax on all rows');
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-zinc-50"
                        >
                          Clear tax on all rows
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setItems([newEmptyRow()]);
                            setBulkMenuOpen(false);
                          }}
                          className="w-full text-left px-3 py-2 text-red-600 hover:bg-red-50"
                        >
                          Reset Item Table
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-200 text-[10.5px] font-bold text-zinc-500 uppercase tracking-wider bg-white">
                      <th className="py-2.5 px-3 w-7"></th>
                      <th className="py-2.5 px-3 min-w-[260px]">Item Details</th>
                      <th className="py-2.5 px-3 w-28 text-right">Quantity</th>
                      <th className="py-2.5 px-3 w-32 text-right">Rate</th>
                      <th className="py-2.5 px-3 w-40">
                        <span className="inline-flex items-center gap-1">
                          Tax <Info className="h-3 w-3 text-zinc-400" />
                        </span>
                      </th>
                      <th className="py-2.5 px-3 w-32 text-right">Amount</th>
                      <th className="py-2.5 px-2 w-10"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-200 text-xs">
                    {items.map((row) => (
                      <tr key={row.id} className="align-top group">
                        <td className="py-3 px-2 text-zinc-300 text-center">
                          <GripVertical className="h-4 w-4 mx-auto" />
                        </td>
                        <td className="py-2.5 px-3 relative">
                          <input
                            type="text"
                            value={row.item_name}
                            onFocus={() => setActiveProductRowId(row.id)}
                            onChange={(e) => {
                              updateRow(row.id, { item_name: e.target.value });
                              setActiveProductRowId(row.id);
                            }}
                            placeholder="Type or click to select an item."
                            className="w-full text-xs font-medium text-zinc-900 placeholder:text-zinc-400 focus:outline-none py-1"
                          />
                          {row.item_name && (
                            <div className="flex items-center gap-2 mt-1">
                              <input
                                type="text"
                                value={row.hsn_code}
                                onChange={(e) => updateRow(row.id, { hsn_code: e.target.value })}
                                placeholder="HSN"
                                className="w-20 px-1.5 py-0.5 text-[10.5px] border border-zinc-200 rounded text-zinc-600"
                              />
                              <input
                                type="text"
                                value={row.description || ''}
                                onChange={(e) => updateRow(row.id, { description: e.target.value })}
                                placeholder="Add description (optional)"
                                className="flex-1 px-1.5 py-0.5 text-[10.5px] border border-zinc-200 rounded text-zinc-600"
                              />
                            </div>
                          )}

                          {activeProductRowId === row.id && products.length > 0 && (
                            <>
                              <div className="fixed inset-0 z-20" onClick={() => setActiveProductRowId(null)} />
                              <div className="absolute left-3 top-10 w-80 bg-white border border-zinc-200 rounded-xl shadow-xl z-30 max-h-56 overflow-y-auto">
                                {products
                                  .filter((p) =>
                                    !row.item_name.trim() ||
                                    p.name.toLowerCase().includes(row.item_name.toLowerCase()) ||
                                    (p.sku || '').toLowerCase().includes(row.item_name.toLowerCase())
                                  )
                                  .map((prod) => (
                                    <button
                                      key={prod.id}
                                      type="button"
                                      onClick={() => selectProductForRow(row.id, prod)}
                                      className="w-full text-left px-3 py-2 hover:bg-blue-50 border-b border-zinc-100 last:border-b-0 flex items-center justify-between"
                                    >
                                      <div>
                                        <p className="text-xs font-bold text-zinc-800">{prod.name}</p>
                                        <p className="text-[10px] text-zinc-400">{prod.subtitle || `SKU: ${prod.sku}`}</p>
                                      </div>
                                      <span className="text-xs font-bold text-amber-700">{formatINR(prod.price)}</span>
                                    </button>
                                  ))}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="py-2.5 px-3 border-l border-zinc-100">
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={row.quantity}
                            onChange={(e) => updateRow(row.id, { quantity: Number(e.target.value) })}
                            className="w-full text-right text-xs font-medium text-zinc-900 focus:outline-none py-1"
                          />
                        </td>
                        <td className="py-2.5 px-3 border-l border-zinc-100">
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={row.rate}
                            onChange={(e) => updateRow(row.id, { rate: Number(e.target.value) })}
                            className="w-full text-right text-xs font-medium text-zinc-900 focus:outline-none py-1"
                          />
                        </td>
                        <td className="py-2.5 px-3 border-l border-zinc-100">
                          <select
                            value={row.tax_rate}
                            onChange={(e) => updateRow(row.id, { tax_rate: Number(e.target.value) })}
                            className="w-full h-7 px-2 rounded border border-zinc-200 bg-white text-[11px] text-zinc-700 focus:outline-none"
                          >
                            {TAX_OPTIONS.map((t, idx) => (
                              <option key={idx} value={t.value}>{t.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-3 border-l border-zinc-100 text-right font-bold text-zinc-900 font-mono">
                          {row.amount.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2 text-center">
                          {items.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setItems((p) => p.filter((r) => r.id !== row.id))}
                              className="p-1 text-zinc-400 hover:text-red-600 rounded"
                              title="Remove row"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Add Row Buttons + Totals Card */}
            <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {/* Left: Add Row Buttons + Customer Notes */}
              <div className="space-y-8">
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setItems((p) => [...p, newEmptyRow()])}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold text-zinc-800 border border-zinc-200 transition-colors"
                  >
                    <PlusCircle className="h-3.5 w-3.5 text-blue-600" /> Add New Row
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBulkModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-zinc-200 text-xs font-semibold text-zinc-800 border border-zinc-200 transition-colors"
                  >
                    <PlusCircle className="h-3.5 w-3.5 text-blue-600" /> Add Items in Bulk
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-zinc-800 mb-1.5">Customer Notes</label>
                  <textarea
                    rows={3}
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="Enter any notes to be displayed in your transaction"
                    className="w-full p-3 rounded-lg border border-zinc-300 text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Right: Summary Calculation Card */}
              <div className="bg-zinc-50 border border-zinc-200 rounded-2xl p-5 space-y-3.5 text-xs">
                <div className="flex items-center justify-between font-bold text-zinc-800">
                  <span>Sub Total</span>
                  <span className="font-mono">{calc.subTotal.toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-700 font-medium">Discount</span>
                  <div className="flex items-center">
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={discountValue}
                      onChange={(e) => setDiscountValue(Number(e.target.value))}
                      className="w-20 h-8 px-2 text-right rounded-l-lg border border-zinc-300 bg-white text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setDiscountType((t) => (t === 'percentage' ? 'fixed' : 'percentage'))}
                      className="h-8 px-2.5 rounded-r-lg border border-l-0 border-zinc-300 bg-zinc-100 hover:bg-zinc-200 font-bold text-zinc-700"
                      title="Toggle % or Fixed ₹"
                    >
                      {discountType === 'percentage' ? '%' : '₹'}
                    </button>
                  </div>
                  <span className="font-mono text-zinc-700 min-w-[65px] text-right">{calc.discountAmount.toFixed(2)}</span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <input
                    type="text"
                    value={adjustmentLabel}
                    onChange={(e) => setAdjustmentLabel(e.target.value)}
                    className="w-28 h-8 px-2.5 rounded-lg border border-dashed border-zinc-300 bg-white text-xs text-zinc-700"
                  />
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={adjustmentAmount}
                      onChange={(e) => setAdjustmentAmount(Number(e.target.value))}
                      className="w-24 h-8 px-2 text-right rounded-lg border border-zinc-300 bg-white text-xs focus:outline-none"
                    />
                    <span title="Positive or negative adjustment (e.g. freight or round-off)">
                      <Info className="h-3.5 w-3.5 text-zinc-400" />
                    </span>
                  </div>
                  <span className="font-mono text-zinc-700 min-w-[65px] text-right">{Number(adjustmentAmount || 0).toFixed(2)}</span>
                </div>

                {calc.taxTotal > 0 && (
                  <div className="flex items-center justify-between text-zinc-700">
                    <span>Total GST</span>
                    <span className="font-mono font-semibold">{calc.taxTotal.toFixed(2)}</span>
                  </div>
                )}

                <div className="pt-3 border-t border-zinc-200 flex items-center justify-between text-sm font-black text-zinc-950">
                  <span>Total ( ₹ )</span>
                  <span className="font-mono text-base">{calc.total.toFixed(2)}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Terms & Conditions + Attachments Band */}
          <div className="mt-4 bg-zinc-50/80 border-y border-zinc-200 px-6 py-6">
            <div className="max-w-5xl grid grid-cols-1 lg:grid-cols-[1.4fr_1fr] gap-8">
              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-1.5">Terms &amp; Conditions</label>
                <textarea
                  rows={4}
                  value={termsAndConditions}
                  onChange={(e) => setTermsAndConditions(e.target.value)}
                  placeholder="Enter the terms and conditions of your business to be displayed in your transaction"
                  className="w-full p-3 rounded-lg border border-zinc-300 bg-white text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-800 mb-2">Attach File(s) to Delivery Challan</label>
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 cursor-pointer shadow-xs">
                  <Upload className="h-3.5 w-3.5 text-zinc-500" />
                  {uploadingFiles ? 'Uploading...' : 'Upload File'}
                  <input
                    type="file"
                    multiple
                    className="hidden"
                    onChange={handleFileUpload}
                    disabled={uploadingFiles || attachments.length >= 5}
                  />
                </label>
                <p className="text-[11px] text-zinc-500 mt-1.5">You can upload a maximum of 5 files, 10MB each</p>

                {attachments.length > 0 && (
                  <div className="mt-3 space-y-1.5">
                    {attachments.map((att, idx) => (
                      <div key={idx} className="flex items-center justify-between bg-white px-3 py-1.5 rounded-lg border border-zinc-200 text-xs">
                        <a href={att.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 text-blue-600 hover:underline truncate">
                          <Paperclip className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{att.name}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => setAttachments((p) => p.filter((_, i) => i !== idx))}
                          className="text-zinc-400 hover:text-red-600 ml-2"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Sticky Bottom Action Bar */}
        <div className="sticky bottom-0 z-20 bg-white border-t border-zinc-200 px-6 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('draft')}
              className="px-4 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-bold text-zinc-800 transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save as Draft'}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave('open')}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black shadow-xs transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save and Open'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-xs font-semibold text-zinc-700"
            >
              Cancel
            </button>
          </div>
          <div className="text-xs text-zinc-500">
            PDF Template: <span className="font-semibold text-zinc-800">&apos;Standard Template&apos;</span>
          </div>
        </div>

        {/* Bulk Add Items Modal */}
        {showBulkModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
            <div className="bg-white rounded-2xl border border-zinc-200 shadow-2xl w-full max-w-md overflow-hidden">
              <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100">
                <h3 className="text-sm font-bold text-zinc-900">Add Items in Bulk</h3>
                <button onClick={() => setShowBulkModal(false)} className="text-zinc-400 hover:text-zinc-700">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="p-4 max-h-72 overflow-y-auto space-y-2">
                {products.length === 0 ? (
                  <p className="text-xs text-zinc-500 text-center py-6">No products loaded.</p>
                ) : (
                  products.map((p) => {
                    const checked = bulkSelectedIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer ${
                          checked ? 'border-amber-400 bg-amber-50' : 'border-zinc-200 hover:bg-zinc-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => {
                              setBulkSelectedIds((prev) =>
                                e.target.checked ? [...prev, p.id] : prev.filter((id) => id !== p.id)
                              );
                            }}
                          />
                          <div>
                            <p className="text-xs font-bold text-zinc-900">{p.name}</p>
                            <p className="text-[11px] text-zinc-500">{p.subtitle || `SKU: ${p.sku}`}</p>
                          </div>
                        </div>
                        <span className="text-xs font-bold text-zinc-800">{formatINR(p.price)}</span>
                      </label>
                    );
                  })
                )}
              </div>
              <div className="px-5 py-3 border-t border-zinc-100 flex justify-end gap-2 bg-zinc-50">
                <button
                  type="button"
                  onClick={() => setShowBulkModal(false)}
                  className="px-3.5 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs font-semibold text-zinc-700"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddBulkItems}
                  className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black"
                >
                  Add Selected ({bulkSelectedIds.length})
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ── LIST VIEW ─────────────────────────────────────────────────────────────
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-6">
      {/* Header Card */}
      <div className="bg-white rounded-3xl p-6 border border-zinc-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-black text-zinc-900 tracking-tight">Delivery Challans</h1>
            <span className="text-xs px-2.5 py-1 rounded-full font-bold bg-amber-50 text-amber-800 border border-amber-200">
              {challans.length} Total
            </span>
          </div>
          <p className="text-xs text-zinc-500 mt-1">
            Create, manage, and print GST Delivery Challans for stock movement, job work, or approval supplies
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={fetchChallans}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold border border-zinc-200 bg-white hover:bg-zinc-50 text-zinc-700"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </button>
          <button
            type="button"
            onClick={openNewForm}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-400 text-black shadow-sm"
          >
            <Plus className="h-4 w-4" /> New Delivery Challan
          </button>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="bg-white rounded-3xl p-4 border border-zinc-200/80 shadow-sm flex flex-col md:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Challan #, Reference #, Customer Name, Phone, or Type..."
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
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-2xl bg-zinc-50 border border-zinc-200 text-xs font-bold text-zinc-700 focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="draft">Draft</option>
          <option value="open">Open</option>
          <option value="delivered">Delivered</option>
          <option value="returned">Returned</option>
          <option value="invoiced">Invoiced</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {/* Table */}
      <div className="bg-white rounded-3xl border border-zinc-200/80 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center space-y-3">
            <div className="h-8 w-8 rounded-full border-3 border-amber-400 border-t-transparent animate-spin" />
            <p className="text-xs font-semibold text-zinc-500">Loading delivery challans...</p>
          </div>
        ) : challans.length === 0 ? (
          <div className="py-20 text-center space-y-3">
            <div className="bg-zinc-100 p-4 rounded-full w-14 h-14 mx-auto flex items-center justify-center text-zinc-400">
              <PackageCheck className="h-7 w-7" />
            </div>
            <p className="text-sm font-bold text-zinc-800">No Delivery Challans yet</p>
            <p className="text-xs text-zinc-500 max-w-sm mx-auto">
              Create your first Delivery Challan with custom items, GST rates, customer notes, and attachments.
            </p>
            <button
              type="button"
              onClick={openNewForm}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
            >
              <Plus className="h-4 w-4" /> Create Delivery Challan
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-zinc-50 border-b border-zinc-200 text-[11px] font-bold text-zinc-600 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Date</th>
                  <th className="py-3.5 px-4">Delivery Challan #</th>
                  <th className="py-3.5 px-4">Reference #</th>
                  <th className="py-3.5 px-4">Customer Name</th>
                  <th className="py-3.5 px-4">Challan Type</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4">Amount</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {challans.map((dc) => {
                  const dt = dc.challan_date
                    ? new Date(dc.challan_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                    : '—';
                  return (
                    <tr key={dc._id} className="hover:bg-zinc-50/70 transition-colors">
                      <td className="py-3.5 px-4 text-zinc-600 font-mono text-[11px] whitespace-nowrap">{dt}</td>
                      <td className="py-3.5 px-4 font-mono font-bold text-amber-700 whitespace-nowrap">{dc.challan_number}</td>
                      <td className="py-3.5 px-4 font-mono text-zinc-600">{dc.reference_number || '—'}</td>
                      <td className="py-3.5 px-4">
                        <p className="font-bold text-zinc-900">{dc.customer_name}</p>
                        {dc.customer_phone && <p className="text-[11px] text-zinc-400">{dc.customer_phone}</p>}
                      </td>
                      <td className="py-3.5 px-4 text-zinc-700">{dc.challan_type}</td>
                      <td className="py-3.5 px-4">
                        <select
                          value={dc.status}
                          onChange={(e) => handleStatusChange(dc, e.target.value)}
                          className={`text-[11px] font-bold uppercase px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none ${
                            STATUS_STYLES[dc.status] || STATUS_STYLES.draft
                          }`}
                        >
                          <option value="draft">Draft</option>
                          <option value="open">Open</option>
                          <option value="delivered">Delivered</option>
                          <option value="returned">Returned</option>
                          <option value="invoiced">Invoiced</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                      </td>
                      <td className="py-3.5 px-4 font-black font-mono text-zinc-900 whitespace-nowrap">
                        {formatINR(dc.total || 0)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={`/api/delivery-challans/${dc._id}/view`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100"
                            title="View / Print Challan"
                          >
                            <Eye className="h-3.5 w-3.5" /> View / Print
                          </a>
                          <button
                            type="button"
                            onClick={() => openEditForm(dc)}
                            className="p-1.5 rounded-lg text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
                            title="Edit Challan"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(dc)}
                            className="p-1.5 rounded-lg text-zinc-400 hover:bg-red-50 hover:text-red-600"
                            title="Delete Challan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
