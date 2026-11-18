export interface ProductSize {
  label: string
  price: number
  isPopular: boolean
}

export interface Product {
  id: string
  name: string
  slug: string
  subtitle: string | null
  shortDescription: string | null
  fullDescription: string | null
  cocoaPercentage: number | null
  category: string | null
  categoryId?: number | null
  bgTheme: string | null
  imageTag: string | null
  sizes: ProductSize[]
  ingredients: string[]
  tastingNotes: string[]
  images: string[]
  imageList?: AdminImage[] | null
  discountPrice: number | null
  stockQuantity: number
  sku: string | null
  status: string
  tags: string[]
}

export interface AdminImage {
  id: number
  url: string
  isPrimary: boolean
}

export interface Category {
  id: number
  name: string
  slug: string
}

export interface Settings {
  currency_symbol?: string
  flat_shipping_fee?: string
  free_shipping_threshold?: string
  [key: string]: string | undefined
}

export interface CartItem {
  productId: string
  name: string
  sizeLabel: string
  price: number
  quantity: number
  imageTag: string | null
  images: string[]
  maxStock: number
}

export interface OrderItem {
  id: string
  productId: string
  name: string
  selectedSize: string
  price: number
  quantity: number
  imageTag: string | null
}

export type OrderStatus = 'Pending' | 'Dispatched' | 'Delivered' | 'Cancelled'

export interface Order {
  orderId: string
  createdAt: string
  customerName: string
  email: string
  phone: string
  address: string
  city: string
  pincode: string
  state: string
  paymentMethod: string
  subtotal: number
  shippingCost: number
  totalAmount: number
  status: OrderStatus
  items: OrderItem[]
}

export interface AuthUser {
  id: number
  name: string
  email: string
  role: string
  shopName?: string | null
}

export interface AuthResponse {
  success: boolean
  user: AuthUser
  token: string
}

export interface RewardProgram {
  programId: number
  programName: string
  productId: string
  productName: string
  subtitle: string | null
  imageTag: string | null
  category: string | null
  requiredQuantity: number
  rewardName: string
  rewardDescription: string | null
  description: string | null
  codesEntered: number
  hasActiveReward: boolean
}

export type RedemptionStatus =
  | 'qualified'
  | 'pending_choice'
  | 'pending_fulfillment'
  | 'fulfilled'
  | 'redeemed'
  | 'cancelled'
  | 'expired'

export interface Redemption {
  id: number
  redemptionUid: string
  programName: string
  rewardProductName: string
  rewardDescription: string | null
  customerRewardCode: string
  shopVerificationCode: string | null
  fulfillmentType: 'delivery' | 'shop_collection' | null
  status: RedemptionStatus
  createdAt: string
}

export interface RewardEarned {
  redemptionUid: string
  programName: string
  rewardProduct: string
  customerRewardCode: string
  rewardCart: { productId: string; name: string; price: number; sizeLabel: string }
  requiredCodes: number
  submittedCodes: number
}

export interface RedeemResponse {
  success: boolean
  processed: { code: string; product: string; status: string }[]
  errors: { code: string; error: string }[]
  rewardsEarned: RewardEarned[]
  warnings: string[]
  message: string
}

export interface RedeemHistoryResponse {
  redemptions: Redemption[]
  totalCodesEntered: number
  total: number
}

export interface CreateOrderPayload {
  customerName: string
  email: string
  phone: string
  address: string
  city: string
  pincode: string
  state: string
  paymentMethod: 'upi' | 'card' | 'cod'
  subtotal: number
  shippingCost: number
  totalAmount: number
  items: {
    productId: string
    name: string
    selectedSize: string
    quantity: number
    price: number
    imageTag?: string | null
  }[]
}

/* ── Admin: inventory ─────────────────────────────────────────────────────── */

export type StockState = 'in' | 'low' | 'out'

export interface InventoryItem {
  id: number
  itemType: 'product' | 'gift'
  itemId: string
  name: string
  category: string
  imageTag: string
  status: string
  stockQty: number
  lowStockThreshold: number
  isLowStock: boolean
  stockState: StockState
  sold: number
  delivered: number
  remaining: number
  updatedAt: string
}

export interface InventorySummary {
  totalStock: number
  totalSold: number
  totalDelivered: number
  inStock: number
  lowStock: number
  outOfStock: number
  alerts: InventoryItem[]
}

export interface InventoryResponse {
  items: InventoryItem[]
  summary: InventorySummary
}

/* ── Admin: prices ────────────────────────────────────────────────────────── */

export interface PriceSize {
  label: string
  price: number
  isPopular: boolean
}

export interface PriceProduct {
  id: string
  name: string
  status: string
  category: string | null
  discountPrice: number | null
  sizes: PriceSize[]
}

export interface PriceHistoryEntry {
  id: number
  productId: string
  productName: string
  sizeLabel: string
  oldPrice: number
  newPrice: number
  source: string
  createdAt: string
}

export interface PricesResponse {
  products: PriceProduct[]
  history: PriceHistoryEntry[]
}

/* ── Admin: customers ─────────────────────────────────────────────────────── */

export type CustomerStatus = 'active' | 'disabled' | 'guest'

export interface AdminCustomer {
  id: number | null
  kind: 'account' | 'guest'
  name: string
  email: string
  phone: string
  isActive: boolean | null
  status: CustomerStatus
  joinedAt: string
  lastLoginAt: string
  orderCount: number
  totalSpent: number
  lastOrderAt: string
  rewardCount: number
}

export interface CustomerSummary {
  total: number
  active: number
  disabled: number
  guests: number
  withOrders: number
  revenue: number
}

export interface CustomersResponse {
  customers: AdminCustomer[]
  summary: CustomerSummary
  total: number
  page: number
  limit: number
}

/* ── Admin: rewards ───────────────────────────────────────────────────────── */

export interface AdminRewardProgram {
  id: number
  name: string
  description: string | null
  triggerProductId: string | null
  triggerProductName: string
  requiredQuantity: number
  rewardProductName: string
  rewardDescription: string | null
  expiryDate: string | null
  maxTotalRedemptions: number | null
  currentRedemptions: number
  isActive: boolean
  createdAt: string
}

export interface RewardProgramsResponse {
  programs: AdminRewardProgram[]
  total: number
  page: number
  limit: number
}

export interface ProductCode {
  id: number
  code: string
  productId: string
  productName: string
  batchLabel: string | null
  status: string
  assignedCustomerId: number | null
  redeemedAt: string | null
  expiresAt: string | null
  createdAt: string
}

export interface ProductCodesResponse {
  codes: ProductCode[]
  batches: string[]
  total: number
  page: number
  limit: number
}

export interface AdminRedemption {
  id: number
  redemptionUid: string
  customerId: number
  customerName: string
  customerEmail: string
  rewardProgramId: number
  programName: string
  rewardProductName: string
  customerRewardCode: string
  shopVerificationCode: string | null
  fulfillmentType: string | null
  status: RedemptionStatus | string
  shopName: string
  verifiedAt: string | null
  handoverAt: string | null
  createdAt: string
}

export interface AdminRedemptionsResponse {
  redemptions: AdminRedemption[]
  total: number
  page: number
  limit: number
}

export type GiftPoolStatus = 'active' | 'inactive' | 'expired'

export interface GiftPoolCode {
  id: number
  code: string
  productId: string | null
  productName: string
  status: GiftPoolStatus
  customerName: string
  customerEmail: string
  enteredAt: string
  expiresAt: string
  createdAt: string
}

export interface GiftPoolResponse {
  codes: GiftPoolCode[]
  counts: { active: number; inactive: number; expired: number; total: number }
  products: { id: string; name: string }[]
  total: number
  page: number
  limit: number
}

export interface RewardsStatsResponse {
  programs: { total: number; active: number }
  codes: { total: number; active: number; redeemed: number; expired: number; cancelled: number }
  redemptions: {
    total: number
    qualified: number
    pendingChoice: number
    pendingFulfillment: number
    fulfilled: number
    redeemed: number
    cancelled: number
    expired: number
    deliveryCount: number
    shopCount: number
  }
  shop: { total: number; completed: number; pending: number }
  filterOptions: {
    products: { id: string; name: string }[]
    programs: { id: number; name: string }[]
  }
  recentActivity: {
    id: number
    action: string
    entityType: string
    entityId: number | null
    userName: string
    details: Record<string, unknown> | null
    createdAt: string
  }[]
}
