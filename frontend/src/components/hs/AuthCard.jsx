import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "./kit";
import { Logo } from "@/layouts/Logo";
import { authService } from "../../services/auth";
import { Eye, EyeOff, Mail, Lock, User, Phone, ArrowRight } from "lucide-react";
import {
  validateWithZod,
  loginSchema,
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  otpSchema
} from "@/schemas";

export function AuthCard({
  mode = "login",
  title,
  subtitle,
  footer,
  children
}) {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});

  const searchParams = new URLSearchParams(window.location.search);
  const queryEmail = searchParams.get("email") || "";
  const queryOtp = searchParams.get("otp") || "";

  const handleResendOtp = async () => {
    const targetEmail = queryEmail || email;
    if (!targetEmail) {
      setError("Please provide an email address to resend the code.");
      return;
    }
    try {
      setResending(true);
      setResendMessage("");
      setError("");
      await authService.resendOtp(targetEmail, "forgot");
      setResendMessage("A new OTP code has been sent to your email.");
      setTimeout(() => setResendMessage(""), 5000);
    } catch (err) {
      setError(err.message || "Failed to resend OTP. Please try again.");
    } finally {
      setResending(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();

    // Zod validation based on mode
    let valResult = { isValid: true, errors: {} };
    if (mode === "login") {
      valResult = validateWithZod(loginSchema, { email, password });
    } else if (mode === "register") {
      valResult = validateWithZod(registerSchema, { name, email, password, mobile, role: "guest" });
    } else if (mode === "forgot") {
      valResult = validateWithZod(forgotPasswordSchema, { email });
    } else if (mode === "reset") {
      valResult = validateWithZod(resetPasswordSchema, { password, confirmPassword });
    } else if (mode === "otp") {
      valResult = validateWithZod(otpSchema, { otp });
    }

    if (!valResult.isValid) {
      setFieldErrors(valResult.errors);
      setError(valResult.firstError);
      return;
    }

    setFieldErrors({});
    setError("");
    setLoading(true);

    try {
      if (mode === "login") {
        const res = await authService.login(email, password);
        if (res.success) {
          const redirectTarget = localStorage.getItem('redirect_after_login') || searchParams.get("redirect");
          if (redirectTarget) {
            localStorage.removeItem('redirect_after_login');
            window.location.href = redirectTarget;
            return;
          }
          const redirectMap = {
            "super-admin": "/super-admin",
            "admin": "/admin",
            "manager": "/manager",
            "receptionist": "/reception",
            "guest": "/guest"
          };
          const path = redirectMap[res.data.user.role] || "/guest";
          navigate({ to: path });
        }
      } else if (mode === "register") {
        const res = await authService.register(name, email, password, mobile, "guest");
        if (res.success) {
          const redirectTarget = localStorage.getItem('redirect_after_login') || searchParams.get("redirect");
          if (redirectTarget) {
            localStorage.removeItem('redirect_after_login');
            window.location.href = redirectTarget;
            return;
          }
          navigate({ to: "/guest" });
        }
      } else if (mode === "forgot") {
        const res = await authService.forgotPassword(email);
        if (res.success) {
          setDone(true);
          setTimeout(() => {
            navigate({ to: `/verify-otp?email=${encodeURIComponent(email)}` });
          }, 1500);
        }
      } else if (mode === "otp") {
        const targetEmail = queryEmail || email;
        const res = await authService.verifyOtp(targetEmail, otp);
        if (res.success) {
          setDone(true);
          setTimeout(() => {
            navigate({ to: `/reset-password?email=${encodeURIComponent(targetEmail)}&otp=${otp}` });
          }, 1500);
        }
      } else if (mode === "reset") {
        const targetEmail = queryEmail || email;
        const targetOtp = queryOtp || otp;
        const res = await authService.resetPassword(targetEmail, targetOtp, password);
        if (res.success) {
          setDone(true);
          setTimeout(() => {
            navigate({ to: "/login" });
          }, 2000);
        }
      }
    } catch (err) {
      setError(err.message || "An authentication error occurred");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="w-full flex flex-col text-center font-ui">
      {/* Centered Logo */}
      <div className="flex justify-center mb-5">
        <Logo
          to="/"
          tone="dark"
          imgClassName="h-14 w-14 sm:h-16 sm:w-16"
          className="justify-center mx-auto"
        />
      </div>

      <h1 className="font-sans text-3xl font-bold text-[#0D1B2A] tracking-tight text-center leading-tight">
        {title}
      </h1>
      <p className="mt-2 text-xs sm:text-[13px] text-slate-500 text-center leading-relaxed">
        {subtitle}
      </p>

      {done && (
        <Notice
          tone="success"
          title={
            mode === "forgot" ? "Reset link sent" :
            mode === "reset" ? "Password reset successfully" :
            mode === "otp" ? "OTP verified successfully" :
            "Signed in (demo)"
          }
          className="mt-5 text-left"
        >
          This is a UI demo — select your option below to explore.
        </Notice>
      )}
      {error && <Notice tone="error" title={error} className="mt-5 text-left" />}

      <form onSubmit={submit} noValidate className="mt-7 text-left space-y-4">
        {mode === "register" && (
          <>
            <div>
              <Label htmlFor="name" className="sr-only">Full Name</Label>
              <div className="relative">
                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
                <Input
                  id="name"
                  nameOnly
                  className="w-full bg-white border border-slate-200 pl-10 pr-4 py-3 rounded-xl focus:outline-none focus:border-blue-600 focus-visible:ring-0 focus-visible:ring-offset-0 text-sm text-[#0D1B2A] h-12 transition-colors"
                  placeholder="Full Name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (fieldErrors.name) setFieldErrors(prev => ({ ...prev, name: null }));
                  }}
                  autoComplete="off"
                />
              </div>
              {fieldErrors.name && (
                <p className="text-[11px] font-semibold text-rose-600 px-1 mt-1 animate-fade-in">{fieldErrors.name}</p>
              )}
            </div>
            <div>
              <Label htmlFor="mobile" className="sr-only">Mobile Number</Label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
                <Input
                  id="mobile"
                  type="tel"
                  className="w-full bg-white border border-slate-200 pl-10 pr-4 py-3 rounded-xl focus:outline-none focus:border-blue-600 focus-visible:ring-0 focus-visible:ring-offset-0 text-sm text-[#0D1B2A] h-12 transition-colors"
                  placeholder="Mobile Number (10 digits)"
                  value={mobile}
                  onChange={(e) => {
                    setMobile(e.target.value);
                    if (fieldErrors.mobile) setFieldErrors(prev => ({ ...prev, mobile: null }));
                  }}
                  autoComplete="tel"
                />
              </div>
              {fieldErrors.mobile && (
                <p className="text-[11px] font-semibold text-rose-600 px-1 mt-1 animate-fade-in">{fieldErrors.mobile}</p>
              )}
            </div>
          </>
        )}

        {(mode === "login" || mode === "register" || mode === "forgot") && (
          <div>
            <Label htmlFor="email" className="sr-only">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
              <Input
                id="email"
                type="email"
                className="w-full bg-white border border-slate-200 pl-10 pr-4 py-3 rounded-xl focus:outline-none focus:border-blue-600 focus-visible:ring-0 focus-visible:ring-offset-0 text-sm text-[#0D1B2A] h-12 transition-colors"
                placeholder="Email address"
                value={email}
                aria-invalid={!!error || !!fieldErrors.email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors(prev => ({ ...prev, email: null }));
                }}
                autoComplete="off"
              />
            </div>
            {fieldErrors.email && (
              <p className="text-[11px] font-semibold text-rose-600 px-1 mt-1 animate-fade-in">{fieldErrors.email}</p>
            )}
          </div>
        )}

        {mode === "otp" && (
          <div>
            <Label htmlFor="otp" className="sr-only">One-Time Password</Label>
            <Input
              id="otp"
              type="text"
              maxLength={6}
              className="w-full bg-white border border-slate-200 px-4 py-3 rounded-xl focus:outline-none focus:border-blue-600 focus-visible:ring-0 focus-visible:ring-offset-0 text-center tracking-[0.4em] font-bold text-sm text-[#0D1B2A] h-12 transition-colors"
              placeholder="• • • • • •"
              value={otp}
              onChange={(e) => {
                setOtp(e.target.value);
                if (fieldErrors.otp) setFieldErrors(prev => ({ ...prev, otp: null }));
              }}
              autoComplete="one-time-code"
            />
            {fieldErrors.otp && (
              <p className="text-[11px] font-semibold text-rose-600 px-1 mt-1 animate-fade-in text-center">{fieldErrors.otp}</p>
            )}
            <div className="mt-2 text-center">
              <button
                type="button"
                onClick={handleResendOtp}
                disabled={resending}
                className="text-xs text-blue-600 hover:underline font-semibold bg-transparent border-none cursor-pointer disabled:opacity-50"
              >
                {resending ? "Sending OTP…" : "Resend OTP Code"}
              </button>
              {resendMessage && (
                <p className="text-[11px] font-semibold text-emerald-600 mt-1 animate-fade-in text-center">{resendMessage}</p>
              )}
            </div>
          </div>
        )}

        {(mode === "login" || mode === "register") && (
          <div>
            <div className="relative">
              <Label htmlFor="password" className="sr-only">Password</Label>
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 size-4 text-slate-400 pointer-events-none" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                hideToggle
                className="w-full bg-white border border-slate-200 pl-10 pr-11 py-3 rounded-xl focus:outline-none focus:border-blue-600 focus-visible:ring-0 focus-visible:ring-offset-0 text-sm text-[#0D1B2A] h-12 transition-colors"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition-colors focus:outline-none cursor-pointer p-1"
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="text-[11px] font-semibold text-rose-600 px-1 mt-1 animate-fade-in">{fieldErrors.password}</p>
            )}
            {mode === "login" && (
              <div className="mt-2.5 text-right">
                <Link to="/forgot-password" className="text-xs text-blue-600 hover:underline font-semibold">
                  Forgot Password?
                </Link>
              </div>
            )}
          </div>
        )}

          {mode === "reset" && (
            <>
              <div className="relative">
                <Label htmlFor="new-password" className="sr-only">New Password</Label>
                <Input
                  id="new-password"
                  type={showPassword ? "text" : "password"}
                  hideToggle
                  className="w-full bg-white border-none pl-5 pr-12 py-3 rounded-full shadow-[0_10px_10px_-5px_#E7E9EE] border-x-2 border-y-0 border-x-transparent focus:outline-none focus:border-x-[#12B1D1] focus-visible:ring-0 focus-visible:ring-offset-0 text-xs text-navy h-12 transition-all"
                  placeholder="New Password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)} 
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-navy/40 hover:text-navy/70 transition-colors focus:outline-none cursor-pointer p-1"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              <div className="relative">
                <Label htmlFor="confirm-password" className="sr-only">Confirm Password</Label>
                <Input
                  id="confirm-password"
                  type={showConfirmPassword ? "text" : "password"}
                  hideToggle
                  className="w-full bg-white border-none pl-5 pr-12 py-3 rounded-full shadow-[0_10px_10px_-5px_#E7E9EE] border-x-2 border-y-0 border-x-transparent focus:outline-none focus:border-x-[#12B1D1] focus-visible:ring-0 focus-visible:ring-offset-0 text-xs text-navy h-12 transition-all"
                  placeholder="Confirm New Password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)} 
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-navy/40 hover:text-navy/70 transition-colors focus:outline-none cursor-pointer p-1"
                  aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                >
                  {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </>
          )}
          
          {mode === "register" && (
            <p className="text-[11.5px] text-center text-muted-foreground leading-relaxed px-2 mt-2">
              By continuing, you agree to our{" "}
              <Link 
                to="/terms" 
                className="font-semibold text-purple hover:underline hover:text-navy transition-colors inline"
              >
                Terms &amp; Conditions
              </Link>{" "}
              and{" "}
              <Link 
                to="/privacy" 
                className="font-semibold text-purple hover:underline hover:text-navy transition-colors inline"
              >
                Privacy Policy
              </Link>.
            </p>
          )}

          <button
            type="submit"
            className="w-full font-semibold bg-[#071422] hover:bg-[#0D1B2A] text-white py-3 rounded-full shadow-[0_10px_20px_-8px_rgba(7,20,34,0.45)] cursor-pointer border-none transition-all duration-200 flex items-center justify-center gap-2 text-sm h-12 mt-4 disabled:opacity-60"
            disabled={loading}
          >
            <span>
              {loading ? "Please wait…" :
                mode === "login" ? "Sign In" :
                mode === "register" ? "Create Account" :
                mode === "reset" ? "Reset Password" :
                mode === "otp" ? "Verify Code" :
                "Send Reset Link"}
            </span>
            {!loading && <ArrowRight className="size-4" />}
          </button>
        </form>

        {children}

        {footer && <p className="mt-6 text-center text-xs sm:text-[13px] text-slate-500">{footer}</p>}

        {/* Legal Links Footer for Login */}
        {mode === "login" && (
          <div className="mt-5 pt-4 border-t border-slate-200 flex items-center justify-center gap-2.5 text-[11.5px] text-slate-500 font-ui">
            <Link
              to="/privacy"
              className="hover:text-blue-600 hover:underline transition-colors focus:outline-none"
            >
              Privacy Policy
            </Link>
            <span className="text-slate-300 text-[10px] select-none">|</span>
            <Link
              to="/terms"
              className="hover:text-blue-600 hover:underline transition-colors focus:outline-none"
            >
              Terms &amp; Conditions
            </Link>
          </div>
        )}
    </section>
  );
}