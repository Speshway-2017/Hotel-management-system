import mongoose from 'mongoose';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { calculateStayNights, formatToYYYYMMDD, parseDateSafe } from '../utils/dateUtils.js';
import { extractRoomNumber } from '../utils/roomHelper.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_FILE = path.join(__dirname, '../data/bookings.json');

const bookingSchema = new mongoose.Schema({
  bookingId: { type: String },
  guestId: { type: String, default: null, index: true },
  guest: { type: String, required: true },
  email: { type: String },
  phone: { type: String },
  room: { type: String },
  roomId: { type: String },
  roomNumber: { type: String },
  roomType: { type: String },
  roomVariant: { type: String, default: 'AC' },
  checkIn: { type: String, required: true },
  checkOut: { type: String, required: true },
  nights: { type: Number, default: 1 },
  pax: { type: String },
  source: { type: String, default: 'Direct' },
  status: { type: String, default: 'Confirmed' },
  paymentStatus: { type: String, default: 'Paid' },
  amount: { type: Number, default: 0 },
  totalAmount: { type: Number, default: 0 },
  originalAmount: { type: Number, default: 0 },
  discountAmount: { type: Number, default: 0 },
  couponCode: { type: String, default: null },
  paidAmount: { type: Number, default: 0 },
  netAmount: { type: Number, default: 0 },
  tax: { type: Number, default: 0 },
  gstAmount: { type: Number, default: 0 },
  roomBaseTotal: { type: Number, default: 0 },
  city: { type: String, default: 'Hyderabad' },
  balance: { type: Number, default: 0 },
  propertyId: { type: String, required: true },
  idVerification: { type: String, default: 'Pending' }, // 'Pending' | 'Verified' | 'Mismatch'
  idDocType: { type: String, default: 'Aadhaar Card' },
  idDocNumber: { type: String, default: '' },
  idDocImage: { type: String, default: '' },
  idVerifiedAt: { type: Date, default: null },
  idVerifiedBy: { type: String, default: '' },
  checkoutReminderSent: { type: Boolean, default: false },
  checkoutReminderSentAt: { type: Date, default: null },
  checkinReminderSent: { type: Boolean, default: false },
  checkinReminderSentAt: { type: Date, default: null },
  checkinArrivedSent: { type: Boolean, default: false },
  checkinArrivedSentAt: { type: Date, default: null }
}, {
  timestamps: true,
  strict: false
});

bookingSchema.index({ propertyId: 1, createdAt: -1 });
bookingSchema.index({ propertyId: 1, status: 1 });
bookingSchema.index({ bookingId: 1 });
bookingSchema.index({ email: 1 });
bookingSchema.index({ checkIn: 1, checkOut: 1 });

bookingSchema.pre('validate', function(next) {
  // Ensure amount and totalAmount always synchronize to one backend-calculated payable amount
  const resolvedAmount = Number(this.totalAmount || this.amount || 0);
  if (resolvedAmount > 0) {
    this.amount = resolvedAmount;
    this.totalAmount = resolvedAmount;
    this.netAmount = resolvedAmount;
  } else {
    this.amount = 7080;
    this.totalAmount = 7080;
    this.netAmount = 7080;
  }

  const disc = Number(this.discountAmount || 0);
  if (!this.originalAmount || Number(this.originalAmount) <= 0) {
    this.originalAmount = this.totalAmount + disc;
  }

  if (this.checkIn) {
    this.checkIn = formatToYYYYMMDD(this.checkIn) || this.checkIn;
  }
  if (this.checkOut) {
    this.checkOut = formatToYYYYMMDD(this.checkOut) || this.checkOut;
  }

  if (!this.createdAt) {
    this.createdAt = this.checkIn ? (parseDateSafe(this.checkIn) || new Date()) : new Date();
  }
  if (!this.guestName && this.guest) {
    this.guestName = this.guest;
  }
  if (!this.name && (this.guest || this.guestName)) {
    this.name = this.guest || this.guestName;
  }
  if (!this.guest && (this.guestName || this.name)) {
    this.guest = this.guestName || this.name;
  }
  if (!this.roomNumber && this.room) {
    this.roomNumber = extractRoomNumber(this.room) || '';
  }
  if (!this.propertyId) {
    this.propertyId = 'HS-9HQ8P';
  }
  if (!this.hotelId) {
    this.hotelId = this.propertyId || 'HS-9HQ8P';
  }
  if (this.checkIn && this.checkOut) {
    this.dates = `${this.checkIn} → ${this.checkOut}`;
    this.nights = calculateStayNights(this.checkIn, this.checkOut);
  }
  if (this.balance === 0 || this.status === 'Checked-in' || this.status === 'Checked-out') {
    if (!this.paymentStatus) this.paymentStatus = 'Paid';
    if (!this.paidAmount || Number(this.paidAmount) <= 0) {
      this.paidAmount = this.totalAmount;
    }
  }
  next();
});

let MongooseBooking;
if (mongoose.models.Booking) {
  delete mongoose.models.Booking;
}
MongooseBooking = mongoose.model('Booking', bookingSchema);

const ensureDataFile = () => {
  const dir = path.dirname(DATA_FILE);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) {
    const defaultBookings = [
      {
        id: "BK-10301",
        _id: "BK-10301",
        bookingId: "BK-10301",
        guest: "Surya",
        phone: "+91 47362 54654",
        email: "surya@gmail.com",
        room: "103 · Standard Room",
        roomNumber: "103",
        roomType: "Standard Room",
        checkIn: "2026-09-01",
        checkOut: "2026-09-02",
        nights: 1,
        pax: "2 Adults",
        source: "Direct Web",
        status: "Checked-out",
        amount: 8500,
        totalAmount: 8500,
        balance: 0,
        paymentStatus: "Paid",
        propertyId: "HS-JAI"
      },
      {
        id: "BK-10101",
        _id: "BK-10101",
        bookingId: "BK-10101",
        guest: "Mounika",
        phone: "+91 99443 88120",
        email: "mounika@gmail.com",
        room: "101 · Standard Room",
        roomNumber: "101",
        roomType: "Standard Room",
        checkIn: "2026-09-02",
        checkOut: "2026-09-04",
        nights: 2,
        pax: "2 Adults",
        source: "MakeMyTrip",
        status: "Checked-in",
        amount: 11400,
        totalAmount: 11400,
        balance: 0,
        paymentStatus: "Paid",
        propertyId: "HS-JAI"
      },
      {
        id: "BK-20202",
        _id: "BK-20202",
        bookingId: "BK-20202",
        guest: "Aswini",
        phone: "+91 98840 20203",
        email: "aswini@gmail.com",
        room: "202 · Deluxe Room",
        roomNumber: "202",
        roomType: "Deluxe Room",
        checkIn: "2026-09-02",
        checkOut: "2026-09-05",
        nights: 3,
        pax: "2 Adults",
        source: "Direct Web",
        status: "Checked-in",
        amount: 14500,
        totalAmount: 14500,
        balance: 0,
        paymentStatus: "Paid",
        propertyId: "HS-JAI"
      },
      {
        id: "BK-10202",
        _id: "BK-10202",
        bookingId: "BK-10202",
        guest: "Vamsi",
        phone: "+91 98765 10202",
        email: "vamsi@gmail.com",
        room: "102 · Standard Room",
        roomNumber: "102",
        roomType: "Standard Room",
        checkIn: "2026-09-03",
        checkOut: "2026-09-05",
        nights: 2,
        pax: "2 Adults",
        source: "Direct Web",
        status: "Confirmed",
        amount: 7000,
        totalAmount: 7000,
        balance: 0,
        paymentStatus: "Paid",
        propertyId: "HS-JAI"
      },
      {
        id: "BK-30101",
        _id: "BK-30101",
        bookingId: "BK-30101",
        guest: "Sai",
        phone: "+91 98765 10404",
        email: "sai@gmail.com",
        room: "301 · Executive Suite",
        roomNumber: "301",
        roomType: "Executive Suite",
        checkIn: "2026-09-03",
        checkOut: "2026-09-06",
        nights: 3,
        pax: "2 Adults",
        source: "Booking.com",
        status: "Confirmed",
        amount: 21000,
        totalAmount: 21000,
        balance: 0,
        paymentStatus: "Paid",
        propertyId: "HS-JAI"
      }
    ];
    fs.writeFileSync(DATA_FILE, JSON.stringify(defaultBookings, null, 2));
  }
};

const readBookings = () => {
  ensureDataFile();
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (error) {
    return [];
  }
};

const writeBookings = (bookings) => {
  ensureDataFile();
  fs.writeFileSync(DATA_FILE, JSON.stringify(bookings, null, 2));
};

class BookingInstance {
  constructor(data) {
    Object.assign(this, data);
    const cleanId = data.bookingId || data.id || data._id;
    this.bookingId = cleanId;
    this.id = cleanId;
    this._id = cleanId;
  }

  async save() {
    const bookings = readBookings();
    const cleanId = this.bookingId || this.id || this._id || "HS24-" + Math.floor(10000 + Math.random() * 90000);
    this.bookingId = cleanId;
    this.id = cleanId;
    this._id = cleanId;
    const index = bookings.findIndex(b => b.id === cleanId || b._id === cleanId || b.bookingId === cleanId);
    
    this.updatedAt = new Date().toISOString();
    if (!this.createdAt) this.createdAt = new Date().toISOString();

    const record = { ...this };
    if (index !== -1) {
      bookings[index] = record;
    } else {
      bookings.push(record);
    }
    writeBookings(bookings);
    return this;
  }
}

const matchFieldCondition = (fieldVal, cond) => {
  if (cond && typeof cond === 'object' && !(cond instanceof RegExp)) {
    if ('$exists' in cond) {
      const exists = fieldVal !== undefined && fieldVal !== null;
      if (Boolean(cond.$exists) !== exists) return false;
    }
    if ('$in' in cond && Array.isArray(cond.$in)) {
      if (!cond.$in.some(v => v === fieldVal || String(v ?? '') === String(fieldVal ?? ''))) return false;
    }
    if ('$nin' in cond && Array.isArray(cond.$nin)) {
      if (cond.$nin.some(v => v === fieldVal || String(v ?? '') === String(fieldVal ?? ''))) return false;
    }
    if ('$ne' in cond) {
      if (fieldVal === cond.$ne) return false;
    }
    if ('$gt' in cond) {
      if (!(Number(fieldVal || 0) > Number(cond.$gt))) return false;
    }
    if ('$regex' in cond) {
      const reg = cond.$regex instanceof RegExp
        ? cond.$regex
        : new RegExp(cond.$regex, cond.$options || 'i');
      if (!reg.test(String(fieldVal || ''))) return false;
    }
    return true;
  }
  if (cond instanceof RegExp) {
    return cond.test(String(fieldVal || ''));
  }
  if (cond === null || cond === '') {
    return fieldVal === cond;
  }
  return String(fieldVal ?? '') === String(cond);
};

const matchBookingQuery = (b, query = {}) => {
  if (query._id === null) return false;
  if (query.$and && Array.isArray(query.$and)) {
    if (!query.$and.every(subQ => matchBookingQuery(b, subQ))) return false;
  }
  if (query.$or && Array.isArray(query.$or)) {
    if (!query.$or.some(subQ => matchBookingQuery(b, subQ))) return false;
  }
  if (query.propertyId && query.propertyId !== 'all') {
    if (typeof query.propertyId === 'object' && query.propertyId.$in && Array.isArray(query.propertyId.$in)) {
      if (!query.propertyId.$in.includes(b.propertyId) && !query.propertyId.$in.includes(b.hotelId)) return false;
    } else if (b.propertyId !== query.propertyId && b.hotelId !== query.propertyId) {
      return false;
    }
  }
  if (query.hotelId && query.hotelId !== 'all') {
    if (typeof query.hotelId === 'object' && query.hotelId.$in && Array.isArray(query.hotelId.$in)) {
      if (!query.hotelId.$in.includes(b.hotelId) && !query.hotelId.$in.includes(b.propertyId)) return false;
    } else if (b.hotelId !== query.hotelId && b.propertyId !== query.hotelId) {
      return false;
    }
  }
  if ('guestId' in query && !matchFieldCondition(b.guestId, query.guestId)) return false;
  if ('userId' in query && !matchFieldCondition(b.userId, query.userId)) return false;
  if ('status' in query && !matchFieldCondition(b.status, query.status)) return false;
  if ('balance' in query && !matchFieldCondition(b.balance, query.balance)) return false;
  if ('bookingId' in query && !matchFieldCondition(b.bookingId, query.bookingId)) return false;
  if ('email' in query) {
    if (typeof query.email === 'string') {
      if (String(b.email || '').toLowerCase() !== query.email.toLowerCase()) return false;
    } else if (!matchFieldCondition(b.email, query.email)) {
      return false;
    }
  }
  if ('guestEmail' in query) {
    if (typeof query.guestEmail === 'string') {
      if (String(b.guestEmail || '').toLowerCase() !== query.guestEmail.toLowerCase()) return false;
    } else if (!matchFieldCondition(b.guestEmail, query.guestEmail)) {
      return false;
    }
  }
  for (const phoneKey of ['phone', 'guestPhone', 'guestMobile']) {
    if (phoneKey in query) {
      const cond = query[phoneKey];
      if (typeof cond === 'string') {
        if (String(b[phoneKey] || '').replace(/[^0-9]/g, '') !== cond.replace(/[^0-9]/g, '')) return false;
      } else if (!matchFieldCondition(b[phoneKey], cond)) {
        return false;
      }
    }
  }
  return true;
};

const MockBooking = {
  find: async (query = {}) => {
    let list = readBookings();
    list = list.filter(b => matchBookingQuery(b, query));
    return list.map(b => new BookingInstance(b));
  },
  findOne: async (query) => {
    const list = readBookings();
    const b = list.find(item => {
      const qId = query._id || query.id || query.bookingId;
      if (qId) return item.id === qId || item._id === qId || item.bookingId === qId;
      if (query.$or && Array.isArray(query.$or)) {
        return query.$or.some(q => {
          if (q._id && (item._id === q._id || item.id === q._id || item.bookingId === q._id)) return true;
          if (q.id && (item.id === q.id || item._id === q.id || item.bookingId === q.id)) return true;
          if (q.bookingId && (item.bookingId === q.bookingId || item.id === q.bookingId || item._id === q.bookingId)) return true;
          return false;
        });
      }
      return false;
    });
    return b ? new BookingInstance(b) : null;
  },
  findById: async (id) => {
    const list = readBookings();
    const b = list.find(item => item.id === id || item._id === id || item.bookingId === id);
    return b ? new BookingInstance(b) : null;
  },
  create: async (data) => {
    const list = readBookings();
    const id = data.bookingId || data.id || "HS24-" + Math.floor(10000 + Math.random() * 90000);
    const newBooking = {
      bookingId: id,
      id: id,
      _id: id,
      guest: data.guest,
      phone: data.phone || '',
      room: data.room || '',
      checkIn: data.checkIn,
      checkOut: data.checkOut,
      nights: Number(data.nights) || 1,
      pax: data.pax || '2 Adults',
      source: data.source || 'Direct',
      status: data.status || 'Pending',
      amount: Number(data.amount) || 0,
      city: data.city || 'Hyderabad',
      balance: Number(data.balance) || 0,
      propertyId: data.propertyId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    list.push(newBooking);
    writeBookings(list);
    return new BookingInstance(newBooking);
  },
  findByIdAndUpdate: async (id, update, options = {}) => {
    const list = readBookings();
    const idx = list.findIndex(b => b.id === id || b._id === id || b.bookingId === id);
    if (idx === -1) return null;

    const current = list[idx];
    const updateData = update.$set ? { ...update, ...update.$set } : update;
    delete updateData.$set;

    const updated = {
      ...current,
      ...updateData,
      updatedAt: new Date().toISOString()
    };

    if (updateData.amount !== undefined) updated.amount = Number(updateData.amount);
    if (updateData.balance !== undefined) updated.balance = Number(updateData.balance);
    if (updateData.nights !== undefined) updated.nights = Number(updateData.nights);

    list[idx] = updated;
    writeBookings(list);
    return new BookingInstance(updated);
  },
  findByIdAndDelete: async (id) => {
    const list = readBookings();
    const idx = list.findIndex(b => b.id === id || b._id === id || b.bookingId === id);
    if (idx === -1) return null;
    const removed = list.splice(idx, 1)[0];
    writeBookings(list);
    return new BookingInstance(removed);
  },
  findOneAndUpdate: async (query, update, options = {}) => {
    const list = readBookings();
    const idx = list.findIndex(b => {
      if (!query) return false;
      if (query._id && (b._id === query._id || b.id === query._id)) return true;
      if (query.id && (b.id === query.id || b._id === query.id)) return true;
      if (query.bookingId && b.bookingId === query.bookingId) return true;
      if (query.$or && Array.isArray(query.$or)) {
        return query.$or.some(q => {
          if (q._id && (b._id === q._id || b.id === q._id)) return true;
          if (q.id && (b.id === q.id || b._id === q.id)) return true;
          if (q.bookingId && b.bookingId === q.bookingId) return true;
          if (q.propertyId && b.propertyId === q.propertyId) return true;
          return false;
        });
      }
      return false;
    });

    if (idx === -1) return null;
    const current = list[idx];
    const updateData = update.$set ? { ...update, ...update.$set } : update;
    delete updateData.$set;

    const updated = {
      ...current,
      ...updateData,
      updatedAt: new Date().toISOString()
    };
    if (updateData.amount !== undefined) updated.amount = Number(updateData.amount);
    if (updateData.balance !== undefined) updated.balance = Number(updateData.balance);
    if (updateData.nights !== undefined) updated.nights = Number(updateData.nights);

    list[idx] = updated;
    writeBookings(list);
    return new BookingInstance(updated);
  },
  findOneAndDelete: async (query) => {
    const list = readBookings();
    const idx = list.findIndex(b => {
      if (!query) return false;
      if (query._id && (b._id === query._id || b.id === query._id)) return true;
      if (query.id && (b.id === query.id || b._id === query.id)) return true;
      if (query.bookingId && b.bookingId === query.bookingId) return true;
      if (query.$or && Array.isArray(query.$or)) {
        return query.$or.some(q => {
          if (q._id && (b._id === q._id || b.id === q._id)) return true;
          if (q.id && (b.id === q.id || b._id === q.id)) return true;
          if (q.bookingId && b.bookingId === q.bookingId) return true;
          return false;
        });
      }
      return false;
    });
    if (idx === -1) return null;
    const removed = list.splice(idx, 1)[0];
    writeBookings(list);
    return new BookingInstance(removed);
  },
  updateMany: async (query = {}, update = {}) => {
    const list = readBookings();
    let modifiedCount = 0;
    const updateData = update.$set ? { ...update, ...update.$set } : { ...update };
    delete updateData.$set;

    list.forEach((b, idx) => {
      let matches = false;
      if (query.$or && Array.isArray(query.$or)) {
        matches = query.$or.some(q => matchBookingQuery(b, q));
      } else {
        matches = matchBookingQuery(b, query);
      }
      if (matches) {
        list[idx] = { ...b, ...updateData, updatedAt: new Date().toISOString() };
        modifiedCount++;
      }
    });
    if (modifiedCount > 0) {
      writeBookings(list);
    }
    return { acknowledged: true, modifiedCount, matchedCount: modifiedCount };
  },
  deleteMany: async (query = {}) => {
    let list = readBookings();
    const initialLen = list.length;
    if (query.propertyId) {
      list = list.filter(b => b.propertyId !== query.propertyId);
    } else if (Object.keys(query).length === 0) {
      list = [];
    }
    writeBookings(list);
    return { deletedCount: initialLen - list.length };
  },
  countDocuments: async (query = {}) => {
    let list = readBookings();
    list = list.filter(b => matchBookingQuery(b, query));
    return list.length;
  }
};

class QueryWrapper {
  constructor(executor) {
    this.executor = executor;
    this.selectFields = [];
    this.sortFields = [];
    this.limitVal = null;
    this.skipVal = null;
  }
  select(fields) { this.selectFields.push(fields); return this; }
  sort(fields) { this.sortFields.push(fields); return this; }
  limit(n) { this.limitVal = n; return this; }
  skip(n) { this.skipVal = n; return this; }
  lean() { return this; }
  populate() { return this; }
  async then(onFulfilled, onRejected) {
    try {
      let result;
      if (mongoose.connection.readyState === 1) {
        let query = this.executor(true);
        for (const fields of this.selectFields) {
          query = query.select(fields);
        }
        for (const sFields of this.sortFields) {
          query = query.sort(sFields);
        }
        if (this.limitVal !== null) {
          query = query.limit(this.limitVal);
        }
        if (this.skipVal !== null) {
          query = query.skip(this.skipVal);
        }
        result = await query;
      } else {
        result = await this.executor(false);
        if (Array.isArray(result)) {
          for (const sFields of this.sortFields) {
            if (typeof sFields === 'object') {
              const keys = Object.keys(sFields);
              result.sort((a, b) => {
                for (const key of keys) {
                  const dir = sFields[key];
                  if (a[key] < b[key]) return dir === -1 ? 1 : -1;
                  if (a[key] > b[key]) return dir === -1 ? -1 : 1;
                }
                return 0;
              });
            }
          }
          if (this.skipVal) {
            result = result.slice(this.skipVal);
          }
          if (this.limitVal) {
            result = result.slice(0, this.limitVal);
          }
        }
      }
      return onFulfilled ? onFulfilled(result) : result;
    } catch (err) {
      if (onRejected) return onRejected(err);
      throw err;
    }
  }
  async catch(onRejected) {
    return this.then(undefined, onRejected);
  }
  async finally(onFinally) {
    return this.then(
      async (val) => {
        if (onFinally) await onFinally();
        return val;
      },
      async (err) => {
        if (onFinally) await onFinally();
        throw err;
      }
    );
  }
}

const Booking = {
  find: (query) => {
    return new QueryWrapper((isMongoose) => {
      if (isMongoose) return MongooseBooking.find(query);
      return MockBooking.find(query);
    });
  },
  findOne: (query) => {
    return new QueryWrapper((isMongoose) => {
      if (isMongoose) return MongooseBooking.findOne(query);
      return MockBooking.findOne(query);
    });
  },
  findById: (id) => {
    return new QueryWrapper((isMongoose) => {
      const cleanId = String(id || '').trim();
      const isOid = mongoose.Types.ObjectId.isValid(cleanId) && /^[0-9a-fA-F]{24}$/.test(cleanId);
      if (isMongoose) {
        if (isOid) {
          return MongooseBooking.findOne({ $or: [{ _id: new mongoose.Types.ObjectId(cleanId) }, { bookingId: cleanId }] });
        }
        return MongooseBooking.findOne({ bookingId: cleanId });
      }
      return MockBooking.findById(cleanId);
    });
  },
  findOneAndUpdate: (query, update, options) => {
    return new QueryWrapper((isMongoose) => {
      if (isMongoose) return MongooseBooking.findOneAndUpdate(query, update, { new: true, ...options });
      return MockBooking.findOneAndUpdate(query, update, options);
    });
  },
  findOneAndDelete: (query) => {
    return new QueryWrapper((isMongoose) => {
      if (isMongoose) return MongooseBooking.findOneAndDelete(query);
      return MockBooking.findOneAndDelete(query);
    });
  },
  create: async (data) => {
    const cleanData = { ...data };
    const numAmount = Number(cleanData.totalAmount || cleanData.amount || 7080);
    cleanData.amount = (isNaN(numAmount) || numAmount <= 0) ? 7080 : numAmount;
    cleanData.totalAmount = cleanData.amount;
    cleanData.netAmount = cleanData.amount;
    cleanData.discountAmount = Number(cleanData.discountAmount || 0);
    cleanData.originalAmount = Number(cleanData.originalAmount || (cleanData.amount + cleanData.discountAmount));
    if (cleanData.paidAmount === undefined || cleanData.paidAmount === null) {
      const bal = Number(cleanData.balance || 0);
      cleanData.paidAmount = bal === 0 ? cleanData.amount : Math.max(0, cleanData.amount - bal);
    } else {
      cleanData.paidAmount = Number(cleanData.paidAmount);
    }
    cleanData.guest = cleanData.guest || cleanData.guestName || 'Guest';
    cleanData.checkIn = formatToYYYYMMDD(cleanData.checkIn || cleanData.checkInDate) || cleanData.checkIn || cleanData.checkInDate;
    cleanData.checkOut = formatToYYYYMMDD(cleanData.checkOut || cleanData.checkOutDate) || cleanData.checkOut || cleanData.checkOutDate;
    cleanData.nights = calculateStayNights(cleanData.checkIn, cleanData.checkOut);
    cleanData.dates = `${cleanData.checkIn} → ${cleanData.checkOut}`;
    cleanData.propertyId = cleanData.propertyId || 'HS-9HQ8P';
    cleanData.city = cleanData.city || cleanData.hotelCity || 'Hyderabad';
    if (!cleanData.roomNumber) {
      cleanData.roomNumber = extractRoomNumber(cleanData.room) || extractRoomNumber(cleanData) || null;
    }

    if (mongoose.connection.readyState === 1) {
      try {
        return await MongooseBooking.create(cleanData);
      } catch (err) {
        console.warn("⚠️ MongooseBooking.create failed, falling back to local store:", err.message);
        return await MockBooking.create(cleanData);
      }
    }
    return await MockBooking.create(cleanData);
  },
  findByIdAndUpdate: async (id, update, options = {}) => {
    const cleanId = String(id || '').trim();
    const isOid = mongoose.Types.ObjectId.isValid(cleanId) && /^[0-9a-fA-F]{24}$/.test(cleanId);
    if (mongoose.connection.readyState === 1) {
      const query = isOid
        ? { $or: [{ _id: new mongoose.Types.ObjectId(cleanId) }, { bookingId: cleanId }] }
        : { bookingId: cleanId };
      const found = await MongooseBooking.findOneAndUpdate(query, update, { new: true, ...options });
      if (found) return found;
    }
    return await MockBooking.findByIdAndUpdate(cleanId, update, options);
  },
  findByIdAndDelete: async (id) => {
    const cleanId = String(id || '').trim();
    const isOid = mongoose.Types.ObjectId.isValid(cleanId) && /^[0-9a-fA-F]{24}$/.test(cleanId);
    if (mongoose.connection.readyState === 1) {
      const query = isOid
        ? { $or: [{ _id: new mongoose.Types.ObjectId(cleanId) }, { bookingId: cleanId }] }
        : { bookingId: cleanId };
      const found = await MongooseBooking.findOneAndDelete(query);
      if (found) return found;
    }
    return await MockBooking.findByIdAndDelete(cleanId);
  },
  updateMany: async (query, update, options) => {
    if (mongoose.connection.readyState === 1) {
      return await MongooseBooking.updateMany(query, update, options);
    }
    return await MockBooking.updateMany(query, update);
  },
  deleteMany: async (query, options) => {
    if (mongoose.connection.readyState === 1) {
      return await MongooseBooking.deleteMany(query, options);
    }
    return await MockBooking.deleteMany(query);
  },
  countDocuments: async (query = {}) => {
    if (mongoose.connection.readyState === 1) {
      return await MongooseBooking.countDocuments(query);
    }
    return await MockBooking.countDocuments(query);
  }
};

export default Booking;
