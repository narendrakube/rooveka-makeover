import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactNode,
} from 'react'
import { Images, Package, PencilSimple, Plus, Trash } from '@phosphor-icons/react'
import { ProductMedia } from '../../components/ProductMedia'
import { EmptyState, ErrorBanner } from '../../components/ui'
import { Modal } from '../../components/admin/Modal'
import {
  AdminPageHeader,
  AdminStat,
  FilterChips,
  LiveMessage,
  ProductStatusChip,
  SearchInput,
  StatsRow,
  TableSkeleton,
} from '../../components/admin/ui'
import {
  ApiError,
  createProduct,
  deleteProduct,
  getAdminProducts,
  getCategories,
  updateProductFields,
  updateProductImages,
  updateProductStatus,
} from '../../lib/api'
import { formatINR } from '../../lib/format'
import type { AdminImage, Category, Product } from '../../lib/types'

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'Active', label: 'Active' },
  { value: 'Inactive', label: 'Inactive' },
]

const MAX_IMAGES = 5
const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function priceRange(product: Product): string {
  if (product.sizes.length === 0) return '—'
  const prices = product.sizes.map((s) => s.price)
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  return min === max ? formatINR(min) : `${formatINR(min)} – ${formatINR(max)}`
}

function stockTone(stock: number): string {
  if (stock <= 0) return 'text-danger'
  if (stock <= 10) return 'text-amber'
  return 'text-ink'
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}

interface SizeRow {
  key: number
  label: string
  price: string
  isPopular: boolean
}

let sizeRowSeq = 0
function sizeRow(label = '', price = '', isPopular = false): SizeRow {
  sizeRowSeq += 1
  return { key: sizeRowSeq, label, price, isPopular }
}

function toSizeRows(product: Product): SizeRow[] {
  if (product.sizes.length === 0) return [sizeRow()]
  return product.sizes.map((s) => sizeRow(s.label, String(s.price), s.isPopular))
}

function parseSizeRows(rows: SizeRow[]): { label: string; price: number; isPopular: boolean }[] | null {
  const out: { label: string; price: number; isPopular: boolean }[] = []
  for (const row of rows) {
    const label = row.label.trim()
    const price = Number(row.price)
    if (label === '' && row.price.trim() === '') continue
    if (label === '' || !Number.isFinite(price) || price <= 0) return null
    out.push({ label, price, isPopular: row.isPopular })
  }
  return out.length > 0 ? out : null
}

function fileErrors(files: File[]): string | null {
  if (files.length > MAX_IMAGES) return `Maximum ${MAX_IMAGES} images allowed.`
  for (const f of files) {
    if (!IMAGE_TYPES.includes(f.type)) return `${f.name} must be JPG, PNG, or WebP.`
    if (f.size > MAX_IMAGE_BYTES) return `${f.name} exceeds the 2 MB limit.`
  }
  return null
}

function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  children,
}: {
  label: string
  htmlFor: string
  error?: string
  hint?: string
  required?: boolean
  children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-ink">
        {label}
        {required && <span className="text-danger" aria-hidden="true"> *</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-muted-ink">{hint}</p>}
      {error && (
        <p className="mt-1 text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function SizesEditor({
  rows,
  onChange,
  error,
  idPrefix,
}: {
  rows: SizeRow[]
  onChange: (rows: SizeRow[]) => void
  error?: string
  idPrefix: string
}) {
  const update = (key: number, patch: Partial<SizeRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-medium text-ink">
        Size variants <span className="text-danger" aria-hidden="true">*</span>
      </legend>
      <p className="mb-2 text-xs text-muted-ink">
        The selling price of each variant is what checkout charges. At least one variant is required.
      </p>
      <div className="space-y-2">
        {rows.map((row, i) => (
          <div key={row.key} className="flex flex-wrap items-end gap-2">
            <div className="min-w-[8rem] flex-1">
              {i === 0 && (
                <label
                  htmlFor={`${idPrefix}-size-label-${row.key}`}
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-ink"
                >
                  Label
                </label>
              )}
              <input
                id={`${idPrefix}-size-label-${row.key}`}
                className="input !py-2 text-sm"
                placeholder="e.g. 100g"
                value={row.label}
                onChange={(e) => update(row.key, { label: e.target.value })}
              />
            </div>
            <div className="w-28">
              {i === 0 && (
                <label
                  htmlFor={`${idPrefix}-size-price-${row.key}`}
                  className="mb-1 block text-xs font-semibold uppercase tracking-wide text-muted-ink"
                >
                  Price ₹
                </label>
              )}
              <input
                id={`${idPrefix}-size-price-${row.key}`}
                type="number"
                min="1"
                step="1"
                className="input !py-2 text-sm"
                placeholder="199"
                value={row.price}
                onChange={(e) => update(row.key, { price: e.target.value })}
              />
            </div>
            <label className="flex h-[38px] cursor-pointer items-center gap-1.5 pb-0.5 text-xs font-medium text-muted-ink">
              <input
                type="checkbox"
                className="h-4 w-4 accent-[#A16207]"
                checked={row.isPopular}
                onChange={(e) => update(row.key, { isPopular: e.target.checked })}
              />
              Popular
            </label>
            <button
              type="button"
              onClick={() => onChange(rows.filter((r) => r.key !== row.key))}
              disabled={rows.length === 1}
              aria-label={`Remove size variant ${row.label || i + 1}`}
              className="mb-0.5 cursor-pointer rounded-lg p-2 text-muted-ink transition duration-200 hover:bg-danger/10 hover:text-danger disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash size={15} aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => onChange([...rows, sizeRow()])}
        className="btn-ghost mt-2 !px-3 !py-1.5 text-xs font-semibold"
      >
        <Plus size={13} className="inline" aria-hidden="true" /> Add variant
      </button>
      {error && (
        <p className="mt-1 text-xs font-medium text-danger" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  )
}

export function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [liveMessage, setLiveMessage] = useState('')

  // Create modal
  const [createOpen, setCreateOpen] = useState(false)
  const [cName, setCName] = useState('')
  const [cSlug, setCSlug] = useState('')
  const [cSlugEdited, setCSlugEdited] = useState(false)
  const [cDescription, setCDescription] = useState('')
  const [cCategoryId, setCCategoryId] = useState('')
  const [cStock, setCStock] = useState('0')
  const [cSku, setCSku] = useState('')
  const [cStatus, setCStatus] = useState<'Active' | 'Inactive'>('Active')
  const [cTags, setCTags] = useState('')
  const [cDiscount, setCDiscount] = useState('')
  const [cSizes, setCSizes] = useState<SizeRow[]>([sizeRow()])
  const [cFiles, setCFiles] = useState<File[]>([])
  const [cErrors, setCErrors] = useState<Record<string, string>>({})
  const [cSaving, setCSaving] = useState(false)

  // Edit modal
  const [editProduct, setEditProduct] = useState<Product | null>(null)
  const [eName, setEName] = useState('')
  const [eSubtitle, setESubtitle] = useState('')
  const [eDescription, setEDescription] = useState('')
  const [eCategoryId, setECategoryId] = useState('')
  const [eSku, setESku] = useState('')
  const [eStatus, setEStatus] = useState<'Active' | 'Inactive'>('Active')
  const [eTags, setETags] = useState('')
  const [eDiscount, setEDiscount] = useState('')
  const [eSizes, setESizes] = useState<SizeRow[]>([sizeRow()])
  const [eImages, setEImages] = useState<AdminImage[]>([])
  const [eNewFiles, setENewFiles] = useState<File[]>([])
  const [eRemoveIds, setERemoveIds] = useState<number[]>([])
  const [ePrimaryId, setEPrimaryId] = useState<number | null>(null)
  const [eErrors, setEErrors] = useState<Record<string, string>>({})
  const [eSaving, setESaving] = useState(false)

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null)
  const [dBusy, setDBusy] = useState(false)
  const [dError, setDError] = useState('')

  const createNameRef = useRef<HTMLInputElement>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError('')
    Promise.all([getAdminProducts(), getCategories()])
      .then(([list, cats]) => {
        setProducts(list)
        setCategories(cats)
      })
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : 'Could not load products.'),
      )
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return products.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.sku ?? '').toLowerCase().includes(q) ||
        (p.category ?? '').toLowerCase().includes(q)
      )
    })
  }, [products, query, statusFilter])

  const stats = useMemo(() => {
    const active = products.filter((p) => p.status === 'Active').length
    const outOfStock = products.filter((p) => p.stockQuantity <= 0).length
    return { total: products.length, active, inactive: products.length - active, outOfStock }
  }, [products])

  const hasFilters = query.trim() !== '' || statusFilter !== 'all'

  const resetCreate = () => {
    setCName('')
    setCSlug('')
    setCSlugEdited(false)
    setCDescription('')
    setCCategoryId('')
    setCStock('0')
    setCSku('')
    setCStatus('Active')
    setCTags('')
    setCDiscount('')
    setCSizes([sizeRow()])
    setCFiles([])
    setCErrors({})
  }

  const openCreate = () => {
    resetCreate()
    setCreateOpen(true)
    window.setTimeout(() => createNameRef.current?.focus(), 50)
  }

  const handleCreateName = (value: string) => {
    setCName(value)
    if (!cSlugEdited) setCSlug(slugify(value))
  }

  const handleCreateFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    const err = fileErrors(files)
    setCErrors((prev) => {
      const next = { ...prev }
      if (err) next.images = err
      else delete next.images
      return next
    })
    if (!err) setCFiles(files)
    e.target.value = ''
  }

  const submitCreate = async () => {
    const sizes = parseSizeRows(cSizes)
    const errs: Record<string, string> = {}
    if (cName.trim().length < 3) errs.name = 'Product name must be at least 3 characters.'
    if (cSlug.trim() === '') errs.slug = 'Slug is required.'
    if (cDescription.trim() === '') errs.description = 'Description is required.'
    if (cCategoryId === '') errs.category_id = 'Category is required.'
    const stock = Number(cStock)
    if (!Number.isInteger(stock) || stock < 0) errs.stock_quantity = 'Stock must be 0 or more.'
    if (!sizes) errs.sizes = 'Each variant needs a label and a price greater than 0.'
    if (cDiscount.trim() !== '') {
      const disc = Number(cDiscount)
      const minPrice = sizes ? Math.min(...sizes.map((s) => s.price)) : Infinity
      if (!Number.isFinite(disc) || disc <= 0) errs.discount_price = 'Enter a valid price.'
      else if (Number.isFinite(minPrice) && disc >= minPrice)
        errs.discount_price = 'Compare-at price must be less than the lowest variant price.'
    }
    const fErr = fileErrors(cFiles)
    if (fErr) errs.images = fErr
    setCErrors(errs)
    if (Object.keys(errs).length > 0) return

    setCSaving(true)
    try {
      const fd = new FormData()
      fd.append('name', cName.trim())
      fd.append('slug', cSlug.trim())
      fd.append('description', cDescription.trim())
      fd.append('price', String(Math.min(...sizes!.map((s) => s.price))))
      if (cDiscount.trim() !== '') fd.append('discount_price', cDiscount.trim())
      fd.append('category_id', cCategoryId)
      fd.append('stock_quantity', String(stock))
      if (cSku.trim() !== '') fd.append('sku', cSku.trim())
      fd.append('status', cStatus)
      if (cTags.trim() !== '') fd.append('tags', cTags.trim())
      fd.append('sizes', JSON.stringify(sizes))
      cFiles.forEach((f) => fd.append('images[]', f))

      const res = await createProduct(fd)
      setCreateOpen(false)
      setLiveMessage(res.message)
      load()
    } catch (err) {
      if (err instanceof ApiError) {
        setCErrors(err.fields ?? {})
        setError(err.message)
      } else {
        setError(err instanceof Error ? err.message : 'Could not create product.')
      }
    } finally {
      setCSaving(false)
    }
  }

  const openEdit = (product: Product) => {
    setEditProduct(product)
    setEName(product.name)
    setESubtitle(product.subtitle ?? '')
    setEDescription(product.fullDescription ?? product.shortDescription ?? '')
    setECategoryId(product.categoryId != null ? String(product.categoryId) : '')
    setESku(product.sku ?? '')
    setEStatus(product.status === 'Inactive' ? 'Inactive' : 'Active')
    setETags(product.tags.join(', '))
    setEDiscount(product.discountPrice != null ? String(product.discountPrice) : '')
    setESizes(toSizeRows(product))
    setEImages(product.imageList ?? [])
    setENewFiles([])
    setERemoveIds([])
    setEPrimaryId(null)
    setEErrors({})
  }

  const handleEditFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    const remaining = MAX_IMAGES - (eImages.length - eRemoveIds.length) - eNewFiles.length
    const err =
      files.length > remaining
        ? `You can add at most ${Math.max(remaining, 0)} more image(s).`
        : fileErrors([...eNewFiles, ...files])
    setEErrors((prev) => {
      const next = { ...prev }
      if (err) next.images = err
      else delete next.images
      return next
    })
    if (!err) setENewFiles((prev) => [...prev, ...files])
    e.target.value = ''
  }

  const submitEdit = async () => {
    if (!editProduct) return
    const sizes = parseSizeRows(eSizes)
    const errs: Record<string, string> = {}
    if (eName.trim().length < 3) errs.name = 'Product name must be at least 3 characters.'
    if (!sizes) errs.sizes = 'Each variant needs a label and a price greater than 0.'
    if (eDiscount.trim() !== '') {
      const disc = Number(eDiscount)
      const minPrice = sizes ? Math.min(...sizes.map((s) => s.price)) : Infinity
      if (!Number.isFinite(disc) || disc <= 0) errs.discount_price = 'Enter a valid price.'
      else if (Number.isFinite(minPrice) && disc >= minPrice)
        errs.discount_price = 'Compare-at price must be less than the lowest variant price.'
    }
    const fErr = fileErrors(eNewFiles)
    if (fErr) errs.images = fErr
    setEErrors(errs)
    if (Object.keys(errs).length > 0) return

    setESaving(true)
    try {
      await updateProductFields({
        id: editProduct.id,
        name: eName.trim(),
        subtitle: eSubtitle.trim() === '' ? null : eSubtitle.trim(),
        fullDescription: eDescription.trim(),
        sku: eSku.trim() === '' ? null : eSku.trim(),
        categoryId: eCategoryId === '' ? null : Number(eCategoryId),
        discountPrice: eDiscount.trim() === '' ? null : Number(eDiscount),
        tags: eTags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        status: eStatus,
        sizes,
      })

      const hasImageChanges =
        eNewFiles.length > 0 || eRemoveIds.length > 0 || ePrimaryId !== null
      if (hasImageChanges) {
        const fd = new FormData()
        fd.append('id', editProduct.id)
        eNewFiles.forEach((f) => fd.append('images[]', f))
        if (eRemoveIds.length > 0) fd.append('removeImageIds', JSON.stringify(eRemoveIds))
        if (ePrimaryId !== null) fd.append('makePrimaryId', String(ePrimaryId))
        await updateProductImages(fd)
      }

      setEditProduct(null)
      setLiveMessage(`${eName.trim()} updated.`)
      load()
    } catch (err) {
      if (err instanceof ApiError) {
        setEErrors(err.fields ?? {})
        setError(err.message)
      } else {
        setError(err instanceof Error ? err.message : 'Could not update product.')
      }
    } finally {
      setESaving(false)
    }
  }

  const handleToggleStatus = async (product: Product) => {
    const next: 'Active' | 'Inactive' = product.status === 'Active' ? 'Inactive' : 'Active'
    setUpdatingId(product.id)
    setLiveMessage('')
    try {
      await updateProductStatus(product.id, next)
      setProducts((prev) =>
        prev.map((p) => (p.id === product.id ? { ...p, status: next } : p)),
      )
      setLiveMessage(`${product.name} is now ${next}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : `Could not update ${product.name}.`)
    } finally {
      setUpdatingId(null)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDBusy(true)
    setDError('')
    try {
      await deleteProduct(deleteTarget.id)
      setLiveMessage(`${deleteTarget.name} deleted.`)
      setDeleteTarget(null)
      load()
    } catch (err) {
      setDError(err instanceof Error ? err.message : 'Could not delete product.')
    } finally {
      setDBusy(false)
    }
  }

  const clearFilters = () => {
    setQuery('')
    setStatusFilter('all')
  }

  const categoryOptions = categories.map((c) => ({ value: String(c.id), label: c.name }))

  return (
    <div>
      <AdminPageHeader
        eyebrow="Catalog"
        title="Products"
        description="Create products, manage size variants and images, and activate or deactivate listings. Inactive products are hidden from the storefront."
        actions={
          <button type="button" onClick={openCreate} className="btn-primary !py-2.5">
            <Plus size={16} className="inline" aria-hidden="true" /> New product
          </button>
        }
      />

      <StatsRow>
        <AdminStat label="Total products" value={stats.total} />
        <AdminStat label="Active" value={stats.active} tone="success" />
        <AdminStat label="Inactive" value={stats.inactive} />
        <AdminStat label="Out of stock" value={stats.outOfStock} tone="danger" />
      </StatsRow>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          label="Search products"
          placeholder="Search name, SKU, category…"
        />
        <FilterChips
          options={STATUS_FILTERS}
          value={statusFilter}
          onChange={setStatusFilter}
          label="Filter by status"
        />
      </div>

      <div className="mt-3 min-h-5">
        <LiveMessage message={liveMessage} />
      </div>

      {error && (
        <div className="mt-3">
          <ErrorBanner message={error} onRetry={load} />
        </div>
      )}

      <div className="mt-3">
        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<Package size={40} weight="light" />}
            title={hasFilters ? 'No matching products' : 'No products yet'}
            description={
              hasFilters
                ? 'Try a different search term or clear the filters to see the full catalogue.'
                : 'Add your first product to start selling.'
            }
            action={
              hasFilters ? (
                <button type="button" onClick={clearFilters} className="btn-secondary !py-2.5">
                  Clear filters
                </button>
              ) : (
                <button type="button" onClick={openCreate} className="btn-primary !py-2.5">
                  <Plus size={16} className="inline" aria-hidden="true" /> New product
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-line-soft bg-card shadow-sm">
            <table className="w-full min-w-[900px] text-sm">
              <caption className="sr-only">Product list with stock, status and actions</caption>
              <thead>
                <tr className="border-b border-line-soft bg-surface/60 text-left text-[11px] font-semibold uppercase tracking-wider text-muted-ink">
                  <th scope="col" className="px-4 py-3">Product</th>
                  <th scope="col" className="px-4 py-3">Category</th>
                  <th scope="col" className="px-4 py-3">Price</th>
                  <th scope="col" className="px-4 py-3">Stock</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((product) => (
                  <tr
                    key={product.id}
                    className="border-b border-line-soft/70 transition-colors last:border-b-0 hover:bg-surface/70"
                  >
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg">
                          <ProductMedia
                            images={product.images}
                            name={product.name}
                            bgTheme={product.bgTheme}
                            imageTag={product.imageTag}
                            className="h-12 w-12"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{product.name}</p>
                          <p className="truncate text-xs text-muted-ink">
                            {product.sku ? (
                              <span className="font-mono">{product.sku}</span>
                            ) : (
                              product.subtitle ?? product.id
                            )}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-ink">{product.category ?? '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 font-medium text-ink">
                      {priceRange(product)}
                    </td>
                    <td className={`px-4 py-3 font-semibold ${stockTone(product.stockQuantity)}`}>
                      {product.stockQuantity}
                      {product.stockQuantity <= 0 && (
                        <span className="ml-1.5 text-xs font-medium">Out</span>
                      )}
                      {product.stockQuantity > 0 && product.stockQuantity <= 10 && (
                        <span className="ml-1.5 text-xs font-medium">Low</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <ProductStatusChip status={product.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(product)}
                          className="cursor-pointer rounded-lg p-2 text-muted-ink transition duration-200 hover:bg-sidebar/10 hover:text-sidebar"
                          aria-label={`Edit ${product.name}`}
                          title="Edit"
                        >
                          <PencilSimple size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleStatus(product)}
                          disabled={updatingId === product.id}
                          className="btn-ghost !px-3 !py-1.5 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-50"
                          aria-label={
                            product.status === 'Active'
                              ? `Deactivate ${product.name}`
                              : `Activate ${product.name}`
                          }
                        >
                          {updatingId === product.id
                            ? 'Saving…'
                            : product.status === 'Active'
                              ? 'Deactivate'
                              : 'Activate'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteTarget(product)
                            setDError('')
                          }}
                          className="cursor-pointer rounded-lg p-2 text-muted-ink transition duration-200 hover:bg-danger/10 hover:text-danger"
                          aria-label={`Delete ${product.name}`}
                          title="Delete"
                        >
                          <Trash size={16} aria-hidden="true" />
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

      {!loading && filtered.length > 0 && (
        <p className="mt-3 text-xs text-muted-ink">
          Showing {filtered.length} of {products.length} product{products.length === 1 ? '' : 's'}
        </p>
      )}

      {/* ── Create modal ─────────────────────────────────────────────────── */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New product"
        description="Add a product with its size variants and images."
        wide
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="btn-secondary !py-2.5"
              disabled={cSaving}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submitCreate()}
              disabled={cSaving}
              className="btn-primary !py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {cSaving ? 'Creating…' : 'Create product'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Product name" htmlFor="c-name" error={cErrors.name} required>
            <input
              id="c-name"
              ref={createNameRef}
              className={`input text-sm ${cErrors.name ? 'input-error' : ''}`}
              value={cName}
              onChange={(e) => handleCreateName(e.target.value)}
              placeholder="e.g. Rooveka 70% Dark Bar"
            />
          </Field>

          <Field
            label="Slug"
            htmlFor="c-slug"
            error={cErrors.slug}
            hint="Used in the product URL. Auto-filled from the name."
            required
          >
            <input
              id="c-slug"
              className={`input text-sm ${cErrors.slug ? 'input-error' : ''}`}
              value={cSlug}
              onChange={(e) => {
                setCSlugEdited(true)
                setCSlug(e.target.value)
              }}
              placeholder="rooveka-70-dark-bar"
            />
          </Field>

          <Field label="Description" htmlFor="c-desc" error={cErrors.description} required>
            <textarea
              id="c-desc"
              rows={3}
              className={`input text-sm ${cErrors.description ? 'input-error' : ''}`}
              value={cDescription}
              onChange={(e) => setCDescription(e.target.value)}
              placeholder="What makes this product special…"
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category" htmlFor="c-cat" error={cErrors.category_id} required>
              <select
                id="c-cat"
                className={`input cursor-pointer text-sm ${cErrors.category_id ? 'input-error' : ''}`}
                value={cCategoryId}
                onChange={(e) => setCCategoryId(e.target.value)}
              >
                <option value="">Select a category…</option>
                {categoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Stock quantity" htmlFor="c-stock" error={cErrors.stock_quantity} required>
              <input
                id="c-stock"
                type="number"
                min="0"
                step="1"
                className={`input text-sm ${cErrors.stock_quantity ? 'input-error' : ''}`}
                value={cStock}
                onChange={(e) => setCStock(e.target.value)}
              />
            </Field>
            <Field label="SKU (optional)" htmlFor="c-sku" error={cErrors.sku}>
              <input
                id="c-sku"
                className={`input text-sm ${cErrors.sku ? 'input-error' : ''}`}
                value={cSku}
                onChange={(e) => setCSku(e.target.value)}
                placeholder="RK-70-100"
              />
            </Field>
            <Field label="Status" htmlFor="c-status" error={cErrors.status}>
              <select
                id="c-status"
                className="input cursor-pointer text-sm"
                value={cStatus}
                onChange={(e) => setCStatus(e.target.value as 'Active' | 'Inactive')}
              >
                <option value="Active">Active (visible in store)</option>
                <option value="Inactive">Inactive (hidden)</option>
              </select>
            </Field>
            <Field
              label="Compare-at price (optional)"
              htmlFor="c-discount"
              error={cErrors.discount_price}
              hint="Shown struck-through above the variant prices."
            >
              <input
                id="c-discount"
                type="number"
                min="1"
                className={`input text-sm ${cErrors.discount_price ? 'input-error' : ''}`}
                value={cDiscount}
                onChange={(e) => setCDiscount(e.target.value)}
                placeholder="e.g. 249"
              />
            </Field>
            <Field label="Tags (optional)" htmlFor="c-tags" hint="Comma separated.">
              <input
                id="c-tags"
                className="input text-sm"
                value={cTags}
                onChange={(e) => setCTags(e.target.value)}
                placeholder="dark, gift, single-origin"
              />
            </Field>
          </div>

          <SizesEditor
            rows={cSizes}
            onChange={setCSizes}
            error={cErrors.sizes}
            idPrefix="c"
          />

          <Field
            label="Images (optional)"
            htmlFor="c-images"
            error={cErrors.images}
            hint={`JPG, PNG or WebP · max ${MAX_IMAGES} files · 2 MB each. First image is the cover.`}
          >
            <input
              id="c-images"
              type="file"
              accept={IMAGE_TYPES.join(',')}
              multiple
              onChange={handleCreateFiles}
              className="block w-full cursor-pointer rounded-lg border border-line-soft bg-surface/60 p-2.5 text-sm text-muted-ink file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-sidebar file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
            />
            {cFiles.length > 0 && (
              <p className="mt-1.5 text-xs font-medium text-ink">
                {cFiles.length} file{cFiles.length === 1 ? '' : 's'} selected
              </p>
            )}
          </Field>
        </div>
      </Modal>

      {/* ── Edit modal ───────────────────────────────────────────────────── */}
      <Modal
        open={editProduct !== null}
        onClose={() => setEditProduct(null)}
        title={editProduct ? `Edit ${editProduct.name}` : 'Edit product'}
        description="Details, size variants and images. Price changes are recorded in history."
        wide
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditProduct(null)}
              className="btn-secondary !py-2.5"
              disabled={eSaving}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void submitEdit()}
              disabled={eSaving}
              className="btn-primary !py-2.5 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {eSaving ? 'Saving…' : 'Save changes'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Product name" htmlFor="e-name" error={eErrors.name} required>
            <input
              id="e-name"
              className={`input text-sm ${eErrors.name ? 'input-error' : ''}`}
              value={eName}
              onChange={(e) => setEName(e.target.value)}
            />
          </Field>

          <Field label="Subtitle (optional)" htmlFor="e-subtitle">
            <input
              id="e-subtitle"
              className="input text-sm"
              value={eSubtitle}
              onChange={(e) => setESubtitle(e.target.value)}
              placeholder="Short line under the title"
            />
          </Field>

          <Field label="Description" htmlFor="e-desc" required>
            <textarea
              id="e-desc"
              rows={4}
              className="input text-sm"
              value={eDescription}
              onChange={(e) => setEDescription(e.target.value)}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Category" htmlFor="e-cat">
              <select
                id="e-cat"
                className="input cursor-pointer text-sm"
                value={eCategoryId}
                onChange={(e) => setECategoryId(e.target.value)}
              >
                <option value="">No category</option>
                {categoryOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="SKU" htmlFor="e-sku">
              <input
                id="e-sku"
                className="input text-sm"
                value={eSku}
                onChange={(e) => setESku(e.target.value)}
              />
            </Field>
            <Field label="Status" htmlFor="e-status">
              <select
                id="e-status"
                className="input cursor-pointer text-sm"
                value={eStatus}
                onChange={(e) => setEStatus(e.target.value as 'Active' | 'Inactive')}
              >
                <option value="Active">Active (visible in store)</option>
                <option value="Inactive">Inactive (hidden)</option>
              </select>
            </Field>
            <Field
              label="Compare-at price"
              htmlFor="e-discount"
              error={eErrors.discount_price}
              hint="Leave empty to hide the struck-through price."
            >
              <input
                id="e-discount"
                type="number"
                min="1"
                className={`input text-sm ${eErrors.discount_price ? 'input-error' : ''}`}
                value={eDiscount}
                onChange={(e) => setEDiscount(e.target.value)}
              />
            </Field>
            <Field label="Tags" htmlFor="e-tags" hint="Comma separated.">
              <input
                id="e-tags"
                className="input text-sm"
                value={eTags}
                onChange={(e) => setETags(e.target.value)}
              />
            </Field>
          </div>

          <SizesEditor rows={eSizes} onChange={setESizes} error={eErrors.sizes} idPrefix="e" />

          <fieldset>
            <legend className="mb-1 block text-sm font-medium text-ink">Images</legend>
            <p className="mb-2 text-xs text-muted-ink">
              {eImages.filter((img) => !eRemoveIds.includes(img.id)).length} image
              {eImages.filter((img) => !eRemoveIds.includes(img.id)).length === 1 ? '' : 's'}{' '}
              remaining. New uploads are appended; removals are applied on save.
            </p>
            {eErrors.images && (
              <p className="mb-2 text-xs font-medium text-danger" role="alert">
                {eErrors.images}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              {eImages.map((img) => {
                const removed = eRemoveIds.includes(img.id)
                const isPrimary = ePrimaryId === img.id || (ePrimaryId === null && img.isPrimary)
                return (
                  <div
                    key={img.id}
                    className={`relative w-24 overflow-hidden rounded-lg border-2 ${
                      removed ? 'border-danger/60 opacity-40' : isPrimary ? 'border-accent' : 'border-line-soft'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt=""
                      className="h-24 w-24 object-cover"
                      onError={(e) => {
                        ;(e.currentTarget as HTMLImageElement).src =
                          'data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2296%22 height=%2296%22><rect width=%22100%25%22 height=%22100%25%22 fill=%22%23e7e2d8%22/></svg>'
                      }}
                    />
                    <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 px-1 py-1">
                      <button
                        type="button"
                        onClick={() =>
                          setEPrimaryId((prev) => (prev === img.id ? null : img.id))
                        }
                        disabled={removed}
                        className="cursor-pointer text-[10px] font-semibold text-white disabled:opacity-40"
                        aria-label={`Make image ${img.id} the cover`}
                      >
                        {isPrimary ? '★ Cover' : 'Set cover'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setERemoveIds((prev) =>
                            prev.includes(img.id)
                              ? prev.filter((x) => x !== img.id)
                              : [...prev, img.id],
                          )
                        }
                        className="cursor-pointer text-[10px] font-semibold text-white disabled:opacity-40"
                        aria-label={`${removed ? 'Keep' : 'Remove'} image ${img.id}`}
                      >
                        {removed ? 'Undo' : 'Remove'}
                      </button>
                    </div>
                  </div>
                )
              })}
              {eImages.length === 0 && eNewFiles.length === 0 && (
                <p className="text-sm text-muted-ink">
                  No images yet — the storefront falls back to the packshot graphic.
                </p>
              )}
              {eNewFiles.map((f) => (
                <div
                  key={`${f.name}-${f.size}`}
                  className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-soft bg-surface/60 p-1 text-center"
                >
                  <Images size={18} className="text-muted-ink" aria-hidden="true" />
                  <span className="line-clamp-2 text-[10px] text-muted-ink">{f.name}</span>
                </div>
              ))}
            </div>
            <input
              type="file"
              accept={IMAGE_TYPES.join(',')}
              multiple
              onChange={handleEditFiles}
              className="mt-3 block w-full cursor-pointer rounded-lg border border-line-soft bg-surface/60 p-2.5 text-sm text-muted-ink file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-sidebar file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-white"
              aria-label="Add images"
            />
          </fieldset>
        </div>
      </Modal>

      {/* ── Delete modal ─────────────────────────────────────────────────── */}
      <Modal
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        title="Delete product"
        description={
          deleteTarget
            ? `${deleteTarget.name} will be permanently removed.`
            : undefined
        }
        footer={
          <>
            <button
              type="button"
              onClick={() => setDeleteTarget(null)}
              className="btn-secondary !py-2.5"
              disabled={dBusy}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={dBusy}
              className="btn-primary !py-2.5 !bg-danger hover:!bg-danger/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {dBusy ? 'Deleting…' : 'Delete permanently'}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-ink">
          {deleteTarget && deleteTarget.status === 'Active' && (
            <p className="rounded-lg bg-amber-soft px-3 py-2 font-medium text-amber">
              This product is Active. Deactivate it first — only Inactive products can be deleted.
            </p>
          )}
          <p>Deleting removes, permanently:</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-ink">
            <li>All size variants and their prices</li>
            <li>Uploaded images</li>
            <li>Its inventory record and price history</li>
          </ul>
          <p className="text-muted-ink">
            Past orders keep their records. Products linked to a reward program cannot be deleted.
          </p>
          {dError && (
            <p className="rounded-lg bg-danger/5 px-3 py-2 font-medium text-danger" role="alert">
              {dError}
            </p>
          )}
        </div>
      </Modal>
    </div>
  )
}
