import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CheckCircle,
  Copy,
  Gift,
  ShoppingBag,
  Storefront,
  Truck,
  XCircle,
} from '@phosphor-icons/react'
import { ErrorBanner, SectionHeading } from '../components/ui'
import { ProductMedia } from '../components/ProductMedia'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import {
  chooseFulfillment,
  getMyRedemptions,
  getRewardPrograms,
  submitRewardCodes,
  ApiError,
} from '../lib/api'
import type { RedeemResponse, Redemption, RewardProgram } from '../lib/types'

const STATUS_LABEL: Record<string, string> = {
  qualified: 'Choose delivery',
  pending_choice: 'Choose delivery',
  pending_fulfillment: 'In progress',
  fulfilled: 'Collected',
  redeemed: 'Redeemed',
  cancelled: 'Cancelled',
  expired: 'Expired',
}

function statusChipClass(status: string): string {
  if (status === 'qualified' || status === 'pending_choice') return 'bg-accent-soft text-accent'
  if (status === 'fulfilled' || status === 'redeemed') return 'bg-success/15 text-success'
  if (status === 'cancelled' || status === 'expired') return 'bg-danger/10 text-danger'
  return 'bg-primary/10 text-primary'
}

export function RewardsPage() {
  const { user } = useAuth()
  const { addGiftItem } = useCart()

  const [programs, setPrograms] = useState<RewardProgram[]>([])
  const [programsError, setProgramsError] = useState('')
  const [programsLoading, setProgramsLoading] = useState(true)

  const [history, setHistory] = useState<Redemption[]>([])
  const [totalCodesEntered, setTotalCodesEntered] = useState(0)
  const [historyError, setHistoryError] = useState('')
  const [historyLoading, setHistoryLoading] = useState(true)

  const [selectedProductId, setSelectedProductId] = useState('')
  const [codesText, setCodesText] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [redeemError, setRedeemError] = useState('')
  const [redeemResult, setRedeemResult] = useState<RedeemResponse | null>(null)

  const [fulfillingId, setFulfillingId] = useState<number | null>(null)
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'shop_collection'>('delivery')
  const [shippingAddress, setShippingAddress] = useState('')
  const [fulfillmentError, setFulfillmentError] = useState('')
  const [fulfilling, setFulfilling] = useState(false)
  const [copiedId, setCopiedId] = useState<number | null>(null)

  const loadHistory = useCallback(() => {
    setHistoryLoading(true)
    setHistoryError('')
    getMyRedemptions()
      .then((data) => {
        setHistory(data.redemptions)
        setTotalCodesEntered(data.totalCodesEntered)
      })
      .catch((err: unknown) =>
        setHistoryError(err instanceof Error ? err.message : 'Could not load your rewards.'),
      )
      .finally(() => setHistoryLoading(false))
  }, [])

  const loadPrograms = useCallback(() => {
    setProgramsLoading(true)
    setProgramsError('')
    getRewardPrograms()
      .then((data) => {
        setPrograms(data.programs)
        setSelectedProductId((prev) =>
          prev && data.programs.some((p) => p.productId === prev)
            ? prev
            : (data.programs[0]?.productId ?? ''),
        )
      })
      .catch((err: unknown) =>
        setProgramsError(err instanceof Error ? err.message : 'Could not load reward programs.'),
      )
      .finally(() => setProgramsLoading(false))
  }, [])

  useEffect(() => {
    loadPrograms()
    loadHistory()
  }, [loadPrograms, loadHistory])

  // Unique trigger products across programs (redeem endpoint keys off productId)
  const triggerProducts = Array.from(
    new Map(programs.map((p) => [p.productId, p])).values(),
  )
  const activeProgram = programs.find((p) => p.productId === selectedProductId)

  const handleRedeem = async (event: FormEvent) => {
    event.preventDefault()
    setRedeemError('')
    setRedeemResult(null)
    if (!selectedProductId) return setRedeemError('Please select a product first.')

    const codes = codesText
      .split(/[\n,]+/)
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean)

    if (codes.length === 0) return setRedeemError('Please enter at least one pack code.')
    if (codes.length > 20) return setRedeemError('Maximum 20 codes per submission.')

    setSubmitting(true)
    try {
      const result = await submitRewardCodes(selectedProductId, codes)
      setRedeemResult(result)
      if (result.success && result.processed.length > 0) {
        setCodesText('')
        // Any unlocked gifts go straight into the cart as ₹0 items (server contract)
        for (const reward of result.rewardsEarned) {
          addGiftItem(reward.rewardCart.productId, reward.rewardCart.name)
        }
      }
      loadPrograms()
      loadHistory()
    } catch (err) {
      setRedeemError(err instanceof Error ? err.message : 'Could not submit your codes.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleFulfillment = async (redemptionId: number) => {
    setFulfillmentError('')
    setFulfilling(true)
    try {
      await chooseFulfillment(
        redemptionId,
        fulfillmentType,
        fulfillmentType === 'delivery' ? shippingAddress.trim() : undefined,
      )
      setFulfillingId(null)
      setShippingAddress('')
      loadHistory()
    } catch (err) {
      setFulfillmentError(
        err instanceof ApiError || err instanceof Error
          ? err.message
          : 'Could not save your preference.',
      )
    } finally {
      setFulfilling(false)
    }
  }

  const copyCode = async (code: string, id: number) => {
    try {
      await navigator.clipboard.writeText(code)
      setCopiedId(id)
      window.setTimeout(() => setCopiedId(null), 1600)
    } catch {
      /* clipboard unavailable */
    }
  }

  const needsFulfillment = (r: Redemption) =>
    r.status === 'qualified' || r.status === 'pending_choice'

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionHeading
          eyebrow={`Signed in as ${user?.name ?? ''}`}
          title="My Rewards"
          subtitle="Enter the codes printed inside your Rooveka packs, unlock free gifts, and choose how you receive them."
        />
        <div className="card px-5 py-4 text-center">
          <p className="font-display text-3xl font-semibold text-primary">{totalCodesEntered}</p>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-ink">
            Codes entered
          </p>
        </div>
      </div>

      {/* Programs */}
      <section className="mt-10">
        <h2 className="text-2xl text-primary">How it works</h2>
        {programsError && (
          <div className="mt-4">
            <ErrorBanner message={programsError} />
          </div>
        )}
        {programsLoading && (
          <div className="mt-4 grid gap-4 sm:grid-cols-2" aria-hidden="true">
            {[0, 1].map((i) => (
              <div key={i} className="card h-32 animate-pulse bg-muted/60" />
            ))}
          </div>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {programs.map((program) => {
            const pct = Math.min(
              100,
              Math.round((program.codesEntered / Math.max(program.requiredQuantity, 1)) * 100),
            )
            return (
              <div key={program.programId} className="card flex gap-4 p-5">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg">
                  <ProductMedia
                    images={[]}
                    name={program.productName}
                    imageTag={program.imageTag}
                    className="h-20 w-20"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-widest text-accent">
                      {program.programName}
                    </p>
                    {program.hasActiveReward && (
                      <span className="chip shrink-0 bg-success/15 text-success">Unlocked</span>
                    )}
                  </div>
                  <h3 className="truncate text-lg text-primary">{program.productName}</h3>
                  <p className="mt-1 text-sm text-muted-ink">
                    Enter <span className="font-bold text-ink">{program.requiredQuantity}</span>{' '}
                    codes → get{' '}
                    <span className="font-semibold text-ink">{program.rewardName}</span>
                  </p>
                  {program.rewardDescription && (
                    <p className="mt-1 text-sm text-muted-ink">{program.rewardDescription}</p>
                  )}

                  {/* Progress: codes entered for this program */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-xs font-medium text-muted-ink">
                      <span>
                        {Math.min(program.codesEntered, program.requiredQuantity)}/
                        {program.requiredQuantity} codes
                      </span>
                      <span aria-live="polite">
                        {program.hasActiveReward ? 'Reward unlocked' : `${pct}%`}
                      </span>
                    </div>
                    <div
                      className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted"
                      role="progressbar"
                      aria-valuenow={pct}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${program.productName} progress`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          program.hasActiveReward ? 'bg-success' : 'bg-accent'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* Code entry */}
      <section className="card mt-10 p-6 sm:p-8">
        <h2 className="flex items-center gap-2 text-2xl text-primary">
          <Gift size={22} className="text-accent" aria-hidden="true" /> Enter pack codes
        </h2>
        <p className="mt-2 text-sm text-muted-ink">
          One code per line (or comma-separated). Codes are consumed permanently — double-check
          them before submitting.
        </p>

        <form onSubmit={handleRedeem} className="mt-5" noValidate>
          <label className="block">
            <span className="field-label">Product the codes belong to</span>
            <select
              className="input cursor-pointer"
              value={selectedProductId}
              onChange={(e) => setSelectedProductId(e.target.value)}
              disabled={triggerProducts.length === 0}
            >
              {triggerProducts.length === 0 && <option value="">No programs available</option>}
              {triggerProducts.map((p) => (
                <option key={p.productId} value={p.productId}>
                  {p.productName}
                </option>
              ))}
            </select>
          </label>

          <label className="mt-4 block">
            <span className="field-label">
              Codes
              {activeProgram && (
                <span className="ml-2 font-normal text-muted-ink">
                  ({Math.min(activeProgram.codesEntered, activeProgram.requiredQuantity)}/
                  {activeProgram.requiredQuantity} entered for this product)
                </span>
              )}
            </span>
            <textarea
              className="input min-h-28 resize-y font-mono uppercase"
              value={codesText}
              onChange={(e) => setCodesText(e.target.value)}
              placeholder={'ABCD1234\nEFGH5678'}
              spellCheck={false}
            />
          </label>

          {redeemError && (
            <p role="alert" className="mt-3 text-sm font-medium text-danger">
              {redeemError}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary mt-5 sm:w-auto"
          >
            {submitting ? 'Submitting…' : 'Submit codes'}
          </button>
        </form>

        {/* Results */}
        {redeemResult && (
          <div className="mt-6 space-y-4" aria-live="polite">
            {redeemResult.processed.length > 0 && (
              <div className="rounded-xl border border-success/30 bg-success/5 p-4">
                <p className="flex items-center gap-2 font-semibold text-success">
                  <CheckCircle size={18} aria-hidden="true" />
                  {redeemResult.processed.length} code(s) accepted
                </p>
                <ul className="mt-2 space-y-1 text-sm text-ink">
                  {redeemResult.processed.map((p) => (
                    <li key={p.code} className="font-mono">
                      {p.code} <span className="text-muted-ink">— {p.product}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {redeemResult.errors.length > 0 && (
              <div className="rounded-xl border border-danger/30 bg-danger/5 p-4">
                <p className="flex items-center gap-2 font-semibold text-danger">
                  <XCircle size={18} aria-hidden="true" />
                  {redeemResult.errors.length} code(s) rejected
                </p>
                <ul className="mt-2 space-y-1 text-sm text-danger">
                  {redeemResult.errors.map((e) => (
                    <li key={e.code} className="font-mono">
                      {e.code} — {e.error}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {redeemResult.warnings.map((w) => (
              <p key={w} className="rounded-lg bg-accent-soft p-3 text-sm text-primary">
                {w}
              </p>
            ))}

            {redeemResult.rewardsEarned.map((reward) => (
              <div
                key={reward.redemptionUid}
                className="rounded-xl border-2 border-accent/40 bg-accent-soft/60 p-5"
              >
                <p className="flex items-center gap-2 text-lg font-bold text-primary">
                  <Gift size={20} className="text-accent" aria-hidden="true" />
                  Reward unlocked: {reward.rewardProduct}
                </p>
                <p className="mt-1 text-sm text-muted-ink">
                  Your reward code — keep it safe: <span className="font-mono font-bold text-ink">{reward.customerRewardCode}</span>
                </p>
                <p className="mt-1 text-sm text-muted-ink">
                  {reward.submittedCodes}/{reward.requiredCodes} codes submitted for{' '}
                  {reward.programName}.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Link to="/cart" className="btn-primary !py-2.5">
                    <ShoppingBag size={16} aria-hidden="true" /> Go to cart (gift added)
                  </Link>
                  <Link to="/shop" className="btn-secondary !py-2.5">
                    Add more chocolate
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* History */}
      <section className="mt-10">
        <h2 className="text-2xl text-primary">Your reward history</h2>

        {historyError && (
          <div className="mt-4">
            <ErrorBanner message={historyError} onRetry={loadHistory} />
          </div>
        )}
        {historyLoading && (
          <div className="mt-4 space-y-3" aria-hidden="true">
            {[0, 1].map((i) => (
              <div key={i} className="card h-24 animate-pulse bg-muted/60" />
            ))}
          </div>
        )}

        {!historyLoading && !historyError && history.length === 0 && (
          <div className="card mt-4 px-6 py-10 text-center">
            <p className="font-semibold text-ink">No rewards yet</p>
            <p className="mt-1 text-sm text-muted-ink">
              Enter your first pack codes above — your rewards will appear here.
            </p>
          </div>
        )}

        <div className="mt-4 space-y-4">
          {history.map((r) => (
            <div key={r.id} className="card p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">
                    {r.rewardProductName || r.programName}
                  </p>
                  <p className="text-sm text-muted-ink">
                    {r.programName} · {new Date(r.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                  <p className="mt-1 font-mono text-sm text-muted-ink">
                    Reward code: <span className="font-bold text-ink">{r.customerRewardCode}</span>
                  </p>
                </div>
                <span className={`chip ${statusChipClass(r.status)}`}>
                  {STATUS_LABEL[r.status] ?? r.status}
                </span>
              </div>

              {/* Fulfillment chooser */}
              {needsFulfillment(r) && fulfillingId !== r.id && (
                <button
                  type="button"
                  onClick={() => {
                    setFulfillingId(r.id)
                    setFulfillmentError('')
                  }}
                  className="btn-primary mt-4 !py-2.5"
                >
                  Choose how to receive it <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}

              {needsFulfillment(r) && fulfillingId === r.id && (
                <div className="mt-4 rounded-xl border border-line bg-surface p-4">
                  <fieldset>
                    <legend className="field-label">Delivery option</legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label
                        className={`cursor-pointer rounded-lg border p-3 transition ${
                          fulfillmentType === 'delivery'
                            ? 'border-primary bg-primary/5'
                            : 'border-line bg-card'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`ff-${r.id}`}
                          className="sr-only"
                          checked={fulfillmentType === 'delivery'}
                          onChange={() => setFulfillmentType('delivery')}
                        />
                        <span className="flex items-center gap-2 font-semibold text-ink">
                          <Truck size={16} className="text-accent" aria-hidden="true" /> Home
                          delivery
                        </span>
                        <span className="mt-1 block text-xs text-muted-ink">
                          Ships to your address
                        </span>
                      </label>
                      <label
                        className={`cursor-pointer rounded-lg border p-3 transition ${
                          fulfillmentType === 'shop_collection'
                            ? 'border-primary bg-primary/5'
                            : 'border-line bg-card'
                        }`}
                      >
                        <input
                          type="radio"
                          name={`ff-${r.id}`}
                          className="sr-only"
                          checked={fulfillmentType === 'shop_collection'}
                          onChange={() => setFulfillmentType('shop_collection')}
                        />
                        <span className="flex items-center gap-2 font-semibold text-ink">
                          <Storefront size={16} className="text-accent" aria-hidden="true" /> Collect
                          at a shop
                        </span>
                        <span className="mt-1 block text-xs text-muted-ink">
                          Show a code at any Rooveka store
                        </span>
                      </label>
                    </div>
                  </fieldset>

                  {fulfillmentType === 'delivery' && (
                    <label className="mt-4 block">
                      <span className="field-label">Shipping address</span>
                      <textarea
                        className="input min-h-20 resize-y"
                        value={shippingAddress}
                        onChange={(e) => setShippingAddress(e.target.value)}
                        placeholder="House / flat, street, area, city, pincode"
                      />
                    </label>
                  )}

                  {fulfillmentError && (
                    <p role="alert" className="mt-3 text-sm font-medium text-danger">
                      {fulfillmentError}
                    </p>
                  )}

                  <div className="mt-4 flex gap-3">
                    <button
                      type="button"
                      onClick={() => void handleFulfillment(r.id)}
                      disabled={fulfilling}
                      className="btn-primary !py-2.5"
                    >
                      {fulfilling ? 'Saving…' : 'Confirm'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFulfillingId(null)}
                      className="btn-ghost text-muted-ink"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Fulfillment chosen */}
              {r.status === 'pending_fulfillment' && (
                <div className="mt-4 rounded-xl bg-surface p-4 text-sm">
                  {r.fulfillmentType === 'shop_collection' ? (
                    <div>
                      <p className="flex items-center gap-2 font-semibold text-ink">
                        <Storefront size={16} className="text-accent" aria-hidden="true" /> Collect at
                        any Rooveka shop
                      </p>
                      {r.shopVerificationCode && (
                        <p className="mt-2 flex flex-wrap items-center gap-3">
                          <span className="font-mono text-lg font-bold tracking-widest text-primary">
                            {r.shopVerificationCode}
                          </span>
                          <button
                            type="button"
                            onClick={() => void copyCode(r.shopVerificationCode!, r.id)}
                            className="btn-ghost !px-3 !py-1 text-xs"
                          >
                            {copiedId === r.id ? 'Copied!' : (
                              <>
                                <Copy size={13} aria-hidden="true" /> Copy
                              </>
                            )}
                          </button>
                        </p>
                      )}
                      <p className="mt-1 text-muted-ink">
                        Show this code to the shopkeeper — they’ll verify it and hand over your
                        gift.
                      </p>
                    </div>
                  ) : (
                    <div>
                      <p className="flex items-center gap-2 font-semibold text-ink">
                        <Truck size={16} className="text-accent" aria-hidden="true" /> On its way
                      </p>
                      <p className="mt-1 text-muted-ink">
                        Your reward will ship soon. Track progress with the Rooveka store team.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {(r.status === 'fulfilled' || r.status === 'redeemed') && (
                <p className="mt-3 flex items-center gap-2 text-sm font-medium text-success">
                  <CheckCircle size={16} aria-hidden="true" /> Reward collected — enjoy!
                </p>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
