// Never expose provider credentials, account metadata, or raw error details to the UI.
export function googleAuthError(code: unknown): string {
  switch (code) {
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Google sign-in was cancelled. Tap Continue with Google to try again.";
    case "auth/popup-blocked":
      return "Your browser blocked the Google sign-in window. Allow pop-ups for this site or use your devotional account email and password.";
    case "auth/account-exists-with-different-credential":
    case "auth/credential-already-in-use":
    case "auth/email-already-in-use":
      return "An account already exists. Sign in using your original devotional account method to keep your saved content. Contact support if you need help linking Google.";
    case "auth/operation-not-allowed":
    case "auth/unauthorized-domain":
    case "auth/operation-not-supported-in-this-environment":
      return "Google sign-in is not available here yet. You can still use your devotional account email and password.";
    case "auth/network-request-failed":
      return "Could not connect to Google. Check your connection and try again.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait and try again.";
    case "auth/user-disabled":
      return "This account has been disabled. Please contact support.";
    default:
      return "Google sign-in failed. Please try again or use your devotional account email and password.";
  }
}
