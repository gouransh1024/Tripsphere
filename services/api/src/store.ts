import crypto from 'node:crypto';
import { hashPassword } from './security';
import {
  AuditLogRecord,
  CancellationPolicy,
  InventoryDay,
  InventoryHold,
  NotificationRecord,
  PaymentRecord,
  Property,
  RatePlan,
  RefreshTokenRecord,
  RefundRecord,
  Reservation,
  RoomType,
  User,
  WebhookEventRecord,
} from './types';
import { addDays, todayIsoDate } from './utils/dates';
import { AsyncMutex } from './utils/core';

export class TripSphereStore {
  public readonly mutex = new AsyncMutex();

  public users = new Map<string, User>();
  public refreshTokens = new Map<string, RefreshTokenRecord>();
  public policies = new Map<string, CancellationPolicy>();
  public properties = new Map<string, Property>();
  public roomTypes = new Map<string, RoomType>();
  public ratePlans = new Map<string, RatePlan>();
  public inventory = new Map<string, InventoryDay>(); // key: `${roomTypeId}:${YYYY-MM-DD}`
  public holds = new Map<string, InventoryHold>();
  public reservations = new Map<string, Reservation>();
  public payments = new Map<string, PaymentRecord>();
  public refunds = new Map<string, RefundRecord>();
  public webhookEvents = new Map<string, WebhookEventRecord>();
  public notifications = new Map<string, NotificationRecord>();
  public auditLogs: AuditLogRecord[] = [];

  constructor() {
    this.seed();
  }

  public invKey(roomTypeId: string, date: string): string {
    return `${roomTypeId}:${date}`;
  }

  public reset(): void {
    this.users.clear();
    this.refreshTokens.clear();
    this.policies.clear();
    this.properties.clear();
    this.roomTypes.clear();
    this.ratePlans.clear();
    this.inventory.clear();
    this.holds.clear();
    this.reservations.clear();
    this.payments.clear();
    this.refunds.clear();
    this.webhookEvents.clear();
    this.notifications.clear();
    this.auditLogs = [];
    this.seed();
  }

  public recordAudit(entry: Omit<AuditLogRecord, 'id' | 'createdAt'>): void {
    this.auditLogs.push({
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      ...entry,
    });
  }

  private seed(): void {
    const now = new Date().toISOString();

    // 1. Policies
    const policies: CancellationPolicy[] = [
      {
        code: 'FLEX_48',
        name: 'Flexible 48h',
        description: 'Free cancellation up to 48 hours before check-in. 25% fee thereafter.',
        freeCancelHoursBefore: 48,
        lateFeePercent: 25,
        noShowFeePercent: 100,
      },
      {
        code: 'MOD_72',
        name: 'Moderate 72h',
        description: 'Free cancellation up to 72 hours before check-in. 50% fee thereafter.',
        freeCancelHoursBefore: 72,
        lateFeePercent: 50,
        noShowFeePercent: 100,
      },
      {
        code: 'STRICT_NONREF',
        name: 'Non-Refundable Saver',
        description: 'Lowest rate available. 100% fee on cancellation after booking.',
        freeCancelHoursBefore: 0,
        lateFeePercent: 100,
        noShowFeePercent: 100,
      },
    ];
    policies.forEach((p) => this.policies.set(p.code, p));

    // 2. Demo Users (synthetic only)
    const users: User[] = [
      {
        id: 'u-traveler-1',
        email: 'traveler@tripsphere.demo',
        fullName: 'Aarav Mehta',
        phone: '+1-555-0101',
        passwordHash: hashPassword('Traveler123!'),
        role: 'traveler',
        isActive: true,
        createdAt: now,
      },
      {
        id: 'u-traveler-2',
        email: 'maya@tripsphere.demo',
        fullName: 'Maya Kapoor',
        phone: '+1-555-0102',
        passwordHash: hashPassword('Traveler123!'),
        role: 'traveler',
        isActive: true,
        createdAt: now,
      },
      {
        id: 'u-manager-1',
        email: 'manager@tripsphere.demo',
        fullName: 'Elena Rossi',
        phone: '+39-055-0199',
        passwordHash: hashPassword('Manager123!'),
        role: 'property_manager',
        isActive: true,
        createdAt: now,
      },
      {
        id: 'u-support-1',
        email: 'support@tripsphere.demo',
        fullName: 'Daniel Park',
        phone: '+1-555-0144',
        passwordHash: hashPassword('Support123!'),
        role: 'support_agent',
        isActive: true,
        createdAt: now,
      },
      {
        id: 'u-admin-1',
        email: 'admin@tripsphere.demo',
        fullName: 'Sophia Lin',
        phone: '+1-555-0199',
        passwordHash: hashPassword('Admin123!'),
        role: 'admin',
        isActive: true,
        createdAt: now,
      },
    ];
    users.forEach((u) => this.users.set(u.id, u));

    // 3. Curated Boutique Hospitality Properties
    const properties: Property[] = [
      {
        id: 'prop-olive-villa',
        managerId: 'u-manager-1',
        slug: 'tenuta-olivo-tuscany',
        name: 'Tenuta Olivo Estate',
        destination: 'Tuscany',
        city: 'Florence',
        country: 'Italy',
        countryCode: 'IT',
        address: 'Via delle Colline 18, 50125 Firenze',
        timezone: 'Europe/Rome',
        latitude: 43.7568,
        longitude: 11.2491,
        starRating: 5,
        reviewScore: 4.9,
        reviewCount: 412,
        tagline: 'Stone courtyards framed by century-old olive groves.',
        description:
          'A restored 17th-century Tuscan estate featuring hand-troweled lime walls, warm walnut suites, organic olive oil tastings, and panoramic hillside views just 15 minutes from central Florence.',
        amenities: ['Spa', 'Pool', 'WiFi', 'Breakfast', 'Vineyard Tours', 'Airport Transfer'],
        imageUrls: [
          'https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1582719508461-905c673771fd?auto=format&fit=crop&w=1200&q=80',
        ],
        propertyType: 'villa',
        cancellationPolicyCode: 'FLEX_48',
        isPublished: true,
        createdAt: now,
      },
      {
        id: 'prop-cedar-kyoto',
        managerId: 'u-manager-1',
        slug: 'arashiyama-cedar-ryokan',
        name: 'Arashiyama Cedar Sanctuary',
        destination: 'Kyoto',
        city: 'Kyoto',
        country: 'Japan',
        countryCode: 'JP',
        address: '12 Sagatenryuji, Ukyo Ward, Kyoto',
        timezone: 'Asia/Tokyo',
        latitude: 35.0116,
        longitude: 135.6761,
        starRating: 5,
        reviewScore: 4.95,
        reviewCount: 289,
        tagline: 'Hinoki baths, smoked cedar beams, and moss garden stillness.',
        description:
          'An intimate sanctuary crafted from aromatic cedar and charcoal basalt, offering private open-air onsen baths, kaiseki breakfasts, and serene bamboo-grove trails.',
        amenities: ['Onsen Spa', 'WiFi', 'Breakfast', 'Tea Lounge', 'Garden', 'Concierge'],
        imageUrls: [
          'https://images.unsplash.com/photo-1542314831-068cd1dbfeeb?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1520250497591-112f2f40a3f4?auto=format&fit=crop&w=1200&q=80',
        ],
        propertyType: 'boutique',
        cancellationPolicyCode: 'MOD_72',
        isPublished: true,
        createdAt: now,
      },
      {
        id: 'prop-umber-marrakech',
        managerId: 'u-manager-1',
        slug: 'riad-saffron-umber',
        name: 'Riad Saffron & Umber',
        destination: 'Marrakech',
        city: 'Marrakech',
        country: 'Morocco',
        countryCode: 'MA',
        address: 'Derb Sidi Bouamar 44, Medina',
        timezone: 'Africa/Casablanca',
        latitude: 31.6295,
        longitude: -7.9811,
        starRating: 4.5,
        reviewScore: 4.82,
        reviewCount: 198,
        tagline: 'Warm terracotta plasterwork and rooftop olive-tree dining.',
        description:
          'Tucked inside the historic medina, Riad Saffron & Umber balances quiet plunge pools, handwoven brass lanterns, and Atlas Mountain sunsets from the cedar terrace.',
        amenities: ['Pool', 'Spa', 'WiFi', 'Breakfast', 'Rooftop Dining', 'Hammam'],
        imageUrls: [
          'https://images.unsplash.com/photo-1551882547-ff40c63fe5fa?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=1200&q=80',
        ],
        propertyType: 'boutique',
        cancellationPolicyCode: 'FLEX_48',
        isPublished: true,
        createdAt: now,
      },
      {
        id: 'prop-timber-udaipur',
        managerId: 'u-manager-1',
        slug: 'aravalli-timber-house',
        name: 'Aravalli Timber House',
        destination: 'Udaipur',
        city: 'Udaipur',
        country: 'India',
        countryCode: 'IN',
        address: 'Fateh Sagar Ridge Road 9, Udaipur',
        timezone: 'Asia/Kolkata',
        latitude: 24.5937,
        longitude: 73.6815,
        starRating: 5,
        reviewScore: 4.88,
        reviewCount: 254,
        tagline: 'Heritage teak balconies overlooking mist-draped lakes.',
        description:
          'Blending Rajasthani sandstone craft with contemporary olive-and-espresso minimalism, each suite frames sweeping views of the Aravalli hills and tranquil evening waters.',
        amenities: ['Pool', 'Spa', 'WiFi', 'Breakfast', 'Lake View', 'Fine Dining'],
        imageUrls: [
          'https://images.unsplash.com/photo-1564501049412-61c2a3083791?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1584132967334-10e028bd69f7?auto=format&fit=crop&w=1200&q=80',
        ],
        propertyType: 'hotel',
        cancellationPolicyCode: 'FLEX_48',
        isPublished: true,
        createdAt: now,
      },
      {
        id: 'prop-moss-edinburgh',
        managerId: 'u-manager-1',
        slug: 'dean-moss-townhouse',
        name: 'Dean Moss Townhouse',
        destination: 'Edinburgh',
        city: 'Edinburgh',
        country: 'United Kingdom',
        countryCode: 'GB',
        address: '27 Circus Lane, Stockbridge, Edinburgh',
        timezone: 'Europe/London',
        latitude: 55.9571,
        longitude: -3.2089,
        starRating: 4.5,
        reviewScore: 4.74,
        reviewCount: 163,
        tagline: 'Georgian stone heritage with peat-fire library salons.',
        description:
          'Steps from the Water of Leith, this restored townhouse pairs espresso oak paneling, deep moss textiles, and a curated single-malt cellar for unhurried autumn escapes.',
        amenities: ['WiFi', 'Breakfast', 'Library Bar', 'Fireplace', 'Concierge'],
        imageUrls: [
          'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=1200&q=80',
        ],
        propertyType: 'hotel',
        cancellationPolicyCode: 'MOD_72',
        isPublished: true,
        createdAt: now,
      },
      {
        id: 'prop-oak-napa',
        managerId: 'u-manager-1',
        slug: 'oak-ridge-canyon-lodge',
        name: 'Oak Ridge Canyon Lodge',
        destination: 'Napa Valley',
        city: 'St. Helena',
        country: 'United States',
        countryCode: 'US',
        address: '1400 Meadowood Ridge, St. Helena, CA',
        timezone: 'America/Los_Angeles',
        latitude: 38.5052,
        longitude: -122.4694,
        starRating: 5,
        reviewScore: 4.91,
        reviewCount: 305,
        tagline: 'Black-steel pavilions nestled inside heritage oak groves.',
        description:
          'A quiet architectural lodge designed in blackened cedar, smoked oak, and olive linen. Includes wood-fired dining, heated saltwater pools, and private vineyard bikes.',
        amenities: ['Pool', 'Spa', 'WiFi', 'Parking', 'Vineyard Tours', 'Fitness Studio'],
        imageUrls: [
          'https://images.unsplash.com/photo-1445019980597-93fa8acb246c?auto=format&fit=crop&w=1200&q=80',
          'https://images.unsplash.com/photo-1596394516093-501ba68a0ba6?auto=format&fit=crop&w=1200&q=80',
        ],
        propertyType: 'lodge',
        cancellationPolicyCode: 'FLEX_48',
        isPublished: true,
        createdAt: now,
      },
    ];
    properties.forEach((p) => this.properties.set(p.id, p));

    // 4. Room Types (each property gets 2-3 rooms)
    const rooms: RoomType[] = [
      {
        id: 'rt-olivo-courtyard',
        propertyId: 'prop-olive-villa',
        code: 'OLV-CTY',
        name: 'Courtyard Olive Suite',
        description: 'King suite opening directly onto the fragrant olive courtyard.',
        bedType: '1 King Bed',
        areaSqm: 48,
        maxOccupancy: 3,
        totalUnits: 4,
        basePrice: 280,
        currency: 'USD',
        amenities: ['Private Patio', 'Rain Shower', 'Espresso Bar', 'Soaking Tub'],
      },
      {
        id: 'rt-olivo-villa',
        propertyId: 'prop-olive-villa',
        code: 'OLV-VLA',
        name: 'Hillside Vineyard Villa',
        description: 'Expansive two-room suite with stone fireplace and panoramic terrace.',
        bedType: '1 King Bed + Daybed',
        areaSqm: 82,
        maxOccupancy: 4,
        totalUnits: 2,
        basePrice: 460,
        currency: 'USD',
        amenities: ['Fireplace', 'Panoramic Terrace', 'Mini Cellar', 'Deep Tub'],
      },
      {
        id: 'rt-kyoto-hinoki',
        propertyId: 'prop-cedar-kyoto',
        code: 'KYT-HNK',
        name: 'Hinoki Cedar Suite',
        description: 'Tatami salon with private cedar soaking tub overlooking bamboo.',
        bedType: '1 King / 2 Futons',
        areaSqm: 54,
        maxOccupancy: 3,
        totalUnits: 3,
        basePrice: 390,
        currency: 'USD',
        amenities: ['Private Onsen', 'Garden View', 'Tea Set', 'Yukata Robes'],
      },
      {
        id: 'rt-kyoto-pavilion',
        propertyId: 'prop-cedar-kyoto',
        code: 'KYT-PVL',
        name: 'Bamboo Pavilion Reserve',
        description: 'Standalone blackened-cedar pavilion with indoor-outdoor thermal bath.',
        bedType: '1 King Bed',
        areaSqm: 90,
        maxOccupancy: 4,
        totalUnits: 1, // Deliberately 1 unit for easy concurrency / last-room testing!
        basePrice: 640,
        currency: 'USD',
        amenities: ['Open-Air Onsen', 'Private Garden', 'Butler Service', 'Kaiseki Table'],
      },
      {
        id: 'rt-marrakech-patio',
        propertyId: 'prop-umber-marrakech',
        code: 'MRK-PTO',
        name: 'Terracotta Patio Room',
        description: 'Hand-carved plaster archways opening to the citrus courtyard pool.',
        bedType: '1 Queen Bed',
        areaSqm: 34,
        maxOccupancy: 2,
        totalUnits: 5,
        basePrice: 175,
        currency: 'USD',
        amenities: ['Brass Lanterns', 'Wool Rugs', 'Rainfall Shower', 'Courtyard Access'],
      },
      {
        id: 'rt-marrakech-roof',
        propertyId: 'prop-umber-marrakech',
        code: 'MRK-ROF',
        name: 'Atlas Terrace Suite',
        description: 'Upper-level suite with private cedar pergola and Atlas views.',
        bedType: '1 King Bed',
        areaSqm: 58,
        maxOccupancy: 3,
        totalUnits: 2,
        basePrice: 270,
        currency: 'USD',
        amenities: ['Private Terrace', 'Fireplace', 'Hammam Kit', 'Minibar'],
      },
      {
        id: 'rt-udaipur-lake',
        propertyId: 'prop-timber-udaipur',
        code: 'UDP-LAK',
        name: 'Lakeview Teak Suite',
        description: 'Carved teak jharokha window seat facing calm sunset waters.',
        bedType: '1 King Bed',
        areaSqm: 52,
        maxOccupancy: 3,
        totalUnits: 4,
        basePrice: 230,
        currency: 'USD',
        amenities: ['Lake View', 'Sandstone Tub', 'Artisanal Tea', 'Balcony'],
      },
      {
        id: 'rt-edinburgh-salon',
        propertyId: 'prop-moss-edinburgh',
        code: 'EDI-SLN',
        name: 'Georgian Moss Room',
        description: 'High-ceilinged corner room with velvet seating and oak hearth.',
        bedType: '1 King Bed',
        areaSqm: 38,
        maxOccupancy: 2,
        totalUnits: 4,
        basePrice: 215,
        currency: 'USD',
        amenities: ['Cast Iron Tub', 'Whisky Tray', 'Espresso Machine', 'Wool Throws'],
      },
      {
        id: 'rt-napa-grove',
        propertyId: 'prop-oak-napa',
        code: 'NAP-GRV',
        name: 'Oak Grove Cabin',
        description: 'Glass-walled woodland cabin framed by coastal live oaks.',
        bedType: '1 King Bed',
        areaSqm: 60,
        maxOccupancy: 3,
        totalUnits: 3,
        basePrice: 410,
        currency: 'USD',
        amenities: ['Wood Stove', 'Outdoor Shower', 'Vineyard Bikes', 'Private Deck'],
      },
    ];
    rooms.forEach((r) => this.roomTypes.set(r.id, r));

    // 5. Rate Plans for every room type
    for (const r of rooms) {
      const plans: RatePlan[] = [
        {
          id: `rp-${r.id}-flex`,
          roomTypeId: r.id,
          code: 'FLEX',
          name: 'Flexible Room Only',
          multiplier: 1.0,
          includesBreakfast: false,
          isRefundable: true,
          discountPercent: 0,
          minNights: 1,
        },
        {
          id: `rp-${r.id}-bnb`,
          roomTypeId: r.id,
          code: 'BNB',
          name: 'Artisan Breakfast Included',
          multiplier: 1.12,
          includesBreakfast: true,
          isRefundable: true,
          discountPercent: 0,
          minNights: 1,
        },
        {
          id: `rp-${r.id}-saver`,
          roomTypeId: r.id,
          code: 'NONREF',
          name: 'Early Bird Non-Refundable',
          multiplier: 1.0,
          includesBreakfast: false,
          isRefundable: false,
          discountPercent: 12,
          minNights: 2,
        },
      ];
      plans.forEach((pl) => this.ratePlans.set(pl.id, pl));
    }

    // 6. Date-based inventory for next 120 days
    const base = todayIsoDate();
    for (const r of rooms) {
      for (let i = 0; i < 120; i++) {
        const d = addDays(base, i);
        this.inventory.set(this.invKey(r.id, d), {
          roomTypeId: r.id,
          date: d,
          totalUnits: r.totalUnits,
          availableUnits: r.totalUnits,
          heldUnits: 0,
          reservedUnits: 0,
          isClosed: false,
        });
      }
    }
  }
}

export const store = new TripSphereStore();
