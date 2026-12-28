import type vi from "../vi/auth";

const auth: typeof vi = {
  backHome: "Home",
  username: "Username",
  password: "Password",
  passwordPlaceholder: "Enter your password",
  newPassword: "New password",
  newPasswordHint: "At least 8 characters",
  repeatPassword: "Repeat the new password",
  passwordShort: "The password needs at least 8 characters.",
  passwordMismatch: "The passwords do not match.",
  forgot: {
    title: "Forgot your password?",
    subtitle: "Enter your username and we will email a reset link to the account's address.",
    submit: "Send the link",
    sent: "If the account exists and has an email address, a reset link is on its way. Check your spam folder too. No email on the account? Call 1900 0109.",
    backToLogin: "Back to sign in",
  },
  reset: {
    title: "Choose a new password",
    subtitle: "Changing it signs you out on every device.",
    submit: "Change password",
    done: "Your password was changed. Sign in with the new one.",
    noToken: "This link is incomplete. Open the link in the email again, or ask for a new one.",
    askAgain: "Ask for a new link",
  },
  login: {
    title: "Sign in to your account",
    subtitle: "Use your vetautet.vn account",
    usernamePlaceholder: "Enter your username",
    submitting: "Signing in…",
    noAccount: "Don't have an account?",
    registerNow: "Sign up now",
    forgot: "Forgot your password?",
  },
  register: {
    title: "Create an account",
    subtitle: "Create a free vetautet.vn member account.",
    usernamePlaceholder: "Choose a username",
    email: "Email",
    optional: "(optional)",
    submit: "Create account",
    submitting: "Creating account…",
    haveAccount: "Already have an account?",
  },
};

export default auth;
