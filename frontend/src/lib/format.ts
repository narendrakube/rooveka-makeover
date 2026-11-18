export const formatINR = (value: number): string =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value)

export const cartItemKey = (productId: string, sizeLabel: string): string =>
  `${productId}::${sizeLabel}`

export const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

export const isValidIndianPin = (value: string): boolean => /^\d{6}$/.test(value)

export const isValidPhone = (value: string): boolean => /^\d{10}$/.test(value.replace(/\D/g, ''))

/** "01 Oct 2026" — matches the `d M Y` strings the PHP API returns. */
export const formatDate = (value: string | null | undefined): string => {
  if (!value) return '—'
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** "01 Oct 2026, 08:36 PM" — matches the `d M Y, h:i A` strings the PHP API returns. */
export const formatDateTime = (value: string | null | undefined): string => {
  if (!value) return '—'
  const date = new Date(value.includes('T') ? value : value.replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return value
  return `${formatDate(value)}, ${date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })}`
}
