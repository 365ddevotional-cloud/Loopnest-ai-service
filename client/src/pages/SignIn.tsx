import { translateAppText as tx, translateAccountError } from "@/utils/i18n";
import { useI18n } from "@/hooks/useI18n";
import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useUser } from "@/contexts/UserContext";
import { auth } from "@/lib/firebase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Loader2, Mail, Lock, Eye, EyeOff, CheckCircle, AlertCircle, ArrowLeft } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";

export default function SignIn() {
  useI18n();
  const [location, setLocation] = useLocation();
  const params = new URLSearchParams(window.location.search);
  const returnUrl = params.get("return") || "/";
  const pendingAction = params.get("action") || "";
  const pendingSongId = params.get("songId") ? Number(params.get("songId")) : null;

  const { user, loading, emailVerified, signIn, signInWithGoogle, signUp, resetPassword, getIdToken, signUserOut, resendVerification, checkEmailVerified } = useUser();
  const { toast } = useToast();

  const tabParam = params.get("tab");
  const [tab, setTab] = useState<"signin" | "signup" | "reset">(
    tabParam === "signup" ? "signup" : tabParam === "reset" ? "reset" : "signin"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [googleError, setGoogleError] = useState("");
  const [resetSent, setResetSent] = useState(false);
  const [signedUpAwaitingVerification, setSignedUpAwaitingVerification] = useState(false);

  // Verification screen state
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [verifyingCheck, setVerifyingCheck] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [initialSendFailed, setInitialSendFailed] = useState(false);
  const [initialSendErrorCode, setInitialSendErrorCode] = useState<string | undefined>();

  // Recovery hint when "email already in use" is returned from Create Account
  const [emailInUse, setEmailInUse] = useState<string | null>(null);

  // Whether the last sign-in failure was a bad credential (enables inline Forgot Password hint)
  const [signInErrIsCredential, setSignInErrIsCredential] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (user && emailVerified) {
      handlePostSignIn();
    }
  }, [user, emailVerified, loading]);

  // Resend cooldown countdown
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = setTimeout(() => setResendCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [resendCooldown]);

  const handlePostSignIn = async () => {
    if (pendingAction === "save" && pendingSongId && user) {
      try {
        const token = await getIdToken();
        if (token) {
          await fetch("/api/user/library/saved", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ songId: pendingSongId }),
          });
          queryClient.invalidateQueries({ queryKey: ["/api/user/library/saved"] });
          toast({ title: tx("Song saved to your library!") });
        }
      } catch {}
    }
    setLocation(returnUrl);
  };

  const handleGoogleSignIn = async () => {
    if (submitting || googleSubmitting) return;
    setGoogleError("");
    setGoogleSubmitting(true);
    try {
      const result = await signInWithGoogle();
      if (!result.success) setGoogleError(result.error ?? "Google sign-in failed. Please try again.");
    } finally {
      setGoogleSubmitting(false);
    }
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (googleSubmitting || submitting) return;
    setError("");
    setSignInErrIsCredential(false);
    setSubmitting(true);
    const result = await signIn(email, password);
    setSubmitting(false);
    if (!result.success) {
      setError(result.error ?? "Sign-in failed.");
      // Flag credential errors so we can show an inline Forgot Password hint
      const msg = result.error ?? "";
      if (msg.includes("Incorrect email or password") || msg.includes("Too many attempts")) {
        setSignInErrIsCredential(true);
      }
    }
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (googleSubmitting || submitting) return;
    setError("");
    setEmailInUse(null);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    const result = await signUp(email, password);
    setSubmitting(false);
    if (result.success) {
      // Track whether the verification email actually sent so the screen can report accurately
      setInitialSendFailed(!result.emailSent);
      setInitialSendErrorCode(result.emailErrorCode);
      setSignedUpAwaitingVerification(true);
    } else {
      // Detect "already exists" so we can show targeted recovery options
      if (result.error?.includes("already exists")) {
        setEmailInUse(email);
      } else {
        setError(result.error ?? "Could not create account.");
      }
    }
  };

  const handleResend = async () => {
    if (resending || resendCooldown > 0) return;
    setResending(true);
    setVerifyMsg(null);
    const result = await resendVerification();
    setResending(false);
    if (result.sent) {
      setInitialSendFailed(false);
      setInitialSendErrorCode(undefined);
      setVerifyMsg({ type: "success", text: "Verification email sent! Check your inbox and spam folder." });
      setResendCooldown(60);
    } else {
      const code = result.errorCode ?? "";
      const text =
        code === "auth/too-many-requests"
          ? "Too many attempts. Please wait a few minutes and try again."
          : code === "no-session"
          ? "Session expired. Please sign in again."
          : code === "auth/user-disabled"
          ? "This account has been disabled. Please contact support."
          : code === "auth/network-request-failed"
          ? "Network error. Check your connection and try again."
          : code === "auth/unauthorized-continue-uri" || code === "auth/unauthorized-domain"
          ? `Email delivery unavailable on this domain (${code}). Try on the production site.`
          : `Could not send email${code ? ` (${code})` : ""}. Please try again.`;
      setVerifyMsg({ type: "error", text });
    }
  };

  const handleVerifiedContinue = async () => {
    setVerifyingCheck(true);
    setVerifyMsg(null);
    try {
      const verified = await checkEmailVerified();
      if (verified) {
        // Force a full reload so onAuthStateChanged picks up the refreshed token
        window.location.reload();
      } else {
        setVerifyMsg({ type: "error", text: "Your email is not verified yet. Check your inbox and spam folder, then try again." });
      }
    } catch {
      setVerifyMsg({ type: "error", text: "Could not check verification status. Please try again." });
    } finally {
      setVerifyingCheck(false);
    }
  };

  const handleUseDifferentEmail = async () => {
    await signUserOut();
    // After sign-out, user becomes null — the form renders automatically
    setTab("signup");
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setError("");
    setGoogleError("");
    setInitialSendFailed(false);
    setInitialSendErrorCode(undefined);
    setVerifyMsg(null);
  };

  const handleCancelVerification = async () => {
    await signUserOut();
    setLocation(returnUrl !== "/signin" ? returnUrl : "/");
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (googleSubmitting || submitting) return;
    setError("");
    setSubmitting(true);
    const result = await resetPassword(email);
    setSubmitting(false);
    if (result.success) {
      setResetSent(true);
    } else {
      setError(result.error ?? "Could not send reset email.");
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (user && !emailVerified) {
    return (
      <div className="max-w-md mx-auto pt-10 px-4">
        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-primary text-center">{tx("Verify Your Email")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-col items-center text-center gap-2">
              <Mail className="w-12 h-12 text-primary/60" />
              {initialSendFailed ? (
                <Alert variant="destructive" className="text-left">
                  <AlertCircle className="w-4 h-4" />
                  <AlertDescription> {tx("We could not send the verification email")} {initialSendErrorCode ? ` (${initialSendErrorCode})` : ""}{tx(". Please tap")} <strong>{tx("Resend")}</strong> {tx("to try again, or use a different email address.")} </AlertDescription>
                </Alert>
              ) : (
                <p className="text-sm text-foreground"> {tx("Please verify your email address:")}{" "}
                  <span className="font-semibold">{user.email}</span>.
                </p>
              )}
              <p className="text-xs text-muted-foreground"> {tx("Check your inbox and spam folder, or use Resend Verification Email to request a link. Once you verify, tap the button below.")} </p>
            </div>

            {verifyMsg && (
              <Alert variant={verifyMsg.type === "error" ? "destructive" : "default"}>
                {verifyMsg.type === "error"
                  ? <AlertCircle className="w-4 h-4" />
                  : <CheckCircle className="w-4 h-4 text-green-600" />}
                <AlertDescription>{translateAccountError(verifyMsg.text)}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2 pt-1">
              <Button
                onClick={handleVerifiedContinue}
                disabled={verifyingCheck}
                size="sm"
                data-testid="button-verified-continue"
              >
                {verifyingCheck && <Loader2 className="w-4 h-4 mr-2 animate-spin" />} {tx("I've Verified — Continue")} </Button>

              <Button
                onClick={handleResend}
                variant="outline"
                size="sm"
                disabled={resending || resendCooldown > 0}
                data-testid="button-resend-verification"
              >
                {resending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                {resendCooldown > 0
                  ? `${tx("Resend Verification Email")} (${resendCooldown}s)`
                  : tx("Resend Verification Email")}
              </Button>

              <div className="flex gap-2 pt-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex-1 text-muted-foreground"
                  onClick={handleUseDifferentEmail}
                  data-testid="button-use-different-email"
                > {tx("Use a Different Email")} </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex-1 text-muted-foreground"
                  onClick={handleCancelVerification}
                  data-testid="button-cancel-verification"
                > {tx("Cancel")} </Button>
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground"
                onClick={() => {
                  const addr = user?.email ?? "";
                  handleCancelVerification().then(() => {
                    setTab("reset");
                    if (addr) setEmail(addr);
                  });
                }}
                data-testid="button-verify-forgot-password"
              > {tx("Forgot Password?")} </Button>

              <Button
                variant="ghost"
                size="sm"
                className="text-xs text-muted-foreground"
                onClick={handleCancelVerification}
                data-testid="button-back-to-signin"
              >
                <ArrowLeft className="w-3 h-3 mr-1" /> {tx("Back to Sign In")} </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // signedUpAwaitingVerification is superseded by the user && !emailVerified block above
  // (Firebase fires onAuthStateChanged synchronously for the new user).
  // Kept as a fallback for environments where auth state lags.
  if (signedUpAwaitingVerification) {
    return (
      <div className="max-w-md mx-auto pt-10 px-4">
        <Card>
          <CardHeader>
            <CardTitle className="font-serif text-primary text-center">{tx("Check Your Email")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-center">
            {initialSendFailed ? (
              <AlertCircle className="w-12 h-12 mx-auto text-destructive" />
            ) : (
              <CheckCircle className="w-12 h-12 mx-auto text-green-600" />
            )}
            {initialSendFailed ? (
              <p className="text-sm text-destructive font-medium"> {tx("Account created but we could not send the verification email")} {initialSendErrorCode ? ` (${initialSendErrorCode})` : ""}{tx(". Sign in below and resend from the verification screen.")} </p>
            ) : (
              <p className="text-sm text-foreground"> {tx("We sent a verification link to")} <span className="font-semibold">{email}</span>{tx(". Click it, then sign in below.")} </p>
            )}
            <Button onClick={() => setSignedUpAwaitingVerification(false)} variant="outline" size="sm"> {tx("Back to Sign In")} </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto pt-6 pb-12">
      <div className="text-center mb-6">
        <h1 className="font-serif text-3xl text-primary mb-1">{tx("Your Account")}</h1>
        <p className="text-sm text-muted-foreground"> {tx("Save songs, favorites, and access them on any device — free.")} </p>
        {pendingAction === "save" && pendingSongId && (
          <div className="mt-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200/60 px-4 py-2 text-xs text-amber-800 dark:text-amber-300"> {tx("Sign in to save this song to your library automatically.")} </div>
        )}
      </div>

      {tab !== "reset" && (
        <div className="mb-5 space-y-3 px-1">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="w-full min-h-12 bg-white text-slate-800 border-slate-300 hover:bg-slate-100 hover:text-slate-900"
            disabled={submitting || googleSubmitting}
            onClick={handleGoogleSignIn}
            data-testid="button-google-signin"
          >
            {googleSubmitting ? <Loader2 className="w-5 h-5 animate-spin" /> : (
              <svg aria-hidden="true" width="20" height="20" viewBox="0 0 48 48" focusable="false">
                <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z"/>
                <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.22 5.48-4.76 7.18l7.73 6C44.42 38.04 46.98 31.9 46.98 24.55Z"/>
                <path fill="#FBBC05" d="M10.54 28.59A14.67 14.67 0 0 1 9.75 24c0-1.6.27-3.14.76-4.59l-7.98-6.19A23.91 23.91 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.98-6.19Z"/>
                <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.46-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48Z"/>
              </svg>
            )}
            {tx(googleSubmitting ? "Opening Google…" : "Continue with Google")}
          </Button>
          <p className="text-center text-xs text-muted-foreground">{tx("Choose your Google account. No devotional app password is needed.")}</p>
          {googleError && (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="w-4 h-4" />
              <AlertDescription>{translateAccountError(googleError)}</AlertDescription>
            </Alert>
          )}
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex-1 border-t" />
            <span>{tx("Or use your devotional account")}</span>
            <span className="flex-1 border-t" />
          </div>
        </div>
      )}

      <Tabs value={tab} onValueChange={(v) => { setTab(v as any); setError(""); setEmailInUse(null); setSignInErrIsCredential(false); setResetSent(false); }}>
        <TabsList className="w-full">
          <TabsTrigger disabled={submitting || googleSubmitting} value="signin" className="flex-1" data-testid="tab-signin">{tx("Sign In")}</TabsTrigger>
          <TabsTrigger disabled={submitting || googleSubmitting} value="signup" className="flex-1" data-testid="tab-signup">{tx("Create Account")}</TabsTrigger>
          <TabsTrigger disabled={submitting || googleSubmitting} value="reset" className="flex-1" data-testid="tab-reset">{tx("Forgot Password")}</TabsTrigger>
        </TabsList>

        {/* ── Sign In ── */}
        <TabsContent value="signin">
          <Card>
            <CardContent className="pt-6">
              <form onSubmit={handleSignIn} className="space-y-4">
                {error && (
                  <div className="space-y-2">
                    <Alert variant="destructive">
                      <AlertCircle className="w-4 h-4" />
                      <AlertDescription>{translateAccountError(error)}</AlertDescription>
                    </Alert>
                    {signInErrIsCredential && (
                      <div className="flex flex-col gap-1.5 pl-1">
                        <button type="button" className="text-xs text-primary underline text-left"
                          onClick={() => { setTab("reset"); setError(""); setSignInErrIsCredential(false); }}
                          data-testid="button-signin-forgot-password"> {tx("Forgot your password? Reset it here.")} </button>
                        <p className="text-xs text-muted-foreground"> {tx("Created an account but never received the verification email?")}{" "}
                          <button type="button" className="underline text-primary"
                            onClick={() => { setError(""); setSignInErrIsCredential(false); }}
                            data-testid="button-signin-retry-hint"> {tx("Try signing in with your correct password — the verification screen will appear automatically.")} </button>
                        </p>
                      </div>
                    )}
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="si-email">{tx("Email")}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="si-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      autoComplete="email"
                      className="pl-9"
                      data-testid="input-signin-email"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="si-password">{tx("Devotional account password")}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="si-password"
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      required
                      autoComplete="current-password"
                      className="pl-9 pr-10"
                      data-testid="input-signin-password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                    >
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <Button type="submit" className="w-full" disabled={submitting || googleSubmitting} data-testid="button-signin-submit">
                  {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null} {tx("Sign In")} </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Create Account ── */}
        <TabsContent value="signup">
          <Card>
            <CardContent className="pt-6">
              {/* Recovery UI: account already exists for this email */}
              {emailInUse && (
                <div className="space-y-3 py-2">
                  <Alert variant="destructive">
                    <AlertCircle className="w-4 h-4" />
                    <AlertDescription> {tx("An account already exists for")} <strong>{emailInUse}</strong>.
                    </AlertDescription>
                  </Alert>
                  <p className="text-sm text-muted-foreground"> {tx("Choose an option below to recover access:")} </p>
                  <div className="flex flex-col gap-2">
                    <Button size="sm" onClick={() => { setTab("signin"); setEmail(emailInUse); setEmailInUse(null); }}
                      data-testid="button-recover-signin"> {tx("Sign In with this Email")} </Button>
                    <Button size="sm" variant="outline"
                      onClick={() => { setTab("signin"); setEmail(emailInUse); setEmailInUse(null); }}
                      data-testid="button-recover-resend"> {tx("Resend Verification Email")} </Button>
                    <Button size="sm" variant="outline"
                      onClick={() => { setTab("reset"); setEmail(emailInUse); setEmailInUse(null); }}
                      data-testid="button-recover-reset"> {tx("Forgot Password — Reset it")} </Button>
                    <Button size="sm" variant="ghost"
                      onClick={() => { setEmailInUse(null); setEmail(""); }}
                      data-testid="button-recover-different"> {tx("Use a Different Email")} </Button>
                  </div>
                  <p className="text-xs text-muted-foreground pt-1"> {tx("To resend a verification email, sign in with your password — the verification screen appears automatically with a Resend button.")} </p>
                </div>
              )}
              {!emailInUse && <form onSubmit={handleSignUp} className="space-y-4">
                {error && (
                  <Alert variant="destructive">
                    <AlertCircle className="w-4 h-4" />
                    <AlertDescription>{translateAccountError(error)}</AlertDescription>
                  </Alert>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="su-email">{tx("Email")}</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="su-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      required
                      autoComplete="email"
                      className="pl-9"
                      data-testid="input-signup-email"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-password">{tx("Password")}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="su-password"
                      type={showPw ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={tx("At least 6 characters")}
                      required
                      autoComplete="new-password"
                      className="pl-9 pr-10"
                      data-testid="input-signup-password"
                    />
                    <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground">
                      {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="su-confirm">{tx("Confirm Password")}</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <Input
                      id="su-confirm"
                      type={showPw ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={tx("Repeat password")}
                      required
                      autoComplete="new-password"
                      className="pl-9"
                      data-testid="input-signup-confirm"
                    />
                  </div>
                </div>
                <p className="text-[11px] text-muted-foreground"> {tx("A verification email will be sent. Your account is free and does not require a subscription.")} </p>
                <Button type="submit" className="w-full" disabled={submitting || googleSubmitting} data-testid="button-signup-submit">
                  {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null} {tx("Create Free Account")} </Button>
              </form>}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Forgot Password ── */}
        <TabsContent value="reset">
          <details className="mb-4 rounded-lg border p-3 text-sm">
            <summary className="cursor-pointer font-semibold">Recover owner library access with a backup email</summary>
            <p className="my-2">Sign in using your registered backup email and its own app password. If this is your first time using that address here, create an account with it and confirm the verification email. Then open a book or song in the shop and select Open owner files.</p>
            <Button type="button" variant="outline" onClick={()=>{setTab("signin");setEmail("");setPassword("");setError("");}}>Sign in with backup email</Button>
          </details>
          <Card>
            <CardContent className="pt-6">
              {resetSent ? (
                <div className="text-center space-y-3 py-4">
                  <CheckCircle className="w-10 h-10 mx-auto text-green-600" />
                  <p className="text-sm font-medium">{tx("Check your inbox")}</p>
                  <p className="text-xs text-muted-foreground"> {tx("If an account exists for this email, a password-reset link has been sent from 365 Daily Devotional. Please also check your Spam, Junk, Promotions, or Updates folder.")} </p>
                  <Button variant="outline" size="sm" onClick={() => setTab("signin")}>{tx("Back to Sign In")}</Button>
                </div>
              ) : (
                <form onSubmit={handleReset} className="space-y-4">
                  {error && (
                    <Alert variant="destructive">
                      <AlertCircle className="w-4 h-4" />
                      <AlertDescription>{translateAccountError(error)}</AlertDescription>
                    </Alert>
                  )}
                  <p className="text-sm text-muted-foreground"> {tx("Enter your email address and we'll send a password reset link.")} </p>
                  <div className="space-y-1.5">
                    <Label htmlFor="reset-email">{tx("Email")}</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        id="reset-email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                        required
                        autoComplete="email"
                        className="pl-9"
                        data-testid="input-reset-email"
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full" disabled={submitting || googleSubmitting} data-testid="button-reset-submit">
                    {submitting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null} {tx("Send Reset Link")} </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
