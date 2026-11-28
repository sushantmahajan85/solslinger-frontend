export const formatCredits = (amount: number) => amount.toLocaleString('en-US');

export const formatUsd = (cents: number) => `$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;

export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

/** 3725000 -> "01:02:05" */
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

/** Token base units as a decimal string, e.g. 2500000n with 6 decimals -> "2.5". */
export function formatUnits(amountBase: bigint, decimals: number) {
  const scale = BigInt(10) ** BigInt(decimals);
  const fraction = (amountBase % scale).toString().padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? `${amountBase / scale}.${fraction}` : `${amountBase / scale}`;
}

export function shortAddress(address: string, chars = 4) {
  return address.length <= chars * 2 + 1 ? address : `${address.slice(0, chars)}…${address.slice(-chars)}`;
}
