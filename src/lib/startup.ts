import { createContext, useContext } from 'react';

// A navigator can lay out before its lazy initial screen. The destination's
// first layout is the point at which it is safe to reveal actual content.
export const StartupReadyContext = createContext<() => void>(() => {});
export const useStartupReady = () => useContext(StartupReadyContext);
