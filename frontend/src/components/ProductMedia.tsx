import { useState } from 'react'
import { imageUrl } from '../lib/api'

interface ProductMediaProps {
  images: string[]
  name: string
  bgTheme?: string | null
  imageTag?: string | null
  className?: string
  /** Larger art shows the display initial, smaller shows nothing */
  variant?: 'card' | 'hero'
}

function themeClasses(bgTheme: string | null | undefined): {
  wrapper: string
  initial: string
  tag: string
} {
  const theme = (bgTheme ?? '').toLowerCase()
  if (theme.includes('cream') || theme.includes('beige') || theme.includes('light')) {
    return {
      wrapper: 'bg-gradient-to-br from-[#F5EFE4] via-[#EDE2CF] to-[#E0D2B8] text-primary',
      initial: 'text-primary/25',
      tag: 'text-primary/60 border-primary/20',
    }
  }
  if (theme.includes('dark') || theme.includes('cocoa') || theme.includes('brown')) {
    return {
      wrapper: 'bg-gradient-to-br from-[#3B2F27] via-[#241B16] to-[#120D0A] text-[#E9DFD3]',
      initial: 'text-[#E9DFD3]/25',
      tag: 'text-[#E9DFD3]/70 border-[#E9DFD3]/25',
    }
  }
  return {
    wrapper: 'bg-gradient-to-br from-[#2A211C] via-[#1A1411] to-[#0F0B09] text-[#E9DFD3]',
    initial: 'text-[#E9DFD3]/25',
    tag: 'text-[#E9DFD3]/70 border-[#E9DFD3]/25',
  }
}

/**
 * Product artwork. Falls back to a themed monogram panel when the product has
 * no uploaded images (original catalogue rows only carry imageTag/bgTheme —
 * API_INTEGRATION_MAP.md F4).
 */
export function ProductMedia({
  images,
  name,
  bgTheme,
  imageTag,
  className = 'aspect-[4/5]',
  variant = 'card',
}: ProductMediaProps) {
  const [failed, setFailed] = useState(false)
  const theme = themeClasses(bgTheme)
  const src = images.length > 0 && !failed ? imageUrl(images[0]) : null

  return (
    <div
      className={`relative overflow-hidden ${theme.wrapper} ${className}`}
      aria-hidden={src ? undefined : 'true'}
    >
      {src ? (
        <img
          src={src}
          alt={name}
          loading="lazy"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-4 text-center">
          <span
            className={`font-display leading-none select-none ${
              variant === 'hero' ? 'text-[7rem]' : 'text-[4.5rem]'
            } ${theme.initial}`}
          >
            {name.trim().charAt(0).toUpperCase() || 'R'}
          </span>
          {imageTag ? (
            <span className={`chip border ${theme.tag}`}>{imageTag}</span>
          ) : null}
        </div>
      )}
    </div>
  )
}
