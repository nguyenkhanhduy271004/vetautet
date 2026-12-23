import type vi from "../vi/profile";

const profile: typeof vi = {
  loading: "Loading account details…",
  loginRequired: "You need to sign in to view your account.",
  title: "My account",
  subtitle: "Manage your avatar, contact email and booking account status.",
  avatar: {
    title: "Avatar",
    alt: "Avatar",
    uploading: "Uploading…",
    dropHint: "Click or drag an image here",
    formats: "PNG or JPG supported.",
  },
  shortcuts: {
    title: "Quick links",
    orders: "My bookings",
    newTrip: "Find a new trip",
  },
  info: {
    title: "Account details",
    username: "Username",
    role: "Role",
    status: "Status",
    active: "Active",
    locked: "Suspended",
    joined: "Joined",
  },
  roles: { ADMIN: "Administrator", USER: "Customer" },
  email: {
    title: "Update email for ticket notifications",
    label: "Email address",
    saved: "Account details updated.",
    submit: "Save changes",
  },
};

export default profile;
