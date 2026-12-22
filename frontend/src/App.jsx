import React from "react";
import { BrowserRouter, Routes, Route, useParams, useLocation, Outlet, Navigate } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { LoaderDataContext } from "@/utils/tanstack-router-mock";
import { AuthLayout } from "./layouts/AuthLayout";
import { authService } from "./services/auth";
import { DashboardSecurityProvider } from "./components/common/DashboardSecurityProvider";

// Import Public Pages
import { Route as Home } from "./pages/Home";
const About = { component: React.lazy(() => import('./pages/About').then(m => ({ default: m.Route.component }))) };
const Features = { component: React.lazy(() => import('./pages/Features').then(m => ({ default: m.Route.component }))) };
const Pricing = { component: React.lazy(() => import('./pages/Pricing').then(m => ({ default: m.Route.component }))) };
const Contact = { component: React.lazy(() => import('./pages/Contact').then(m => ({ default: m.Route.component }))) };
const Search = { component: React.lazy(() => import('./pages/Search').then(m => ({ default: m.Route.component }))) };
const RoomDetails = { component: React.lazy(() => import('./pages/RoomDetails').then(m => ({ default: m.Route.component }))) };
const HotelDetails = { component: React.lazy(() => import('./pages/HotelDetails').then(m => ({ default: m.Route.component }))) };
const BlogIndex = { component: React.lazy(() => import('./pages/BlogIndex').then(m => ({ default: m.Route.component }))) };
const BlogPost = { component: React.lazy(() => import('./pages/BlogPost').then(m => ({ default: m.Route.component }))) };
const Login = { component: React.lazy(() => import('./pages/Login').then(m => ({ default: m.Route.component }))) };
const Register = { component: React.lazy(() => import('./pages/Register').then(m => ({ default: m.Route.component }))) };
const ForgotPassword = { component: React.lazy(() => import('./pages/ForgotPassword').then(m => ({ default: m.Route.component }))) };
const ResetPassword = { component: React.lazy(() => import('./pages/ResetPassword').then(m => ({ default: m.Route.component }))) };
const VerifyOtp = { component: React.lazy(() => import('./pages/VerifyOtp').then(m => ({ default: m.Route.component }))) };
const BookingIndex = { component: React.lazy(() => import('./pages/BookingIndex').then(m => ({ default: m.Route.component }))) };
const BookingConfirmation = { component: React.lazy(() => import('./pages/BookingConfirmation').then(m => ({ default: m.Route.component }))) };
const PrivacyPolicy = { component: React.lazy(() => import('./pages/PrivacyPolicy').then(m => ({ default: m.Route.component }))) };
const Terms = { component: React.lazy(() => import('./pages/Terms').then(m => ({ default: m.Route.component }))) };
const DeleteAccount = { component: React.lazy(() => import('./pages/DeleteAccount').then(m => ({ default: m.Route.component }))) };

// Import Admin Workspace Pages
const AdminLayout = { component: React.lazy(() => import('./roles/admin/pages/AdminLayout').then(m => ({ default: m.Route.component }))) };
const AdminDashboard = { component: React.lazy(() => import('./roles/admin/pages/Dashboard').then(m => ({ default: m.Route.component }))) };
const AdminApprovals = { component: React.lazy(() => import('./roles/admin/pages/Approvals').then(m => ({ default: m.Route.component }))) };
const AdminViewApproval = { component: React.lazy(() => import('./roles/admin/pages/ViewApproval').then(m => ({ default: m.Route.component }))) };
const AdminBilling = { component: React.lazy(() => import('./roles/admin/pages/Billing').then(m => ({ default: m.Route.component }))) };
const AdminChannels = { component: React.lazy(() => import('./roles/admin/pages/Channels').then(m => ({ default: m.Route.component }))) };
const AdminGuests = { component: React.lazy(() => import('./roles/admin/pages/Guests').then(m => ({ default: m.Route.component }))) };
const AdminAddGuest = { component: React.lazy(() => import('./roles/admin/pages/AddGuest').then(m => ({ default: m.Route.component }))) };
const AdminEditGuest = { component: React.lazy(() => import('./roles/admin/pages/EditGuest').then(m => ({ default: m.Route.component }))) };
const AdminViewGuest = { component: React.lazy(() => import('./roles/admin/pages/ViewGuest').then(m => ({ default: m.Route.component }))) };
const AdminNotifications = { component: React.lazy(() => import('./roles/admin/pages/Notifications').then(m => ({ default: m.Route.component }))) };
const AdminNotificationDetails = { component: React.lazy(() => import('./roles/admin/pages/NotificationDetails').then(m => ({ default: m.Route.component }))) };
const AdminPayments = { component: React.lazy(() => import('./roles/admin/pages/Payments').then(m => ({ default: m.Route.component }))) };
const AdminPaymentDetails = { component: React.lazy(() => import('./roles/admin/pages/PaymentDetails').then(m => ({ default: m.Route.component }))) };
const AdminReports = { component: React.lazy(() => import('./roles/admin/pages/Reports').then(m => ({ default: m.Route.component }))) };
const AdminReservations = { component: React.lazy(() => import('./roles/admin/pages/Reservations').then(m => ({ default: m.Route.component }))) };
const AdminRooms = { component: React.lazy(() => import('./roles/admin/pages/Rooms').then(m => ({ default: m.Route.component }))) };
const AdminAddRoom = { component: React.lazy(() => import('./roles/admin/pages/AddRoom').then(m => ({ default: m.Route.component }))) };
const AdminAddRoomType = { component: React.lazy(() => import('./roles/admin/pages/AddRoomType').then(m => ({ default: m.Route.component }))) };
const AdminViewRoom = { component: React.lazy(() => import('./roles/admin/pages/ViewRoom').then(m => ({ default: m.Route.component }))) };
const AdminEditRoom = { component: React.lazy(() => import('./roles/admin/pages/EditRoom').then(m => ({ default: m.Route.component }))) };
const AdminEditRoomType = { component: React.lazy(() => import('./roles/admin/pages/EditRoomType').then(m => ({ default: m.Route.component }))) };
const AdminSettings = { component: React.lazy(() => import('./roles/admin/pages/Settings').then(m => ({ default: m.Route.component }))) };
const AdminStaff = { component: React.lazy(() => import('./roles/admin/pages/Staff').then(m => ({ default: m.Route.component }))) };
const AdminAddStaff = { component: React.lazy(() => import('./roles/admin/pages/AddStaff').then(m => ({ default: m.Route.component }))) };
const AdminEditStaff = { component: React.lazy(() => import('./roles/admin/pages/EditStaff').then(m => ({ default: m.Route.component }))) };
const AdminViewStaff = { component: React.lazy(() => import('./roles/admin/pages/ViewStaff').then(m => ({ default: m.Route.component }))) };
const AdminTaxes = { component: React.lazy(() => import('./roles/admin/pages/Taxes').then(m => ({ default: m.Route.component }))) };
const AdminFeedback = { component: React.lazy(() => import('./roles/admin/pages/Feedback').then(m => ({ default: m.Route.component }))) };
const AdminViewFeedback = { component: React.lazy(() => import('./roles/admin/pages/ViewFeedback').then(m => ({ default: m.Route.component }))) };
const AdminCrm = { component: React.lazy(() => import('./roles/admin/pages/Crm').then(m => ({ default: m.Route.component }))) };
const AdminSubscription = { component: React.lazy(() => import('./roles/admin/pages/Subscription').then(m => ({ default: m.Route.component }))) };
const AdminCoupons = { component: React.lazy(() => import('./roles/admin/pages/Coupons').then(m => ({ default: m.Route.component }))) };
const AdminAddCoupon = { component: React.lazy(() => import('./roles/admin/pages/AddCoupon').then(m => ({ default: m.Route.component }))) };
const AdminEditCoupon = { component: React.lazy(() => import('./roles/admin/pages/EditCoupon').then(m => ({ default: m.Route.component }))) };
const AdminViewCoupon = { component: React.lazy(() => import('./roles/admin/pages/ViewCoupon').then(m => ({ default: m.Route.component }))) };
const AdminProfile = { component: React.lazy(() => import('./roles/admin/pages/Profile').then(m => ({ default: m.Route.component }))) };
const AdminAddReservation = { component: React.lazy(() => import('./roles/admin/pages/AddReservation').then(m => ({ default: m.Route.component }))) };
const AdminEditReservation = { component: React.lazy(() => import('./roles/admin/pages/EditReservation').then(m => ({ default: m.Route.component }))) };
const AdminViewReservation = { component: React.lazy(() => import('./roles/admin/pages/ViewReservation').then(m => ({ default: m.Route.component }))) };
const AdminExtendReservation = { component: React.lazy(() => import('./roles/admin/pages/ExtendReservation').then(m => ({ default: m.Route.component }))) };
const AdminCheckInDetails = { component: React.lazy(() => import('./roles/admin/pages/CheckInDetails').then(m => ({ default: m.Route.component }))) };

// Import Manager Workspace Pages
const ManagerLayout = { component: React.lazy(() => import('./roles/manager/pages/ManagerLayout').then(m => ({ default: m.Route.component }))) };
const ManagerDashboard = { component: React.lazy(() => import('./roles/manager/pages/Dashboard').then(m => ({ default: m.Route.component }))) };
const ManagerApprovals = { component: React.lazy(() => import('./roles/manager/pages/Approvals').then(m => ({ default: m.Route.component }))) };
const ManagerArrivals = { component: React.lazy(() => import('./roles/manager/pages/Arrivals').then(m => ({ default: m.Route.component }))) };
const ManagerCheckInDetails = { component: React.lazy(() => import('./roles/manager/pages/CheckInDetails').then(m => ({ default: m.Route.component }))) };
const ManagerFeedback = { component: React.lazy(() => import('./roles/manager/pages/Feedback').then(m => ({ default: m.Route.component }))) };
const ManagerViewFeedback = { component: React.lazy(() => import('./roles/manager/pages/ViewFeedback').then(m => ({ default: m.Route.component }))) };
const ManagerBilling = { component: React.lazy(() => import('./roles/manager/pages/Billing').then(m => ({ default: m.Route.component }))) };
const ManagerViewBilling = { component: React.lazy(() => import('./roles/manager/pages/ViewBilling').then(m => ({ default: m.Route.component }))) };
const ManagerPayments = { component: React.lazy(() => import('./roles/manager/pages/Payments').then(m => ({ default: m.Route.component }))) };
const ManagerPaymentDetails = { component: React.lazy(() => import('./roles/manager/pages/PaymentDetails').then(m => ({ default: m.Route.component }))) };
const ManagerGuests = { component: React.lazy(() => import('./roles/manager/pages/Guests').then(m => ({ default: m.Route.component }))) };
const ManagerNotifications = { component: React.lazy(() => import('./roles/manager/pages/Notifications').then(m => ({ default: m.Route.component }))) };
const ManagerNotificationDetails = { component: React.lazy(() => import('./roles/manager/pages/NotificationDetails').then(m => ({ default: m.Route.component }))) };
const ManagerOccupancy = { component: React.lazy(() => import('./roles/manager/pages/Occupancy').then(m => ({ default: m.Route.component }))) };
const ManagerReports = { component: React.lazy(() => import('./roles/manager/pages/Reports').then(m => ({ default: m.Route.component }))) };
const ManagerViewReport = { component: React.lazy(() => import('./roles/manager/pages/ViewReport').then(m => ({ default: m.Route.component }))) };
const ManagerReservations = { component: React.lazy(() => import('./roles/manager/pages/Reservations').then(m => ({ default: m.Route.component }))) };
const ManagerAddReservation = { component: React.lazy(() => import('./roles/manager/pages/AddReservation').then(m => ({ default: m.Route.component }))) };
const ManagerViewReservation = { component: React.lazy(() => import('./roles/manager/pages/ViewReservation').then(m => ({ default: m.Route.component }))) };
const ManagerEditReservation = { component: React.lazy(() => import('./roles/manager/pages/EditReservation').then(m => ({ default: m.Route.component }))) };
const ManagerExtendReservation = { component: React.lazy(() => import('./roles/manager/pages/ExtendReservation').then(m => ({ default: m.Route.component }))) };
const ManagerShifts = { component: React.lazy(() => import('./roles/manager/pages/Shifts').then(m => ({ default: m.Route.component }))) };
const ManagerProfile = { component: React.lazy(() => import('./roles/manager/pages/Profile').then(m => ({ default: m.Route.component }))) };
const ManagerRooms = { component: React.lazy(() => import('./roles/manager/pages/Rooms').then(m => ({ default: m.Route.component }))) };
const ManagerViewGuest = { component: React.lazy(() => import('./roles/manager/pages/ViewGuest').then(m => ({ default: m.Route.component }))) };
const ManagerViewApproval = { component: React.lazy(() => import('./roles/manager/pages/ViewApproval').then(m => ({ default: m.Route.component }))) };
const ManagerViewStaff = { component: React.lazy(() => import('./roles/manager/pages/ViewStaff').then(m => ({ default: m.Route.component }))) };
const ManagerAddStaff = { component: React.lazy(() => import('./roles/manager/pages/AddStaff').then(m => ({ default: m.Route.component }))) };
const ManagerEditStaff = { component: React.lazy(() => import('./roles/manager/pages/EditStaff').then(m => ({ default: m.Route.component }))) };
const ManagerViewShift = { component: React.lazy(() => import('./roles/manager/pages/ViewShift').then(m => ({ default: m.Route.component }))) };
const ManagerAttendance = { component: React.lazy(() => import('./roles/manager/pages/Attendance').then(m => ({ default: m.Route.component }))) };
const ManagerViewAttendance = { component: React.lazy(() => import('./roles/manager/pages/ViewAttendance').then(m => ({ default: m.Route.component }))) };

// Import Receptionist Workspace Pages
const ReceptionLayout = { component: React.lazy(() => import('./roles/receptionist/pages/ReceptionLayout').then(m => ({ default: m.Route.component }))) };
const ReceptionDashboard = { component: React.lazy(() => import('./roles/receptionist/pages/Dashboard').then(m => ({ default: m.Route.component }))) };
const ReceptionCheckIn = { component: React.lazy(() => import('./roles/receptionist/pages/CheckIn').then(m => ({ default: m.Route.component }))) };
const ReceptionCheckOut = { component: React.lazy(() => import('./roles/receptionist/pages/CheckOut').then(m => ({ default: m.Route.component }))) };
const ReceptionFolio = { component: React.lazy(() => import('./roles/receptionist/pages/Folio').then(m => ({ default: m.Route.component }))) };
const ReceptionGuestSearch = { component: React.lazy(() => import('./roles/receptionist/pages/GuestSearch').then(m => ({ default: m.Route.component }))) };
const ReceptionIdCapture = { component: React.lazy(() => import('./roles/receptionist/pages/IdCapture').then(m => ({ default: m.Route.component }))) };
const ReceptionMaintenance = { component: React.lazy(() => import('./roles/receptionist/pages/Maintenance').then(m => ({ default: m.Route.component }))) };
const ReceptionNewBooking = { component: React.lazy(() => import('./roles/receptionist/pages/NewBooking').then(m => ({ default: m.Route.component }))) };
const ReceptionNotifications = { component: React.lazy(() => import('./roles/receptionist/pages/Notifications').then(m => ({ default: m.Route.component }))) };
const ReceptionPayments = { component: React.lazy(() => import('./roles/receptionist/pages/Payments').then(m => ({ default: m.Route.component }))) };
const ReceptionPaymentDetails = { component: React.lazy(() => import('./roles/receptionist/pages/PaymentDetails').then(m => ({ default: m.Route.component }))) };
const ReceptionReservations = { component: React.lazy(() => import('./roles/receptionist/pages/Reservations').then(m => ({ default: m.Route.component }))) };
const ReceptionRoomAssignment = { component: React.lazy(() => import('./roles/receptionist/pages/RoomAssignment').then(m => ({ default: m.Route.component }))) };
const ReceptionProfile = { component: React.lazy(() => import('./roles/receptionist/pages/Profile').then(m => ({ default: m.Route.component }))) };
const ReceptionCheckInDetails = { component: React.lazy(() => import('./roles/receptionist/pages/CheckInDetails').then(m => ({ default: m.Route.component }))) };
const ReceptionCheckOutDetails = { component: React.lazy(() => import('./roles/receptionist/pages/CheckOutDetails').then(m => ({ default: m.Route.component }))) };
const ReceptionFolioDetails = { component: React.lazy(() => import('./roles/receptionist/pages/FolioDetails').then(m => ({ default: m.Route.component }))) };
const ReceptionReservationDetails = { component: React.lazy(() => import('./roles/receptionist/pages/ReservationDetails').then(m => ({ default: m.Route.component }))) };
const ReceptionExtendReservation = { component: React.lazy(() => import('./roles/receptionist/pages/ExtendReservation').then(m => ({ default: m.Route.component }))) };
const ReceptionRoomDetails = { component: React.lazy(() => import('./roles/receptionist/pages/RoomDetails').then(m => ({ default: m.Route.component }))) };
const ReceptionGuestDetails = { component: React.lazy(() => import('./roles/receptionist/pages/GuestDetails').then(m => ({ default: m.Route.component }))) };
const ReceptionNotificationDetails = { component: React.lazy(() => import('./roles/receptionist/pages/NotificationDetails').then(m => ({ default: m.Route.component }))) };
const ReceptionFeedback = { component: React.lazy(() => import('./roles/receptionist/pages/Feedback').then(m => ({ default: m.Route.component }))) };
const ReceptionViewFeedback = { component: React.lazy(() => import('./roles/receptionist/pages/ViewFeedback').then(m => ({ default: m.Route.component }))) };

// Import Guest Workspace Pages
const GuestLayout = { component: React.lazy(() => import('./roles/guest/pages/GuestLayout').then(m => ({ default: m.Route.component }))) };
const GuestDashboard = { component: React.lazy(() => import('./roles/guest/pages/Dashboard').then(m => ({ default: m.Route.component }))) };
const GuestBooking = { component: React.lazy(() => import('./roles/guest/pages/Booking').then(m => ({ default: m.Route.component }))) };
const GuestBookings = { component: React.lazy(() => import('./roles/guest/pages/Bookings').then(m => ({ default: m.Route.component }))) };
const GuestFolio = { component: React.lazy(() => import('./roles/guest/pages/Folio').then(m => ({ default: m.Route.component }))) };
const GuestNotifications = { component: React.lazy(() => import('./roles/guest/pages/Notifications').then(m => ({ default: m.Route.component }))) };
const GuestPayment = { component: React.lazy(() => import('./roles/guest/pages/Payment').then(m => ({ default: m.Route.component }))) };
const GuestPreCheckIn = { component: React.lazy(() => import('./roles/guest/pages/PreCheckIn').then(m => ({ default: m.Route.component }))) };
const GuestProfile = { component: React.lazy(() => import('./roles/guest/pages/Profile').then(m => ({ default: m.Route.component }))) };
const GuestReviews = { component: React.lazy(() => import('./roles/guest/pages/Reviews').then(m => ({ default: m.Route.component }))) };
const GuestAddFeedback = { component: React.lazy(() => import('./roles/guest/pages/AddFeedback').then(m => ({ default: m.Route.component }))) };
const GuestSearch = { component: React.lazy(() => import('./roles/guest/pages/Search').then(m => ({ default: m.Route.component }))) };
const GuestServices = { component: React.lazy(() => import('./roles/guest/pages/Services').then(m => ({ default: m.Route.component }))) };
const GuestCurrentStay = { component: React.lazy(() => import('./roles/guest/pages/CurrentStay').then(m => ({ default: m.Route.component }))) };
const GuestInvoices = { component: React.lazy(() => import('./roles/guest/pages/Invoices').then(m => ({ default: m.Route.component }))) };
const GuestRefundRequest = { component: React.lazy(() => import('./roles/guest/pages/RefundRequest').then(m => ({ default: m.Route.component }))) };
const GuestSettings = { component: React.lazy(() => import('./roles/guest/pages/Settings').then(m => ({ default: m.Route.component }))) };

// Import Super Admin Workspace Pages
const SuperAdminLayout = { component: React.lazy(() => import('./roles/super-admin/pages/SuperAdminLayout').then(m => ({ default: m.Route.component }))) };
const SuperAdminDashboard = { component: React.lazy(() => import('./roles/super-admin/pages/Dashboard').then(m => ({ default: m.Route.component }))) };
const SuperAdminChannelManager = { component: React.lazy(() => import('./roles/super-admin/pages/ChannelManager').then(m => ({ default: m.Route.component }))) };
const SuperAdminContactRequests = { component: React.lazy(() => import('./roles/super-admin/pages/ContactRequests').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewContactRequest = { component: React.lazy(() => import('./roles/super-admin/pages/ViewContactRequest').then(m => ({ default: m.Route.component }))) };
const SuperAdminReplyContactRequest = { component: React.lazy(() => import('./roles/super-admin/pages/ReplyContactRequest').then(m => ({ default: m.Route.component }))) };
const SuperAdminNotifications = { component: React.lazy(() => import('./roles/super-admin/pages/Notifications').then(m => ({ default: m.Route.component }))) };
const SuperAdminNotificationDetails = { component: React.lazy(() => import('./roles/super-admin/pages/NotificationDetails').then(m => ({ default: m.Route.component }))) };
const SuperAdminOccupancy = { component: React.lazy(() => import('./roles/super-admin/pages/Occupancy').then(m => ({ default: m.Route.component }))) };
const SuperAdminCoupons = { component: React.lazy(() => import('./roles/super-admin/pages/Coupons').then(m => ({ default: m.Route.component }))) };
const SuperAdminAddCoupon = { component: React.lazy(() => import('./roles/super-admin/pages/AddCoupon').then(m => ({ default: m.Route.component }))) };
const SuperAdminEditCoupon = { component: React.lazy(() => import('./roles/super-admin/pages/EditCoupon').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewCoupon = { component: React.lazy(() => import('./roles/super-admin/pages/ViewCoupon').then(m => ({ default: m.Route.component }))) };
const SuperAdminProperties = { component: React.lazy(() => import('./roles/super-admin/pages/Properties').then(m => ({ default: m.Route.component }))) };
const SuperAdminAddProperty = { component: React.lazy(() => import('./roles/super-admin/pages/AddProperty').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewProperty = { component: React.lazy(() => import('./roles/super-admin/pages/ViewProperty').then(m => ({ default: m.Route.component }))) };
const SuperAdminEditProperty = { component: React.lazy(() => import('./roles/super-admin/pages/EditProperty').then(m => ({ default: m.Route.component }))) };
const SuperAdminReports = { component: React.lazy(() => import('./roles/super-admin/pages/Reports').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewReport = { component: React.lazy(() => import('./roles/super-admin/pages/ViewReport').then(m => ({ default: m.Route.component }))) };
const SuperAdminReservations = { component: React.lazy(() => import('./roles/super-admin/pages/Reservations').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewReservation = { component: React.lazy(() => import('./roles/super-admin/pages/ViewSuperReservation').then(m => ({ default: m.Route.component }))) };
const SuperAdminUsers = { component: React.lazy(() => import('./roles/super-admin/pages/Users').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewGuest = { component: React.lazy(() => import('./roles/super-admin/pages/ViewGuest').then(m => ({ default: m.Route.component }))) };
const SuperAdminBranding = { component: React.lazy(() => import('./roles/super-admin/pages/Branding').then(m => ({ default: m.Route.component }))) };
const SuperAdminSubscription = { component: React.lazy(() => import('./roles/super-admin/pages/Subscription').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewSubscriptionRequest = { component: React.lazy(() => import('./roles/super-admin/pages/ViewSubscriptionRequest').then(m => ({ default: m.Route.component }))) };
const SuperAdminAddPlan = { component: React.lazy(() => import('./roles/super-admin/pages/AddPlan').then(m => ({ default: m.Route.component }))) };
const SuperAdminEditPlan = { component: React.lazy(() => import('./roles/super-admin/pages/EditPlan').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewPlan = { component: React.lazy(() => import('./roles/super-admin/pages/ViewPlan').then(m => ({ default: m.Route.component }))) };
const SuperAdminGlobalSettings = { component: React.lazy(() => import('./roles/super-admin/pages/GlobalSettings').then(m => ({ default: m.Route.component }))) };
const SuperAdminAdmins = { component: React.lazy(() => import('./roles/super-admin/pages/Admins').then(m => ({ default: m.Route.component }))) };
const SuperAdminAddAdmin = { component: React.lazy(() => import('./roles/super-admin/pages/AddAdmin').then(m => ({ default: m.Route.component }))) };
const SuperAdminEditAdmin = { component: React.lazy(() => import('./roles/super-admin/pages/EditAdmin').then(m => ({ default: m.Route.component }))) };
const SuperAdminViewAdmin = { component: React.lazy(() => import('./roles/super-admin/pages/ViewAdmin').then(m => ({ default: m.Route.component }))) };
const SuperAdminProfile = { component: React.lazy(() => import('./roles/super-admin/pages/Profile').then(m => ({ default: m.Route.component }))) };

const queryClient = new QueryClient();

// Reusable ErrorBoundary to catch and handle component crashes gracefully
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-6 max-w-xl mx-auto my-12 bg-white rounded-2xl border border-rose-100 shadow-soft text-left">
          <div className="flex items-center gap-3 mb-4">
            <span className="p-2.5 rounded-xl bg-rose-50 text-rose-600 font-bold text-lg">⚠️</span>
            <div>
              <h2 className="text-base font-bold text-slate-800">Something went wrong</h2>
              <p className="text-xs text-muted-foreground">An error occurred while loading this view.</p>
            </div>
          </div>
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono text-rose-600 break-words mb-4">
            {this.state.error?.message || "An unexpected error occurred."}
          </div>
          <div className="flex gap-2">
            <button
              onClick={this.handleReset}
              className="px-4 py-2 bg-slate-900 text-white rounded-lg text-xs font-bold hover:bg-slate-800 transition"
            >
              Reload View
            </button>
            <button
              onClick={() => window.history.back()}
              className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-xs font-bold hover:bg-slate-200 transition"
            >
              Go Back
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Route wrapper to handle loader data loading and lifecycle hooks
function RouteWrapper({ routeObj }) {
  const params = useParams();
  let loaderData = {};

  if (routeObj._config && routeObj._config.loader) {
    try {
      loaderData = routeObj._config.loader({ params }) || {};
    } catch (e) {
      if (routeObj._config.notFoundComponent) {
        const NotFoundComp = routeObj._config.notFoundComponent;
        return <NotFoundComp />;
      }
      throw e;
    }
  }

  const Component = routeObj.component;
  return (
    <ErrorBoundary>
      <LoaderDataContext.Provider value={loaderData}>
        <Component />
      </LoaderDataContext.Provider>
    </ErrorBoundary>
  );
}

function ProtectedRoute({ children, allowedRoles }) {
  const isAuthenticated = authService.isAuthenticated();
  const user = authService.getCurrentUser();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user?.role)) {
    const fallbackMap = {
      "super-admin": "/super-admin",
      "admin": "/admin",
      "manager": "/manager",
      "receptionist": "/reception",
      "guest": "/guest"
    };
    const redirectPath = fallbackMap[user?.role] || "/login";
    return <Navigate to={redirectPath} replace />;
  }

  return children;
}

function AuthRoutesLayout() {
  return (
    <AuthLayout>
      <Outlet />
    </AuthLayout>
  );
}

function ScrollManager() {
  const { pathname, hash } = useLocation();

  React.useEffect(() => {
    if (hash) {
      const timer = setTimeout(() => {
        try {
          const target = document.querySelector(hash);
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        } catch {
          // Ignore invalid selector
        }
      }, 120);
      return () => clearTimeout(timer);
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, [pathname, hash]);

  // Global handler for smooth scrolling on any hash anchor links across public pages
  React.useEffect(() => {
    const handleAnchorClick = (e) => {
      const anchor = e.target.closest('a[href*="#"]');
      if (anchor) {
        const href = anchor.getAttribute('href');
        if (!href) return;
        const [path, targetHash] = href.split('#');
        if (targetHash && (!path || path === window.location.pathname || path === '')) {
          const targetEl = document.getElementById(targetHash) || document.querySelector(`#${targetHash}`);
          if (targetEl) {
            e.preventDefault();
            targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            window.history.pushState(null, '', `#${targetHash}`);
          }
        }
      }
    };

    document.addEventListener('click', handleAnchorClick);
    return () => document.removeEventListener('click', handleAnchorClick);
  }, []);

  return null;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ScrollManager />
        <DashboardSecurityProvider>
        <React.Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="size-8 animate-spin rounded-full border-2 border-slate-300 border-t-[#0D1B2A]" /></div>}>
        <Routes>
          {/* Public Stays Routes */}
          <Route path="/" element={<RouteWrapper routeObj={Home} />} />
          <Route path="/about" element={<RouteWrapper routeObj={About} />} />
          <Route path="/features" element={<RouteWrapper routeObj={Features} />} />
          <Route path="/pricing" element={<RouteWrapper routeObj={Pricing} />} />
          <Route path="/contact" element={<RouteWrapper routeObj={Contact} />} />
          <Route path="/search" element={<RouteWrapper routeObj={Search} />} />
          <Route path="/hotels" element={<RouteWrapper routeObj={Search} />} />
          <Route path="/hotels/:propertyId" element={<RouteWrapper routeObj={HotelDetails} />} />
          <Route path="/rooms" element={<RouteWrapper routeObj={RoomDetails} />} />
          <Route path="/rooms/:roomId" element={<RouteWrapper routeObj={RoomDetails} />} />
          <Route path="/blog" element={<RouteWrapper routeObj={BlogIndex} />} />
          <Route path="/blog/:slug" element={<RouteWrapper routeObj={BlogPost} />} />
          <Route path="/privacy" element={<RouteWrapper routeObj={PrivacyPolicy} />} />
          <Route path="/privacy-policy" element={<RouteWrapper routeObj={PrivacyPolicy} />} />
          <Route path="/terms" element={<RouteWrapper routeObj={Terms} />} />
          <Route path="/terms-and-conditions" element={<RouteWrapper routeObj={Terms} />} />
          <Route path="/account-deletion" element={<RouteWrapper routeObj={DeleteAccount} />} />
          <Route path="/delete-account" element={<RouteWrapper routeObj={DeleteAccount} />} />
          
          {/* Shared Auth Layout Routes */}
          <Route element={<AuthRoutesLayout />}>
            <Route path="/login" element={<RouteWrapper routeObj={Login} />} />
            <Route path="/register" element={<RouteWrapper routeObj={Register} />} />
            <Route path="/forgot-password" element={<RouteWrapper routeObj={ForgotPassword} />} />
            <Route path="/reset-password" element={<RouteWrapper routeObj={ResetPassword} />} />
            <Route path="/verify-otp" element={<RouteWrapper routeObj={VerifyOtp} />} />
            <Route path="/otp" element={<RouteWrapper routeObj={VerifyOtp} />} />
          </Route>

          <Route path="/booking" element={<RouteWrapper routeObj={BookingIndex} />} />
          <Route path="/booking/confirmation" element={<RouteWrapper routeObj={BookingConfirmation} />} />

          {/* Admin Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["admin"]}><RouteWrapper routeObj={AdminLayout} /></ProtectedRoute>}>
            <Route path="/admin" element={<RouteWrapper routeObj={AdminDashboard} />} />
            <Route path="/admin/approvals" element={<RouteWrapper routeObj={AdminApprovals} />} />
            <Route path="/admin/approvals/view/:id" element={<RouteWrapper routeObj={AdminViewApproval} />} />
            <Route path="/admin/approvals/:id" element={<RouteWrapper routeObj={AdminViewApproval} />} />
            <Route path="/admin/billing" element={<RouteWrapper routeObj={AdminBilling} />} />
            <Route path="/admin/channels" element={<RouteWrapper routeObj={AdminChannels} />} />
            <Route path="/admin/guests" element={<RouteWrapper routeObj={AdminGuests} />} />
            <Route path="/admin/guests/add" element={<RouteWrapper routeObj={AdminAddGuest} />} />
            <Route path="/admin/guests/edit/:id" element={<RouteWrapper routeObj={AdminEditGuest} />} />
            <Route path="/admin/guests/view/:id" element={<RouteWrapper routeObj={AdminViewGuest} />} />
            <Route path="/admin/guests/view" element={<RouteWrapper routeObj={AdminViewGuest} />} />
            <Route path="/admin/notifications" element={<RouteWrapper routeObj={AdminNotifications} />} />
            <Route path="/admin/notifications/:id" element={<RouteWrapper routeObj={AdminNotificationDetails} />} />
            <Route path="/admin/payments" element={<RouteWrapper routeObj={AdminPayments} />} />
            <Route path="/admin/payments/:id" element={<RouteWrapper routeObj={AdminPaymentDetails} />} />
            <Route path="/admin/payments/view/:id" element={<RouteWrapper routeObj={AdminPaymentDetails} />} />
            <Route path="/admin/reports" element={<RouteWrapper routeObj={AdminReports} />} />
            <Route path="/admin/reservations" element={<RouteWrapper routeObj={AdminReservations} />} />
            <Route path="/admin/reservations/add" element={<RouteWrapper routeObj={AdminAddReservation} />} />
            <Route path="/admin/reservations/edit/:id" element={<RouteWrapper routeObj={AdminEditReservation} />} />
            <Route path="/admin/reservations/view/:id" element={<RouteWrapper routeObj={AdminViewReservation} />} />
            <Route path="/admin/reservations/extend/:id" element={<RouteWrapper routeObj={AdminExtendReservation} />} />
            <Route path="/admin/reservations/extend" element={<RouteWrapper routeObj={AdminExtendReservation} />} />
            <Route path="/admin/rooms" element={<RouteWrapper routeObj={AdminRooms} />} />
            <Route path="/admin/rooms/add" element={<RouteWrapper routeObj={AdminAddRoom} />} />
            <Route path="/admin/rooms/add-type" element={<RouteWrapper routeObj={AdminAddRoomType} />} />
            <Route path="/admin/rooms/view/:id" element={<RouteWrapper routeObj={AdminViewRoom} />} />
            <Route path="/admin/rooms/edit/:id" element={<RouteWrapper routeObj={AdminEditRoom} />} />
            <Route path="/admin/rooms/edit-type/:id" element={<RouteWrapper routeObj={AdminEditRoomType} />} />
            <Route path="/admin/settings" element={<RouteWrapper routeObj={AdminSettings} />} />
            <Route path="/admin/staff" element={<RouteWrapper routeObj={AdminStaff} />} />
            <Route path="/admin/staff/add" element={<RouteWrapper routeObj={AdminAddStaff} />} />
            <Route path="/admin/staff/edit/:id" element={<RouteWrapper routeObj={AdminEditStaff} />} />
            <Route path="/admin/staff/view/:id" element={<RouteWrapper routeObj={AdminViewStaff} />} />
            <Route path="/admin/taxes" element={<RouteWrapper routeObj={AdminTaxes} />} />
            <Route path="/admin/feedback" element={<RouteWrapper routeObj={AdminFeedback} />} />
            <Route path="/admin/feedback/view/:id" element={<RouteWrapper routeObj={AdminViewFeedback} />} />
            <Route path="/admin/feedback/:id" element={<RouteWrapper routeObj={AdminViewFeedback} />} />
            <Route path="/admin/crm" element={<RouteWrapper routeObj={AdminCrm} />} />
            <Route path="/admin/subscription" element={<RouteWrapper routeObj={AdminSubscription} />} />
            <Route path="/admin/coupons" element={<RouteWrapper routeObj={AdminCoupons} />} />
            <Route path="/admin/coupons/add" element={<RouteWrapper routeObj={AdminAddCoupon} />} />
            <Route path="/admin/coupons/edit/:id" element={<RouteWrapper routeObj={AdminEditCoupon} />} />
            <Route path="/admin/coupons/view/:id" element={<RouteWrapper routeObj={AdminViewCoupon} />} />
            <Route path="/admin/check-in/:id" element={<RouteWrapper routeObj={AdminCheckInDetails} />} />
            <Route path="/admin/profile" element={<RouteWrapper routeObj={AdminProfile} />} />
          </Route>

          {/* Manager Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["manager"]}><RouteWrapper routeObj={ManagerLayout} /></ProtectedRoute>}>
            <Route path="/manager" element={<RouteWrapper routeObj={ManagerDashboard} />} />
            <Route path="/manager/approvals" element={<RouteWrapper routeObj={ManagerApprovals} />} />
            <Route path="/manager/approvals/view/:id" element={<RouteWrapper routeObj={ManagerViewApproval} />} />
            <Route path="/manager/operations" element={<RouteWrapper routeObj={ManagerArrivals} />} />
            <Route path="/manager/feedback" element={<RouteWrapper routeObj={ManagerFeedback} />} />
            <Route path="/manager/feedback/view/:id" element={<RouteWrapper routeObj={ManagerViewFeedback} />} />
            <Route path="/manager/billing" element={<RouteWrapper routeObj={ManagerBilling} />} />
            <Route path="/manager/billing/view/:id" element={<RouteWrapper routeObj={ManagerViewBilling} />} />
            <Route path="/manager/payments" element={<RouteWrapper routeObj={ManagerPayments} />} />
            <Route path="/manager/payments/:id" element={<RouteWrapper routeObj={ManagerPaymentDetails} />} />
            <Route path="/manager/payments/view/:id" element={<RouteWrapper routeObj={ManagerPaymentDetails} />} />
            <Route path="/manager/guests" element={<RouteWrapper routeObj={ManagerGuests} />} />
            <Route path="/manager/guests/view/:id" element={<RouteWrapper routeObj={ManagerViewGuest} />} />
            <Route path="/manager/notifications" element={<RouteWrapper routeObj={ManagerNotifications} />} />
            <Route path="/manager/notifications/:id" element={<RouteWrapper routeObj={ManagerNotificationDetails} />} />
            <Route path="/manager/occupancy" element={<RouteWrapper routeObj={ManagerOccupancy} />} />
            <Route path="/manager/reports" element={<RouteWrapper routeObj={ManagerReports} />} />
            <Route path="/manager/reports/view/:id" element={<RouteWrapper routeObj={ManagerViewReport} />} />
            <Route path="/manager/reservations" element={<RouteWrapper routeObj={ManagerReservations} />} />
            <Route path="/manager/reservations/add" element={<RouteWrapper routeObj={ManagerAddReservation} />} />
            <Route path="/manager/reservations/new" element={<RouteWrapper routeObj={ManagerAddReservation} />} />
            <Route path="/manager/reservations/view/:id" element={<RouteWrapper routeObj={ManagerViewReservation} />} />
            <Route path="/manager/reservations/edit/:id" element={<RouteWrapper routeObj={ManagerEditReservation} />} />
            <Route path="/manager/reservations/extend/:id" element={<RouteWrapper routeObj={ManagerExtendReservation} />} />
            <Route path="/manager/reservations/extend" element={<RouteWrapper routeObj={ManagerExtendReservation} />} />
            <Route path="/manager/check-in/:id" element={<RouteWrapper routeObj={ManagerCheckInDetails} />} />
            <Route path="/manager/rooms" element={<RouteWrapper routeObj={ManagerRooms} />} />
            <Route path="/manager/shifts" element={<RouteWrapper routeObj={ManagerShifts} />} />
            <Route path="/manager/attendance" element={<RouteWrapper routeObj={ManagerAttendance} />} />
            <Route path="/manager/attendance/view/:id" element={<RouteWrapper routeObj={ManagerViewAttendance} />} />
            <Route path="/manager/staff/view/:id" element={<RouteWrapper routeObj={ManagerViewStaff} />} />
            <Route path="/manager/staff/add" element={<RouteWrapper routeObj={ManagerAddStaff} />} />
            <Route path="/manager/staff/edit/:id" element={<RouteWrapper routeObj={ManagerEditStaff} />} />
            <Route path="/manager/shifts/view/:id" element={<RouteWrapper routeObj={ManagerViewShift} />} />
            <Route path="/manager/profile" element={<RouteWrapper routeObj={ManagerProfile} />} />
          </Route>

          {/* Receptionist Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["receptionist"]}><RouteWrapper routeObj={ReceptionLayout} /></ProtectedRoute>}>
            <Route path="/reception" element={<RouteWrapper routeObj={ReceptionDashboard} />} />
            <Route path="/reception/check-in" element={<RouteWrapper routeObj={ReceptionCheckIn} />} />
            <Route path="/reception/check-out" element={<RouteWrapper routeObj={ReceptionCheckOut} />} />
            <Route path="/reception/folio" element={<RouteWrapper routeObj={ReceptionFolio} />} />
            <Route path="/reception/guest-search" element={<RouteWrapper routeObj={ReceptionGuestSearch} />} />
            <Route path="/reception/id-capture" element={<RouteWrapper routeObj={ReceptionIdCapture} />} />
            <Route path="/reception/maintenance" element={<RouteWrapper routeObj={ReceptionMaintenance} />} />
            <Route path="/reception/new-booking" element={<RouteWrapper routeObj={ReceptionNewBooking} />} />
            <Route path="/reception/notifications" element={<RouteWrapper routeObj={ReceptionNotifications} />} />
            <Route path="/reception/payments" element={<RouteWrapper routeObj={ReceptionPayments} />} />
            <Route path="/reception/payments/:id" element={<RouteWrapper routeObj={ReceptionPaymentDetails} />} />
            <Route path="/reception/payments/view/:id" element={<RouteWrapper routeObj={ReceptionPaymentDetails} />} />
            <Route path="/reception/reservations" element={<RouteWrapper routeObj={ReceptionReservations} />} />
            <Route path="/reception/room-assignment" element={<RouteWrapper routeObj={ReceptionRoomAssignment} />} />
            <Route path="/reception/feedback" element={<RouteWrapper routeObj={ReceptionFeedback} />} />
            <Route path="/reception/feedback/view/:id" element={<RouteWrapper routeObj={ReceptionViewFeedback} />} />
            <Route path="/reception/feedback/:id" element={<RouteWrapper routeObj={ReceptionViewFeedback} />} />
            <Route path="/reception/profile" element={<RouteWrapper routeObj={ReceptionProfile} />} />
            <Route path="/reception/check-in/:id" element={<RouteWrapper routeObj={ReceptionCheckInDetails} />} />
            <Route path="/reception/check-out/:id" element={<RouteWrapper routeObj={ReceptionCheckOutDetails} />} />
            <Route path="/reception/folio/:id" element={<RouteWrapper routeObj={ReceptionFolioDetails} />} />
            <Route path="/reception/reservations/:id" element={<RouteWrapper routeObj={ReceptionReservationDetails} />} />
            <Route path="/reception/reservations/extend/:id" element={<RouteWrapper routeObj={ReceptionExtendReservation} />} />
            <Route path="/reception/reservations/extend" element={<RouteWrapper routeObj={ReceptionExtendReservation} />} />
            <Route path="/reception/extend/:id" element={<RouteWrapper routeObj={ReceptionExtendReservation} />} />
            <Route path="/reception/extend" element={<RouteWrapper routeObj={ReceptionExtendReservation} />} />
            <Route path="/reception/room-assignment/:id" element={<RouteWrapper routeObj={ReceptionRoomDetails} />} />
            <Route path="/reception/guest-search/:id" element={<RouteWrapper routeObj={ReceptionGuestDetails} />} />
            <Route path="/reception/notifications/:id" element={<RouteWrapper routeObj={ReceptionNotificationDetails} />} />
          </Route>

          {/* Guest Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["guest"]}><RouteWrapper routeObj={GuestLayout} /></ProtectedRoute>}>
            <Route path="/guest" element={<RouteWrapper routeObj={GuestDashboard} />} />
            <Route path="/guest/booking" element={<RouteWrapper routeObj={GuestBooking} />} />
            <Route path="/guest/bookings" element={<RouteWrapper routeObj={GuestBookings} />} />
            <Route path="/guest/bookings/:id" element={<RouteWrapper routeObj={GuestBookings} />} />
            <Route path="/guest/folio" element={<RouteWrapper routeObj={GuestFolio} />} />
            <Route path="/guest/folio/:id" element={<RouteWrapper routeObj={GuestFolio} />} />
            <Route path="/guest/notifications" element={<RouteWrapper routeObj={GuestNotifications} />} />
            <Route path="/guest/payment" element={<RouteWrapper routeObj={GuestPayment} />} />
            <Route path="/guest/pre-check-in" element={<RouteWrapper routeObj={GuestPreCheckIn} />} />
            <Route path="/guest/profile" element={<RouteWrapper routeObj={GuestProfile} />} />
            <Route path="/guest/feedback" element={<RouteWrapper routeObj={GuestReviews} />} />
            <Route path="/guest/feedback/add" element={<RouteWrapper routeObj={GuestAddFeedback} />} />
            <Route path="/guest/feedback/new" element={<RouteWrapper routeObj={GuestAddFeedback} />} />
            <Route path="/guest/reviews" element={<RouteWrapper routeObj={GuestReviews} />} />
            <Route path="/guest/reviews/add" element={<RouteWrapper routeObj={GuestAddFeedback} />} />
            <Route path="/guest/search" element={<RouteWrapper routeObj={GuestSearch} />} />
            <Route path="/guest/services" element={<RouteWrapper routeObj={GuestServices} />} />
            <Route path="/guest/current-stay" element={<RouteWrapper routeObj={GuestCurrentStay} />} />
            <Route path="/guest/invoices" element={<RouteWrapper routeObj={GuestInvoices} />} />
            <Route path="/guest/refund" element={<RouteWrapper routeObj={GuestRefundRequest} />} />
            <Route path="/guest/refund/:id" element={<RouteWrapper routeObj={GuestRefundRequest} />} />
            <Route path="/guest/refund-request" element={<RouteWrapper routeObj={GuestRefundRequest} />} />
            <Route path="/guest/refund-request/:id" element={<RouteWrapper routeObj={GuestRefundRequest} />} />
            <Route path="/guest/settings" element={<RouteWrapper routeObj={GuestSettings} />} />
          </Route>

          {/* Super Admin Workspace */}
          <Route element={<ProtectedRoute allowedRoles={["super-admin"]}><RouteWrapper routeObj={SuperAdminLayout} /></ProtectedRoute>}>
            <Route path="/super-admin" element={<RouteWrapper routeObj={SuperAdminDashboard} />} />
            <Route path="/super-admin/channel-manager" element={<RouteWrapper routeObj={SuperAdminChannelManager} />} />
            <Route path="/super-admin/notifications" element={<RouteWrapper routeObj={SuperAdminNotifications} />} />
            <Route path="/super-admin/notifications/:id" element={<RouteWrapper routeObj={SuperAdminNotificationDetails} />} />
            <Route path="/super-admin/occupancy" element={<RouteWrapper routeObj={SuperAdminOccupancy} />} />
            <Route path="/super-admin/properties" element={<RouteWrapper routeObj={SuperAdminProperties} />} />
            <Route path="/super-admin/properties/add" element={<RouteWrapper routeObj={SuperAdminAddProperty} />} />
            <Route path="/super-admin/properties/view/:id" element={<RouteWrapper routeObj={SuperAdminViewProperty} />} />
            <Route path="/super-admin/properties/edit/:id" element={<RouteWrapper routeObj={SuperAdminEditProperty} />} />
            <Route path="/super-admin/contacts" element={<RouteWrapper routeObj={SuperAdminContactRequests} />} />
            <Route path="/super-admin/contacts/view" element={<RouteWrapper routeObj={SuperAdminViewContactRequest} />} />
            <Route path="/super-admin/contacts/view/:id" element={<RouteWrapper routeObj={SuperAdminViewContactRequest} />} />
            <Route path="/super-admin/contacts/reply" element={<RouteWrapper routeObj={SuperAdminReplyContactRequest} />} />
            <Route path="/super-admin/contacts/reply/:id" element={<RouteWrapper routeObj={SuperAdminReplyContactRequest} />} />
            <Route path="/super-admin/reports" element={<RouteWrapper routeObj={SuperAdminReports} />} />
            <Route path="/super-admin/reports/view/:id" element={<RouteWrapper routeObj={SuperAdminViewReport} />} />
            <Route path="/super-admin/reservations" element={<RouteWrapper routeObj={SuperAdminReservations} />} />
            <Route path="/super-admin/reservations/view/:id" element={<RouteWrapper routeObj={SuperAdminViewReservation} />} />
            <Route path="/super-admin/users" element={<RouteWrapper routeObj={SuperAdminUsers} />} />
            <Route path="/super-admin/users/view/:id" element={<RouteWrapper routeObj={SuperAdminViewGuest} />} />
            <Route path="/super-admin/admins" element={<RouteWrapper routeObj={SuperAdminAdmins} />} />
            <Route path="/super-admin/admins/add" element={<RouteWrapper routeObj={SuperAdminAddAdmin} />} />
            <Route path="/super-admin/admins/edit/:id" element={<RouteWrapper routeObj={SuperAdminEditAdmin} />} />
            <Route path="/super-admin/admins/view/:id" element={<RouteWrapper routeObj={SuperAdminViewAdmin} />} />
            <Route path="/super-admin/branding" element={<RouteWrapper routeObj={SuperAdminBranding} />} />
            <Route path="/super-admin/subscription" element={<RouteWrapper routeObj={SuperAdminSubscription} />} />
            <Route path="/super-admin/subscription/requests/view/:id" element={<RouteWrapper routeObj={SuperAdminViewSubscriptionRequest} />} />
            <Route path="/super-admin/subscription/add" element={<RouteWrapper routeObj={SuperAdminAddPlan} />} />
            <Route path="/super-admin/subscription/edit/:id" element={<RouteWrapper routeObj={SuperAdminEditPlan} />} />
            <Route path="/super-admin/subscription/view/:id" element={<RouteWrapper routeObj={SuperAdminViewPlan} />} />
            <Route path="/super-admin/global-settings" element={<RouteWrapper routeObj={SuperAdminGlobalSettings} />} />
            <Route path="/super-admin/coupons" element={<RouteWrapper routeObj={SuperAdminCoupons} />} />
            <Route path="/super-admin/coupons/add" element={<RouteWrapper routeObj={SuperAdminAddCoupon} />} />
            <Route path="/super-admin/coupons/edit/:id" element={<RouteWrapper routeObj={SuperAdminEditCoupon} />} />
            <Route path="/super-admin/coupons/view/:id" element={<RouteWrapper routeObj={SuperAdminViewCoupon} />} />
            <Route path="/super-admin/profile" element={<RouteWrapper routeObj={SuperAdminProfile} />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </React.Suspense>
        </DashboardSecurityProvider>
        <Toaster />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
