import type vi from "../vi/chat";

const chat: typeof vi = {
  open: "Ask the assistant",
  title: "Vé Tàu Tết assistant",
  subtitle: "Ask about trains, seats, policies and your orders",
  close: "Close",
  newConversation: "New conversation",
  placeholder: "Type a question…",
  send: "Send",
  loginPrompt: "Want to ask about your orders?",
  login: "Sign in",
  welcome: "Hi! I can look up trains and free seats, explain refund, luggage and discount policies, or check on your orders.",
  suggestions: {
    refund: "How much is the refund fee at Tet?",
    trips: "Are there trains from Saigon to Hanoi on 04/02/2027?",
    luggage: "How much luggage can each passenger bring?",
    orders: "How is my latest order doing?",
  },
  tools: {
    search_knowledge: "Checking the policies…",
    list_stations: "Looking at the station list…",
    search_trips: "Looking up trains and seats…",
    price_calendar: "Checking the fare calendar…",
    list_promotions: "Checking current promotions…",
    my_orders: "Looking at your orders…",
    get_order: "Opening the order…",
    default: "Looking it up…",
  },
  thinking: "Writing a reply…",
  error: "The message could not be sent. Please try again.",
  disclaimer: "The AI assistant can make mistakes. Check important details before you pay.",
};

export default chat;
