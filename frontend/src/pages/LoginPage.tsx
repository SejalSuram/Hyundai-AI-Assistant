import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight, CheckCircle2, Lock, Mail, ShieldCheck, User } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { extractErrorMessage } from "@/services/api";
import { HyundaiLogo } from "@/components/HyundaiLogo";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

export const LoginPage: React.FC<{ initialMode?: "login" | "register" }> = ({
  initialMode = "login",
}) => {
  const { user, login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const validate = (): string | null => {
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return "Please enter a valid email address.";
    }
    if (mode === "register") {
      if (name.trim().length < 2) {
        return "Full name must be at least 2 characters.";
      }
      if (password.length < 8) {
        return "Password must be at least 8 characters long.";
      }
      if (password !== confirmPassword) {
        return "Passwords do not match.";
      }
    } else if (!password) {
      return "Please enter your password.";
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "login") {
        await login(email.trim(), password);
        showToast({
          title: "Welcome back!",
          description: "Signed in to Hyundai AI Automotive Assistant.",
          variant: "success",
        });
      } else {
        await register(name.trim(), email.trim(), password);
        showToast({
          title: "Account created",
          description: "Welcome to Hyundai AI Automotive Assistant.",
          variant: "success",
        });
      }
      navigate("/dashboard", { replace: true });
    } catch (err) {
      const msg = extractErrorMessage(
        err,
        mode === "login" ? "Invalid email or password." : "Registration failed."
      );
      setError(msg);
      showToast({ title: "Authentication error", description: msg, variant: "error" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-slate-50">
      {/* Left Brand Panel */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-hyundai-deep via-hyundai-navy to-[#00458F] p-12 text-white relative overflow-hidden">
        <div className="absolute -right-24 -bottom-24 h-96 w-96 rounded-full bg-hyundai-sky/15 blur-3xl" />
        <div className="absolute top-1/3 -left-20 h-72 w-72 rounded-full bg-sky-400/10 blur-3xl" />

        <div className="relative z-10">
          <HyundaiLogo dark />
        </div>

        <div className="relative z-10 max-w-lg space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-medium text-sky-200 backdrop-blur">
            <ShieldCheck className="h-4 w-4 text-hyundai-sky" />
            Grounded Retrieval-Augmented Generation
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight leading-tight">
            Intelligent Hyundai Automotive Consultation
          </h1>
          <p className="text-base text-sky-100/90 leading-relaxed">
            Upload official Hyundai PDF brochures and unlock accurate, citation-backed vehicle
            exploration, side-by-side variant comparisons, and personalized recommendations.
          </p>

          <div className="grid grid-cols-1 gap-3 pt-2 text-sm text-sky-100">
            {[
              "Verified brochure specs with exact page citations",
              "Side-by-side comparison for Alcazar, Creta, i20, Aura & more",
              "Personalized recommendations tailored to family & driving needs",
            ].map((point) => (
              <div key={point} className="flex items-center gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-hyundai-sky" />
                <span>{point}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="relative z-10 text-xs text-sky-200/70">
          Powered by LangChain, Google Gemini, ChromaDB, FastAPI & PostgreSQL
        </p>
      </div>

      {/* Right Auth Form Panel */}
      <div className="flex flex-col justify-center px-4 py-10 sm:px-8 lg:px-14">
        <div className="mx-auto w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <HyundaiLogo />
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-7 sm:p-8 shadow-sm">
            <div className="mb-6">
              <h2 className="text-2xl font-bold text-hyundai-navy">
                {mode === "login" ? "Sign in to your account" : "Create your account"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {mode === "login"
                  ? "Access your uploaded Hyundai brochures and AI consultations."
                  : "Register to start exploring Hyundai models with AI."}
              </p>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 rounded-xl bg-slate-100 p-1 mb-6">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setError(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition-all ${
                  mode === "login"
                    ? "bg-white text-hyundai-navy shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                }}
                className={`rounded-lg py-2 text-sm font-semibold transition-all ${
                  mode === "register"
                    ? "bg-white text-hyundai-navy shadow-sm"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Register
              </button>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === "register" && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      type="text"
                      placeholder="Aarav Sharma"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                  <Input
                    type="password"
                    placeholder={mode === "register" ? "Minimum 8 characters" : "Enter your password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              {mode === "register" && (
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      type="password"
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className="pl-9"
                      required
                    />
                  </div>
                </div>
              )}

              <Button type="submit" className="w-full mt-2" size="lg" isLoading={submitting}>
                <span>{mode === "login" ? "Sign In" : "Create Account"}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
