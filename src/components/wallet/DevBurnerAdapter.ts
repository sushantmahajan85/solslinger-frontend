import { UnsafeBurnerWalletAdapter } from '@solana/wallet-adapter-unsafe-burner';
import { Keypair } from '@solana/web3.js';
import bs58 from 'bs58';

const STORAGE_KEY = 'solslinger.dev-burner';

/** The same throwaway keypair on every page load, so a saved sign-in still matches the wallet. */
function storedKeypair(): Keypair {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return Keypair.fromSecretKey(bs58.decode(saved));
  } catch {
    // Unreadable or corrupt: start a fresh one below.
  }
  const keypair = Keypair.generate();
  try {
    localStorage.setItem(STORAGE_KEY, bs58.encode(keypair.secretKey));
  } catch {
    // Storage blocked: the wallet still works until the page reloads.
  }
  return keypair;
}

/**
 * Dev-only burner wallet (NEXT_PUBLIC_ENABLE_DEV_WALLET). The stock adapter makes a new keypair on every
 * connect, so after a reload it no longer matches the signed-in wallet and every payment is refused.
 * This one keeps its devnet test keypair in localStorage. Never enable it on mainnet.
 */
export class DevBurnerWalletAdapter extends UnsafeBurnerWalletAdapter {
  private get slot() {
    return this as unknown as { _keypair: Keypair | null };
  }

  override async connect() {
    const keypair = storedKeypair();
    this.slot._keypair = keypair;
    this.emit('connect', keypair.publicKey);
  }

  override async signIn(input?: Parameters<UnsafeBurnerWalletAdapter['signIn']>[0]) {
    this.slot._keypair ??= storedKeypair();
    return super.signIn(input);
  }
}
