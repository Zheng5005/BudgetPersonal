import { useLiveQuery } from 'dexie-react-hooks';
import { db, type WishlistItem } from '../db/schema';

/** Wishlist items, newest first. */
export function useWishlistItems(): WishlistItem[] | undefined {
  return useLiveQuery(
    () => db.wishlistItems.orderBy('createdAt').reverse().toArray(),
    [],
  );
}
