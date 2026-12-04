import { createContext, useContext } from 'react';

// The Dashboard lights one card at a time in desk orange. Clicking anywhere in a card moves the light there.
// Display only: outside the Dashboard there is no provider and cards stay unlit.
export const LitCardContext = createContext(null);

export function useLitCard(key) {
  const lit = useContext(LitCardContext);
  if (!lit) return {};
  return { 'data-lit': lit.value === key ? 'true' : undefined, onClickCapture: () => lit.set(key) };
}
