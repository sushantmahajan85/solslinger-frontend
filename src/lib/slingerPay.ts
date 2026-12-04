'use client';

import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import type { WalletContextState } from '@solana/wallet-adapter-react';
import { Connection, PublicKey, Transaction, TransactionInstruction } from '@solana/web3.js';
import { Buffer } from 'buffer';
import { ApiError, api } from './api';
import { rpcFor } from './config';
import { formatUnits } from './format';
import type { Payment } from './types';

const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
const SIGNATURE_KEY = 'solslinger.pending-payments';
// A transaction that is still unknown after this long has expired and will never land.
const EXPIRY_MS = 60 * 60 * 1000;
const RETRY_CODES = new Set(['TX_NOT_CONFIRMED', 'RPC_UNAVAILABLE', 'NETWORK_ERROR', 'RATE_LIMITED', 'INTERNAL_ERROR']);

/** A signed payment the server has not acknowledged yet. */
export interface PendingPayment {
  paymentId: string;
  signature: string;
  wallet: string;
  label: string;
  signedAt: number;
}

export function readPending(wallet: string): PendingPayment[] {
  try {
    const all = JSON.parse(localStorage.getItem(SIGNATURE_KEY) ?? '[]') as PendingPayment[];
    return all.filter((item) => item.wallet === wallet);
  } catch {
    return [];
  }
}

function writePending(update: (list: PendingPayment[]) => PendingPayment[]) {
  try {
    const all = JSON.parse(localStorage.getItem(SIGNATURE_KEY) ?? '[]') as PendingPayment[];
    localStorage.setItem(SIGNATURE_KEY, JSON.stringify(update(all)));
  } catch {
    // Storage can be unavailable; the payment still confirms while the page stays open.
  }
}

const forget = (paymentId: string) => writePending((list) => list.filter((item) => item.paymentId !== paymentId));

function randomMockSignature() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return `MOCK_${Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** A wallet's balance of the test token. A wallet that never received it holds zero. */
export async function fetchTokenBalance(
  owner: string,
  mint: string,
  decimals: number,
  mode?: string | null,
): Promise<string> {
  const connection = new Connection(rpcFor(mode), 'confirmed');
  const account = getAssociatedTokenAddressSync(new PublicKey(mint), new PublicKey(owner));
  if (!(await connection.getAccountInfo(account))) return '0';
  const { value } = await connection.getTokenAccountBalance(account);
  return formatUnits(BigInt(value.amount), decimals);
}

async function sendTransfer(payment: Payment, wallet: WalletContextState, decimals: number): Promise<string> {
  const { publicKey, sendTransaction } = wallet;
  if (!publicKey) throw new Error('Reconnect your wallet to pay.');
  if (!payment.mintAddress) throw new Error('This payment has no token to transfer.');

  const connection = new Connection(rpcFor(payment.mode), 'confirmed');
  const mint = new PublicKey(payment.mintAddress);
  const vault = new PublicKey(payment.vaultAddress);
  const from = getAssociatedTokenAddressSync(mint, publicKey);
  const to = getAssociatedTokenAddressSync(mint, vault);

  const held = await connection
    .getTokenAccountBalance(from)
    .then((balance) => BigInt(balance.value.amount))
    .catch(() => BigInt(0));
  const devnet = payment.mode === 'devnet';
  if (held < BigInt(payment.amountBase)) {
    throw new Error(
      devnet
        ? 'Not enough test $SLINGER in this wallet. Use the devnet faucet first.'
        : `Not enough $SLINGER in this wallet: this costs ${formatUnits(BigInt(payment.amountBase), decimals)}.`,
    );
  }
  if ((await connection.getBalance(publicKey)) === 0) {
    throw new Error(
      devnet
        ? 'This wallet has no devnet SOL for the network fee. Use the devnet faucet first.'
        : 'This wallet needs a little SOL to pay the network fee.',
    );
  }

  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  const transaction = new Transaction({ feePayer: publicKey, blockhash, lastValidBlockHeight }).add(
    createAssociatedTokenAccountIdempotentInstruction(publicKey, to, vault, mint),
    createTransferCheckedInstruction(from, mint, to, publicKey, BigInt(payment.amountBase), decimals),
    new TransactionInstruction({ programId: MEMO_PROGRAM_ID, keys: [], data: Buffer.from(payment.memo, 'utf8') }),
  );
  return sendTransaction(transaction, connection);
}

/**
 * Step 1: obtain a transaction signature for a quoted payment (a wallet prompt on-chain, simulated in
 * mock mode). It is saved at once, so a lost connection or a closed tab cannot lose a paid action.
 *
 * The API hands back the same open quote for a Posse Pass, so a quote may already have been paid (for
 * example before a reload). Its saved signature is reused: the wallet is never asked to pay a quote twice.
 */
export async function signPayment(payment: Payment, wallet: WalletContextState, decimals: number) {
  const owner = wallet.publicKey?.toBase58() ?? '';
  const saved = readPending(owner).find((item) => item.paymentId === payment.id);
  if (saved) return saved.signature;

  const signature =
    payment.mode === 'mock' ? randomMockSignature() : await sendTransfer(payment, wallet, decimals);
  const entry: PendingPayment = {
    paymentId: payment.id,
    signature,
    wallet: owner,
    label: payment.label,
    signedAt: Date.now(),
  };
  writePending((list) => [...list.filter((item) => item.paymentId !== payment.id), entry]);
  return signature;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Step 2: ask the server to settle, retrying while the chain or network catches up. Retrying is safe:
 * the server settles a signature once, and "already used for this payment" means it is done.
 * Mainnet waits for a finalized block (often 15-30 s), so callers give it a longer window.
 */
export async function confirmPayment(
  token: string,
  paymentId: string,
  signature: string,
  { attempts = 20, delayMs = 2000 } = {},
): Promise<Payment> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { payment } = await api.confirmPayment(token, paymentId, signature);
      forget(paymentId);
      return payment;
    } catch (err) {
      if (!(err instanceof ApiError)) throw err;
      if (err.code === 'DUPLICATE_SIGNATURE' && err.details?.paymentId === paymentId) {
        forget(paymentId);
        return (await api.payment(token, paymentId)).payment;
      }
      if (!RETRY_CODES.has(err.code)) {
        // A definitive rejection: retrying later cannot change the answer. Session errors can.
        if (err.status !== 401 && err.status !== 503) forget(paymentId);
        throw err;
      }
      if (attempt >= attempts) throw err;
      await wait(delayMs);
    }
  }
}

/** Finishes payments that were signed but never acknowledged. Returns the ones now settled. */
export async function recoverPending(token: string, wallet: string): Promise<Payment[]> {
  const settled: Payment[] = [];
  for (const item of readPending(wallet)) {
    try {
      settled.push(await confirmPayment(token, item.paymentId, item.signature, { attempts: 3 }));
    } catch (err) {
      const expired = Date.now() - item.signedAt > EXPIRY_MS;
      if (expired && err instanceof ApiError && err.code === 'TX_NOT_CONFIRMED') forget(item.paymentId);
    }
  }
  return settled;
}

export const errorMessage = (err: unknown) => {
  const message = (err as { message?: string })?.message ?? '';
  if (/reject|denied|cancel/i.test(message)) return 'The payment was declined in your wallet.';
  return message || 'Something went wrong. Please try again.';
};
