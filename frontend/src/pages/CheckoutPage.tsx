import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CreditCard, CurrencyInr, Truck } from '@phosphor-icons/react'
import { ProductMedia } from '../components/ProductMedia'
import { useLiveCart } from '../lib/useLiveCart'
import { useSettings } from '../context/SettingsContext'
import { useAuth } from '../context/AuthContext'
import { createOrder } from '../lib/api'
import { formatINR } from '../lib/format'

type PaymentMethod = 'cod' | 'upi' | 'card'

const PAYMENT_OPTIONS: { value: PaymentMethod; label: string; hint: string }[] = [
  { value: 'cod', label: 'Cash on Delivery', hint: 'Pay at your doorstep' },
  { value: 'upi', label: 'UPI', hint: 'GPay, PhonePe, Paytm and more' },
  { value: 'card', label: 'Card', hint: 'Credit or debit card' },
]

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_RE = /^[6-9]\d{9}$/

type FieldErrors = Partial<Record<'fullName' | 'email' | 'phone' | 'address' | 'city' | 'state' | 'pincode' | 'paymentMethod', string>>

export function CheckoutPage() {
  const { items, subtotal, clearCart } = useLiveCart()
  const { flatShippingFee, freeShippingThreshold } = useSettings()
  const { user } = useAuth()
  const navigate = useNavigate()

  // Must match the server's rule exactly (orders.php F5 recompute)
  const shipping =
    subtotal === 0 || subtotal >= freeShippingThreshold ? 0 : flatShippingFee
  const total = subtotal + shipping

  const [fullName, setFullName] = useState(user?.name ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [phone, setPhone] = useState('')
  const [address, setAddress] = useState('')
  const [city, setCity] = useState('')
  const [state, setState] = useState('')
  const [pincode, setPincode] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [formError, setFormError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const validate = useMemo(() => {
    return (): FieldErrors => {
      const e: FieldErrors = {}
      if (!fullName.trim()) e.fullName = 'Please enter your full name.'
      if (!EMAIL_RE.test(email.trim())) e.email = 'Please enter a valid email address.'
      if (!PHONE_RE.test(phone.trim()))
        e.phone = 'Please enter a valid 10-digit Indian mobile number.'
      if (address.trim().length < 10) e.address = 'Please enter your full address.'
      if (!city.trim()) e.city = 'Please enter your city.'
      if (!state.trim()) e.state = 'Please enter your state.'
      if (!/^\d{6}$/.test(pincode.trim())) e.pincode = 'Please enter a valid 6-digit pincode.'
      return e
    }
  }, [fullName, email, phone, address, city, state, pincode])

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center sm:px-6">
        <h1 className="text-3xl text-primary">Nothing to check out</h1>
        <p className="mt-3 text-muted-ink">Your cart is empty.</p>
        <Link to="/shop" className="btn-primary mt-6">
          Browse the shop
        </Link>
      </div>
    )
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError('')
    const fieldErrors = validate()
    setErrors(fieldErrors)
    if (Object.keys(fieldErrors).length > 0) {
      setFormError('Please fix the highlighted fields and try again.')
      document.getElementById('checkout-error-summary')?.focus()
      return
    }

    setSubmitting(true)
    try {
      const order = await createOrder({
        customerName: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        address: address.trim(),
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
        paymentMethod,
        subtotal,
        shippingCost: shipping,
        totalAmount: total,
        items: items.map((i) => ({
          productId: i.productId,
          name: i.name,
          selectedSize: i.sizeLabel,
          quantity: i.quantity,
          price: i.price,
          imageTag: i.imageTag,
        })),
      })
      await clearCart()
      navigate(`/order/${order.orderId}`, {
        state: { orderId: order.orderId, email: email.trim().toLowerCase() },
        replace: true,
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not place the order. Please retry.')
      setSubmitting(false)
    }
  }

  const errorList = Object.entries(errors) as [keyof FieldErrors, string][]

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <Link
        to="/cart"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-ink transition hover:text-accent cursor-pointer"
      >
        <ArrowLeft size={15} aria-hidden="true" /> Back to cart
      </Link>
      <h1 className="mt-5 text-4xl text-primary">Checkout</h1>

      <form onSubmit={handleSubmit} noValidate className="mt-8 grid gap-10 lg:grid-cols-3">
        {/* Form column */}
        <div className="space-y-8 lg:col-span-2">
          {(formError || errorList.length > 0) && (
            <div
              id="checkout-error-summary"
              tabIndex={-1}
              role="alert"
              aria-labelledby="checkout-error-title"
              className="rounded-xl border border-danger/30 bg-danger/5 p-4"
            >
              <p id="checkout-error-title" className="font-semibold text-danger">
                {formError || 'Please fix the highlighted fields.'}
              </p>
              {errorList.length > 0 && (
                <ul className="mt-2 list-inside list-disc text-sm text-danger">
                  {errorList.map(([field, message]) => (
                    <li key={field}>{message}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Contact */}
          <section className="card p-6">
            <h2 className="text-2xl text-primary">Contact details</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="field-label">Full name</span>
                <input
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  autoComplete="name"
                  aria-invalid={!!errors.fullName}
                  aria-describedby={errors.fullName ? 'err-fullName' : undefined}
                />
                {errors.fullName && (
                  <span id="err-fullName" className="field-error">
                    {errors.fullName}
                  </span>
                )}
              </label>
              <label className="block">
                <span className="field-label">Email</span>
                <input
                  className="input"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? 'err-email' : undefined}
                />
                {errors.email && (
                  <span id="err-email" className="field-error">
                    {errors.email}
                  </span>
                )}
              </label>
              <label className="block sm:col-span-2">
                <span className="field-label">Mobile number</span>
                <input
                  className="input"
                  type="tel"
                  inputMode="numeric"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  autoComplete="tel"
                  aria-invalid={!!errors.phone}
                  aria-describedby={errors.phone ? 'err-phone' : undefined}
                />
                {errors.phone && (
                  <span id="err-phone" className="field-error">
                    {errors.phone}
                  </span>
                )}
              </label>
            </div>
          </section>

          {/* Shipping */}
          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-2xl text-primary">
              <Truck size={20} className="text-accent" aria-hidden="true" /> Shipping address
            </h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="field-label">Address</span>
                <textarea
                  className="input min-h-24 resize-y"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  autoComplete="street-address"
                  aria-invalid={!!errors.address}
                  aria-describedby={errors.address ? 'err-address' : undefined}
                />
                {errors.address && (
                  <span id="err-address" className="field-error">
                    {errors.address}
                  </span>
                )}
              </label>
              <label className="block">
                <span className="field-label">City</span>
                <input
                  className="input"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  autoComplete="address-level2"
                  aria-invalid={!!errors.city}
                  aria-describedby={errors.city ? 'err-city' : undefined}
                />
                {errors.city && (
                  <span id="err-city" className="field-error">
                    {errors.city}
                  </span>
                )}
              </label>
              <label className="block">
                <span className="field-label">State</span>
                <input
                  className="input"
                  value={state}
                  onChange={(e) => setState(e.target.value)}
                  autoComplete="address-level1"
                  aria-invalid={!!errors.state}
                  aria-describedby={errors.state ? 'err-state' : undefined}
                />
                {errors.state && (
                  <span id="err-state" className="field-error">
                    {errors.state}
                  </span>
                )}
              </label>
              <label className="block">
                <span className="field-label">Pincode</span>
                <input
                  className="input"
                  inputMode="numeric"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value)}
                  autoComplete="postal-code"
                  aria-invalid={!!errors.pincode}
                  aria-describedby={errors.pincode ? 'err-pincode' : undefined}
                />
                {errors.pincode && (
                  <span id="err-pincode" className="field-error">
                    {errors.pincode}
                  </span>
                )}
              </label>
            </div>
          </section>

          {/* Payment */}
          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-2xl text-primary">
              <CreditCard size={20} className="text-accent" aria-hidden="true" /> Payment method
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Payment method">
              {PAYMENT_OPTIONS.map((option) => {
                const selected = paymentMethod === option.value
                return (
                  <label
                    key={option.value}
                    className={`cursor-pointer rounded-xl border p-4 transition duration-200 ${
                      selected
                        ? 'border-primary bg-primary/5 shadow-sm'
                        : 'border-line bg-card hover:border-primary/40'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value={option.value}
                      checked={selected}
                      onChange={() => setPaymentMethod(option.value)}
                      className="sr-only"
                    />
                    <span className="flex items-center gap-2 font-semibold text-ink">
                      {option.value === 'cod' ? (
                        <CurrencyInr size={16} className="text-accent" aria-hidden="true" />
                      ) : (
                        <CreditCard size={16} className="text-accent" aria-hidden="true" />
                      )}
                      {option.label}
                    </span>
                    <span className="mt-1 block text-xs text-muted-ink">{option.hint}</span>
                  </label>
                )
              })}
            </div>
            <p className="mt-4 text-xs text-muted-ink">
              Payment is recorded against your order. Online payment gateways are not enabled yet —
              UPI and card orders are confirmed by our team over a quick call.
            </p>
          </section>
        </div>

        {/* Summary column */}
        <aside className="lg:col-span-1">
          <div className="card sticky top-24 p-6">
            <h2 className="text-2xl text-primary">Order summary</h2>
            <ul className="mt-5 space-y-4">
              {items.map((item) => (
                <li key={`${item.productId}::${item.sizeLabel}`} className="flex gap-3">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg">
                    <ProductMedia
                      images={item.images}
                      name={item.name}
                      imageTag={item.imageTag}
                      className="h-16 w-16"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{item.name}</p>
                    <p className="text-xs text-muted-ink">
                      {item.sizeLabel} · Qty {item.quantity}
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-ink">
                    {item.price === 0 ? 'Free' : formatINR(item.price * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>

            <dl className="mt-5 space-y-3 border-t border-line/60 pt-4 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-ink">Subtotal</dt>
                <dd className="font-semibold text-ink">{formatINR(subtotal)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-ink">Shipping</dt>
                <dd className="font-semibold text-ink">
                  {shipping === 0 ? 'Free' : formatINR(shipping)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-line/60 pt-3 text-base">
                <dt className="font-semibold text-ink">Total</dt>
                <dd className="font-bold text-primary">{formatINR(total)}</dd>
              </div>
            </dl>

            <button type="submit" disabled={submitting} className="btn-primary mt-6 w-full">
              {submitting ? 'Placing order…' : `Place order · ${formatINR(total)}`}
            </button>
            {submitting && (
              <p className="mt-3 text-center text-xs text-muted-ink" aria-live="polite">
                Please don’t refresh this page.
              </p>
            )}
          </div>
        </aside>
      </form>
    </div>
  )
}
