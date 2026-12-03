/**
 * Native adaptation of islandcn's now-playing geometry and spring presets.
 * Upstream: opencoredev/islandcn@d9ed4d24a79a8eac05f4550976442d9781532f92
 * Sources: lib/island/{motion,metrics,spring}.ts and now-playing-activity.tsx.
 * Copyright (c) 2026 Leo. MIT; notice also ships in Settings > Open-source licenses.
 * The DOM renderer is replaced by React Native Animated, with no second player.
 */
export const ISLAND_DOCK_HEIGHT = 48;

export const islandMetrics = {
  idleWidth: 94.85,
  compactWidth: 160,
  compactHeight: 36.85,
  expandedHeight: 180,
  expandedWidth: 374.34,
  sideInset: 13.83,
  expandedRadius: 47.9,
  padding: 21.7,
  artwork: 59.5,
  artworkRadius: 14,
} as const;

// islandcn maps SwiftUI response/dampingFraction to mass-one physical springs.
// Animated.spring uses the same stiffness/damping model and retains velocity
// when a running spring is retargeted (e.g. a fast expand/collapse).
export function islandSpring(kind: 'appear' | 'expand' | 'collapse') {
  const { response, dampingFraction } = {
    appear: { response: 0.483, dampingFraction: 0.62 },
    expand: { response: 0.387, dampingFraction: 0.792 },
    collapse: { response: 0.479, dampingFraction: 0.894 },
  }[kind];
  return { mass: 1, stiffness: (2 * Math.PI / response) ** 2, damping: 4 * Math.PI * dampingFraction / response };
}

export function showsIsland(path: string) {
  return ['/', '/search', '/library', '/profile', '/recents'].includes(path)
    || /^\/(artist|playlist|collection|creator-playlist)\//.test(path);
}

export const ISLANDCN_LICENSE = `islandcn — Copyright (c) 2026 Leo
https://github.com/opencoredev/islandcn

MIT License

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;
