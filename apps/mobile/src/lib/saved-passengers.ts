import { getItem, removeItem, setItem } from "./storage";

// ID numbers are personal data: they stay in the device keychain/keystore, per account, and are only
// written when the user ticks the box on the passenger screen.

export interface SavedPassenger {
  name: string;
  idNumber: string;
}

/** SecureStore values should stay under 2 KB. */
const MAX = 10;
const keyFor = (userId: number | string) => `vetautet.passengers.${userId}`;

export async function loadSavedPassengers(userId: number | string): Promise<SavedPassenger[]> {
  try {
    const raw = await getItem(keyFor(userId));
    return raw ? (JSON.parse(raw) as SavedPassenger[]) : [];
  } catch {
    return [];
  }
}

async function store(userId: number | string, list: SavedPassenger[]): Promise<void> {
  if (list.length) await setItem(keyFor(userId), JSON.stringify(list));
  else await removeItem(keyFor(userId));
}

/** Newest first; the same ID number is kept once. */
export async function savePassengers(userId: number | string, added: SavedPassenger[]): Promise<void> {
  const ids = new Set(added.map((p) => p.idNumber));
  const previous = (await loadSavedPassengers(userId)).filter((p) => !ids.has(p.idNumber));
  await store(userId, [...added, ...previous].slice(0, MAX));
}

export async function removeSavedPassenger(userId: number | string, idNumber: string): Promise<SavedPassenger[]> {
  const list = (await loadSavedPassengers(userId)).filter((p) => p.idNumber !== idNumber);
  await store(userId, list);
  return list;
}
