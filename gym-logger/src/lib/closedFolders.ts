// Lukkede rutinemapper huskes på denne enheten, felles for Hjem og Rutiner.
// Collapsed routine folders are remembered per device, shared by Home and Routines.
import { useState } from 'react';

const CLOSED_KEY = 'repgrade.closedFolders';

export function readClosed(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CLOSED_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function writeClosed(v: string[]) {
  try {
    localStorage.setItem(CLOSED_KEY, JSON.stringify(v));
  } catch {
    // Privat modus o.l.: mappene åpnes bare igjen neste gang.
  }
}

/** Lukkede mapper og en funksjon som åpner/lukker én. Closed folders and a toggle. */
export function useClosedFolders(): [string[], (name: string) => void] {
  const [closed, setClosed] = useState<string[]>(readClosed);
  const toggle = (name: string) => {
    const v = closed.includes(name) ? closed.filter((x) => x !== name) : [...closed, name];
    setClosed(v);
    writeClosed(v);
  };
  return [closed, toggle];
}
