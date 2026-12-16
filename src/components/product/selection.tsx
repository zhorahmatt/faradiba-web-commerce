"use client";

import { createContext, useContext, useState } from "react";

type Selection = { variantId: string | null; select: (id: string | null) => void };

const SelectionContext = createContext<Selection>({ variantId: null, select: () => {} });

/** Shares the chosen colour between the gallery and the purchase panel. */
export function SelectionProvider({
  initial,
  children,
}: {
  initial: string | null;
  children: React.ReactNode;
}) {
  const [variantId, select] = useState(initial);
  return <SelectionContext value={{ variantId, select }}>{children}</SelectionContext>;
}

export const useSelection = () => useContext(SelectionContext);
