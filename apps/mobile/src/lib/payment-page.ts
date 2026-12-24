import { Platform } from "react-native";
import * as Linking from "expo-linking";

/** Deep link (or web address) of a checkout screen, for the payment provider to return to. */
export const checkoutUrl = (orderNumber: string) => Linking.createURL(`/checkout/${orderNumber}`);

/** VNPAY and MoMo pages open in the system browser, so banking apps can be launched from them. */
export async function openPaymentPage(url: string): Promise<void> {
  if (Platform.OS === "web") window.location.assign(url);
  else await Linking.openURL(url);
}
