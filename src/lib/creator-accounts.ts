import type { Playlist } from './types';

export type CreatorAccess = { isAdmin: boolean; creators: { username: string; name: string }[] };
export type CreatorGrant = { username: string; email: string; claimed: boolean; createdAt: string };
export type CreatorProfile = Playlist & { artwork?: Record<string, string> };
export type CreatorTransport = <T>(userId: string, route: string, body?: object) => Promise<T>;
export type CreatorAccountState = {
  userId: string | null; ready: boolean; access: CreatorAccess;
  profile: CreatorProfile | null; artwork: Record<string, string>; artworkExpiresAt: number;
  // undefined retains the existing code-based account; null explicitly selects listening mode.
  selection: string | null | undefined; error: string;
};
export const emptyCreatorAccountState: CreatorAccountState = {
  userId: null, ready: false, access: { isAdmin: false, creators: [] }, profile: null,
  artwork: {}, artworkExpiresAt: 0, selection: undefined, error: '',
};

// Access can be ready before the selected creator's profile arrives. A missing
// profile during restoration is not a request to switch to listener mode.
export function isCreatorProfileReady(state: CreatorAccountState, userId: string | null, legacyReady: boolean): boolean {
  if (state.userId !== userId) return false;
  if (typeof state.selection === 'string') return state.profile?.username === state.selection;
  return state.selection === null || legacyReady;
}

// Owns async ordering independently of React. Responses from a previous login,
// selection, or revoked grant must never install an editor in the current account.
export class CreatorAccounts {
  private state = emptyCreatorAccountState;
  private listeners = new Set<() => void>();
  private identity = 0;
  private choice = 0;
  private load = 0;
  private profileRevision = 0;
  private transport: CreatorTransport;
  private remember: (userId: string, username: string | null) => void;
  constructor(transport: CreatorTransport, remember = (_userId: string, _username: string | null) => {}) {
    this.transport = transport; this.remember = remember;
  }
  getSnapshot = () => this.state;
  subscribe = (notify: () => void) => { this.listeners.add(notify); return () => { this.listeners.delete(notify); }; };
  private publish(patch: Partial<CreatorAccountState>) {
    this.state = { ...this.state, ...patch }; this.listeners.forEach(notify => notify());
  }
  setUser(userId: string | null, selection?: string | null) {
    this.identity++; this.choice++; this.load++; this.profileRevision++;
    this.state = { ...emptyCreatorAccountState, userId, selection, ready: !userId };
    this.listeners.forEach(notify => notify());
  }
  async refresh({ throwOnError = false }: { throwOnError?: boolean } = {}) {
    const { userId } = this.state; if (!userId) return;
    const identity = this.identity, load = ++this.load, choice = this.choice;
    try {
      const access = await this.transport<CreatorAccess>(userId, 'me');
      if (identity !== this.identity || load !== this.load) return;
      this.publish({ access, ready: true, error: '' });
      const selected = this.state.selection;
      if (selected && !access.creators.some(c => c.username === selected)) {
        this.choice++;
        this.remember(userId, null);
        const message = 'Access to this creator was removed. Choose another account.';
        this.publish({ selection: null, profile: null, artwork: {}, artworkExpiresAt: 0, error: message });
        if (throwOnError) throw new Error(message);
      } else if (choice === this.choice && selected) {
        // A foreground refresh is not an account switch. It must neither
        // cancel an ongoing edit nor replace a newer edit with an older read.
        const revision = this.profileRevision;
        const result = await this.transport<{ profile: CreatorProfile; artwork: Record<string, string> }>(userId, `creators/${encodeURIComponent(selected)}/me`);
        if (identity !== this.identity || load !== this.load || choice !== this.choice || revision !== this.profileRevision) return;
        if (result.profile.username !== selected) throw new Error('Creator account did not match. Please try again.');
        this.publish({ profile: result.profile, artwork: result.artwork || {}, artworkExpiresAt: Date.now() + 290_000 });
      }
    } catch (error) {
      if (identity !== this.identity || load !== this.load) return;
      const denied = [401, 403].includes((error as { status?: number }).status || 0);
      if (denied) { this.choice++; this.publish({ access: { isAdmin: false, creators: [] }, profile: null, artwork: {}, selection: null }); }
      this.publish({ ready: true, error: (error as Error).message });
      if (throwOnError) throw error;
    }
  }
  async select(username: string | null) {
    const { userId } = this.state; if (!userId) throw new Error('Sign in to your Coverlane account first.');
    if (username && !this.state.access.creators.some(c => c.username === username)) throw new Error('You do not have access to this creator.');
    const identity = this.identity, choice = ++this.choice, revision = ++this.profileRevision;
    if (!username) {
      this.remember(userId, null);
      this.publish({ selection: null, profile: null, artwork: {}, artworkExpiresAt: 0, error: '' }); return;
    }
    // Keep a refreshed editor mounted; switching creators clears the old editor immediately.
    this.publish({ selection: username, ...(this.state.profile?.username !== username ? { profile: null, artwork: {}, artworkExpiresAt: 0 } : {}), error: '' });
    try {
      const result = await this.transport<{ profile: CreatorProfile; artwork: Record<string, string> }>(userId, `creators/${encodeURIComponent(username)}/me`);
      if (identity !== this.identity || choice !== this.choice || revision !== this.profileRevision) return;
      if (result.profile.username !== username) throw new Error('Creator account did not match. Please try again.');
      this.remember(userId, username);
      this.publish({ profile: result.profile, artwork: result.artwork || {}, artworkExpiresAt: Date.now() + 290_000 });
    } catch (error) {
      if (identity !== this.identity || choice !== this.choice) return;
      this.publish({ profile: null, artwork: {}, error: (error as Error).message });
      throw error;
    }
  }
  async request<T>(route: string, body?: object): Promise<T> {
    const { userId } = this.state; if (!userId) throw new Error('Sign in first.');
    const identity = this.identity;
    const result = await this.transport<T>(userId, route, body);
    if (identity !== this.identity) throw new Error('Your account changed. Please try again.');
    return result;
  }
  async edit<T>(operation: string, body: object): Promise<T> {
    const { userId, profile } = this.state;
    if (!userId || !profile) throw new Error('Choose your creator account first.');
    const identity = this.identity, choice = this.choice;
    this.profileRevision++;
    try {
      const result = await this.transport<T & { username?: string; artwork?: Record<string, string> }>(userId, `creators/${encodeURIComponent(profile.username)}/${operation}`, body);
      if (identity !== this.identity || choice !== this.choice) throw new Error('Your creator account changed. Reopen the editor.');
      if (operation !== 'photo' && result.username !== profile.username) throw new Error('Creator account did not match.');
      this.profileRevision++;
      this.publish({ ...(operation !== 'photo' ? { profile: result as unknown as CreatorProfile } : {}), artwork: { ...this.state.artwork, ...result.artwork }, artworkExpiresAt: Date.now() + 290_000 });
      return result;
    } catch (error) {
      if (identity === this.identity && choice === this.choice && [401, 403].includes((error as { status?: number }).status || 0)) {
        this.choice++; this.remember(userId, null);
        this.publish({ selection: null, profile: null, artwork: {}, error: (error as Error).message });
      }
      throw error;
    }
  }
}
