import common from "./vi/common";
import nav from "./vi/nav";
import auth from "./vi/auth";
import home from "./vi/home";
import profile from "./vi/profile";
import trips from "./vi/trips";
import booking from "./vi/booking";
import tickets from "./vi/tickets";
import checkout from "./vi/checkout";
import orders from "./vi/orders";
import admin from "./vi/admin";
import chat from "./vi/chat";
import commonEn from "./en/common";
import navEn from "./en/nav";
import authEn from "./en/auth";
import homeEn from "./en/home";
import profileEn from "./en/profile";
import tripsEn from "./en/trips";
import bookingEn from "./en/booking";
import ticketsEn from "./en/tickets";
import checkoutEn from "./en/checkout";
import ordersEn from "./en/orders";
import adminEn from "./en/admin";
import chatEn from "./en/chat";
import type { Locale } from "../config";

// One file per namespace and language: vi/<ns>.ts is the source of truth, en/<ns>.ts is typed
// against it, so a missing or extra English key is a compile error.
const vi = { common, nav, auth, home, profile, trips, booking, tickets, checkout, orders, admin, chat };
export type Messages = typeof vi;

const en: Messages = { common: commonEn, nav: navEn, auth: authEn, home: homeEn, profile: profileEn, trips: tripsEn, booking: bookingEn, tickets: ticketsEn, checkout: checkoutEn, orders: ordersEn, admin: adminEn, chat: chatEn };

export const MESSAGES: Record<Locale, Messages> = { vi, en };
