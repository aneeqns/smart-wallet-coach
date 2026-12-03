import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { CHALLENGES, LESSONS, initialState } from "./data";
import type { Expense, Goal, SavedAccount, SmartSaveState } from "./types";
import { supabase } from '@/integrations/supabase/client';
import type { User } from '@supabase/supabase-js';
import type { Json } from '@/integrations/supabase/types';
import { toast } from 'sonner';
import { remember, chooseCloudState, cloudDirectory, mergeDirectory } from './accounts';

const LEGACY_KEY = "smartsave.state.v1";
const ACCOUNTS_KEY = "smartsave.accounts.v1";
const ACTIVE_KEY = "smartsave.activeAccount.v1";
const HIDDEN_KEY = 'smartsave.hiddenAccounts.v1';
const stateKey = (id: string) => `smartsave.state.v1:${id}`;

interface Ctx {
  state: SmartSaveState;
  ready: boolean;
  accounts: SavedAccount[];
  activeId: string | null;
  update: (patch: Partial<SmartSaveState>) => void;
  addExpense: (e: Omit<Expense, "id">) => void;
  removeExpense: (id: string) => void;
  addGoal: (g: Omit<Goal, "id">) => void;
  updateGoal: (id: string, patch: Partial<Goal>) => void;
  removeGoal: (id: string) => void;
  contributeToGoal: (id: string, amount: number) => void;
  addXp: (amount: number, badge?: string) => void;
  completeLesson: (id: string, correct: number, xp: number) => void;
  reset: () => void;
  toggleTheme: () => void;
  logout: () => void;
  login: (id: string) => void;
  newAccount: () => void;
  removeAccount: (id: string) => void;
  cloudUser: User | null;
  authRequested: boolean;
  authEmail: string;
  cancelAuth: () => void;
  syncStatus: string;
}

const SmartSaveContext = createContext<Ctx | null>(null);

const uid = () => Math.random().toString(36).slice(2, 10);

const hydrate = (parsed: Partial<SmartSaveState>): SmartSaveState => ({
  ...initialState(),
  ...parsed,
  challenges: CHALLENGES.map(
    (c) => parsed.challenges?.find((x) => x.id === c.id) ?? { id: c.id, progress: 0, completed: false },
  ),
  lessons: LESSONS.map((l) => parsed.lessons?.find((x) => x.id === l.id) ?? { id: l.id, completed: false, correct: 0 }),
});

const readAccounts = (): SavedAccount[] => {
  try {
    const raw = localStorage.getItem(ACCOUNTS_KEY);
    const parsed = raw ? (JSON.parse(raw) as SavedAccount[]) : [];
    return Array.isArray(parsed) ? parsed.filter((a) => a && typeof a.id === "string") : [];
  } catch {
    return [];
  }
};

const readState = (id: string): SmartSaveState | null => {
  try {
    const raw = localStorage.getItem(stateKey(id));
    return raw ? hydrate(JSON.parse(raw) as SmartSaveState) : null;
  } catch {
    return null;
  }
};

export function SmartSaveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SmartSaveState>(initialState);
  const [accounts, setAccounts] = useState<SavedAccount[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const activeRef = useRef<string | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [authRequested, setAuthRequested] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [syncStatus, setSyncStatus] = useState('Saved on this device');
  const cloudRef = useRef<string | null>(null);
  const selectedLocal = useRef<string | null>(null);
  const currentState = useRef(state);
  currentState.current = state;
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const lastSaved = useRef('');
  const saveCloud = useCallback((id: string, snapshot: SmartSaveState) => {
    setSyncStatus('Saving…');
    const run = writeQueue.current.catch(() => {}).then(async () => {
      const { error } = await supabase.from('smartsave_states').upsert({ user_id: id, state: snapshot as unknown as NonNullable<Json>, updated_at: new Date().toISOString() });
      if (error) throw error;
      const { error: profileError } = await supabase.from('profiles').update({ display_name: snapshot.name, avatar: snapshot.avatar ?? '', preferences: { theme: snapshot.theme, learnInterests: snapshot.learnInterests } }).eq('id', id);
      if (profileError) throw profileError;
      // Retain Cloud-known entries even when this browser explicitly forgets one.
      const { data: directory, error: readError } = await supabase.from('smartsave_account_directories').select('accounts').eq('user_id', id).maybeSingle();
      if (readError) throw readError;
      const remote = Array.isArray(directory?.accounts) ? directory.accounts as unknown as SavedAccount[] : [];
      const own = { id, name: snapshot.name, email: snapshot.email ?? '', avatar: snapshot.avatar ?? '', cloud: true, lastUsedAt: new Date().toISOString() };
      const metadata = cloudDirectory(remember(mergeDirectory(readAccounts(), remote), own));
      const { error: directoryError } = await supabase.from('smartsave_account_directories').upsert({ user_id: id, accounts: metadata as unknown as NonNullable<Json>, updated_at: new Date().toISOString() });
      if (directoryError) throw directoryError;
      lastSaved.current = JSON.stringify(snapshot);
      setSyncStatus('Saved to Cloud');
    });
    writeQueue.current = run;
    return run.catch((error) => { setSyncStatus('Not saved — retry needed'); toast.error('Cloud saving failed. Your device copy is safe.'); throw error; });
  }, []);
  activeRef.current = activeId;

  // Load remembered accounts + active session
  useEffect(() => {
    let list = readAccounts();

    // Migrate a legacy single-profile save into the account list.
    const legacyRaw = localStorage.getItem(LEGACY_KEY);
    if (legacyRaw) {
      try {
        const legacy = hydrate(JSON.parse(legacyRaw) as SmartSaveState);
        const id = uid();
        localStorage.setItem(stateKey(id), JSON.stringify(legacy));
        list = [
          { id, name: legacy.name || "Saver", email: legacy.email ?? "", avatar: legacy.avatar ?? "", lastUsedAt: new Date().toISOString() },
          ...list,
        ];
        localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
        if (!legacy.loggedOut) localStorage.setItem(ACTIVE_KEY, id);
      } catch {
        /* ignore corrupted legacy state */
      }
      localStorage.removeItem(LEGACY_KEY);
    }

    setAccounts(list);

    const active = localStorage.getItem(ACTIVE_KEY);
    if (active && list.some((a) => a.id === active && !a.cloud)) {
      const loaded = readState(active);
      if (loaded) {
        setState(loaded);
        setActiveId(active);
      }
    }
  }, []);

  useEffect(() => {
    let generation = 0;
    let alive = true;
    const load = async (user: User | null) => {
      const version = ++generation;
      cloudRef.current = null;
      setCloudUser(user);
      if (!user) { if (alive) setReady(true); return; }
      setReady(false);
      try {
        const [{ data, error }, { data: profile, error: profileError }, { data: directory, error: directoryError }] = await Promise.all([
          supabase.from('smartsave_states').select('state').eq('user_id', user.id).maybeSingle(),
          supabase.from('profiles').select('*').eq('id', user.id).single(),
          supabase.from('smartsave_account_directories').select('accounts').eq('user_id', user.id).maybeSingle(),
        ]);
        if (error || profileError || directoryError) throw error ?? profileError ?? directoryError;
        if (!alive || version !== generation) return;
        const source = selectedLocal.current ? readState(selectedLocal.current) : null;
        const loaded = chooseCloudState(data ? hydrate(data.state as unknown as SmartSaveState) : null, source, { ...initialState(), name: profile?.display_name ?? '', avatar: profile?.avatar ?? '' });
        const snapshot = { ...loaded, id: user.id, email: user.email ?? '' };
        if (!data) await saveCloud(user.id, snapshot);
        if (!alive || version !== generation) return;
        let hidden: string[] = [];
        try { hidden = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]'); } catch { /* ignore corrupt metadata */ }
        hidden = Array.isArray(hidden) ? hidden.filter(id => id !== user.id) : [];
        localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden));
        const remote = Array.isArray(directory?.accounts) ? directory.accounts as unknown as SavedAccount[] : [];
        const list = remember(mergeDirectory(readAccounts(), cloudDirectory(remote), hidden), { id: user.id, name: snapshot.name, email: snapshot.email, avatar: snapshot.avatar ?? '', cloud: true, lastUsedAt: new Date().toISOString() });
        localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(list));
        localStorage.setItem(ACTIVE_KEY, user.id);
        localStorage.setItem(stateKey(user.id), JSON.stringify(snapshot));
        setAccounts(list);
        setState(snapshot);
        setActiveId(user.id);
        cloudRef.current = user.id;
        lastSaved.current = JSON.stringify(snapshot);
        selectedLocal.current = null;
        setAuthRequested(false);
        setSyncStatus('Saved to Cloud');
        // Sync the merged directory, including this login, even if progress is unchanged.
        void saveCloud(user.id, snapshot).catch(() => {});
      } catch {
        setActiveId(null);
        setSyncStatus('Cloud could not load');
        toast.error('Could not load your Cloud account. Please sign in again.');
      } finally { if (alive && version === generation) setReady(true); }
    };
    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT') {
        generation++;
        cloudRef.current = null;
        setCloudUser(null);
        localStorage.removeItem(ACTIVE_KEY);
        setActiveId(null);
        setState(initialState());
        setReady(true);
      } else if (event === 'SIGNED_IN' && session?.user.id !== cloudRef.current) {
        // Do not await another auth request inside the auth client's callback lock.
        setTimeout(() => { if (alive) void load(session?.user ?? null); }, 0);
      }
    });
    void supabase.auth.getUser().then(({ data }) => { if (alive && generation === 0) void load(data.user); }).catch(() => { if (alive && generation === 0) setReady(true); });
    return () => { alive = false; subscription.subscription.unsubscribe(); };
  }, [saveCloud]);

  useEffect(() => {
    const id = cloudRef.current;
    if (!ready || !id || activeId !== id || JSON.stringify(state) === lastSaved.current) return;
    const timer = setTimeout(() => { void saveCloud(id, state).catch(() => {}); }, 400);
    return () => clearTimeout(timer);
  }, [state, ready, activeId, saveCloud]);

  // Persist active account state + keep its directory entry fresh
  useEffect(() => {
    if (!ready) return;
    document.documentElement.classList.toggle("dark", state.theme === "dark");
    const id = activeId;
    if (!id) return;
    localStorage.setItem(stateKey(id), JSON.stringify(state));
    setAccounts((list) => {
      const next: SavedAccount[] = list.map((a) =>
        a.id === id
          ? { ...a, name: state.name || a.name, email: state.email ?? a.email ?? "", avatar: state.avatar ?? a.avatar ?? "" }
          : a,
      );
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
      return next;
    });
  }, [state, ready, activeId]);

  const update = useCallback((patch: Partial<SmartSaveState>) => {
    setState((s) => ({ ...s, ...patch, ...(cloudRef.current ? { email: s.email } : {}) }));
  }, []);

  const addXp = useCallback((amount: number, badge?: string) => {
    setState((s) => ({
      ...s,
      xp: s.xp + amount,
      badges: badge && !s.badges.includes(badge) ? [...s.badges, badge] : s.badges,
    }));
  }, []);

  const addExpense = useCallback((e: Omit<Expense, "id">) => {
    setState((s) => ({ ...s, expenses: [{ ...e, id: uid() }, ...s.expenses], xp: s.xp + 10 }));
  }, []);

  const removeExpense = useCallback((id: string) => {
    setState((s) => ({ ...s, expenses: s.expenses.filter((e) => e.id !== id) }));
  }, []);

  const addGoal = useCallback((g: Omit<Goal, "id">) => {
    setState((s) => ({ ...s, goals: [...s.goals, { ...g, id: uid() }], xp: s.xp + 20 }));
  }, []);

  const updateGoal = useCallback((id: string, patch: Partial<Goal>) => {
    setState((s) => ({ ...s, goals: s.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
  }, []);

  const removeGoal = useCallback((id: string) => {
    setState((s) => ({ ...s, goals: s.goals.filter((g) => g.id !== id) }));
  }, []);

  const contributeToGoal = useCallback((id: string, amount: number) => {
    setState((s) => ({
      ...s,
      goals: s.goals.map((g) => (g.id === id ? { ...g, saved: Math.max(0, g.saved + amount) } : g)),
      xp: s.xp + 15,
    }));
  }, []);

  const completeLesson = useCallback((id: string, correct: number, xp: number) => {
    setState((s) => {
      const already = s.lessons.find((l) => l.id === id)?.completed;
      return {
        ...s,
        lessons: s.lessons.map((l) => (l.id === id ? { ...l, completed: true, correct } : l)),
        xp: s.xp + (already ? 0 : xp),
      };
    });
  }, []);

  /** Remember an account (no duplicates) and move it to the top of the list. */
  const rememberAccount = useCallback((account: SavedAccount) => {
    setAccounts((list) => {
      const existing = list.find((a) => a.id === account.id);
      const merged: SavedAccount = { ...existing, ...account, lastUsedAt: new Date().toISOString() };
      const next = [merged, ...list.filter((a) => a.id !== account.id)];
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const login = useCallback(
    (id: string) => {
      const account = readAccounts().find(a => a.id === id);
      if (account?.cloud) {
        selectedLocal.current = null;
        setAuthEmail(account.email ?? '');
        setAuthRequested(true);
        return;
      }
      const loaded = readState(id) ?? initialState();
      setState(loaded);
      setActiveId(id);
      localStorage.setItem(ACTIVE_KEY, id);
      rememberAccount({
        id,
        name: loaded.name || "Saver",
        email: loaded.email ?? "",
        avatar: loaded.avatar ?? "",
        lastUsedAt: new Date().toISOString(),
      });
    },
    [rememberAccount],
  );

  const newAccount = useCallback(() => {
    selectedLocal.current = cloudRef.current ? null : activeRef.current;
    setAuthEmail(currentState.current.email ?? '');
    setAuthRequested(true);
  }, []);

  const logout = useCallback(() => {
    if (cloudRef.current) {
      const id = cloudRef.current;
      setReady(false);
      void saveCloud(id, currentState.current).then(async () => {
        const { error } = await supabase.auth.signOut();
        if (error) { setReady(true); toast.error('Could not log out. Please try again.'); }
      }).catch(() => setReady(true));
      return;
    }
    const id = activeRef.current;
    if (id) {
      rememberAccount({ id, name: state.name || "Saver", email: state.email ?? "", avatar: state.avatar ?? "", lastUsedAt: new Date().toISOString() });
    }
    localStorage.removeItem(ACTIVE_KEY);
    setActiveId(null);
    setState(initialState());
  }, [rememberAccount, state.name, state.email, state.avatar, saveCloud]);

  /** Forget an account on this device only — its saved data stays untouched unless it is the removed profile. */
  const removeAccount = useCallback((id: string) => {
    let hidden: string[] = [];
    try { hidden = JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]'); } catch { /* ignore corrupt metadata */ }
    localStorage.setItem(HIDDEN_KEY, JSON.stringify([...new Set([...(Array.isArray(hidden) ? hidden : []), id])]));
    setAccounts((list) => {
      const next = list.filter((a) => a.id !== id);
      localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(next));
      return next;
    });
    // The profile's saved data is intentionally left in place — only the
    // remembered-account entry is forgotten on this device.
    if (activeRef.current === id) {
      localStorage.removeItem(ACTIVE_KEY);
      setActiveId(null);
      setState(initialState());
    }
  }, []);

  const reset = useCallback(() => {
    const id = activeRef.current;
    const fresh = initialState();
    if (id) localStorage.setItem(stateKey(id), JSON.stringify({ ...fresh, id }));
    setState(fresh);
  }, []);

  const toggleTheme = useCallback(() => {
    setState((s) => ({ ...s, theme: s.theme === "dark" ? "light" : "dark" }));
  }, []);

  const value = useMemo(
    () => ({
      state,
      cloudUser,
      authRequested,
      authEmail,
      cancelAuth: () => setAuthRequested(false),
      syncStatus,
      ready,
      accounts,
      activeId,
      update,
      addExpense,
      removeExpense,
      addGoal,
      updateGoal,
      removeGoal,
      contributeToGoal,
      addXp,
      completeLesson,
      reset,
      toggleTheme,
      logout,
      login,
      newAccount,
      removeAccount,
    }),
    [state, cloudUser, authRequested, authEmail, syncStatus, ready, accounts, activeId, update, addExpense, removeExpense, addGoal, updateGoal, removeGoal, contributeToGoal, addXp, completeLesson, reset, toggleTheme, logout, login, newAccount, removeAccount],
  );

  return <SmartSaveContext.Provider value={value}>{children}</SmartSaveContext.Provider>;
}

export function useSmartSave() {
  const ctx = useContext(SmartSaveContext);
  if (!ctx) throw new Error("useSmartSave must be used inside SmartSaveProvider");
  return ctx;
}
