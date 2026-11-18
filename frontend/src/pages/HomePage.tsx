import { Link } from 'react-router-dom'
import { ArrowRight, Gift, ShieldCheck, Storefront, Truck } from '@phosphor-icons/react'
import { ProductCard } from '../components/ProductCard'
import { ErrorBanner, ProductGridSkeleton, SectionHeading } from '../components/ui'
import { useCatalog } from '../context/CatalogContext'
import { useSettings } from '../context/SettingsContext'

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Single-origin Andhra cocoa',
    body: 'Beans sourced from Andhra farms, roasted and conched in small batches.',
  },
  {
    icon: Truck,
    title: 'Free shipping over ₹999',
    body: 'Flat ₹99 shipping below the threshold, dispatched on the next working day.',
  },
  {
    icon: Gift,
    title: 'Rewards on every pack',
    body: 'Enter the codes inside your packs and unlock free Rooveka gifts.',
  },
  {
    icon: Storefront,
    title: 'Collect at a Rooveka shop',
    body: 'Prefer pickup? Choose shop collection and show your code at the counter.',
  },
]

export function HomePage() {
  const { products, loading, error, refresh } = useCatalog()
  const { freeShippingThreshold, loading: settingsLoading } = useSettings()

  const featured = products.slice(0, 4)

  return (
    <div>
      {/* Hero */}
      <section className="relative isolate flex min-h-[560px] items-center overflow-hidden border-b border-line/60 sm:min-h-[640px] lg:min-h-[760px]">
        <style>{`
          @keyframes rvk-hero-zoom {
            from { transform: scale(1); }
            to { transform: scale(1.06); }
          }
          @keyframes rvk-hero-fade-up {
            from { opacity: 0; transform: translateY(16px); }
            to { opacity: 1; transform: translateY(0); }
          }
          .rvk-hero-img {
            animation: rvk-hero-zoom 12s ease-out forwards;
            will-change: transform;
          }
          .rvk-hero-fade {
            opacity: 0;
            animation: rvk-hero-fade-up 0.7s ease-out forwards;
          }
        `}</style>
        <img
          src="/hero-chocolate.jpg"
          srcSet="/hero-chocolate-1024.jpg 1024w, /hero-chocolate.jpg 1672w"
          sizes="100vw"
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="rvk-hero-img absolute inset-0 -z-20 h-full w-full object-cover object-center"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-gradient-to-r from-black/75 via-black/45 to-black/15"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-black/35 sm:hidden"
        />

        <div className="mx-auto w-full max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-xl">
            <p
              className="rvk-hero-fade mb-4 text-xs font-semibold uppercase tracking-[0.3em] text-[#D9B871]"
              style={{ animationDelay: '0s' }}
            >
              Single-origin • Andhra cocoa
            </p>
            <h1
              className="rvk-hero-fade text-5xl text-white sm:text-6xl lg:text-7xl"
              style={{ animationDelay: '0.1s' }}
            >
              Chocolate worth
              <br />
              slowing down for.
            </h1>
            <p
              className="rvk-hero-fade mt-6 max-w-lg text-lg text-white/85"
              style={{ animationDelay: '0.2s' }}
            >
              Dark tablets, molten hot chocolate and thoughtful gift sets — crafted in small
              batches, shipped fresh across India.
            </p>
            <div
              className="rvk-hero-fade mt-8 flex flex-wrap gap-4"
              style={{ animationDelay: '0.3s' }}
            >
              <Link to="/shop" className="btn-primary">
                Shop chocolate <ArrowRight size={16} aria-hidden="true" />
              </Link>
              <Link
                to="/rewards"
                className="btn-secondary border-white text-white hover:bg-white hover:text-primary"
              >
                Explore rewards
              </Link>
            </div>
            {!settingsLoading && (
              <p
                className="rvk-hero-fade mt-6 text-sm font-medium text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]"
                style={{ animationDelay: '0.4s' }}
              >
                Free shipping on orders above ₹{freeShippingThreshold}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="card p-6">
              <feature.icon size={28} className="text-accent" aria-hidden="true" />
              <h3 className="mt-4 text-xl text-primary">{feature.title}</h3>
              <p className="mt-2 text-sm text-muted-ink">{feature.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Featured products */}
      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <SectionHeading
            eyebrow="The collection"
            title="Favourites, fresh from the batch"
            subtitle="Prices, stock and availability update live from the Rooveka store."
          />
          <Link to="/shop" className="btn-ghost">
            View all <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>

        {error && <ErrorBanner message={error} onRetry={() => void refresh()} />}
        {loading && <ProductGridSkeleton count={4} />}
        {!loading && !error && featured.length > 0 && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* Rewards band */}
      <section className="bg-primary text-primary-ink">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-16 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.3em] text-[#D9B871]">
              Rooveka rewards
            </p>
            <h2 className="text-3xl sm:text-4xl">Codes inside every pack. Gifts on the house.</h2>
            <p className="mt-3 text-white/70">
              Enter your pack codes, track your progress and choose delivery or shop collection
              when you unlock a gift.
            </p>
          </div>
          <Link to="/rewards" className="btn-primary shrink-0">
            Open My Rewards <ArrowRight size={16} aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  )
}
