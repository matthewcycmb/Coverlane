import { createContext } from 'react';

// Private artwork is scoped to the current login and cleared on switching/sign-out.
export const CreatorArtwork = createContext<{ urls: Record<string, string>; expiresAt: number }>({ urls: {}, expiresAt: 0 });
