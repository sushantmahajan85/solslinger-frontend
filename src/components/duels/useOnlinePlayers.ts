'use client';

import { useCallback, useEffect, useState } from 'react';
import { type LoungePlayer, toPlayer } from '@/components/lounge/useLounge';
import { api } from '@/lib/api';
import { useFrontier } from '@/lib/frontier/FrontierProvider';

/** Players who are connected right now (blocked players never appear), refreshed every 15 seconds. */
export function useOnlinePlayers() {
  const { token } = useFrontier();
  const [players, setPlayers] = useState<LoungePlayer[]>([]);

  const load = useCallback(async () => {
    try {
      const { players: cards } = await api.directory(token);
      setPlayers(cards.filter((card) => card.online).map(toPlayer));
    } catch {
      // Keeps the last list; the next refresh tries again.
    }
  }, [token]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads the online list
    void load();
    const timer = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(timer);
  }, [load]);

  return { players, reload: load };
}
