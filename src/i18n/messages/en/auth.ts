import type vi from "../vi/auth";

const auth: typeof vi = {
  backHome: "Home",
  username: "Username",
  password: "Password",
  passwordPlaceholder: "Enter your password",
  login: {
    title: "Sign in to your account",
    subtitle: "Use your vetautet.vn account",
    usernamePlaceholder: "Enter your username",
    submitting: "Signing in…",
    noAccount: "Don't have an account?",
    registerNow: "Sign up now",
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
