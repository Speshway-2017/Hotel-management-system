import mongoose from 'mongoose';

/**
 * Checks if a string is a valid 24-character hexadecimal MongoDB ObjectId
 */
export const isObjectId = (val) => {
  if (!val) return false;
  const str = String(val).trim();
  return /^[0-9a-fA-F]{24}$/.test(str) && mongoose.Types.ObjectId.isValid(str);
};

/**
 * Builds a safe MongoDB query for looking up a booking by either:
 * - MongoDB `_id` (if valid 24-hex ObjectId)
 * - Booking human-readable reference `bookingId` (e.g. "BK-20101", "BK-10101", "BKG-2098")
 * 
 * NEVER includes `{ _id: id }` or `{ id: id }` if `id` is not an ObjectId,
 * preventing Mongoose `Cast to ObjectId failed for "BK-20101"` errors.
 */
export const buildBookingLookupQuery = (id) => {
  if (!id) return { bookingId: '__none__' };
  const str = String(id).trim();
  const cleanNum = str.replace(/^(BK|FOL|BKG)-/i, '');
  
  if (isObjectId(str)) {
    return {
      $or: [
        { _id: new mongoose.Types.ObjectId(str) },
        { bookingId: str }
      ]
    };
  }

  const candidates = Array.from(new Set([
    str,
    cleanNum,
    `BK-${cleanNum}`,
    `FOL-${cleanNum}`,
    `BKG-${cleanNum}`
  ])).filter(Boolean);

  if (isObjectId(cleanNum)) {
    return {
      $or: [
        { _id: new mongoose.Types.ObjectId(cleanNum) },
        ...candidates.map(c => ({ bookingId: c }))
      ]
    };
  }

  if (candidates.length === 1) {
    return { bookingId: candidates[0] };
  }

  return {
    $or: candidates.map(c => ({ bookingId: c }))
  };
};

/**
 * Formats a booking document/object so `id`, `_id`, and `bookingId` are always
 * consistently populated for frontend and mobile APIs.
 */
export const formatBooking = (b) => {
  if (!b) return null;
  const rawId = b._id ? b._id.toString() : (b.id ? b.id.toString() : '');
  const ref = b.bookingId || (rawId ? `BK-${rawId.slice(-5).toUpperCase()}` : 'BK-1001');
  return {
    ...(b.toObject ? b.toObject() : b),
    id: rawId || ref,
    _id: rawId || ref,
    bookingId: ref
  };
};

const collectUserIdVariants = (user) => {
  const variants = [];
  const seen = new Set();
  for (const raw of [user?._id, user?.id]) {
    if (!raw) continue;
    const str = String(raw).trim();
    if (!str || seen.has(str)) continue;
    seen.add(str);
    variants.push(str);
    if (isObjectId(str)) {
      variants.push(new mongoose.Types.ObjectId(str));
    }
  }
  return { variants, strSet: seen };
};

const normalizePhone10 = (val) => {
  const digits = String(val || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : '';
};

/**
 * Strictly determines whether a booking belongs to the authenticated guest user.
 * - Priority 1: Explicit guestId / userId match. If another guestId/userId is explicitly set, reject.
 * - Priority 2: Exact email / guestEmail match (when no conflicting user ID exists). If a different email is set, reject.
 * - Priority 3: 10-digit phone match ONLY for orphan walk-in bookings with no guestId, userId, or email attached.
 * - Never matches on guestName (prevents cross-account leaks across shared names or dummy phone numbers).
 */
export const isGuestBookingOwner = (booking, user) => {
  if (!booking || !user) return false;
  if (user.role === 'super-admin') return true;

  const { strSet: userIdSet } = collectUserIdVariants(user);
  const bGuestId = booking.guestId ? String(booking.guestId).trim() : '';
  const bUserId = booking.userId ? String(booking.userId).trim() : '';

  if ((bGuestId && userIdSet.has(bGuestId)) || (bUserId && userIdSet.has(bUserId))) {
    return true;
  }

  // If booking is explicitly owned by another user account, never fall back to email or phone
  if ((bGuestId && !userIdSet.has(bGuestId)) || (bUserId && !userIdSet.has(bUserId))) {
    return false;
  }

  const userEmail = String(user.email || '').toLowerCase().trim();
  const bEmails = [booking.email, booking.guestEmail]
    .map((e) => String(e || '').toLowerCase().trim())
    .filter(Boolean);

  if (bEmails.length > 0) {
    return Boolean(userEmail && bEmails.includes(userEmail));
  }

  // Pure phone-only walk-in fallback (no guestId, userId, or email on booking)
  const userPhone = normalizePhone10(user.mobile || user.phone);
  const bPhones = [booking.phone, booking.guestPhone, booking.guestMobile]
    .map(normalizePhone10)
    .filter(Boolean);

  return Boolean(userPhone && bPhones.includes(userPhone));
};

/**
 * Builds a strict MongoDB query for a guest's bookings that never cross-leaks
 * bookings owned by another guestId or email even if they share a phone number or name.
 */
export const buildGuestBookingQuery = (user, req = null) => {
  if (!user) return { _id: null };

  const { variants: idVariants } = collectUserIdVariants(user);
  const userEmail = String(user.email || '').toLowerCase().trim();
  const userPhone = normalizePhone10(user.mobile || user.phone);

  const query = [];
  if (idVariants.length > 0) {
    query.push({ guestId: { $in: idVariants } });
    query.push({ userId: { $in: idVariants } });
  }

  const noOtherOwnerId = [
    {
      $or: [
        { guestId: { $exists: false } },
        { guestId: null },
        { guestId: '' },
        ...(idVariants.length > 0 ? [{ guestId: { $in: idVariants } }] : []),
      ],
    },
    {
      $or: [
        { userId: { $exists: false } },
        { userId: null },
        { userId: '' },
        ...(idVariants.length > 0 ? [{ userId: { $in: idVariants } }] : []),
      ],
    },
  ];

  if (userEmail) {
    const escapedEmail = userEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const emailRegex = new RegExp(`^${escapedEmail}$`, 'i');
    query.push({
      $and: [
        { $or: [{ email: { $regex: emailRegex } }, { guestEmail: { $regex: emailRegex } }] },
        ...noOtherOwnerId,
      ],
    });
  }

  if (userPhone) {
    const phoneSuffixRegex = new RegExp(`${userPhone}$`);
    query.push({
      $and: [
        {
          $or: [
            { phone: { $regex: phoneSuffixRegex } },
            { guestPhone: { $regex: phoneSuffixRegex } },
            { guestMobile: { $regex: phoneSuffixRegex } },
          ],
        },
        { $or: [{ guestId: { $exists: false } }, { guestId: null }, { guestId: '' }] },
        { $or: [{ userId: { $exists: false } }, { userId: null }, { userId: '' }] },
        { $or: [{ email: { $exists: false } }, { email: null }, { email: '' }] },
        { $or: [{ guestEmail: { $exists: false } }, { guestEmail: null }, { guestEmail: '' }] },
      ],
    });
  }

  if (query.length === 0) {
    return { _id: null };
  }

  const explicitPropId = req?.query?.propertyId || req?.headers?.['x-property-id'];
  if (explicitPropId && explicitPropId !== 'all') {
    return {
      $and: [
        { $or: query },
        { $or: [{ propertyId: explicitPropId }, { hotelId: explicitPropId }] },
      ],
    };
  }

  return { $or: query };
};

/**
 * Queries and post-filters bookings through `isGuestBookingOwner` as defense-in-depth.
 */
export const findGuestBookings = async (BookingModel, user, req = null, sortSpec = { createdAt: -1 }) => {
  if (!user) return [];
  const bookingQuery = buildGuestBookingQuery(user, req);
  const rows = await BookingModel.find(bookingQuery).sort(sortSpec);
  return (rows || []).filter((b) => isGuestBookingOwner(b, user));
};

/**
 * Builds a strict Feedback ownership query (userId or exact email with no conflicting userId).
 */
export const buildGuestFeedbackQuery = (user) => {
  if (!user) return { _id: null };
  const { variants: idVariants } = collectUserIdVariants(user);
  const userEmail = String(user.email || '').toLowerCase().trim();

  const query = [];
  if (idVariants.length > 0) {
    query.push({ userId: { $in: idVariants } });
  }
  if (userEmail) {
    const escapedEmail = userEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const emailRegex = new RegExp(`^${escapedEmail}$`, 'i');
    query.push({
      $and: [
        { guestEmail: { $regex: emailRegex } },
        {
          $or: [
            { userId: { $exists: false } },
            { userId: null },
            { userId: '' },
            ...(idVariants.length > 0 ? [{ userId: { $in: idVariants } }] : []),
          ],
        },
      ],
    });
  }

  return query.length > 0 ? { $or: query } : { _id: null };
};
