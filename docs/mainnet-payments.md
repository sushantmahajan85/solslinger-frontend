# Integrating real $SLNGR payments (mainnet) and the Posse Pass

The backend now accepts **real $SLNGR payments on Solana mainnet** and stores the **Posse Pass** permanently on the
player. This doc covers what the frontend must change so a player can buy the pass with their own wallet.

Backend reference: `solslinger-backend` `main`, commit `2721a5e`.

---

## 1. The flow at a glance

```
Player clicks "Buy Posse Pass"
  │
  ├─ 1. POST /api/payments { action: "POSSE_PASS" }       → quote (status PENDING, exact amount, vault, memo)
  │
  ├─ 2. Wallet sends a transferChecked + memo on mainnet    → transaction signature
  │      (save the signature locally before doing anything else)
  │
  ├─ 3. POST /api/payments/:id/confirm { signature }        → retry while TX_NOT_CONFIRMED
  │      server waits for "finalized", checks payer/memo/mint/amount, settles, splits, grants pass
  │
  └─ 4. GET /api/me                                          → profile.pass.owned === true
```

What the server does for you:
- It fixes the price, the amount, the vault and the token. The client chooses only the action.
- It records the 5-way split. The whole amount goes to the founder vault; the split is accounting only, so the
  frontend never builds burn or swap instructions.
- It grants the pass once. A paid payment can never be lost or counted twice.

---

## 2. Config

| Variable | Value for mainnet |
|---|---|
| `NEXT_PUBLIC_API_URL` | The API |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | A **paid mainnet RPC**. The public `api.mainnet-beta.solana.com` rate-limits wallets that send transactions |

The backend runs with `PAYMENT_MODE=mainnet`. The frontend learns the mode from the catalog (`catalog.mode`).
**Never hard-code the mode.**

---

## 3. API

All endpoints take `Authorization: Bearer <session token>`.

Errors always have this shape:

```json
{ "error": { "code": "PASS_OWNED", "message": "Human-readable text", "details": {} } }
```

### 3.1 `GET /api/payments/catalog`

```jsonc
{
  "mode": "mainnet",            // "mock" | "devnet" | "mainnet" | null (paid actions off)
  "demoTools": false,
  "priceUsd": 0.1,              // USD per $SLNGR used for quotes
  "token": { "symbol": "$SLNGR", "decimals": 6, "mint": "9uvp8ttXpm2VfQPy5VMtPrasD7ZHhs6U5TFsxHrLWGcE" },
  "vaultAddress": "8HairPuYDxe34G23C8JL1XXsytLuGUnwQPS7G5L4ATKZ",
  "split": [ { "leg": "BURN", "label": "Permanent token burn", "bps": 500 }, ... ],
  "actions": [
    {
      "id": "POSSE_PASS", "label": "Posse Pass", "usdCents": 1000, "amount": "100",
      "legs": [ { "leg": "BURN", "bps": 500, "amount": "5" }, ... ]
    },
    ...
  ]
}
```

> **Mainnet: show only `POSSE_PASS` for now.** Drink, Syndicate Pardon and Megaphone don't unlock anything on the
> backend's `main` branch yet. When `catalog.mode === 'mainnet'`, hide or disable the other three so nobody pays
> real tokens for nothing.

### 3.2 `POST /api/payments`: get a quote

Request: `{ "action": "POSSE_PASS" }`. Any other field (amount, price) is ignored.

Response `201`:

```jsonc
{
  "payment": {
    "id": "cmabc123",
    "action": "POSSE_PASS",
    "label": "Posse Pass",
    "status": "PENDING",
    "mode": "mainnet",
    "usdCents": 1000,
    "priceUsd": 0.1,
    "amountBase": "100000000",   // exact base units to send (string; use BigInt)
    "amount": "100",             // display only
    "vaultAddress": "8Hair…ATKZ",
    "mintAddress": "9uvp…GcE",
    "memo": "solslinger:cmabc123",
    "txSignature": null,
    "createdAt": "…",
    "settledAt": null,
    "legs": []
  }
}
```

Posse Pass rules:
- **Already owned** → `409 PASS_OWNED`. Show "You already hold the Posse Pass" and don't open the wallet.
- **An unpaid pass quote already exists** → the server returns **that same quote** (same `id`). It does not create a
  new one. See §4.2: you must not send a second transfer for a quote you have already paid.

### 3.3 Send the transfer (wallet, mainnet)

The transaction must contain:
1. `createAssociatedTokenAccountIdempotent(payer, vaultAta, vault, mint)`. This creates the vault's token account
   if it doesn't exist yet; the payer covers its rent the first time.
2. `createTransferChecked(payerAta, mint, vaultAta, payer, BigInt(payment.amountBase), catalog.token.decimals)`.
   The amount must be **exactly** `amountBase`: not rounded, and never from `amount`.
3. A Memo program instruction (`MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr`) whose data is **exactly**
   `payment.memo`.

`src/lib/slingerPay.ts` → `sendTransfer()` already builds exactly this. It runs for every mode except `mock`, so no
transaction code changes are needed. Only the copy changes (§5).

The player needs, in the wallet they signed in with:
- at least `amountBase` $SLNGR
- a little SOL for the network fee, plus about 0.002 SOL rent the very first time anyone pays (vault token
  account)

Paying from a different wallet than the signed-in one is rejected (`WRONG_PAYER`).

### 3.4 `POST /api/payments/:id/confirm`

Request: `{ "signature": "<base58 tx signature>" }`

On mainnet the server only accepts the transaction once it is **finalized**. That usually takes about 13–30
seconds after the wallet sends it, and longer when the network is busy. Until then it answers
`409 TX_NOT_CONFIRMED`, so **keep retrying**.

Response `200`: the payment, now settled:

```jsonc
{
  "payment": {
    "id": "cmabc123",
    "status": "SETTLED",
    "txSignature": "5Kx…",
    "settledAt": "…",
    "legs": [
      { "leg": "BURN",        "bps": 500,  "amountBase": "5000000",  "amount": "5",  "simulated": false },
      { "leg": "USDY",        "bps": 3500, "amountBase": "35000000", "amount": "35", "simulated": false },
      { "leg": "PAXG",        "bps": 3500, "amountBase": "35000000", "amount": "35", "simulated": false },
      { "leg": "SOL",         "bps": 2000, "amountBase": "20000000", "amount": "20", "simulated": false },
      { "leg": "REWARD_POOL", "bps": 500,  "amountBase": "5000000",  "amount": "5",  "simulated": false }
    ],
    ...
  }
}
```

`simulated: false` means real tokens were received. The leg amounts are the share recorded for each destination;
all of the money is in the vault.

### 3.5 `GET /api/me`: pass status

`profile` now includes:

```jsonc
"pass": { "owned": true, "grantedAt": "2026-12-04T10:02:11.000Z" }
```

This is the **only source of truth** for the pass. Replace the local/mock `posseOwned` in
`FrontierProvider.tsx` with `profile.pass.owned`, and refresh the profile after a successful confirm.

### 3.6 Other endpoints you may use

| Endpoint | Use |
|---|---|
| `GET /api/payments` | Settled receipts with legs (Receipts tab) |
| `GET /api/payments/:id` | One receipt |
| `GET /api/payments/balance` | The signed-in wallet's real $SLNGR balance `{ balance: { amount, amountBase } \| null }` |
| `GET /api/audit` | The player's last 100 audit rows (new events: `PAYMENT_QUOTED`, `PAYMENT_VERIFY_FAILED`, `PASS_GRANTED`, `PASS_ALREADY_OWNED`) |

The `/api/admin/*` endpoints are server-to-server only (they need `x-admin-key`). **Never call them from the
browser.**

---

## 4. Rules the frontend must follow

### 4.1 Save the signature before confirming
Real money has moved as soon as the wallet returns a signature. Store `{ paymentId, signature }` immediately (already
done by `signPayment()` in `localStorage` under `solslinger.pending-payments`), then confirm. On page load,
`recoverPending()` finishes any signed-but-unconfirmed payment. Keep that call on the bank and profile pages.

### 4.1b Lost connection or lost signature

`POST /api/payments` now returns the **same open quote** for the same action and price while it is unpaid, for every
action. `signPayment()` reuses the signature saved for that quote, so a retry never sends a second transfer.

If the signature itself was lost (the wallet sent the transfer but the app never got it, or browser storage was
cleared), call `POST /api/payments/recheck` (`api.recheckPayments`). The API finds the transfer on-chain by its memo
`solslinger:<paymentId>` and settles it; it returns the payments it settled. The Bank and the lobby counter call it
when they open. It is rate-limited to one look per 20 seconds per player.

### 4.2 Never pay the same quote twice
Because the server reuses an open pass quote, the same `payment.id` can come back after a page reload. **Before
opening the wallet**, check whether that `payment.id` already has a saved signature in the pending list:
- **Yes:** do **not** send another transfer. Call `confirmPayment()` with the saved signature.
- **No:** send the transfer.

A second transfer for the same quote would move real tokens a second time. The server would settle the payment
with the first signature to arrive and reject the other as `PAYMENT_ALREADY_SETTLED`, so the extra tokens would sit
in the vault with no receipt.

`PayDialog.tsx` currently only reuses the signature within one open dialog (`signed` state). Add the pending-list
check to `pay()`:

```ts
const { payment } = await api.createPayment(token, action.id);
const saved = readPending(wallet.publicKey!.toBase58()).find((p) => p.paymentId === payment.id);
const signature = saved?.signature ?? (await signPayment(payment, wallet, catalog.token.decimals));
```

### 4.3 Retry long enough on mainnet
`confirmPayment()` retries `TX_NOT_CONFIRMED`, `RPC_UNAVAILABLE`, `NETWORK_ERROR`, `RATE_LIMITED` and
`INTERNAL_ERROR` 20 times × 2 s (≈ 40 s). Use about **45 attempts (≈ 90 s)** when `mode === 'mainnet'`. If it still
times out, tell the player:
> "Your payment was sent and is waiting for the network. It will finish automatically. You can close this window."

The signature is saved, so the next page load completes it.

### 4.4 Never send amounts or prices
Only send `action`. Always display the quote's `amount` and `priceUsd`, never a value you calculated yourself.

---

### 4.5 Sandbox purchases

`POST /api/payments` with `sandbox: true` returns a `mock` quote: no wallet transfer, confirmed with a simulated
signature, and listed under `GET /api/payments?kind=sandbox`.

- **Posse Pass and Syndicate Pardon** (`SANDBOX_EFFECTS`) take effect on the player's account under the same rules
  and error codes (`PASS_OWNED`, pardon target checks, 90-day lock). Refresh the profile after settling. A sandbox
  pardon counts for the Traitor Penalty like a real one.
- **Drink and Megaphone Pin** change nothing.

---

## 5. Error codes

| Code | HTTP | When | What to show / do |
|---|---|---|---|
| `PASS_OWNED` | 409 | Quote for a pass already owned | "You already hold the Posse Pass." Refresh `/me` |
| `PAYMENTS_DISABLED` | 503 | Paid actions switched off | Hide buy buttons |
| `TX_NOT_CONFIRMED` | 409 | Not finalized yet | Keep retrying (§4.3) |
| `RPC_UNAVAILABLE` | 503 | Server can't reach Solana | Retry |
| `RATE_LIMITED` | 429 | More than 90 payment calls/min | Retry after a pause |
| `DUPLICATE_SIGNATURE` | 409 | Signature already used | If `details.paymentId === this payment`, it's settled: fetch it and show success. Otherwise an error |
| `PAYMENT_ALREADY_SETTLED` | 409 | Payment already paid | Fetch the payment and show the receipt |
| `INVALID_SIGNATURE` | 422 | Not a Solana signature | Bug: report |
| `WRONG_PAYER` | 422 | Sent from a different wallet | "Pay from the wallet you signed in with." |
| `WRONG_MEMO` | 422 | Memo missing or for another payment | Bug: check the memo instruction |
| `WRONG_AMOUNT` | 422 | Not exactly `amountBase` of the right token to the vault | Bug: check amount, mint and vault |
| `TRANSACTION_FAILED` | 422 | Transaction failed on-chain | "The transfer failed in your wallet. No tokens moved." |
| `PAYMENT_MODE_CHANGED` | 409 | Quote made in another mode | Start a new purchase |
| `PAYMENT_NOT_FOUND` | 404 | Wrong id or another player's payment | Start a new purchase |
| `WRONG_CLUSTER` / `MINT_MISMATCH` | 503 | Server misconfigured | "Payments are temporarily unavailable." |
| `UNAUTHENTICATED` / `SESSION_EXPIRED` | 401 | Session gone | Sign in again; keep the saved signature |

A 422 is final: the server has refused that proof and retrying won't change it. Note that `confirmPayment()` drops
the saved signature on every non-retryable error except 401 and 503 (so on all of these 422s).

---

## 6. Screen and copy changes

| File | Change |
|---|---|
| `src/lib/types.ts` | `PaymentMode = 'mock' \| 'devnet' \| 'mainnet'`. Add `pass: { owned: boolean; grantedAt: string \| null }` to `Profile` |
| `components/bank/BankScreen.tsx` | Mainnet badge: not "Sandbox mode" (e.g. "Live: Solana mainnet") |
| `components/bank/PayDialog.tsx` | Treat `mainnet` like `devnet` for steps ("Approve in wallet", "Verify on Solana"). Title "Payment", not "Simulated purchase". Add the §4.2 check |
| `components/bank/CounterTab.tsx` | On mainnet, list only the Posse Pass (§3.1). Drop "Its perks arrive with a later module" |
| `components/bank/ReceiptsTab.tsx` | Show the explorer link for `mainnet` receipts too (`explorerTxUrl`) |
| `components/bank/WalletFunds.tsx`, `FrontierProvider.tsx` | Read the real balance for `mainnet` (currently only `devnet`) |
| `src/lib/slingerPay.ts` | Errors say "test $SLNGR" / "devnet faucet": use "Not enough $SLNGR in this wallet" / "You need a little SOL for the network fee" on mainnet |
| `lib/frontier/FrontierProvider.tsx` | `posseOwned` = `profile.pass.owned`, not local state |
| Profile / Allegiance | Show the pass from `profile.pass` (owned + granted date) and hide the buy button when owned |

---

## 7. Test checklist

Test on mainnet with a real wallet holding a little $SLNGR and SOL, and a small `SLINGER_PRICE_USD` agreed with
the backend team.

- [ ] Catalog shows `mode: "mainnet"`, and only the Posse Pass can be bought.
- [ ] Buy → wallet shows a transfer of exactly the quoted amount to the vault, with the memo.
- [ ] Dialog waits through `TX_NOT_CONFIRMED` and ends on a receipt with 5 legs, `simulated: false`.
- [ ] `/api/me` → `pass.owned: true`; the pass shows on the profile; buy button gone.
- [ ] Buying again → `PASS_OWNED` message, wallet not opened.
- [ ] Reject in wallet → nothing charged; buying again reuses the same quote and opens the wallet once.
- [ ] Close the tab right after signing → reopen → payment completes on its own, pass granted, charged once.
- [ ] Reload after signing but before confirm, click Buy → no second wallet prompt (§4.2).
- [ ] Explorer link on the receipt opens the mainnet transaction.
- [ ] Mock mode (`PAYMENT_MODE=mock`) still works as before.
