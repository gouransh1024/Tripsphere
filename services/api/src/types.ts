export type UserRole = 'traveler' | 'property_manager' | 'support_agent' | 'admin';
export type HoldStatus = 'ACTIVE' | 'CONVERTED' | 'EXPIRED' | 'RELEASED';
export type ReservationStatus =
  | 'PENDING_PAYMENT'
  | 'CONFIRMED'
  | 'PAYMENT_FAILED'
  | 'CANCELLED'
  | 'REFUNDED'
  | 'CHECKED_IN'
  | 'COMPLETED';
export type PaymentStatus = 'INITIATED' | 'SUCCEEDED' | 'FAILED' | 'REFUND_PENDING' | 'REFUNDED';
export type RefundStatus = 'PENDING' | 'PROCESSED' | 'FAILED';
export type NotificationStatus = 'QUEUED' | 'SENT' | 'FAILED' | 'DEAD_LETTER';
export type PolicyCode = 'FLEX_48' | 'MOD_72' | 'STRICT_NONREF';

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  createdAt: string;
}

export interface RefreshTokenRecord {
  jti: string;
  userId: string;
  expiresAt: string;
  revokedAt?: string;
  replacedByJti?: string;
}

export interface CancellationPolicy {
  code: PolicyCode;
  name: string;
  description: string;
  freeCancelHoursBefore: number;
  lateFeePercent: number;
  noShowFeePercent: number;
}

export interface Property {
  id: string;
  managerId: string;
  slug: string;
  name: string;
  destination: string;
  city: string;
  country: string;
  countryCode: string;
  address: string;
  timezone: string;
  latitude: number;
  longitude: number;
  starRating: number;
  reviewScore: number;
  reviewCount: number;
  description: string;
  tagline: string;
  amenities: string[];
  imageUrls: string[];
  propertyType: 'hotel' | 'boutique' | 'villa' | 'lodge';
  cancellationPolicyCode: PolicyCode;
  isPublished: boolean;
  createdAt: string;
}

export interface RoomType {
  id: string;
  propertyId: string;
  code: string;
  name: string;
  description: string;
  bedType: string;
  areaSqm: number;
  maxOccupancy: number;
  totalUnits: number;
  basePrice: number;
  currency: string;
  amenities: string[];
}

export interface RatePlan {
  id: string;
  roomTypeId: string;
  code: string;
  name: string;
  multiplier: number;
  includesBreakfast: boolean;
  isRefundable: boolean;
  discountPercent: number;
  minNights: number;
}

export interface InventoryDay {
  roomTypeId: string;
  date: string; // YYYY-MM-DD property-local calendar date
  totalUnits: number;
  availableUnits: number;
  heldUnits: number;
  reservedUnits: number;
  isClosed: boolean;
}

export interface InventoryHold {
  id: string;
  userId: string;
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  roomsCount: number;
  guestsCount: number;
  status: HoldStatus;
  expiresAt: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GuestInfo {
  fullName: string;
  email?: string;
  isPrimary: boolean;
  ageCategory: 'adult' | 'child';
}

export interface Reservation {
  id: string;
  bookingReference: string;
  holdId?: string;
  userId: string;
  propertyId: string;
  roomTypeId: string;
  ratePlanId: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  roomsCount: number;
  guestsCount: number;
  currency: string;
  subtotalAmount: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  cancellationFee: number;
  refundAmount: number;
  status: ReservationStatus;
  guests: GuestInfo[];
  specialRequests?: string;
  idempotencyKey?: string;
  cancelledAt?: string;
  cancellationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PaymentRecord {
  id: string;
  reservationId: string;
  provider: string;
  providerIntentId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  failureReason?: string;
  idempotencyKey?: string;
  createdAt: string;
  updatedAt: string;
}

export interface RefundRecord {
  id: string;
  paymentId: string;
  reservationId: string;
  providerRefundId: string;
  amount: number;
  currency: string;
  reason: string;
  status: RefundStatus;
  createdAt: string;
}

export interface WebhookEventRecord {
  id: string;
  provider: string;
  providerEventId: string;
  eventType: string;
  payloadSha256: string;
  signatureValid: boolean;
  processedAt?: string;
  processingError?: string;
  receivedAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  reservationId?: string;
  channel: 'email' | 'sms' | 'in_app';
  template: string;
  subject: string;
  bodyPreview: string;
  status: NotificationStatus;
  attempts: number;
  lastError?: string;
  createdAt: string;
  sentAt?: string;
}

export interface AuditLogRecord {
  id: string;
  actorUserId?: string;
  entityType: string;
  entityId: string;
  action: string;
  requestId?: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}
