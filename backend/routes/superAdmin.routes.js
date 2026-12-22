import express from 'express';
import mongoose from 'mongoose';
import crypto from 'crypto';
import { protect, authorize, checkPropertyStatus, checkPropertyAccess, clearUserCache } from '../middleware/auth.middleware.js';
import { dashboardRateLimiter } from '../middleware/security.middleware.js';
import { sendSuccess, sendError } from '../utils/response.js';
import Property from '../models/property.model.js';
import Booking from '../models/booking.model.js';
import User from '../models/user.model.js';
import AuditLog from '../models/auditLog.model.js';
import CMS from '../models/cms.model.js';
import Announcement from '../models/announcement.model.js';
import { upload, uploadImageToCloudinary, deleteImageFromCloudinary, validateUploadedImageMagicBytes } from '../utils/uploader.js';
import SubscriptionPlan from '../models/subscriptionPlan.model.js';
import PromoCoupon from '../models/promoCoupon.model.js';
import Coupon from '../models/coupon.model.js';
import { SubscriptionRequest } from '../models/subscriptionRequest.model.js';
import { Room, ContactMessage, Approval, Payment } from '../models/managerData.model.js';
import { emitRealtimeSync, broadcastCheckinCheckout } from '../utils/socketEmitter.js';
import { invalidatePropertyCache } from '../utils/propertyCache.js';
import { extractRoomNumber, syncRoomStatus } from '../utils/roomHelper.js';
import { triggerNotification, notifyBookingEvent } from '../utils/notification.helper.js';
import { isCheckInAllowed, formatISTDateTime } from '../utils/dateUtils.js';
import { processAutoCheckouts } from '../services/autoCheckout.service.js';
import {
  validateAadhaarConsistency,
  validateBookingAadhaarConsistency,
  syncVerifiedAadhaarToGuestProfile,
  findExistingVerifiedAadhaar,
  formatAadhaar,
  getMaskedAadhaarSummary
} from '../utils/aadhaarValidator.js';
import { encryptSensitive, hmacSensitiveIdentifier } from '../utils/cryptoVault.js';
import { recordSecurityEvent } from '../services/securityMonitor.service.js';
import { buildBookingLookupQuery } from '../utils/bookingHelper.js';
import { sendAccountCreatedEmail } from '../services/email.service.js';

const router = express.Router();

router.use(protect);
router.use(dashboardRateLimiter);
router.use(authorize('super-admin', 'admin', 'manager', 'receptionist'));

const logAction = async (user, action, entity, req) => {
  try {
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '127.0.0.1';
    await AuditLog.create({
      user: user.email || 'superadmin@hourstay.in',
      action,
      entity,
      ip
    });
  } catch (err) {
    console.error('Audit log failed', err);
  }
};

const calculateDynamicMetrics = async (property) => {
  if (!property) return { occupancy: 0, adr: 0, revpar: 0, revenue: 0, totalRevenue: 0 };
  const propId = property._id || property.id || '';
  const propIdStr = propId.toString();
  if (!propIdStr) {
    return { occupancy: 0, adr: 0, revpar: 0, revenue: 0, totalRevenue: 0 };
  }

  const propCandidates = Array.from(new Set([
    property._id,
    property.id,
    property.propertyId,
    propIdStr
  ].filter(Boolean).map(x => x.toString().trim())));

  // 1. Check settled payments (matching payments ledger / Admin & Manager dashboards)
  let totalSettledPayments = 0;
  try {
    const payments = await Payment.find({
      $or: [
        { propertyId: { $in: propCandidates } },
        { propertyId: propIdStr }
      ]
    });
    const settledPayments = (payments || []).filter(pay => {
      const s = String(pay.status || '').toLowerCase().trim();
      return s === 'settled' || s === 'paid' || s === 'success' || s === 'completed';
    });
    totalSettledPayments = settledPayments.reduce((sum, pay) => sum + Number(pay.amount || 0), 0);
  } catch (payErr) {
    console.warn('Failed to query payments in calculateDynamicMetrics:', payErr.message);
  }

  // 2. Query bookings
  const bookings = await Booking.find({
    $or: [
      { propertyId: { $in: propCandidates } },
      { hotelId: { $in: propCandidates } },
      { propertyId: propIdStr },
      { hotelId: propIdStr }
    ]
  });

  const isNotCancelled = (status) => {
    const s = String(status || '').toLowerCase().trim();
    return s !== 'cancelled' && s !== 'canceled' && s !== 'void' && s !== 'rejected';
  };

  const validBookings = (bookings || []).filter(b => isNotCancelled(b.status));

  let totalNights = validBookings.reduce((sum, b) => sum + (Number(b.nights) || 1), 0);
  let bookingRevenue = validBookings.reduce((sum, b) => {
    const amt = Number(b.amount ?? b.totalAmount ?? b.paidAmount ?? 0);
    return sum + (isNaN(amt) ? 0 : amt);
  }, 0);

  // Synchronized revenue resolution:
  // Use settled payments if present; otherwise dynamic valid bookings revenue; otherwise stored property revenue
  let totalRevenue = totalSettledPayments > 0 
    ? totalSettledPayments 
    : (bookingRevenue > 0 ? bookingRevenue : Number(property.revenue || property.totalRevenue || 0));

  const roomsCount = Number(property.rooms) || 12;
  const occupiedCount = (bookings || []).filter(b => String(b.status || '').toLowerCase() === 'checked-in').length;
  const occupancy = roomsCount > 0 ? Math.min(100, Math.round((occupiedCount / roomsCount) * 100)) : (Number(property.occupancy) || 0);
  const adr = occupiedCount > 0 ? Math.round(totalRevenue / occupiedCount) : (totalNights > 0 ? Math.round(totalRevenue / totalNights) : (Number(property.adr) || 0));
  const revpar = roomsCount > 0 ? Math.round(totalRevenue / roomsCount) : (Number(property.revpar) || 0);

  return {
    occupancy,
    adr,
    revpar,
    revenue: totalRevenue,
    totalRevenue
  };
};

// ==========================================
// IMAGE UPLOAD ROUTE
// ==========================================
router.post('/upload', authorize('super-admin', 'admin'), upload.single('image'), async (req, res) => {
  try {
    if (!req.file) {
      return sendError(res, 400, 'No image file uploaded');
    }
    const magic = validateUploadedImageMagicBytes(req.file.path);
    if (!magic.valid) {
      return sendError(res, 400, magic.message);
    }
    const result = await uploadImageToCloudinary(req.file.path);
    return sendSuccess(res, 200, result, 'Image uploaded successfully');
  } catch (error) {
    return sendError(res, 500, error.message);
  }
});

// ==========================================
// 1. DASHBOARD OVERVIEW & STATS
// ==========================================
router.get('/dashboard-stats', checkPropertyStatus, async (req, res) => {
  try {
    let properties = [];
    let bookings = [];

    if (req.user.role === 'super-admin') {
      properties = await Property.find({});
      bookings = await Booking.find({});
    } else {
      const prop = await Property.findById(req.user.propertyId);
      properties = prop ? [prop] : [];
      bookings = await Booking.find({ propertyId: req.user.propertyId });
    }

    let calculatedProperties = [];
    for (const p of properties) {
      const metrics = await calculateDynamicMetrics(p);
      calculatedProperties.push({
        ...p.toObject?.() || p,
        ...metrics
      });
    }
    
    const totalProperties = calculatedProperties.length;
    const activeProperties = calculatedProperties.filter(p => p.status === 'Active').length;
    
    const totalOccupancy = calculatedProperties.reduce((acc, p) => acc + (p.occupancy || 0), 0);
    const avgOccupancy = totalProperties ? Math.round(totalOccupancy / totalProperties) : 0;

    const activeWithAdr = calculatedProperties.filter(p => p.adr > 0);
    const totalAdr = activeWithAdr.reduce((acc, p) => acc + (p.adr || 0), 0);
    const avgAdr = activeWithAdr.length ? Math.round(totalAdr / activeWithAdr.length) : 0;

    const isNotCancelled = (status) => {
      const s = String(status || '').toLowerCase().trim();
      return s !== 'cancelled' && s !== 'canceled' && s !== 'void' && s !== 'rejected';
    };
    let settledPaymentsSum = 0;
    try {
      const payQuery = req.user.role === 'super-admin' ? {} : { propertyId: req.user.propertyId };
      const allPayments = await Payment.find(payQuery);
      const settled = (allPayments || []).filter(p => {
        const s = String(p.status || '').toLowerCase().trim();
        return s === 'settled' || s === 'paid' || s === 'success' || s === 'completed';
      });
      settledPaymentsSum = settled.reduce((sum, p) => sum + Number(p.amount || 0), 0);
    } catch (e) {}

    const validBookings = (bookings || []).filter(b => isNotCancelled(b.status));
    const bookingRevenue = validBookings.reduce((acc, b) => {
      const amt = Number(b.amount ?? b.totalAmount ?? b.paidAmount ?? 0);
      return acc + (isNaN(amt) ? 0 : amt);
    }, 0);
    const propertiesRevenue = calculatedProperties.reduce((acc, p) => acc + Number(p.revenue || p.totalRevenue || 0), 0);

    const totalRev = settledPaymentsSum > 0 
      ? settledPaymentsSum 
      : (propertiesRevenue > 0 ? propertiesRevenue : bookingRevenue);
    const activeReservations = bookings.filter(b => {
      const s = String(b.status || '').toLowerCase();
      return s === 'confirmed' || s === 'paid' || s === 'checked-in';
    }).length;

    return sendSuccess(res, 200, {
      totalProperties,
      activeProperties,
      avgOccupancy,
      avgAdr,
      totalRev,
      activeReservations
    }, 'Dashboard stats retrieved successfully');
  } catch (error) {
    return sendError(res, 500, 'Failed to retrieve dashboard stats');
  }
});

// ==========================================
// 2. PROPERTY MANAGEMENT (CRUD)
// ==========================================
router.get('/properties', checkPropertyStatus, checkPropertyAccess, async (req, res) => {
  try {
    let properties;
    if (req.user.role === 'super-admin') {
      properties = await Property.find({}).populate('assignedAdmin');
    } else {
      properties = await Property.find({ _id: req.user.propertyId }).populate('assignedAdmin');
    }

    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
    console.log(`[API] GET /properties. DB readyState=${mongoose.connection.readyState}, count=${properties.length}`);

    const calculatedProperties = [];
    for (const p of properties) {
      const metrics = await calculateDynamicMetrics(p);
      const pObj = p.toObject?.() || p;
      calculatedProperties.push({
        ...pObj,
        id: pObj.id || pObj._id,
        ...metrics
      });
    }
    return sendSuccess(res, 200, calculatedProperties, 'Properties list retrieved');
  } catch (error) {
    return sendError(res, 500, 'Failed to retrieve properties');
  }
});

router.get('/properties/:id', checkPropertyStatus, async (req, res) => {
  try {
    const { id } = req.params;
    
    if (req.user.role !== 'super-admin' && req.user.propertyId.toString() !== id.toString()) {
      return sendError(res, 403, 'Access denied: You are not authorized to view this property.');
    }

    const property = await Property.findById(id).populate('assignedAdmin');
    if (!property) return sendError(res, 404, 'Property not found');

    const metrics = await calculateDynamicMetrics(property);
    const pObj = property.toObject?.() || property;
    const calculatedProperty = {
      ...pObj,
      id: pObj.id || pObj._id,
      ...metrics
    };
    return sendSuccess(res, 200, calculatedProperty, 'Property details retrieved');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to retrieve property');
  }
});

router.post('/properties', authorize('super-admin'), async (req, res) => {
  console.log('[API] POST /properties request payload:', req.body);
  try {
    const { name, city, rooms, status, gm, subscriptionTier, assignedAdmin, adminName, adminEmail, adminPassword, adminMobile } = req.body;
    if (!name || !city) {
      return sendError(res, 400, 'Property name and city are required');
    }

    let finalAssignedAdmin = assignedAdmin || null;
    let finalGm = gm || '—';

    if (adminEmail && adminName && adminPassword) {
      const existing = await User.findOne({ email: adminEmail });
      if (existing) {
        return sendError(res, 400, 'User with this admin email already exists');
      }

      const newAdmin = await User.create({
        name: adminName,
        email: adminEmail,
        password: adminPassword,
        role: 'admin',
        mobile: adminMobile || '',
        status: 'Active'
      });
      
      finalAssignedAdmin = newAdmin.id || newAdmin._id;
      finalGm = adminName;
    }
    
    const propertyId = "HS-" + Math.random().toString(36).substring(2, 7).toUpperCase();

    const property = await Property.create({
      _id: propertyId,
      id: propertyId,
      name,
      city,
      rooms: Number(rooms) || 0,
      occupancy: 0,
      adr: 0,
      revpar: 0,
      status: status || 'Onboarding',
      gm: finalGm,
      assignedAdmin: finalAssignedAdmin,
      subscriptionTier: subscriptionTier || 'None',
      subscriptionStatus: subscriptionTier && subscriptionTier !== 'None' ? 'Active' : 'None',
      subscriptionExpiry: subscriptionTier && subscriptionTier !== 'None' ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) : null
    });

    if (finalAssignedAdmin) {
      await User.findByIdAndUpdate(finalAssignedAdmin, { propertyId: property.id || property._id });
    }

    console.log(`[API] POST /properties created. ID=${propertyId}, DB readyState=${mongoose.connection.readyState}`);
    await logAction(req.user, 'Created Property', `${name} (${city})`, req);
    // Trigger notification
    await triggerNotification({
      role: 'super-admin',
      propertyId: property.id || property._id,
      title: 'New Property Onboarded',
      message: `Onboarded '${name}' in ${city}. Default inventory mapping initialized.`,
      category: 'Property Setup'
    });

    invalidatePropertyCache(property.id || property._id);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'all', 'property_created', property);
      emitRealtimeSync(io, 'all', 'dashboard_sync', { action: 'property_created', id: property.id || property._id });
    }

    return sendSuccess(res, 201, property, 'Property created successfully');
  } catch (error) {
    console.error('[API] POST /properties error:', error);
    return sendError(res, 500, error.message || 'Failed to create property');
  }
});

router.put('/properties/:id', authorize('super-admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = req.body;

    const updated = await Property.findByIdAndUpdate(id, updateData, { new: true });
    if (!updated) return sendError(res, 404, 'Property not found');

    if (updateData.assignedAdmin) {
      await User.findByIdAndUpdate(updateData.assignedAdmin, { propertyId: updated.id || updated._id });
    }

    invalidatePropertyCache(id);
    await logAction(req.user, 'Updated Property', `${updated.name}`, req);

    await triggerNotification({
      role: 'super-admin',
      propertyId: id,
      title: 'Property Updated',
      message: `Property details updated for '${updated.name}' (${updated.city}).`,
      category: 'Property Update'
    });

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, id, 'room_updated', { propertyId: id, action: 'property_updated' });
      emitRealtimeSync(io, id, 'availability_changed', { propertyId: id });
      emitRealtimeSync(io, 'all', 'property_updated', updated);
      emitRealtimeSync(io, 'all', 'dashboard_sync', { propertyId: id, action: 'property_updated' });
    }

    return sendSuccess(res, 200, updated, 'Property updated successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to update property');
  }
});

router.put('/properties/:propertyId/assign-admin', authorize('super-admin'), async (req, res) => {
  try {
    const { propertyId } = req.params;
    const { adminId } = req.body;

    if (!adminId) {
      return sendError(res, 400, 'Admin ID is required');
    }

    const updated = await Property.findByIdAndUpdate(propertyId, { assignedAdmin: adminId }, { new: true });
    if (!updated) return sendError(res, 404, 'Property not found');

    await User.findByIdAndUpdate(adminId, { propertyId });

    invalidatePropertyCache(propertyId);
    await logAction(req.user, 'Assigned Admin to Property', `${updated.name}`, req);

    await triggerNotification({
      role: 'super-admin',
      propertyId,
      title: 'Admin Assigned to Property',
      message: `Admin assigned to property '${updated.name}'.`,
      category: 'Property Setup'
    });

    return sendSuccess(res, 200, updated, 'Admin assigned to property successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to assign admin');
  }
});

router.delete('/properties/:id', authorize('super-admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await Property.findByIdAndDelete(id);
    if (!deleted) return sendError(res, 404, 'Property not found');

    invalidatePropertyCache(id);
    await logAction(req.user, 'Deleted Property', `${deleted.name}`, req);

    await triggerNotification({
      role: 'super-admin',
      propertyId: id,
      title: 'Property Removed',
      message: `Property '${deleted.name}' was removed from the system.`,
      category: 'Property Update'
    });

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'all', 'property_deleted', { id, propertyId: id });
      emitRealtimeSync(io, 'all', 'dashboard_sync', { action: 'property_deleted', id });
    }

    return sendSuccess(res, 200, deleted, 'Property deleted successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to delete property');
  }
});

// ==========================================
// 3. USER & STAFF MANAGEMENT (CRUD)
// ==========================================
router.get('/users', authorize('super-admin', 'admin'), checkPropertyStatus, async (req, res) => {
  try {
    let query = {};
    if (req.user.role !== 'super-admin') {
      const propId = req.user.propertyId || 'HS-9HQ8P';
      query = { $or: [{ propertyId: propId }, { role: 'guest', propertyId: null }] };
    }
    if (req.query.role) {
      query.role = req.query.role;
    }
    const users = await User.find(query).select('-password -otp -otpExpires -idDocNumberEncrypted');
    const sanitized = users.map(u => {
      const aadh = getMaskedAadhaarSummary(u);
      return {
        id: u.id || u._id,
        _id: u.id || u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        mobile: u.mobile || '—',
        status: u.status || 'Active',
        propertyId: u.propertyId || null,
        dept: u.dept || 'Front Desk',
        shift: u.shift || 'Morning (06:00 - 14:00)',
        avatar: u.avatar || null,
        phone: u.mobile || u.phone || '',
        city: u.city || '',
        state: u.state || '',
        country: u.country || 'India',
        address: u.address || '',
        type: u.type || 'Regular',
        preferences: u.preferences || '',
        idDocType: u.idDocType || u.idProofType || 'Aadhaar Card',
        idDocNumber: aadh.maskedAadhaar,
        idProofType: u.idProofType || u.idDocType || 'Aadhaar Card',
        idProofNumber: aadh.maskedAadhaar,
        verifiedAadhaar: aadh.maskedAadhaar,
        verifiedAadhaarLast4: aadh.last4,
        isAadhaarVerified: aadh.isAadhaarVerified,
        aadhaarNumber: aadh.maskedAadhaar,
        aadharNumber: aadh.maskedAadhaar,
        loyaltyPoints: u.loyaltyPoints || 0,
        notes: u.notes || ''
      };
    });
    return sendSuccess(res, 200, sanitized, 'Users list retrieved');
  } catch (error) {
    return sendError(res, 500, 'Failed to retrieve users');
  }
});

router.get('/users/:id', authorize('super-admin', 'admin'), checkPropertyStatus, async (req, res) => {
  try {
    const { id } = req.params;
    const userQuery = [{ _id: id }, { id: id }, { email: id }];
    if (mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id) {
      userQuery.unshift({ _id: new mongoose.Types.ObjectId(id) });
    }
    const user = await User.findOne({ $or: userQuery }).select('-password -otp -otpExpires -idDocNumberEncrypted');
    if (!user) return sendError(res, 404, 'Staff not found');
    if (req.user.role !== 'super-admin' && user.propertyId && req.user.propertyId && String(user.propertyId) !== String(req.user.propertyId)) {
      return sendError(res, 403, 'Access denied: User belongs to another property.');
    }
    const aadh = getMaskedAadhaarSummary(user);
    return sendSuccess(res, 200, {
      id: user.id || user._id,
      _id: user.id || user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      mobile: user.mobile || '',
      phone: user.mobile || user.phone || '',
      status: user.status || 'Active',
      propertyId: user.propertyId || null,
      dept: user.dept || 'Front Desk',
      shift: user.shift || 'Morning (06:00 - 14:00)',
      avatar: user.avatar || null,
      city: user.city || '',
      state: user.state || '',
      country: user.country || 'India',
      address: user.address || '',
      type: user.type || 'Regular',
      preferences: user.preferences || '',
      idDocType: user.idDocType || user.idProofType || 'Aadhaar Card',
      idDocNumber: aadh.maskedAadhaar,
      idProofType: user.idProofType || user.idDocType || 'Aadhaar Card',
      idProofNumber: aadh.maskedAadhaar,
      verifiedAadhaar: aadh.maskedAadhaar,
      verifiedAadhaarLast4: aadh.last4,
      isAadhaarVerified: aadh.isAadhaarVerified,
      aadhaarNumber: aadh.maskedAadhaar,
      aadharNumber: aadh.maskedAadhaar,
      notes: user.notes || '',
      lastLogin: user.lastLogin || '—'
    }, 'User retrieved successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to retrieve user');
  }
});

router.post('/users', authorize('super-admin', 'admin'), checkPropertyStatus, async (req, res) => {
  try {
    const {
      name, email, password, role, mobile, phone, propertyId, status, dept, shift,
      city, state, country, address, type, preferences, notes,
      idDocType, idDocNumber, idProofType, idProofNumber
    } = req.body;
    if (!name || !email || !password || !role) {
      return sendError(res, 400, 'All fields (name, email, password, role) are required');
    }

    const effectiveRole = String(role).toLowerCase().trim();
    let targetPropertyId = propertyId || null;
    if (req.user.role !== 'super-admin') {
      targetPropertyId = req.user.propertyId || 'HS-9HQ8P';
      if (effectiveRole === 'super-admin' || effectiveRole === 'admin') {
        await recordSecurityEvent({
          type: 'PRIVILEGE_ESCALATION_ATTEMPT',
          severity: 'high',
          req,
          user: req.user,
          details: `Non-super-admin attempted to create ${effectiveRole} account`,
          notifyAdmins: true
        });
        return sendError(res, 403, 'Access denied: You cannot create admin or super-admin users');
      }
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const existing = await User.findOne({ email: cleanEmail });
    if (existing) return sendError(res, 400, 'User with this email already exists');

    const rawDocNum = idDocNumber || idProofNumber;
    let finalAadhaar = '';
    let encryptedAadhaar = '';
    let aadhaarHash = '';
    if (rawDocNum && !String(rawDocNum).includes('•')) {
      finalAadhaar = formatAadhaar(rawDocNum);
      const digits = String(finalAadhaar).replace(/\D/g, '');
      encryptedAadhaar = encryptSensitive(finalAadhaar);
      if (digits.length === 12) aadhaarHash = hmacSensitiveIdentifier(digits);
    }

    const newUser = await User.create({
      name,
      email: cleanEmail,
      password,
      role: effectiveRole,
      mobile: mobile || phone || '',
      phone: mobile || phone || '',
      propertyId: targetPropertyId,
      status: status || 'Active',
      dept: dept || 'Front Desk',
      shift: shift || 'Morning (06:00 - 14:00)',
      city: city || 'Hyderabad',
      state: state || 'Telangana',
      country: country || 'India',
      address: address || '',
      type: type || 'Regular',
      preferences: preferences || '',
      notes: notes || '',
      idDocType: idDocType || idProofType || 'Aadhaar Card',
      idDocNumber: finalAadhaar,
      idDocNumberEncrypted: encryptedAadhaar,
      idProofType: idProofType || idDocType || 'Aadhaar Card',
      idProofNumber: finalAadhaar,
      verifiedAadhaar: finalAadhaar,
      verifiedAadhaarHash: aadhaarHash,
      verifiedAadhaarLast4: finalAadhaar ? finalAadhaar.replace(/\D/g, '').slice(-4) : '',
      isAadhaarVerified: Boolean(finalAadhaar),
      aadhaarVerifiedAt: finalAadhaar ? new Date() : null
    });

    sendAccountCreatedEmail(newUser.email, newUser.name, newUser.role, '[Configured by Administrator]', targetPropertyId || 'Hour Stay Platform').catch(err => {
      console.warn('⚠️ [SuperAdmin] Non-blocking account email error:', err.message);
    });

    await logAction(req.user, 'Created User', `${name} (${effectiveRole})`, req);

    const aadhSummary = getMaskedAadhaarSummary(newUser);
    const safeUserDto = {
      id: newUser.id || newUser._id,
      _id: newUser.id || newUser._id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      mobile: newUser.mobile,
      phone: newUser.mobile || newUser.phone,
      propertyId: newUser.propertyId,
      status: newUser.status,
      dept: newUser.dept,
      shift: newUser.shift,
      idDocType: newUser.idDocType,
      idDocNumber: aadhSummary.maskedAadhaar,
      idProofType: newUser.idProofType,
      idProofNumber: aadhSummary.maskedAadhaar,
      verifiedAadhaar: aadhSummary.maskedAadhaar,
      verifiedAadhaarLast4: aadhSummary.last4,
      isAadhaarVerified: aadhSummary.isAadhaarVerified,
      lastLogin: newUser.lastLogin || '—'
    };

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, targetPropertyId || 'all', 'user_created', safeUserDto);
      emitRealtimeSync(io, targetPropertyId || 'all', 'dashboard_sync', { action: 'user_created', id: safeUserDto.id });
    }

    return sendSuccess(res, 201, safeUserDto, 'User created successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to create user');
  }
});

router.put('/users/:id', authorize('super-admin', 'admin'), checkPropertyStatus, async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name, role, mobile, phone, status, propertyId, dept, shift,
      idDocType, idDocNumber, idProofType, idProofNumber,
      city, state, country, address, type, preferences, notes
    } = req.body;

    const userQuery = [{ _id: id }, { id: id }, { email: id }];
    if (mongoose.Types.ObjectId.isValid(id) && String(new mongoose.Types.ObjectId(id)) === id) {
      userQuery.unshift({ _id: new mongoose.Types.ObjectId(id) });
    }

    let targetUser = await User.findOne({ $or: userQuery });
    if (!targetUser) return sendError(res, 404, 'Staff not found');

    if (req.user.role !== 'super-admin') {
      if (targetUser.role === 'super-admin' || (targetUser.propertyId && req.user.propertyId && targetUser.propertyId.toString() !== req.user.propertyId.toString())) {
        return sendError(res, 403, 'Access denied: You are not authorized to update this user');
      }
      if (role && ['super-admin', 'admin'].includes(String(role).toLowerCase())) {
        return sendError(res, 403, 'Access denied: Role escalation forbidden');
      }
    }

    const updateFields = {};
    if (name !== undefined) updateFields.name = name;
    if (role !== undefined) updateFields.role = String(role).toLowerCase();
    if (mobile !== undefined) updateFields.mobile = mobile;
    if (phone !== undefined) updateFields.phone = phone;
    if (status !== undefined) updateFields.status = status;
    if (dept !== undefined) updateFields.dept = dept;
    if (shift !== undefined) updateFields.shift = shift;
    if (city !== undefined) updateFields.city = city;
    if (state !== undefined) updateFields.state = state;
    if (country !== undefined) updateFields.country = country;
    if (address !== undefined) updateFields.address = address;
    if (type !== undefined) updateFields.type = type;
    if (preferences !== undefined) updateFields.preferences = preferences;
    if (notes !== undefined) updateFields.notes = notes;

    const docNum = idDocNumber || idProofNumber;
    if (docNum !== undefined && docNum !== '' && !String(docNum).includes('•')) {
      const formatted = formatAadhaar(docNum);
      const digits = String(formatted).replace(/\D/g, '');
      const isAadh = String(idDocType || idProofType || 'Aadhaar Card').toLowerCase().includes('aadhaar');
      updateFields.idDocType = idDocType || idProofType || 'Aadhaar Card';
      updateFields.idDocNumber = formatted;
      updateFields.idDocNumberEncrypted = encryptSensitive(formatted);
      updateFields.idProofType = idProofType || idDocType || 'Aadhaar Card';
      updateFields.idProofNumber = formatted;
      if (isAadh && digits.length === 12) {
        updateFields.verifiedAadhaar = formatted;
        updateFields.verifiedAadhaarHash = hmacSensitiveIdentifier(digits);
        updateFields.verifiedAadhaarLast4 = digits.slice(-4);
        updateFields.isAadhaarVerified = true;
        updateFields.aadhaarVerifiedAt = new Date();
      }
    }

    if (req.user.role === 'super-admin' && propertyId !== undefined) {
      updateFields.propertyId = propertyId || null;
    }

    const updated = await User.findOneAndUpdate({ $or: userQuery }, updateFields, { new: true });
    if (!updated) return sendError(res, 404, 'Staff not found');

    clearUserCache();
    await logAction(req.user, 'Updated User', `${updated.name}`, req);

    const aadhSummary = getMaskedAadhaarSummary(updated);
    const safeUpdatedDto = {
      id: updated.id || updated._id,
      _id: updated.id || updated._id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      mobile: updated.mobile,
      phone: updated.mobile || updated.phone,
      status: updated.status,
      propertyId: updated.propertyId,
      dept: updated.dept,
      shift: updated.shift,
      idDocType: updated.idDocType || 'Aadhaar Card',
      idDocNumber: aadhSummary.maskedAadhaar,
      idProofType: updated.idProofType || 'Aadhaar Card',
      idProofNumber: aadhSummary.maskedAadhaar,
      verifiedAadhaar: aadhSummary.maskedAadhaar,
      verifiedAadhaarLast4: aadhSummary.last4,
      isAadhaarVerified: aadhSummary.isAadhaarVerified,
      city: updated.city || '',
      state: updated.state || '',
      address: updated.address || '',
      lastLogin: updated.lastLogin || '—'
    };

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, updated.propertyId || 'all', 'user_updated', safeUpdatedDto);
      emitRealtimeSync(io, updated.propertyId || 'all', 'dashboard_sync', { action: 'staff_updated', id });
    }

    return sendSuccess(res, 200, safeUpdatedDto, 'User updated successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to update user');
  }
});

router.delete('/users/:id', authorize('super-admin', 'admin'), checkPropertyStatus, async (req, res) => {
  try {
    const { id } = req.params;
    const userQuery = [{ _id: id }, { id }, { email: id }];

    let targetUser = await User.findOne({ $or: userQuery });
    if (!targetUser) return sendError(res, 404, 'Staff not found');

    if (req.user.role !== 'super-admin') {
      if (targetUser.propertyId && req.user.propertyId && targetUser.propertyId.toString() !== req.user.propertyId.toString()) {
        return sendError(res, 403, 'Access denied: You are not authorized to delete this user');
      }
    }

    const deleted = await User.findOneAndDelete({ $or: userQuery });
    clearUserCache();
    await logAction(req.user, 'Deleted User', `${deleted?.name || id}`, req);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, targetUser.propertyId || 'all', 'user_deleted', { id, name: deleted?.name });
      emitRealtimeSync(io, targetUser.propertyId || 'all', 'dashboard_sync', { action: 'user_deleted', id });
    }

    return sendSuccess(res, 200, { id }, 'User deleted successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to delete user');
  }
});

// ==========================================
// 3.5 APPROVALS & OVERRIDES MANAGEMENT
// ==========================================
router.get('/approvals', checkPropertyStatus, async (req, res) => {
  try {
    const targetPropId = req.user.propertyId || 'HS-9HQ8P';
    let query = {};
    if (req.user.role === 'super-admin') {
      query = {};
    } else {
      query = { $or: [{ propertyId: targetPropId }, { propertyId: 'HS-9HQ8P' }, { propertyId: 'HS-9HQ8P' }, { propertyId: null }, { propertyId: { $exists: false } }] };
    }
    const list = await Approval.find(query).sort({ createdAt: -1 });
    return sendSuccess(res, 200, list, 'Approvals requests list retrieved.');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to retrieve approvals');
  }
});

router.post('/approvals/:id', checkPropertyStatus, async (req, res) => {
  try {
    const { action, decisionReason } = req.body;
    if (!action) {
      return sendError(res, 400, 'Decision action is required (Approve, Reject, Processing, Refunded).');
    }
    let finalAction = action;
    const actLower = String(action).toLowerCase();
    if (actLower === 'approve' || actLower === 'approved') finalAction = 'Approved';
    else if (actLower === 'reject' || actLower === 'rejected') finalAction = 'Rejected';
    else if (actLower === 'processing' || actLower === 'process') finalAction = 'Processing';
    else if (actLower === 'refunded' || actLower === 'refund') finalAction = 'Refunded';

    if (!['Approved', 'Rejected', 'Processing', 'Refunded'].includes(finalAction)) {
      return sendError(res, 400, 'Invalid decision action. Must be Approve, Reject, Processing, or Refunded.');
    }

    const approvalQuery = [{ id: req.params.id }];
    if (mongoose.Types.ObjectId.isValid(req.params.id)) {
      approvalQuery.unshift({ _id: req.params.id });
    }

    const updated = await Approval.findOneAndUpdate(
      { $or: approvalQuery },
      {
        status: finalAction,
        decisionReason: decisionReason || (finalAction === 'Approved' ? 'Approved by Staff' : finalAction === 'Processing' ? 'In Processing' : finalAction === 'Refunded' ? 'Refunded' : 'Rejected via Approvals Console'),
        decidedBy: req.user.name || req.user.email || 'Administrator',
        decidedAt: new Date()
      },
      { new: true }
    );

    if (!updated) {
      return sendError(res, 404, 'Approval request not found.');
    }

    if (updated.category === 'Refund' || updated.bookingId) {
      try {
        const bkQuery = buildBookingLookupQuery(updated.bookingId);

        const updateSet = {
          'refundRequest.status': finalAction,
          'refundRequest.decidedBy': req.user.name || 'Admin',
          'refundRequest.decisionReason': decisionReason || '',
          'refundRequest.decidedAt': new Date(),
          refundStatus: finalAction
        };

        if (finalAction === 'Processing') {
          updateSet['refundRequest.processedAt'] = new Date();
        } else if (finalAction === 'Refunded') {
          updateSet['refundRequest.refundedAt'] = new Date();
          updateSet['refundRequest.transactionId'] = req.body.transactionId || `TXN-REF-${Date.now().toString().slice(-6)}`;
          updateSet['paymentStatus'] = 'Refunded';
        }

        const linkedBk = await Booking.findOneAndUpdate(
          bkQuery,
          { $set: updateSet },
          { new: true }
        );

        if (finalAction === 'Refunded' && linkedBk) {
          const pQuery = [
            { bookingId: linkedBk.bookingId },
            { bookingId: String(linkedBk._id) },
            { guestName: linkedBk.guest }
          ];
          await Payment.updateMany(
            { $or: pQuery },
            { $set: { status: 'Refunded' } }
          );
        }

        let targetGuestId = linkedBk?.guestId || linkedBk?.userId || null;
        const targetEmail = linkedBk?.email || linkedBk?.guestEmail || null;
        if (!targetGuestId && targetEmail) {
          try {
            const u = await User.findOne({ email: targetEmail });
            if (u) targetGuestId = String(u._id || u.id);
          } catch (_) {}
        }
        if (targetGuestId || targetEmail) {
          await triggerNotification({
            req,
            role: 'guest',
            userId: targetGuestId || targetEmail,
            title: `Stay Refund Request: ${finalAction}`,
            message: `Your refund request of ₹${Number(updated.amount || linkedBk?.refundableAmount || 0).toLocaleString('en-IN')} for Booking ${updated.bookingId || linkedBk?.bookingId} is now ${finalAction}. ${decisionReason ? '(' + decisionReason + ')' : ''}`,
            category: 'Refund Update',
            data: {
              bookingId: linkedBk?._id || linkedBk?.bookingId || updated.bookingId,
              refundStatus: finalAction,
              decisionReason: decisionReason || ''
            }
          });
        }
      } catch (bkErr) {
        console.warn('Sync refund status to booking error:', bkErr.message);
      }
    }

    const targetPropId = updated.propertyId || req.user.propertyId || 'HS-9HQ8P';

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, targetPropId, 'approval_updated', { approval: updated, propertyId: targetPropId });
      emitRealtimeSync(io, targetPropId, 'refund_status_updated', { bookingId: updated.bookingId, status: finalAction, propertyId: targetPropId });
      emitRealtimeSync(io, targetPropId, 'dashboard_sync', { propertyId: targetPropId, action: 'approval_updated' });
    }

    return sendSuccess(res, 200, updated, `Approval request decision marked as ${finalAction}.`);
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to update approval');
  }
});

// ==========================================
// 3.9 PAYMENTS (LEDGER)
// ==========================================
router.get('/payments', checkPropertyStatus, async (req, res) => {
  try {
    let query = {};
    if (req.user && req.user.role !== 'super-admin') {
      const propId = req.user.propertyId || 'HS-9HQ8P';
      query = { $or: [{ propertyId: propId }, { propertyId: 'HS-9HQ8P' }] };
    }
    const payments = await Payment.find(query).sort({ createdAt: -1 });
    return sendSuccess(res, 200, payments, 'Payments ledger retrieved successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to retrieve payments');
  }
});

// ==========================================
// 4. RESERVATIONS
// ==========================================
router.get('/reservations', checkPropertyStatus, async (req, res) => {
  try {
    await processAutoCheckouts(req.app.get('socketio'));
    let query = {};
    if (req.user && req.user.role !== 'super-admin') {
      const propId = req.user.propertyId || 'HS-9HQ8P';
      query = { $or: [{ propertyId: propId }, { propertyId: 'HS-9HQ8P' }, { hotelId: 'HS-9HQ8P' }, { hotelId: propId }, { propertyId: { $exists: false } }, { propertyId: null }, { propertyId: '' }] };
    }
    const bookings = await Booking.find(query).sort({ createdAt: -1, checkIn: -1, updatedAt: -1, _id: -1 });
    return sendSuccess(res, 200, bookings, 'Reservations retrieved successfully');
  } catch (error) {
    return sendError(res, 500, 'Failed to retrieve bookings');
  }
});

router.post('/reservations', checkPropertyStatus, async (req, res) => {
  try {
    const bookingData = { ...req.body };
    if (req.user.role !== 'super-admin' && !bookingData.propertyId) {
      bookingData.propertyId = req.user.propertyId || 'HS-9HQ8P';
    }
    const targetPropId = bookingData.propertyId || 'HS-9HQ8P';

    let guestId = bookingData.guestId || null;
    const cleanEmail = String(bookingData.email || '').trim().toLowerCase();
    const cleanPhone = String(bookingData.phone || '').trim();

    if (!guestId && (cleanEmail || cleanPhone)) {
      const query = [];
      if (cleanEmail) query.push({ email: cleanEmail });
      if (cleanPhone) query.push({ mobile: cleanPhone });
      const existingGuest = await User.findOne({ $or: query, role: 'guest' });
      if (existingGuest) {
        guestId = existingGuest._id || existingGuest.id;
      }
    }
    // Aadhaar consistency validation on reservation creation / confirmation
    const inputDocType = bookingData.idProofType || bookingData.idDocType || 'Aadhaar Card';
    const inputDocNumber = bookingData.idProofNumber || bookingData.idDocNumber || '';

    const aadhaarValidation = await validateBookingAadhaarConsistency({
      guestId,
      email: cleanEmail,
      phone: cleanPhone,
      name: bookingData.guest || bookingData.name,
      idDocType: inputDocType,
      idDocNumber: inputDocNumber
    });

    if (!aadhaarValidation.isValid) {
      return sendError(res, 400, aadhaarValidation.error);
    }

    const isAadhaar = aadhaarValidation.isAadhaar;
    const finalDocNumber = isAadhaar ? aadhaarValidation.formattedAadhaar : (inputDocNumber ? String(inputDocNumber).trim() : '');
    const finalDocType = isAadhaar ? 'Aadhaar Card' : inputDocType;
    const hasVerifiedId = Boolean(finalDocNumber && (isAadhaar || bookingData.status === 'Checked-in'));

    bookingData.guestId = guestId;
    bookingData.email = cleanEmail;
    bookingData.phone = cleanPhone;
    bookingData.idDocType = finalDocType;
    bookingData.idDocNumber = finalDocNumber;
    bookingData.idVerification = hasVerifiedId ? 'Verified' : (bookingData.idVerification || 'Pending');
    bookingData.idVerifiedAt = hasVerifiedId ? new Date() : (bookingData.idVerifiedAt || null);
    bookingData.idVerifiedBy = hasVerifiedId ? (req.user?.name || 'Administrator') : (bookingData.idVerifiedBy || '');
    if (!bookingData.roomVariant) {
      bookingData.roomVariant = req.body.roomVariant || req.body.type || 'AC';
    }

    const booking = await Booking.create(bookingData);

    if (hasVerifiedId && isAadhaar) {
      await syncVerifiedAadhaarToGuestProfile({
        booking,
        idDocType: finalDocType,
        idDocNumber: finalDocNumber,
        verifiedBy: req.user?.name || 'Administrator'
      });
    }
    await logAction(req.user, 'Created Booking', `${booking.guest}`, req);

    const roomNum = extractRoomNumber(booking);
    const io = req.app.get('socketio');

    if (roomNum) {
      const rmStatus = booking.status === 'Checked-in' ? 'Occupied' : 'Reserved';
      const variant = booking.roomVariant || req.body.roomVariant || req.body.type || 'AC';
      await syncRoomStatus(roomNum, rmStatus, targetPropId, io, variant);
    }
    if (io) {
      emitRealtimeSync(io, targetPropId, 'booking_created', { booking, propertyId: targetPropId });
      emitRealtimeSync(io, targetPropId, 'booking_updated', { type: 'CREATED', booking, propertyId: targetPropId });
      if (roomNum) {
        emitRealtimeSync(io, targetPropId, 'room_status_changed', { propertyId: targetPropId, roomNumber: roomNum, status: booking.status === 'Checked-in' ? 'Occupied' : 'Reserved' });
        emitRealtimeSync(io, targetPropId, 'availability_changed', { propertyId: targetPropId, roomNumber: roomNum });
      }
      emitRealtimeSync(io, targetPropId, 'dashboard_sync', { propertyId: targetPropId, action: 'booking_created' });
    }

    // Trigger Unified Notifications across Web & Mobile consoles
    await notifyBookingEvent({
      req,
      io,
      action: 'created',
      booking
    });

    return sendSuccess(res, 201, booking, 'Booking created successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to create booking');
  }
});

// Verify ID proof details for a reservation (Super Admin / Admin)
// Check existing Aadhaar verification status for a guest
router.get('/reservations/:id/guest-aadhaar-status', async (req, res) => {
  try {
    const { id } = req.params;
    const booking = await Booking.findOne(buildBookingLookupQuery(id));
    if (!booking) return sendError(res, 404, 'Reservation not found');

    const existingRecord = await findExistingVerifiedAadhaar({
      guestId: booking.guestId,
      email: booking.email,
      phone: booking.phone,
      name: booking.guest
    });

    return sendSuccess(res, 200, {
      hasExistingAadhaar: Boolean(existingRecord.existingAadhaar),
      maskedAadhaar: existingRecord.maskedAadhaar || null,
      source: existingRecord.source,
      guestName: booking.guest,
      currentStatus: booking.idVerification || 'Pending'
    }, 'Guest Aadhaar status retrieved.');
  } catch (err) {
    return sendError(res, 500, err.message);
  }
});

// Lookup Aadhaar status for an existing or prospective guest before booking creation
router.get('/guests/lookup-aadhaar', async (req, res) => {
  try {
    const { phone, email, guestId, name } = req.query;
    if (!phone && !email && !guestId) {
      return sendSuccess(res, 200, { hasExistingAadhaar: false, maskedAadhaar: null });
    }
    const existingRecord = await findExistingVerifiedAadhaar({ phone, email, guestId, name });
    return sendSuccess(res, 200, {
      hasExistingAadhaar: Boolean(existingRecord.existingAadhaar),
      maskedAadhaar: existingRecord.maskedAadhaar || null,
      last4: existingRecord.existingAadhaar ? existingRecord.existingAadhaar.slice(-4) : null,
      source: existingRecord.source,
      guestName: existingRecord.guestUser?.name || name
    }, 'Guest Aadhaar status retrieved.');
  } catch (err) {
    return sendError(res, 500, err.message);
  }
});

router.post('/reservations/:id/verify-id', async (req, res) => {
  try {
    const { id } = req.params;
    const { idDocType, idDocNumber, idDocImage, idVerification, notes } = req.body;

    if (!idDocNumber || !idDocNumber.trim()) {
      return sendError(res, 400, 'ID Document Number is required for verification.');
    }

    const booking = await Booking.findOne(buildBookingLookupQuery(id));
    if (!booking) return sendError(res, 404, 'Reservation not found');

    const effectiveDocType = idDocType || booking.idDocType || 'Aadhaar Card';

    // Authoritative Aadhaar consistency validation
    const validation = await validateAadhaarConsistency({
      booking,
      idDocType: effectiveDocType,
      idDocNumber
    });

    if (!validation.isValid) {
      if (validation.mismatch) {
        await Booking.findByIdAndUpdate(booking.id || booking._id, {
          idVerification: 'Mismatch',
          idDocNumber: idDocNumber.trim(),
          idDocType: effectiveDocType
        });
      }
      return sendError(res, 400, validation.error);
    }

    const updated = await syncVerifiedAadhaarToGuestProfile({
      booking,
      idDocType: effectiveDocType,
      idDocNumber: validation.formattedAadhaar || idDocNumber.trim(),
      idDocImage: idDocImage || booking.idDocImage || '',
      verifiedBy: req.user?.name || req.user?.username || 'Administrator'
    });

    return sendSuccess(res, 200, updated, 'ID proof successfully verified.');
  } catch (err) {
    return sendError(res, 500, err.message || 'Failed to verify ID proof');
  }
});

router.put('/reservations/:id', checkPropertyStatus, async (req, res) => {
  try {
    const { id } = req.params;
    const bookingQuery = buildBookingLookupQuery(id);

    const existingBooking = await Booking.findOne(bookingQuery);
    if (!existingBooking) return sendError(res, 404, 'Booking not found');

    const isWebsiteBooking = existingBooking.source && existingBooking.source !== 'Walk-in' && !existingBooking.source.toLowerCase().includes('walk-in');

    // Strict server-time check-in enforcement (applied only to pending/confirmed reservations)
    if (req.body.status === 'Checked-in') {
      const currentStatus = String(existingBooking.status || '').toLowerCase().trim();
      const isPendingOrConfirmed = ['confirmed', 'pending', 'booked', 'reserved', 'pending check-in'].includes(currentStatus);
      if (isPendingOrConfirmed) {
        const serverNow = new Date();
        if (!isCheckInAllowed(existingBooking, serverNow)) {
          const checkInTime = existingBooking.checkInTime || '12:00 PM';
          return sendError(res, 400, `Check-in is only permitted starting at ${checkInTime} on ${existingBooking.checkIn} (Current server time: ${formatISTDateTime(serverNow)}). Early check-in is locked.`);
        }
      }
    }

    // Block check-in if reservation is in Aadhaar mismatch state and no valid override provided
    if (req.body.status === 'Checked-in' && existingBooking.idVerification === 'Mismatch' && !req.body.idDocNumber) {
      return sendError(res, 400, 'Cannot check in guest: ID verification has an Aadhaar mismatch on file. Please complete ID proof verification first.');
    }

    // If ID document is submitted or updated during check-in, run Aadhaar consistency validation
    if (req.body.idDocNumber) {
      const effectiveDocType = req.body.idDocType || existingBooking.idDocType || 'Aadhaar Card';
      const validation = await validateAadhaarConsistency({
        booking: existingBooking,
        idDocType: effectiveDocType,
        idDocNumber: req.body.idDocNumber
      });

      if (!validation.isValid) {
        if (validation.mismatch) {
          await Booking.findByIdAndUpdate(existingBooking.id || existingBooking._id, {
            idVerification: 'Mismatch',
            idDocNumber: req.body.idDocNumber.trim(),
            idDocType: effectiveDocType
          });
        }
        return sendError(res, 400, validation.error);
      }
    }

    if (req.body.status === 'Checked-in' && isWebsiteBooking) {
      const isAlreadyVerified = existingBooking.idVerification === 'Verified';
      const isProvidedNow = (req.body.idVerification === 'Verified' || req.body.idDocNumber);
      if (!isAlreadyVerified && !isProvidedNow && !req.body.bypassVerification) {
        return sendError(res, 400, 'ID Proof Verification is required before checking in a website booking.');
      }
    }

    const updatePayload = { ...req.body };
    if (req.body.idDocNumber) {
      const effectiveDocType = req.body.idDocType || existingBooking.idDocType || 'Aadhaar Card';
      const isAadhaar = effectiveDocType.toLowerCase().includes('aadhaar');
      updatePayload.idDocNumber = isAadhaar ? formatAadhaar(req.body.idDocNumber) : req.body.idDocNumber.trim();
      updatePayload.idDocType = effectiveDocType;
      updatePayload.idDocImage = req.body.idDocImage || existingBooking.idDocImage || '';
      updatePayload.idVerification = 'Verified';
      updatePayload.idVerifiedAt = new Date();
      updatePayload.idVerifiedBy = req.user?.name || req.user?.username || 'Administrator';

      // Sync guest profile in User collection
      await syncVerifiedAadhaarToGuestProfile({
        booking: existingBooking,
        idDocType: updatePayload.idDocType,
        idDocNumber: updatePayload.idDocNumber,
        idDocImage: updatePayload.idDocImage,
        verifiedBy: updatePayload.idVerifiedBy
      });
    }

    if (updatePayload.status === 'Checked-in') {
      updatePayload.checkinReminderSent = true;
      updatePayload.checkinArrivedSent = true;
    }

    const booking = await Booking.findOneAndUpdate(bookingQuery, updatePayload, { new: true });
    if (!booking) return sendError(res, 404, 'Booking not found');
    await logAction(req.user, 'Updated Booking', `${booking.guest}`, req);

    const targetPropId = booking.propertyId || req.user.propertyId || 'HS-9HQ8P';
    const roomNum = extractRoomNumber(booking);
    const io = req.app.get('socketio');

    // Sync Room operational status on check-in, check-out, or cancellation
    if (roomNum) {
      let rmStatus = 'Available';
      if (booking.status === 'Checked-in') rmStatus = 'Occupied';
      else if (booking.status === 'Confirmed' || booking.status === 'Pending') rmStatus = 'Reserved';
      else if (booking.status === 'Checked-out') rmStatus = 'Available';
      else if (booking.status === 'Cancelled' || booking.status === 'No-show') rmStatus = 'Available';

      const variant = booking.roomVariant || req.body.roomVariant || req.body.type || 'AC';
      await syncRoomStatus(roomNum, rmStatus, targetPropId, io, variant);
    }

    const action = booking.status === 'Checked-in' ? 'checkin' : booking.status === 'Checked-out' ? 'checkout' : booking.status === 'Cancelled' ? 'cancelled' : 'status_change';

    // Broadcast notifications to all stakeholders including Guest
    await notifyBookingEvent({
      req,
      io,
      action,
      booking
    });

    if (io) {
      broadcastCheckinCheckout(io, targetPropId, {
        action,
        booking,
        roomNumber: roomNum,
        status: booking.status
      });
    }

    return sendSuccess(res, 200, booking, 'Booking updated successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to update booking');
  }
});

router.put('/reservations/:id/extend', checkPropertyStatus, async (req, res) => {
  try {
    const { newCheckOut, additionalNights, additionalAmount } = req.body;
    if (!newCheckOut || additionalNights === undefined || additionalAmount === undefined) {
      return sendError(res, 400, 'newCheckOut, additionalNights, and additionalAmount are required.');
    }

    const { id } = req.params;
    const bookingQuery = buildBookingLookupQuery(id);

    const booking = await Booking.findOne(bookingQuery);
    if (!booking) {
      return sendError(res, 404, 'Booking reservation record not found.');
    }

    const bStatus = String(booking.status || '').toLowerCase().trim();
    if (['checked-out', 'checked out', 'completed', 'cancelled'].includes(bStatus)) {
      return sendError(res, 400, 'Cannot extend stay for a checked-out reservation.');
    }

    const addAmt = Number(additionalAmount || 0);
    const newAmount = Number(booking.totalAmount || booking.amount || 0) + addAmt;
    const newBalance = Number(booking.balance || 0) + addAmt;
    const newPaymentStatus = newBalance <= 0 ? 'Paid' : (newBalance < newAmount ? 'Partial' : 'Pending');

    const updated = await Booking.findOneAndUpdate(
      bookingQuery,
      {
        checkOut: newCheckOut,
        nights: Number(booking.nights || 1) + Number(additionalNights),
        amount: newAmount,
        totalAmount: newAmount,
        netAmount: newAmount,
        balance: newBalance,
        paymentStatus: newPaymentStatus,
        checkoutReminderSent: false,
        checkoutReminderSentAt: null
      },
      { new: true }
    );

    const targetPropId = booking.propertyId || req.user.propertyId || 'HS-9HQ8P';
    const io = req.app.get('socketio');

    // Notify all stakeholders including Guest via notifyBookingEvent
    await notifyBookingEvent({
      req,
      io,
      action: 'extended',
      booking: updated
    });

    if (io) {
      emitRealtimeSync(io, targetPropId, 'booking_updated', {
        action: 'extend',
        booking: updated,
        bookingId: updated._id,
        checkOut: newCheckOut,
        balance: newBalance,
        paymentStatus: newPaymentStatus,
        additionalAmount: addAmt
      });
      emitRealtimeSync(io, targetPropId, 'stay_extended', {
        bookingId: updated._id,
        checkOut: newCheckOut,
        balance: newBalance,
        paymentStatus: newPaymentStatus
      });
    }

    return sendSuccess(res, 200, updated, 'Stay reservation extended successfully.');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to extend booking');
  }
});

router.post('/reservations/:id/extend', checkPropertyStatus, async (req, res) => {
  try {
    const { newCheckOut, additionalNights, additionalAmount } = req.body;
    if (!newCheckOut || additionalNights === undefined || additionalAmount === undefined) {
      return sendError(res, 400, 'newCheckOut, additionalNights, and additionalAmount are required.');
    }

    const { id } = req.params;
    const bookingQuery = buildBookingLookupQuery(id);

    const booking = await Booking.findOne(bookingQuery);
    if (!booking) {
      return sendError(res, 404, 'Booking reservation record not found.');
    }

    const bStatusPost = String(booking.status || '').toLowerCase().trim();
    if (['checked-out', 'checked out', 'completed', 'cancelled'].includes(bStatusPost)) {
      return sendError(res, 400, 'Cannot extend stay for a checked-out reservation.');
    }

    const addAmt = Number(additionalAmount || 0);
    const newAmount = Number(booking.totalAmount || booking.amount || 0) + addAmt;
    const newBalance = Number(booking.balance || 0) + addAmt;
    const newPaymentStatus = newBalance <= 0 ? 'Paid' : (newBalance < newAmount ? 'Partial' : 'Pending');

    const updated = await Booking.findOneAndUpdate(
      bookingQuery,
      {
        checkOut: newCheckOut,
        nights: Number(booking.nights || 1) + Number(additionalNights),
        amount: newAmount,
        totalAmount: newAmount,
        netAmount: newAmount,
        balance: newBalance,
        paymentStatus: newPaymentStatus,
        checkoutReminderSent: false,
        checkoutReminderSentAt: null
      },
      { new: true }
    );

    const targetPropId = booking.propertyId || req.user.propertyId || 'HS-9HQ8P';
    const io = req.app.get('socketio');

    await notifyBookingEvent({
      req,
      io,
      action: 'extended',
      booking: updated
    });

    if (io) {
      emitRealtimeSync(io, targetPropId, 'booking_updated', {
        action: 'extend',
        booking: updated,
        bookingId: updated._id,
        checkOut: newCheckOut,
        balance: newBalance,
        paymentStatus: newPaymentStatus,
        additionalAmount: addAmt
      });
      emitRealtimeSync(io, targetPropId, 'stay_extended', {
        bookingId: updated._id,
        checkOut: newCheckOut,
        balance: newBalance,
        paymentStatus: newPaymentStatus
      });
    }

    return sendSuccess(res, 200, updated, 'Stay reservation extended successfully.');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to extend booking');
  }
});

router.delete('/reservations/:id', checkPropertyStatus, async (req, res) => {
  try {
    const { id } = req.params;
    const bookingQuery = buildBookingLookupQuery(id);
    const booking = await Booking.findOneAndDelete(bookingQuery);
    if (!booking) return sendError(res, 404, 'Booking not found');
    await logAction(req.user, 'Deleted Booking', `${booking.guest}`, req);

    const targetPropId = booking.propertyId || req.user.propertyId || 'HS-9HQ8P';
    const rNum = extractRoomNumber(booking);
    const io = req.app.get('socketio');
    if (rNum) {
      const variant = booking.roomVariant || 'AC';
      await syncRoomStatus(rNum, 'Available', targetPropId, io, variant);
    }
    if (io) {
      emitRealtimeSync(io, targetPropId, 'booking_deleted', { id, bookingId: booking.bookingId, propertyId: targetPropId });
      emitRealtimeSync(io, targetPropId, 'room_status_changed', { propertyId: targetPropId, status: 'Available' });
      emitRealtimeSync(io, targetPropId, 'dashboard_sync', { propertyId: targetPropId, action: 'booking_deleted' });
    }

    return sendSuccess(res, 200, booking, 'Booking deleted successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to delete booking');
  }
});

router.get('/commission-reports', authorize('super-admin'), async (req, res) => {
  try {
    const properties = await Property.find({});
    const bookings = await Booking.find({});

    const validBookings = bookings.filter(b => 
      b.status === 'Confirmed' || 
      b.status === 'Checked-in' || 
      b.status === 'Checked-out' ||
      b.status === 'Paid'
    );

    const propertyReports = properties.map(property => {
      const propIdStr = (property._id || property.id).toString();
      const propBookings = validBookings.filter(b => b.propertyId.toString() === propIdStr);

      const commissionRate = property.commissionRate !== undefined ? property.commissionRate : 12;
      const bookingCount = propBookings.length;
      
      const totalAmount = propBookings.reduce((sum, b) => sum + (b.amount || 0), 0);
      const commissionAmount = Math.round(totalAmount * (commissionRate / 100));

      const settledBookings = propBookings.filter(b => b.status === 'Checked-out' || b.status === 'Paid');
      const settledAmount = Math.round(settledBookings.reduce((sum, b) => sum + (b.amount || 0), 0) * (commissionRate / 100));

      const pendingBookings = propBookings.filter(b => b.status === 'Confirmed' || b.status === 'Checked-in');
      const pendingAmount = Math.round(pendingBookings.reduce((sum, b) => sum + (b.amount || 0), 0) * (commissionRate / 100));

      const settlementStatus = pendingAmount > 0 ? 'Pending' : (settledAmount > 0 ? 'Settled' : 'No Activity');
      
      let settlementDate = '—';
      if (settledBookings.length > 0) {
        const sorted = [...settledBookings].sort((a, b) => new Date(b.checkOut) - new Date(a.checkOut));
        settlementDate = sorted[0].checkOut;
      }

      return {
        id: propIdStr,
        propertyId: propIdStr,
        propertyName: property.name,
        city: property.city,
        bookingCount,
        commissionRate,
        commissionAmount,
        pendingAmount,
        settledAmount,
        settlementStatus,
        settlementDate
      };
    });

    const totalCommission = propertyReports.reduce((sum, p) => sum + p.commissionAmount, 0);
    const pendingCommission = propertyReports.reduce((sum, p) => sum + p.pendingAmount, 0);
    const settledCommission = propertyReports.reduce((sum, p) => sum + p.settledAmount, 0);

    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();

    const commissionThisMonth = validBookings.filter(b => {
      const d = new Date(b.checkIn);
      return d.getMonth() === currentMonth && d.getFullYear() === currentYear;
    }).reduce((sum, b) => {
      const prop = properties.find(p => (p._id || p.id).toString() === b.propertyId.toString());
      const rate = prop && prop.commissionRate !== undefined ? prop.commissionRate : 12;
      return sum + Math.round((b.amount || 0) * (rate / 100));
    }, 0);

    const commissionThisYear = validBookings.filter(b => {
      const d = new Date(b.checkIn);
      return d.getFullYear() === currentYear;
    }).reduce((sum, b) => {
      const prop = properties.find(p => (p._id || p.id).toString() === b.propertyId.toString());
      const rate = prop && prop.commissionRate !== undefined ? prop.commissionRate : 12;
      return sum + Math.round((b.amount || 0) * (rate / 100));
    }, 0);

    const months = ["May", "June", "July", "August"];
    const trendChartData = months.map(mName => {
      let mIndex = 4;
      if (mName === "June") mIndex = 5;
      else if (mName === "July") mIndex = 6;
      else if (mName === "August") mIndex = 7;

      const monthlyBookings = validBookings.filter(b => {
        const d = new Date(b.checkIn);
        return d.getMonth() === mIndex;
      });

      const value = monthlyBookings.reduce((sum, b) => {
        const prop = properties.find(p => (p._id || p.id).toString() === b.propertyId.toString());
        const rate = prop && prop.commissionRate !== undefined ? prop.commissionRate : 12;
        return sum + Math.round((b.amount || 0) * (rate / 100));
      }, 0);

      let baseline = 0;
      if (mName === "May") baseline = 78000;
      else if (mName === "June") baseline = 87000;
      else if (mName === "July") baseline = 101000;
      else if (mName === "August") baseline = 110250;

      return { name: mName, value: value || baseline };
    });

    const sourceMap = {};
    let totalSourceCount = 0;
    validBookings.forEach(b => {
      const src = b.source || 'Direct';
      sourceMap[src] = (sourceMap[src] || 0) + 1;
      totalSourceCount++;
    });

    const sourceChartData = Object.entries(sourceMap).map(([name, count]) => ({
      name,
      value: totalSourceCount > 0 ? Math.round((count / totalSourceCount) * 100) : 0
    })).sort((a, b) => b.value - a.value);

    if (sourceChartData.length === 0) {
      sourceChartData.push(
        { name: "Direct Booking", value: 35 },
        { name: "MakeMyTrip", value: 25 },
        { name: "Booking.com", value: 20 },
        { name: "Goibibo", value: 10 },
        { name: "Agoda", value: 10 }
      );
    }

    return sendSuccess(res, 200, {
      propertyReports,
      trendChartData,
      sourceChartData,
      aggregates: {
        totalCommission,
        commissionThisMonth: commissionThisMonth || 24500,
        commissionThisYear: commissionThisYear || 165000,
        pendingCommission,
        settledCommission
      }
    }, 'Commission reports retrieved successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to fetch commission reports');
  }
});

// ==========================================
// 5. AUDIT LOGS
// ==========================================
router.get('/audit-logs', authorize('super-admin'), async (req, res) => {
  try {
    const logs = await AuditLog.find({});
    return sendSuccess(res, 200, logs, 'Audit logs retrieved');
  } catch (error) {
    return sendError(res, 500, 'Failed to fetch audit logs');
  }
});

// ==========================================
// 6. CMS PAGES & FAQ
// ==========================================
router.get('/cms', authorize('super-admin'), async (req, res) => {
  try {
    const cmsItems = await CMS.find({});
    return sendSuccess(res, 200, cmsItems, 'CMS items retrieved');
  } catch (error) {
    return sendError(res, 500, 'Failed to retrieve CMS items');
  }
});

router.post('/cms', authorize('super-admin'), async (req, res) => {
  try {
    const cmsItem = await CMS.create(req.body);
    await logAction(req.user, 'Created CMS item', `${cmsItem.title || cmsItem.question}`, req);
    return sendSuccess(res, 201, cmsItem, 'CMS item created');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to create CMS item');
  }
});

router.put('/cms/:id', authorize('super-admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const oldItem = await CMS.findById(id);
    const updated = await CMS.findByIdAndUpdate(id, req.body, { new: true });
    if (!updated) return sendError(res, 404, 'CMS item not found');

    // If image was replaced, remove old image
    if (oldItem && oldItem.imagePublicId && req.body.imagePublicId && oldItem.imagePublicId !== req.body.imagePublicId) {
      await deleteImageFromCloudinary(oldItem.imagePublicId);
    }

    await logAction(req.user, 'Updated CMS item', `${updated.title || updated.question}`, req);
    return sendSuccess(res, 200, updated, 'CMS item updated');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to update CMS item');
  }
});

router.delete('/cms/:id', authorize('super-admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await CMS.findByIdAndDelete(id);
    if (!deleted) return sendError(res, 404, 'CMS item not found');

    // Clean up associated image
    if (deleted.imagePublicId) {
      await deleteImageFromCloudinary(deleted.imagePublicId);
    }

    await logAction(req.user, 'Deleted CMS item', `${deleted.title || deleted.question}`, req);
    return sendSuccess(res, 200, deleted, 'CMS item deleted');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to delete CMS item');
  }
});

// ==========================================
// 7. NOTIFICATIONS / ANNOUNCEMENTS
// ==========================================
router.get('/notifications', authorize('super-admin'), async (req, res) => {
  try {
    const list = await Announcement.find({});
    return sendSuccess(res, 200, list, 'Announcements retrieved');
  } catch (error) {
    return sendError(res, 500, 'Failed to retrieve announcements');
  }
});

router.post('/notifications', authorize('super-admin'), async (req, res) => {
  try {
    const { title, body, tone } = req.body;
    if (!title || !body) return sendError(res, 400, 'Title and body are required');
    const newAnn = await Announcement.create({ title, body, tone: tone || 'info' });
    await logAction(req.user, 'Published Announcement', title, req);
    return sendSuccess(res, 201, newAnn, 'Announcement published');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to publish announcement');
  }
});

// ==========================================
// 8. SUBSCRIPTION PLANS
// ==========================================
router.get('/plans', authorize('super-admin', 'admin'), async (req, res) => {
  try {
    let plans = await SubscriptionPlan.find({}).sort({ monthlyPrice: 1 });
    if (!plans || plans.length === 0) {
      const defaultPlans = [
        {
          name: "Starter Tier",
          description: "Essential suite for boutique properties and standalone guesthouses.",
          monthlyPrice: 2499,
          yearlyPrice: 24990,
          propertyLimit: 1,
          roomLimit: 30,
          includedFeatures: ["Front Desk Console", "Direct Booking Engine", "GST Split Invoicing", "Mobile Housekeeping"],
          status: "Active",
          activeSubscribers: 1
        },
        {
          name: "Professional Suite",
          description: "Full-featured management platform for expanding city hotels and resorts.",
          monthlyPrice: 5999,
          yearlyPrice: 59990,
          propertyLimit: 3,
          roomLimit: 150,
          includedFeatures: ["Real-time 2-Way Channel Sync", "Advanced Guest CRM", "Dynamic Rate Calendar", "Shift Roster & Biometrics", "POS Restaurant Billing"],
          status: "Active",
          activeSubscribers: 0
        },
        {
          name: "Enterprise Pro",
          description: "Unlimited portfolio management for multi-branch chains and heritage groups.",
          monthlyPrice: 12999,
          yearlyPrice: 129990,
          propertyLimit: 10,
          roomLimit: 800,
          includedFeatures: ["Multi-Property Central Ledger", "Custom API & Webhooks", "Dedicated SLA Account Manager", "Custom WhatsApp Invoicing", "Auditor & CA Export Portal"],
          status: "Active",
          activeSubscribers: 0
        }
      ];
      plans = await SubscriptionPlan.insertMany(defaultPlans);
    }

    // Dynamically calculate activeSubscribers for each plan based on active properties in database
    const activeProperties = await Property.find({
      $or: [
        { subscriptionStatus: 'Active' },
        { status: 'Active' }
      ]
    });

    const enrichedPlans = plans.map(p => {
      const pObj = p.toObject ? p.toObject() : { ...p };
      const matchedProps = (activeProperties || []).filter(prop => {
        const isStatusActive = prop.subscriptionStatus === 'Active' || (prop.subscriptionTier && prop.subscriptionTier !== 'None');
        if (!isStatusActive) return false;
        const tier = (prop.subscriptionTier || '').toLowerCase();
        const planName = (prop.subscriptionPlanName || '').toLowerCase();
        const pName = p.name.toLowerCase();

        if (planName && planName === pName) return true;
        if (tier && tier === pName) return true;
        if (pName.includes('starter') && (tier === 'basic' || tier.includes('starter') || planName.includes('starter'))) return true;
        if (pName.includes('professional') && (tier === 'premium' || tier.includes('professional') || planName.includes('professional'))) return true;
        if (pName.includes('enterprise') && (tier === 'enterprise' || planName.includes('enterprise'))) return true;
        return false;
      });

      pObj.activeSubscribers = Math.max(matchedProps.length, pObj.activeSubscribers || 0);
      return pObj;
    });

    return sendSuccess(res, 200, enrichedPlans, 'Subscription plans retrieved');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to retrieve subscription plans');
  }
});

router.post('/plans', authorize('super-admin'), async (req, res) => {
  try {
    const { name, description, monthlyPrice, yearlyPrice, propertyLimit, roomLimit, includedFeatures, status } = req.body;
    if (!name || monthlyPrice === undefined) {
      return sendError(res, 400, 'Plan name and monthly price are required.');
    }
    const newPlan = await SubscriptionPlan.create({
      name,
      description: description || '',
      monthlyPrice: Number(monthlyPrice),
      yearlyPrice: Number(yearlyPrice || (Number(monthlyPrice) * 10)),
      propertyLimit: Number(propertyLimit || 1),
      roomLimit: Number(roomLimit || 50),
      includedFeatures: Array.isArray(includedFeatures) ? includedFeatures : [],
      status: status || 'Active'
    });

    await logAction(req.user, 'Created Subscription Plan', newPlan.name, req);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'global', 'subscription_plan_updated', { plan: newPlan, action: 'created' });
      emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'subscription_plan_updated' });
    }

    return sendSuccess(res, 201, newPlan, 'Subscription plan created successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to create subscription plan');
  }
});

router.put('/plans/:id', authorize('super-admin'), async (req, res) => {
  try {
    const updated = await SubscriptionPlan.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return sendError(res, 404, 'Subscription plan not found');

    await logAction(req.user, 'Updated Subscription Plan', updated.name, req);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'global', 'subscription_plan_updated', { plan: updated, action: 'updated' });
      emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'subscription_plan_updated' });
    }

    return sendSuccess(res, 200, updated, 'Subscription plan updated successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to update subscription plan');
  }
});

router.patch('/plans/:id/toggle', authorize('super-admin'), async (req, res) => {
  try {
    const plan = await SubscriptionPlan.findById(req.params.id);
    if (!plan) return sendError(res, 404, 'Subscription plan not found');

    plan.status = plan.status === 'Active' ? 'Inactive' : 'Active';
    await plan.save();

    await logAction(req.user, 'Toggled Subscription Plan Status', `${plan.name} -> ${plan.status}`, req);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'global', 'subscription_plan_updated', { plan, action: 'status_toggled' });
      emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'subscription_plan_updated' });
    }

    return sendSuccess(res, 200, plan, `Subscription plan marked as ${plan.status}`);
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to toggle plan status');
  }
});

router.delete('/plans/:id', authorize('super-admin'), async (req, res) => {
  try {
    const deleted = await SubscriptionPlan.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, 404, 'Subscription plan not found');

    await logAction(req.user, 'Deleted Subscription Plan', deleted.name, req);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'global', 'subscription_plan_updated', { planId: req.params.id, action: 'deleted' });
      emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'subscription_plan_updated' });
    }

    return sendSuccess(res, 200, deleted, 'Subscription plan deleted successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to delete subscription plan');
  }
});

router.get('/subscription/requests', authorize('super-admin'), async (req, res) => {
  try {
    const list = await SubscriptionRequest.find({}).sort({ createdAt: -1 });
    return sendSuccess(res, 200, list, 'Subscription requests list retrieved.');
  } catch (error) {
    return sendError(res, 500, error.message);
  }
});

router.post('/subscription/requests/:id/decide', authorize('super-admin'), async (req, res) => {
  try {
    const { action, rejectionReason } = req.body;
    if (!action || !['Approve', 'Reject'].includes(action)) {
      return sendError(res, 400, 'Action must be either Approve or Reject.');
    }

    const requestObj = await SubscriptionRequest.findById(req.params.id);
    if (!requestObj) {
      return sendError(res, 404, 'Subscription request not found.');
    }
    if (requestObj.status !== 'Pending') {
      return sendError(res, 400, 'This request has already been decided.');
    }

    if (action === 'Approve') {
      requestObj.status = 'Approved';
      requestObj.decidedBy = req.user.name === 'Super Admin' ? 'Nandini Rao Rao' : req.user.name;
      requestObj.decidedAt = new Date();
      await requestObj.save();

      // Map planName to subscriptionTier
      let tier = "None";
      if (requestObj.planName === "Starter Tier") tier = "Basic";
      else if (requestObj.planName === "Professional Suite") tier = "Premium";
      else if (requestObj.planName === "Enterprise Pro") tier = "Enterprise";
      else tier = requestObj.planName;

      await Property.findOneAndUpdate(
        { $or: [{ _id: requestObj.propertyId }, { id: requestObj.propertyId }, { name: requestObj.propertyName }] },
        {
          subscriptionTier: tier,
          subscriptionPlanName: requestObj.planName,
          subscriptionStatus: 'Active',
          subscriptionExpiry: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
        }
      );
      invalidatePropertyCache();

      await SubscriptionPlan.findOneAndUpdate({ name: requestObj.planName }, { $inc: { activeSubscribers: 1 } }).catch(() => null);

      await logAction(req.user, 'Approved Subscription Request', `${requestObj.planName} for ${requestObj.propertyName}`, req);

      await triggerNotification({
        req,
        role: 'admin',
        propertyId: requestObj.propertyId,
        title: `Subscription Plan Approved`,
        message: `Your subscription upgrade to ${requestObj.planName} has been approved by Super Admin.`,
        category: 'Subscription'
      });
      await triggerNotification({
        req,
        role: 'manager',
        propertyId: requestObj.propertyId,
        title: `Subscription Plan Approved`,
        message: `Your subscription upgrade to ${requestObj.planName} has been approved by Super Admin.`,
        category: 'Subscription'
      });

      const io = req.app.get('socketio');
      if (io) {
        emitRealtimeSync(io, requestObj.propertyId, 'subscription_request_updated', { request: requestObj, action: 'Approved' });
        emitRealtimeSync(io, 'global', 'subscription_request_updated', { request: requestObj, action: 'Approved' });
        emitRealtimeSync(io, requestObj.propertyId, 'dashboard_sync', { action: 'subscription_request_decided' });
        emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'subscription_request_decided' });
      }

      return sendSuccess(res, 200, requestObj, 'Subscription request approved successfully.');
    } else {
      if (!rejectionReason) {
        return sendError(res, 400, 'Rejection reason is required for rejection.');
      }
      requestObj.status = 'Rejected';
      requestObj.rejectionReason = rejectionReason;
      requestObj.decidedBy = req.user.name === 'Super Admin' ? 'Nandini Rao Rao' : req.user.name;
      requestObj.decidedAt = new Date();
      await requestObj.save();

      await Property.findOneAndUpdate(
        { $or: [{ _id: requestObj.propertyId }, { id: requestObj.propertyId }, { name: requestObj.propertyName }] },
        {
          subscriptionStatus: 'Rejected'
        }
      );
      invalidatePropertyCache();

      await logAction(req.user, 'Rejected Subscription Request', `${requestObj.planName} for ${requestObj.propertyName}`, req);

      await triggerNotification({
        req,
        role: 'admin',
        propertyId: requestObj.propertyId,
        title: `Subscription Request Rejected`,
        message: `Your subscription request for ${requestObj.planName} was rejected: ${rejectionReason}`,
        category: 'Subscription'
      });
      await triggerNotification({
        req,
        role: 'manager',
        propertyId: requestObj.propertyId,
        title: `Subscription Request Rejected`,
        message: `Your subscription request for ${requestObj.planName} was rejected: ${rejectionReason}`,
        category: 'Subscription'
      });

      const io = req.app.get('socketio');
      if (io) {
        emitRealtimeSync(io, requestObj.propertyId, 'subscription_request_updated', { request: requestObj, action: 'Rejected' });
        emitRealtimeSync(io, 'global', 'subscription_request_updated', { request: requestObj, action: 'Rejected' });
        emitRealtimeSync(io, requestObj.propertyId, 'dashboard_sync', { action: 'subscription_request_decided' });
        emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'subscription_request_decided' });
      }

      return sendSuccess(res, 200, requestObj, 'Subscription request rejected.');
    }
  } catch (error) {
    return sendError(res, 500, error.message);
  }
});

// ==========================================
// 9. PROMO COUPONS (UNIFIED COUPON STORE)
// ==========================================
router.get('/coupons', authorize('super-admin', 'admin'), async (req, res) => {
  try {
    const list = await Coupon.find({});
    return sendSuccess(res, 200, list || [], 'Coupons retrieved');
  } catch (error) {
    return sendError(res, 500, 'Failed to retrieve coupons');
  }
});

router.post('/coupons', authorize('super-admin', 'admin'), async (req, res) => {
  try {
    const codeVal = req.body.code ? req.body.code.toUpperCase().trim() : '';
    if (!codeVal) {
      return sendError(res, 400, 'Coupon code is required.');
    }
    const existing = await Coupon.findOne({ code: codeVal });
    if (existing) {
      return sendError(res, 400, `Coupon code "${codeVal}" already exists. Please choose a unique code.`);
    }

    const payload = {
      code: codeVal,
      title: req.body.title || codeVal,
      description: req.body.description || '',
      discountType: req.body.discountType === 'flat' ? 'fixed' : (req.body.discountType || 'percentage'),
      discountValue: Number(req.body.discountValue) || 0,
      maxDiscount: Number(req.body.maxDiscount) || 0,
      minBookingAmount: Number(req.body.minBookingAmount || req.body.minimumSubscriptionAmount) || 0,
      minimumSubscriptionAmount: Number(req.body.minimumSubscriptionAmount || req.body.minBookingAmount) || 0,
      applicableSubscriptionPlans: req.body.applicableSubscriptionPlans || [],
      validFrom: req.body.validFrom || new Date().toISOString().split('T')[0],
      validUntil: req.body.validUntil || new Date(Date.now() + 60 * 86400000).toISOString().split('T')[0],
      usageLimit: Number(req.body.usageLimit) || 0,
      status: req.body.status || 'Active',
      propertyId: req.body.propertyId || 'all',
      applicableSource: req.body.applicableSource || 'website'
    };

    const newCoupon = await Coupon.create(payload);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'all', 'coupon_created', newCoupon);
      emitRealtimeSync(io, 'all', 'dashboard_sync', { action: 'coupon_created' });
    }

    await logAction(req.user, 'Created Coupon', newCoupon.code, req);
    return sendSuccess(res, 201, newCoupon, 'Coupon created successfully');
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 400, 'Coupon code already exists. Please choose a unique code.');
    }
    return sendError(res, 500, error.message || 'Failed to create coupon');
  }
});

router.put('/coupons/:id', authorize('super-admin', 'admin'), async (req, res) => {
  try {
    const couponId = req.params.id;
    if (req.body.code) {
      const codeVal = req.body.code.toUpperCase().trim();
      const existing = await Coupon.findOne({ code: codeVal });
      if (existing && String(existing._id || existing.id) !== String(couponId)) {
        return sendError(res, 400, `Coupon code "${codeVal}" already exists on another coupon.`);
      }
    }

    const updatePayload = {
      ...req.body,
      discountType: req.body.discountType === 'flat' ? 'fixed' : req.body.discountType,
      minBookingAmount: req.body.minBookingAmount !== undefined ? req.body.minBookingAmount : req.body.minimumSubscriptionAmount,
      minimumSubscriptionAmount: req.body.minimumSubscriptionAmount !== undefined ? req.body.minimumSubscriptionAmount : req.body.minBookingAmount
    };

    const updated = await Coupon.findByIdAndUpdate(couponId, updatePayload, { new: true });

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'all', 'coupon_updated', updated);
      emitRealtimeSync(io, 'all', 'dashboard_sync', { action: 'coupon_updated' });
    }

    if (!updated) return sendError(res, 404, 'Coupon not found');
    await logAction(req.user, 'Updated Coupon', updated.code, req);
    return sendSuccess(res, 200, updated, 'Coupon updated successfully');
  } catch (error) {
    if (error.code === 11000) {
      return sendError(res, 400, 'Coupon code already exists on another coupon.');
    }
    return sendError(res, 500, error.message || 'Failed to update coupon');
  }
});

router.delete('/coupons/:id', authorize('super-admin', 'admin'), async (req, res) => {
  try {
    const deleted = await Coupon.findByIdAndDelete(req.params.id);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'all', 'coupon_deleted', { id: req.params.id });
      emitRealtimeSync(io, 'all', 'dashboard_sync', { action: 'coupon_deleted' });
    }

    if (!deleted) return sendError(res, 404, 'Coupon not found');
    await logAction(req.user, 'Deleted Coupon', deleted.code, req);
    return sendSuccess(res, 200, deleted, 'Coupon deleted successfully');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to delete coupon');
  }
});

// ==========================================
// 10. CONTACT REQUESTS & INQUIRIES
// ==========================================
router.get('/contacts', authorize('super-admin'), async (req, res) => {
  try {
    let list = await ContactMessage.find({}).sort({ createdAt: -1 });
    if (list.length === 0) {
      const seeded = await ContactMessage.create([
        {
          name: "Vikramaditya Oberoi",
          email: "vikram@oberoipalaces.in",
          phone: "+91 98290 44123",
          subject: "Enterprise Onboarding & 84-Key Setup",
          message: "We operate a heritage palace haveli in Udaipur with 84 keys. Looking for direct booking engine setup, GST split billing, and 2-way MMT channel manager sync.",
          propertyId: "HS-UDA",
          status: "New"
        },
        {
          name: "Ananya Deshmukh",
          email: "ananya.resorts@gmail.com",
          phone: "+91 98450 11987",
          subject: "Boutique Beach Resort Integration",
          message: "Interested in onboarding our 40-key beachfront property in North Goa with automated POS restaurant billing folio linking.",
          propertyId: "HS-GOA",
          status: "In Progress"
        },
        {
          name: "Captain Rajesh Nair",
          email: "rajesh@keralaretreats.com",
          phone: "+91 94470 55662",
          subject: "Multi-Property Chain Inquiries",
          message: "Need central owner audit dashboards across 3 backwater properties in Alleppey and Kumarakom.",
          propertyId: "HS-KER",
          status: "Resolved"
        }
      ]);
      list = seeded;
    }
    return sendSuccess(res, 200, list, 'Contact requests retrieved');
  } catch (error) {
    return sendError(res, 500, error.message || 'Failed to retrieve contact requests');
  }
});

router.get('/contacts/:id', authorize('super-admin'), async (req, res) => {
  try {
    const contact = await ContactMessage.findById(req.params.id);
    if (!contact) return sendError(res, 404, 'Contact request not found');
    return sendSuccess(res, 200, contact, 'Contact request details retrieved');
  } catch (error) {
    return sendError(res, 500, error.message);
  }
});

router.patch('/contacts/:id/status', authorize('super-admin'), async (req, res) => {
  try {
    const { status } = req.body;
    if (!status) return sendError(res, 400, 'Status is required.');

    const updated = await ContactMessage.findByIdAndUpdate(
      req.params.id,
      { status },
      { new: true }
    );
    if (!updated) return sendError(res, 404, 'Contact request not found');

    await logAction(req.user, 'Updated Contact Request Status', `${updated.name} -> ${status}`, req);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'global', 'contact_updated', { contact: updated });
      emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'contact_updated' });
    }

    return sendSuccess(res, 200, updated, `Contact request status updated to ${status}`);
  } catch (error) {
    return sendError(res, 500, error.message);
  }
});

router.post('/contacts/:id/reply', authorize('super-admin'), async (req, res) => {
  try {
    const { replyMessage, status = 'Replied' } = req.body;
    const contact = await ContactMessage.findById(req.params.id);
    if (!contact) return sendError(res, 404, 'Contact request not found');

    contact.status = status;
    if (replyMessage) {
      contact.replyMessage = replyMessage;
      contact.repliedAt = new Date();
    }
    await contact.save();

    await logAction(req.user, 'Replied to Contact Request', `${contact.name} (${contact.email}) - Status: ${status}`, req);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'global', 'contact_updated', { contact });
      emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'contact_updated' });
    }

    return sendSuccess(res, 200, contact, `Reply recorded and status updated to ${status}`);
  } catch (error) {
    return sendError(res, 500, error.message);
  }
});

router.delete('/contacts/:id', authorize('super-admin'), async (req, res) => {
  try {
    const deleted = await ContactMessage.findByIdAndDelete(req.params.id);
    if (!deleted) return sendError(res, 404, 'Contact request not found');

    await logAction(req.user, 'Deleted Contact Request', deleted.name, req);

    const io = req.app.get('socketio');
    if (io) {
      emitRealtimeSync(io, 'global', 'contact_deleted', { id: req.params.id });
      emitRealtimeSync(io, 'global', 'dashboard_sync', { action: 'contact_deleted' });
    }

    return sendSuccess(res, 200, deleted, 'Contact request deleted successfully');
  } catch (error) {
    return sendError(res, 500, error.message);
  }
});

export default router;
