'use client';

import type { Adapter, SignInMessageSignerWalletAdapter } from '@solana/wallet-adapter-base';
import { useWallet } from '@solana/wallet-adapter-react';
import bs58 from 'bs58';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, api } from './api';
import type { NextStep, Profile } from './types';

const TOKEN_KEY = 'solslinger.session';
const AGE_KEY = 'solslinger.age-confirmed';
// The last passport the API returned, so a returning player is let in at once instead of waiting for the network.
const PROFILE_KEY = 'solslinger.passport';
// Solana's Mobile Wallet Adapter, present in Chrome on Android. Every request to it opens the wallet app.
const MOBILE_WALLET = 'Mobile Wallet Adapter';
/** How long to wait for the wallet to answer a signature request before offering a retry. */
const SIGN_TIMEOUT_MS = 90_000;

type SignInInput = Awaited<ReturnType<typeof api.requestSignInInput>>['input'];

export type SessionStatus = 'restoring' | 'signed-out' | 'signing-in' | 'signed-in';

interface SessionValue {
  status: SessionStatus;
  profile: Profile | null;
  token: string | null;
  error: string | null;
  ageConfirmed: boolean;
  confirmAge: () => void;
  /** Call after the user picks a wallet; signing starts as soon as it connects. */
  requestSignIn: () => void;
  signIn: () => Promise<void>;
  /** One-step sign-in for the mobile wallet. Call it straight from the tap, without selecting it first. */
  signInMobile: (adapter: Adapter) => Promise<void>;
  /** True while sign-in is waiting for a new wallet to pick a username. */
  usernamePrompt: boolean;
  submitUsername: (username: string) => void;
  cancelUsername: () => void;
  signOut: () => Promise<void>;
  setProfile: (profile: Profile) => void;
  clearError: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export const routeFor = (step: NextStep) => `/${step}` as const;

function readStorage(storage: 'local' | 'session', key: string) {
  try {
    return (storage === 'local' ? localStorage : sessionStorage).getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(storage: 'local' | 'session', key: string, value: string | null) {
  try {
    const target = storage === 'local' ? localStorage : sessionStorage;
    if (value === null) target.removeItem(key);
    else target.setItem(key, value);
  } catch {
    // Storage can be unavailable (private mode); the session simply won't persist.
  }
}

/** The saved passport for this session token, if any. Only for display: the API still checks every request. */
function readPassport(token: string): Profile | null {
  try {
    const saved = JSON.parse(readStorage('local', PROFILE_KEY) ?? 'null') as { token: string; profile: Profile } | null;
    return saved?.token === token ? saved.profile : null;
  } catch {
    return null;
  }
}

class UsernameCancelled extends Error {}
class WalletTimeout extends Error {}

const withTimeout = <T,>(promise: Promise<T>, ms: number) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new WalletTimeout()), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });

const friendlyWalletError = (err: unknown) => {
  const name = (err as { name?: string })?.name ?? '';
  const message = (err as { message?: string })?.message ?? '';
  if (err instanceof WalletTimeout) return 'Your wallet did not answer in time. Open it, then try signing in again.';
  if (/reject|denied|cancel/i.test(`${name} ${message}`)) return 'Signature request was declined in your wallet.';
  if (err instanceof ApiError) return err.message;
  console.error('[session] wallet sign-in failed', err);
  return message
    ? `Your wallet could not sign in: ${message}`
    : 'We could not verify your wallet. Please try again.';
};

export function SessionProvider({
  children,
  connectError = null,
  onClearConnectError,
}: {
  children: React.ReactNode;
  /** Why the last wallet connection failed, reported by the wallet provider. */
  connectError?: string | null;
  onClearConnectError?: () => void;
}) {
  const wallet = useWallet();
  const isMobileWallet = wallet.wallet?.adapter.name === MOBILE_WALLET;
  const hasMobileWallet = wallet.wallets.some((w) => w.adapter.name === MOBILE_WALLET);
  // Fetched ahead of the tap, so the wallet app opens with no network wait between.
  const readyInput = useRef<SignInInput | null>(null);
  // The latest wallet context, for use after waiting on the wallet app.
  const walletRef = useRef(wallet);
  useEffect(() => {
    walletRef.current = wallet;
  });
  const [status, setStatus] = useState<SessionStatus>('restoring');
  const [profile, setProfileState] = useState<Profile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ageConfirmed, setAgeConfirmed] = useState(false);
  // Mirrors ageConfirmed so a sign-in started in the same tick as confirmation sees it.
  const ageRef = useRef(false);
  const pendingSignIn = useRef(false);
  const [usernamePrompt, setUsernamePrompt] = useState(false);
  const usernameResolver = useRef<{ resolve: (name: string) => void; reject: (err: Error) => void } | null>(null);

  // Restore a persisted session once on mount.
  useEffect(() => {
    ageRef.current = readStorage('session', AGE_KEY) === 'true';
     
    setAgeConfirmed(ageRef.current);
    const stored = readStorage('local', TOKEN_KEY);
    if (!stored) {
      setStatus('signed-out');
      return;
    }
    let cancelled = false;
    const saved = readPassport(stored);
    if (saved) {
      setToken(stored);
      setProfileState(saved);
      setStatus('signed-in');
    }
    // Always re-read from the API: it replaces the saved copy, or ends a session that is no longer valid.
    api
      .me(stored)
      .then(({ profile: restored }) => {
        // The player may have signed out or switched while this was in flight.
        if (cancelled || readStorage('local', TOKEN_KEY) !== stored) return;
        setToken(stored);
        setProfileState(restored);
        setStatus('signed-in');
      })
      .catch((err) => {
        if (cancelled || readStorage('local', TOKEN_KEY) !== stored) return;
        const invalid = err instanceof ApiError && (err.status === 401 || err.code === 'PROFILE_NOT_FOUND');
        if (invalid) writeStorage('local', TOKEN_KEY, null);
        // A slow or unreachable API does not throw out a player whose passport is already saved.
        if (saved && !invalid) return;
        if (err instanceof ApiError && err.code === 'NETWORK_ERROR') setError(err.message);
        setToken(null);
        setProfileState(null);
        setStatus('signed-out');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Keep the saved passport in step with the session.
  useEffect(() => {
    if (status === 'signed-in' && token && profile) {
      writeStorage('local', PROFILE_KEY, JSON.stringify({ token, profile }));
    } else if (status === 'signed-out') {
      writeStorage('local', PROFILE_KEY, null);
    }
  }, [status, token, profile]);

  const confirmAge = useCallback(() => {
    writeStorage('session', AGE_KEY, 'true');
    ageRef.current = true;
    setAgeConfirmed(true);
  }, []);

  const clearSession = useCallback(() => {
    writeStorage('local', TOKEN_KEY, null);
    setToken(null);
    setProfileState(null);
    setStatus('signed-out');
  }, []);

  const askUsername = useCallback(
    () =>
      new Promise<string>((resolve, reject) => {
        usernameResolver.current = { resolve, reject };
        setUsernamePrompt(true);
      }),
    [],
  );

  const submitUsername = useCallback((name: string) => {
    usernameResolver.current?.resolve(name);
    usernameResolver.current = null;
    setUsernamePrompt(false);
  }, []);

  const cancelUsername = useCallback(() => {
    usernameResolver.current?.reject(new UsernameCancelled());
    usernameResolver.current = null;
    setUsernamePrompt(false);
  }, []);

  const signOut = useCallback(async () => {
    pendingSignIn.current = false;
    clearSession();
    await wallet.disconnect().catch(() => undefined);
  }, [clearSession, wallet]);

  // Sign In With Solana: the wallet connects and signs in a single visit. Connecting first and signing second
  // makes the wallet accept a saved authorization on the second visit, which Phantom can refuse.
  const signInMobile = useCallback(
    async (adapter: Adapter) => {
      setError(null);
      setStatus('signing-in');
      try {
        const ready = readyInput.current;
        readyInput.current = null;
        const usable = ready && Date.parse(ready.expirationTime) - Date.now() > 30_000;
        const input = usable ? ready : (await api.requestSignInInput()).input;
        // A saved authorization would be reused, and nothing would be signed.
        await adapter.disconnect().catch(() => undefined);
        const output = await withTimeout((adapter as SignInMessageSignerWalletAdapter).signIn(input), SIGN_TIMEOUT_MS);
        walletRef.current.select(adapter.name);
        const proof = {
          walletAddress: output.account.address,
          nonce: input.nonce,
          signature: bs58.encode(output.signature),
          signedMessage: btoa(String.fromCharCode(...output.signedMessage)),
          ageConfirmed: ageRef.current,
        };
        // The address is only known now, so a new wallet picks its username after signing.
        const result = await api.verify(proof).catch(async (err) => {
          if (!(err instanceof ApiError && err.code === 'USERNAME_REQUIRED')) throw err;
          return api.verify({ ...proof, username: await askUsername() });
        });
        writeStorage('local', TOKEN_KEY, result.token);
        setToken(result.token);
        setProfileState(result.profile);
        setStatus('signed-in');
      } catch (err) {
        if (!(err instanceof UsernameCancelled)) setError(friendlyWalletError(err));
        setStatus('signed-out');
      }
    },
    [askUsername],
  );

  const signIn = useCallback(async () => {
    if (isMobileWallet && wallet.wallet) return signInMobile(wallet.wallet.adapter);
    const { publicKey, signMessage } = wallet;
    if (!publicKey) return;
    if (!signMessage) {
      setError('This wallet cannot sign messages. Choose a different wallet.');
      return;
    }
    setError(null);
    setStatus('signing-in');
    try {
      const walletAddress = publicKey.toBase58();
      const challenge = await api.requestNonce(walletAddress);
      // New wallets pick a username before being asked to sign.
      const username = challenge.usernameRequired ? await askUsername() : undefined;
      const signature = await withTimeout(signMessage(new TextEncoder().encode(challenge.message)), SIGN_TIMEOUT_MS);
      const result = await api.verify({
        walletAddress,
        nonce: challenge.nonce,
        signature: bs58.encode(signature),
        ageConfirmed: ageRef.current,
        ...(username && { username }),
      });
      writeStorage('local', TOKEN_KEY, result.token);
      setToken(result.token);
      setProfileState(result.profile);
      setStatus('signed-in');
    } catch (err) {
      if (!(err instanceof UsernameCancelled)) setError(friendlyWalletError(err));
      setStatus('signed-out');
    }
  }, [wallet, askUsername, isMobileWallet, signInMobile]);

  const requestSignIn = useCallback(() => {
    pendingSignIn.current = true;
  }, []);

  // Start signing as soon as a user-selected wallet finishes connecting. The mobile wallet signs in by itself.
  useEffect(() => {
    if (wallet.connected && pendingSignIn.current && status === 'signed-out') {
      pendingSignIn.current = false;
      // Queued, so the state changes signIn makes happen after this effect has finished.
      if (!isMobileWallet) queueMicrotask(() => void signIn());
    }
  }, [wallet.connected, status, signIn, isMobileWallet]);

  useEffect(() => {
    if (!hasMobileWallet || status !== 'signed-out') return;
    let cancelled = false;
    api
      .requestSignInInput()
      .then(({ input }) => {
        if (!cancelled) readyInput.current = input;
      })
      // The tap fetches it again and reports any error then.
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [hasMobileWallet, status, error]);

  // If the wallet that owns this session disconnects or switches account, end the session.
  const previousKey = useRef<string | null>(null);
  const currentKey = wallet.publicKey?.toBase58() ?? null;
  useEffect(() => {
    const previous = previousKey.current;
    previousKey.current = currentKey;
    if (status !== 'signed-in' || !profile) return;
    if (previous === profile.walletAddress && currentKey !== profile.walletAddress) {
       
      clearSession();
    }
  }, [currentKey, status, profile, clearSession]);

  const value = useMemo<SessionValue>(
    () => ({
      status,
      profile,
      token,
      error: error ?? connectError,
      ageConfirmed: ageConfirmed || Boolean(profile?.ageConfirmedAt),
      confirmAge,
      requestSignIn,
      signIn,
      signInMobile,
      usernamePrompt,
      submitUsername,
      cancelUsername,
      signOut,
      setProfile: setProfileState,
      clearError: () => {
        setError(null);
        onClearConnectError?.();
      },
    }),
    [
      status,
      profile,
      token,
      error,
      connectError,
      onClearConnectError,
      ageConfirmed,
      confirmAge,
      requestSignIn,
      signIn,
      signInMobile,
      usernamePrompt,
      submitUsername,
      cancelUsername,
      signOut,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('useSession must be used inside <SessionProvider>');
  return context;
}

/**
 * Keeps each screen reachable only at the right point of the journey.
 * Returns true once the visitor belongs on this screen.
 */
const STEP_ORDER: NextStep[] = ['onboarding', 'faction', 'character', 'lobby'];

/**
 * Keeps the visitor on the step their passport is at. With `revisitable`, a step they have already
 * completed may be opened again (e.g. replaying the arrival); later steps still redirect back.
 */
export function useJourneyGuard(step: NextStep, { revisitable = false }: { revisitable?: boolean } = {}) {
  const { status, profile } = useSession();
  const router = useRouter();
  const allowed =
    status === 'signed-in' &&
    !!profile &&
    (profile.nextStep === step ||
      (revisitable && STEP_ORDER.indexOf(profile.nextStep) > STEP_ORDER.indexOf(step)));

  useEffect(() => {
    if (status === 'signed-out') router.replace('/');
    else if (status === 'signed-in' && profile && !allowed) router.replace(routeFor(profile.nextStep));
  }, [status, profile, allowed, router]);

  return allowed;
}
