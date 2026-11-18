import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  CaretDown,
  CaretRight,
  Check,
  Clock,
  Drop,
  Fire,
  ShoppingBag,
  User,
} from '@phosphor-icons/react'
import { ProductMedia } from '../components/ProductMedia'
import { SectionHeading } from '../components/ui'
import { useCatalog } from '../context/CatalogContext'
import { useSettings } from '../context/SettingsContext'
import { formatINR } from '../lib/format'

const INGREDIENTS = [
  { name: 'Rooveka Hot Chocolate mix', amount: '2 tbsp · 25 g' },
  { name: 'Milk', amount: '200 ml' },
  { name: 'Flaky salt', amount: 'A pinch · optional' },
]

const EQUIPMENT = [
  'Small saucepan, or a microwave-safe mug',
  'Measuring spoon',
  'A whisk — a fork works in a pinch',
]

function Art({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className="h-full w-full text-accent"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

const STEPS: { title: string; body: string; art: ReactNode }[] = [
  {
    title: 'Measure the mix',
    body: 'Add 2 tablespoons (25 g) of Rooveka Hot Chocolate to a cold saucepan — or straight into a microwave-safe mug.',
    art: (
      <Art>
        <ellipse cx="19" cy="19" rx="8" ry="5.5" transform="rotate(-40 19 19)" />
        <path d="M25 25 35 35" />
        <circle cx="30" cy="10" r="1.1" />
        <circle cx="35" cy="15" r="0.9" />
        <circle cx="26" cy="7" r="0.9" />
        <path d="M16 18c1.5-1 3-1 4.5 0" />
      </Art>
    ),
  },
  {
    title: 'Pour in the milk',
    body: 'Add 200 ml of milk and stir once so the mix is fully submerged before any heat goes on — this is what keeps the cup lump-free.',
    art: (
      <Art>
        <rect x="7" y="7" width="11" height="13" rx="1.5" transform="rotate(-18 12 13)" />
        <path d="M18 15c3.5 3 6.5 7 9 11" />
        <ellipse cx="30" cy="31" rx="10" ry="4" />
        <path d="M20 31v3a10 7 0 0 0 20 0v-3" />
        <path d="M40 33h4a2.5 2.5 0 0 1 0 5h-1.5" />
      </Art>
    ),
  },
  {
    title: 'Warm it through',
    body: 'Heat over medium, stirring constantly, until it steams and tiny bubbles form at the edge. Never let it boil — a boil scalds the milk and dulls the cocoa.',
    art: (
      <Art>
        <ellipse cx="23" cy="21" rx="11" ry="4.5" />
        <path d="M12 21v4a11 7 0 0 0 22 0v-4" />
        <path d="M34 23h5a2.5 2.5 0 0 1 0 5h-2" />
        <path d="M19 9.5 22.5 18" />
        <ellipse cx="17.5" cy="7.5" rx="3.5" ry="2.4" transform="rotate(38 17.5 7.5)" />
        <path d="M15 37c1.2-1.2 2.4-1.2 3.6 0s2.4 1.2 3.6 0 2.4-1.2 3.6 0" />
        <path d="M21 42c1.2-1.2 2.4-1.2 3.6 0s2.4 1.2 3.6 0" />
      </Art>
    ),
  },
  {
    title: 'Whisk until glossy',
    body: 'Whisk for 30 seconds, right before serving. You are looking for a smooth, glossy pour with no lumps — a light foam on top is a bonus.',
    art: (
      <Art>
        <path d="M26 7 22 16" />
        <ellipse cx="22" cy="28" rx="8" ry="11" />
        <path d="M22 17v22" />
        <path d="M16.5 20c1.4 5 1.4 11 0 16" />
        <path d="M27.5 20c-1.4 5-1.4 11 0 16" />
        <path d="M35 21c1.8 2 2.8 4.6 3 7.4" />
        <path d="M9 21c-1.8 2-2.8 4.6-3 7.4" />
      </Art>
    ),
  },
  {
    title: 'Pour and finish',
    body: 'Pour into your favourite cup and add a topping while the surface is still hot, so it clings to the foam. Drink it immediately.',
    art: (
      <Art>
        <path d="M12 22h20v10a7 7 0 0 1-7 7h-6a7 7 0 0 1-7-7V22Z" />
        <path d="M32 25h3.5a4.5 4.5 0 0 1 0 9H32" />
        <path d="M17 17c-1.2-1.4 1.2-2.8 0-4.2s1.2-2.8 0-4.2" />
        <path d="M24 16c-1.2-1.4 1.2-2.8 0-4.2s1.2-2.8 0-4.2" />
        <path d="M31 17c-1.2-1.4 1.2-2.8 0-4.2s1.2-2.8 0-4.2" />
      </Art>
    ),
  },
]

const TIPS = [
  {
    title: 'Make it thicker',
    points: [
      'Use 150 ml of milk instead of 200 ml.',
      'Stir in an extra tablespoon of mix at the end.',
      'Finish with grated 70% dark chocolate as it melts.',
    ],
  },
  {
    title: 'Make it creamier',
    points: [
      'Swap a splash of the milk for cream.',
      'Warm slowly and whisk longer to build microfoam.',
      'Full-fat dairy or barista oat milk froth best.',
    ],
  },
  {
    title: 'Make it lighter',
    points: [
      'Top up to 250 ml with extra hot milk.',
      'Spoon frothed milk over the top instead of cream.',
      'Add a shot of espresso — it drinks beautifully as a mocha.',
    ],
  },
]

const PAIRS = [
  'A shot of espresso for a five-minute mocha',
  'A cinnamon stick steeped while you pour',
  'A square of Rooveka 70% dark, dunked on the side',
]

const TOPPINGS = [
  'Grated dark chocolate',
  'Cocoa dusting',
  'Cinnamon',
  'Marshmallows',
  'Whipped cream',
  'Flaky sea salt',
  'Orange zest',
]

const FAQS: { q: string; a: ReactNode }[] = [
  {
    q: 'Can I make it without a stove?',
    a: 'Yes. Combine the mix and milk in a microwave-safe mug, heat in 30-second bursts, stirring between each, until steaming — usually 60 to 90 seconds. Then whisk until smooth.',
  },
  {
    q: 'Which milk works best?',
    a: 'Dairy gives the creamiest, richest cup. Barista-style oat milk froths well too; any plant milk works, you just need to whisk a little longer.',
  },
  {
    q: 'Can I use it in coffee?',
    a: 'Absolutely. Rooveka Hot Chocolate is made for coffee and milk alike — stir a tablespoon into an espresso for a quick mocha, or build a café-style drink on top of it.',
  },
  {
    q: 'How do I make it less sweet?',
    a: 'Use a little less mix and top up with hot milk, then finish with grated 70% dark chocolate and a pinch of flaky salt to balance the sweetness.',
  },
  {
    q: 'Do I really need a whisk?',
    a: (
      <>
        A fork or spoon works in a pinch, but a whisk is what gives you froth. Have three Rooveka
        pack codes? You can unlock our Coffee Whisker free on the{' '}
        <Link to="/rewards" className="font-semibold text-accent underline-offset-2 hover:underline cursor-pointer">
          Rewards page
        </Link>
        .
      </>
    ),
  },
]

function SteamMug() {
  return (
    <svg
      viewBox="0 0 120 120"
      className="h-36 w-36 text-[#D9B871] sm:h-44 sm:w-44"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path className="rvk-steam rvk-steam-1" d="M42 46c-3-3 3-6 0-9s3-6 0-9" />
      <path className="rvk-steam rvk-steam-2" d="M56 44c-3-3 3-6 0-9s3-6 0-9" />
      <path className="rvk-steam rvk-steam-3" d="M70 46c-3-3 3-6 0-9s3-6 0-9" />
      <path d="M32 56h48v24a14 14 0 0 1-14 14H46a14 14 0 0 1-14-14V56Z" />
      <path d="M80 62h6a9 9 0 0 1 0 18h-6" />
      <path d="M32 56h48" />
    </svg>
  )
}

export function HotChocolateGuidePage() {
  const { products } = useCatalog()
  const { freeShippingThreshold, loading: settingsLoading } = useSettings()
  const [openFaq, setOpenFaq] = useState<number | null>(0)

  const product =
    products.find((p) => p.slug === 'hot-chocolate' || p.id === 'hot-chocolate-985e77') ??
    products.find((p) => p.category === 'Hot Chocolate')
  const size = product?.sizes[0]
  const shopHref = product ? `/product/${product.slug || product.id}` : '/product/hot-chocolate'

  const ctaLine = size
    ? `Rooveka Hot Chocolate — ${formatINR(size.price)} for the ${size.label} pack, ready to whisk into your first cup.`
    : 'Rooveka Hot Chocolate, single-origin Andhra cocoa — ready to whisk into your first cup.'

  return (
    <div>
      <style>{`
        @keyframes rvk-steam {
          0% { opacity: 0.2; transform: translateY(3px); }
          50% { opacity: 0.95; transform: translateY(-3px); }
          100% { opacity: 0.2; transform: translateY(3px); }
        }
        .rvk-steam { animation: rvk-steam 3s ease-in-out infinite; }
        .rvk-steam-1 { animation-delay: 0s; }
        .rvk-steam-2 { animation-delay: 0.9s; }
        .rvk-steam-3 { animation-delay: 1.8s; }
      `}</style>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-line/60 bg-gradient-to-b from-[#F7F3EC] to-surface">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:px-8 lg:py-20">
          <div>
            <h1 className="text-4xl text-primary sm:text-5xl lg:text-6xl">
              Hot chocolate, done properly.
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-ink">
              Single-origin Andhra cocoa and hot milk, turned into a glossy, molten cup in five
              unhurried steps — with the exact quantities, and how to tune it thicker, creamier or
              lighter.
            </p>

            <ul className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm font-medium text-ink">
              <li className="flex items-center gap-2">
                <Clock size={17} className="text-accent" aria-hidden="true" />5 minutes
              </li>
              <li className="flex items-center gap-2">
                <User size={17} className="text-accent" aria-hidden="true" />Serves 1
              </li>
              <li className="flex items-center gap-2">
                <Fire size={17} className="text-accent" aria-hidden="true" />
                Stovetop or microwave
              </li>
            </ul>

            <div className="mt-8 flex flex-wrap gap-4">
              <Link to={shopHref} className="btn-primary">
                <ShoppingBag size={16} aria-hidden="true" /> Shop Hot Chocolate
              </Link>
              <a href="#steps" className="btn-ghost">
                Jump to the steps <ArrowRight size={16} aria-hidden="true" />
              </a>
            </div>

            {!settingsLoading && (
              <p className="mt-6 text-sm font-medium text-muted-ink">
                Free shipping on orders above ₹{freeShippingThreshold}
              </p>
            )}
          </div>

          <div className="relative mb-6 sm:mb-0">
            <div className="card overflow-hidden shadow-xl">
              {product ? (
                <ProductMedia
                  images={product.images}
                  name={product.name}
                  bgTheme={product.bgTheme}
                  imageTag={product.imageTag}
                  className="aspect-[4/5] sm:aspect-[4/3] lg:aspect-[4/5]"
                  variant="hero"
                />
              ) : (
                <div className="flex aspect-[4/5] items-center justify-center bg-gradient-to-br from-[#F5EFE4] via-[#EDE2CF] to-[#E0D2B8] sm:aspect-[4/3] lg:aspect-[4/5]">
                  <span className="font-display text-[7rem] leading-none text-primary/20 select-none">
                    R
                  </span>
                </div>
              )}
            </div>
            {product && size && (
              <div className="glass absolute -bottom-5 -left-4 hidden rounded-xl px-5 py-4 shadow-lg sm:block">
                <p className="text-xs font-semibold uppercase tracking-widest text-accent">
                  {product.name}
                </p>
                <p className="font-display text-2xl text-primary">{formatINR(size.price)}</p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Recipe: sticky ingredients + steps */}
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[320px_1fr] lg:gap-14 lg:px-8">
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="card p-6">
            <h2 className="text-2xl text-primary">What you&rsquo;ll need</h2>

            <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-muted-ink">
              For one cup
            </p>
            <ul className="mt-2">
              {INGREDIENTS.map((item) => (
                <li
                  key={item.name}
                  className="flex items-baseline justify-between gap-3 border-b border-line/60 py-2.5 text-sm last:border-b-0"
                >
                  <span className="text-ink">{item.name}</span>
                  <span className="shrink-0 font-semibold text-primary">{item.amount}</span>
                </li>
              ))}
            </ul>

            <div className="mt-4 rounded-lg bg-accent-soft p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-primary">
                <Drop size={16} className="text-accent" aria-hidden="true" />200 ml milk per cup
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-ink">
                Dairy gives the creamiest cup; oat and other plant milks work too.
              </p>
            </div>

            {product && product.ingredients.length > 0 && (
              <div className="mt-5">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-ink">
                  In the mix
                </p>
                <ul className="mt-2 space-y-1 text-sm text-muted-ink">
                  {product.ingredients.map((ingredient) => (
                    <li key={ingredient}>{ingredient}</li>
                  ))}
                </ul>
              </div>
            )}

            <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-muted-ink">
              Equipment
            </p>
            <ul className="mt-2 space-y-2">
              {EQUIPMENT.map((item) => (
                <li key={item} className="flex gap-2.5 text-sm text-muted-ink">
                  <Check size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>

            <Link to={shopHref} className="btn-primary mt-6 w-full">
              <ShoppingBag size={16} aria-hidden="true" /> Shop Hot Chocolate
            </Link>
          </div>
        </aside>

        <div className="min-w-0 space-y-16">
          {/* Steps */}
          <section id="steps" className="scroll-mt-24">
            <SectionHeading
              title="Five steps, about five minutes"
              subtitle="Warm it, don’t boil it — constant stirring is what keeps the cup glossy."
            />
            <ol className="mt-8">
              {STEPS.map((step, index) => (
                <li
                  key={step.title}
                  className="grid grid-cols-[76px_1fr] gap-4 border-t border-line/60 py-7 first:border-t-0 first:pt-0 sm:grid-cols-[112px_1fr] sm:gap-7"
                >
                  <div className="flex aspect-square items-center justify-center rounded-xl bg-accent-soft p-4">
                    {step.art}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-3">
                      <span className="font-display text-3xl leading-none text-accent sm:text-4xl">
                        {index + 1}
                      </span>
                      <h3 className="text-xl text-primary sm:text-2xl">{step.title}</h3>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-muted-ink sm:text-base">
                      {step.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {/* Tips */}
          <section>
            <SectionHeading
              title="Tune it to your taste"
              subtitle="Three dials — thickness, richness and length. Move one at a time."
            />
            <div className="card mt-8 grid divide-y divide-line/60 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
              {TIPS.map((tip) => (
                <div key={tip.title} className="p-6 sm:p-7">
                  <h3 className="text-xl text-primary">{tip.title}</h3>
                  <ul className="mt-3 space-y-2.5">
                    {tip.points.map((point) => (
                      <li key={point} className="flex gap-2.5 text-sm text-muted-ink">
                        <Check size={15} className="mt-0.5 shrink-0 text-accent" aria-hidden="true" />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>

          {/* Serving suggestions */}
          <section>
            <SectionHeading
              title="Serving suggestions"
              subtitle="Finish the cup while the surface is still hot — toppings cling best to fresh foam."
            />
            <div className="card mt-8 grid gap-8 p-6 sm:p-8 lg:grid-cols-2">
              <div>
                <h3 className="text-lg text-primary">Pair it with</h3>
                <ul className="mt-3 space-y-3">
                  {PAIRS.map((pair) => (
                    <li key={pair} className="flex gap-2.5 text-sm text-muted-ink">
                      <CaretRight size={14} className="mt-1 shrink-0 text-accent" aria-hidden="true" />
                      <span>{pair}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="lg:border-l lg:border-line/60 lg:pl-8">
                <h3 className="text-lg text-primary">Optional toppings</h3>
                <div className="mt-3 flex flex-wrap gap-2">
                  {TOPPINGS.map((topping) => (
                    <span
                      key={topping}
                      className="chip border border-line bg-surface text-muted-ink"
                    >
                      {topping}
                    </span>
                  ))}
                </div>
                <p className="mt-4 text-xs text-muted-ink">
                  Add them right after pouring, while the foam is still settling.
                </p>
              </div>
            </div>
          </section>

          {/* FAQ */}
          <section>
            <SectionHeading title="Questions, answered" />
            <div className="mt-8 border-t border-line/60">
              {FAQS.map((faq, index) => {
                const open = openFaq === index
                const buttonId = `hot-choc-faq-button-${index}`
                const panelId = `hot-choc-faq-panel-${index}`
                return (
                  <div key={faq.q} className="border-b border-line/60">
                    <h3>
                      <button
                        type="button"
                        id={buttonId}
                        aria-expanded={open}
                        aria-controls={panelId}
                        onClick={() => setOpenFaq(open ? null : index)}
                        className="flex w-full cursor-pointer items-center justify-between gap-4 py-5 text-left transition duration-200 hover:text-accent"
                      >
                        <span className="font-semibold text-ink">{faq.q}</span>
                        <CaretDown
                          size={16}
                          className={`shrink-0 text-accent transition-transform duration-200 ${
                            open ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </h3>
                    {open && (
                      <div
                        id={panelId}
                        role="region"
                        aria-labelledby={buttonId}
                        className="pb-5 pr-8 text-sm leading-relaxed text-muted-ink"
                      >
                        {faq.a}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Shop CTA */}
      <section className="bg-primary text-primary-ink">
        <div className="mx-auto flex max-w-7xl flex-col items-start gap-10 px-4 py-16 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
          <div className="max-w-2xl">
            <h2 className="text-3xl sm:text-4xl">Your next cup is five minutes away.</h2>
            <p className="mt-3 text-white/70">{ctaLine}</p>
            <div className="mt-7 flex flex-wrap items-center gap-5">
              <Link to={shopHref} className="btn-primary">
                <ShoppingBag size={16} aria-hidden="true" /> Shop Hot Chocolate
              </Link>
              {!settingsLoading && (
                <span className="text-sm font-medium text-white/70">
                  Free shipping above ₹{freeShippingThreshold}
                </span>
              )}
            </div>
          </div>
          <SteamMug />
        </div>
      </section>
    </div>
  )
}
