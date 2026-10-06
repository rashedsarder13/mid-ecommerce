import { create } from "zustand";

/** Open/closed state of the slide-in cart drawer (opened by the cart icon and after adding an item). */
type CartDrawerState = { open: boolean; setOpen: (open: boolean) => void };

export const useCartDrawer = create<CartDrawerState>((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));
