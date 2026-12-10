'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ConfirmDialog, PageHeader, Tabs, tabPanelProps, type TabDef } from '@/components/frontier/ui';
import { MoreIcon } from '@/components/ui/Icons';
import { useToast } from '@/components/ui/Toast';
import { useFrontier } from '@/lib/frontier/FrontierProvider';
import { playerById } from '@/lib/frontier/mock';
import { BlockList } from './BlockList';
import { Directory } from './Directory';
import { DrinkDialog } from './DrinkDialog';
import { DrinkService, type DrinkServiceRequest } from './DrinkService';
import { FlashPeek } from './FlashPeek';
import { LiveLounge, LoungeSidebar } from './LiveLounge';
import { PlayerSheet } from './PlayerSheet';
import { ProfileCanvas } from './ProfileCanvas';
import { PrivateRooms } from './PrivateRooms';
import { LoungeProvider, useLounge } from './useLounge';
import styles from './Lounge.module.css';

type Tab = 'lounge' | 'directory' | 'rooms' | 'canvas' | 'blocked';

/** Callbacks every lounge view uses to open a player, peek, buy a drink or block. */
export interface LoungeActions {
  openPlayer: (id: string) => void;
  peek: (id: string) => void;
  buyDrink: (id: string) => void;
  block: (id: string) => void;
  viewCanvas: (id: string) => void;
  /** Plays the waitress bringing a drink over. */
  serve: (request: DrinkServiceRequest) => void;
}

function LoungeInner() {
  const { takePeek, peekLimit, block: blockPlayer, state } = useFrontier();
  const { rooms, invites, inviteStatus } = useLounge();
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('lounge');
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [peekId, setPeekId] = useState<string | null>(null);
  const [drinkId, setDrinkId] = useState<string | null>(null);
  const [blockId, setBlockId] = useState<string | null>(null);
  const [canvasFor, setCanvasFor] = useState<string | 'me'>('me');
  const [service, setService] = useState<DrinkServiceRequest | null>(null);
  const [barOpen, setBarOpen] = useState(false);
  const [menuBox, setMenuBox] = useState<{ top: number; right: number } | null>(null);
  const barTriggerRef = useRef<HTMLButtonElement>(null);

  const placeBarMenu = () => {
    const trigger = barTriggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    setMenuBox({
      top: Math.round(rect.bottom + 8),
      right: Math.round(Math.max(12, window.innerWidth - rect.right)),
    });
  };

  const toggleBar = () => {
    if (barOpen) {
      setBarOpen(false);
      return;
    }
    placeBarMenu();
    setBarOpen(true);
  };

  useEffect(() => {
    if (!barOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setBarOpen(false);
    };
    placeBarMenu();
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', placeBarMenu);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', placeBarMenu);
    };
  }, [barOpen]);

  const actions: LoungeActions = {
    openPlayer: (id) => {
      setBarOpen(false);
      setSheetId(id);
    },
    peek: (id) => {
      if (!takePeek()) {
        toast.show({
          tone: 'info',
          title: 'No peeks left today',
          message: `You have used all ${peekLimit} teaser peeks. They refill at midnight Eastern Time${peekLimit < 15 ? ', or get 15 a day with the Posse Pass' : ''}.`,
        });
        return;
      }
      setPeekId(id);
    },
    buyDrink: (id) => {
      setSheetId(null);
      setDrinkId(id);
    },
    block: (id) => {
      setSheetId(null);
      setBlockId(id);
    },
    viewCanvas: (id) => {
      setSheetId(null);
      setCanvasFor(id);
      setTab('canvas');
    },
    serve: setService,
  };

  const incoming = invites.filter((i) => i.direction === 'in' && inviteStatus(i) === 'pending').length;
  const loungePanel = tabPanelProps('lounge', tab);
  const tabs: TabDef<Tab>[] = [
    { id: 'lounge', label: 'Live Lounge', shortLabel: 'Lounge' },
    { id: 'directory', label: 'Player Directory', shortLabel: 'Directory' },
    { id: 'rooms', label: 'Private Rooms', shortLabel: 'Rooms', count: rooms.filter((r) => r.open).length + incoming },
    { id: 'canvas', label: 'Profile Canvas', shortLabel: 'Canvas' },
    { id: 'blocked', label: 'Block List', shortLabel: 'Blocked', count: state.blocked.length },
  ];
  const blockTarget = blockId ? playerById(blockId) : null;

  return (
    <>
      {/* Header, tabs and the active tab in the middle; the bar list and Megaphone stay pinned on the right. */}
      <div
        className={styles.loungePage}
        data-bar-open={barOpen || undefined}
        style={
          barOpen && menuBox
            ? ({
                '--bar-menu-top': `${menuBox.top}px`,
                '--bar-menu-right': `${menuBox.right}px`,
              } as CSSProperties)
            : undefined
        }
      >
        <div className={styles.loungeMain}>
          <PageHeader
            compact
            title="The Live Lounge"
            description="Pull up a stool at the Bloody Raven. Talk, flash a peek, buy an outlaw a drink and take it somewhere private."
          />
          <div className={styles.tabRow}>
            <Tabs
              compact
              className={styles.loungeTabs}
              tabs={tabs}
              value={tab}
              onChange={(id) => {
                setTab(id);
                setBarOpen(false);
              }}
              label="Lounge sections"
              idBase="lounge"
            />
            <button
              ref={barTriggerRef}
              type="button"
              className={styles.barTrigger}
              aria-label={barOpen ? 'Close at the bar' : 'Open at the bar'}
              aria-expanded={barOpen}
              aria-haspopup="dialog"
              aria-controls="lounge-bar"
              onClick={toggleBar}
            >
              <MoreIcon size={18} />
              <span>At the bar</span>
            </button>
          </div>
          <div {...loungePanel} className={`${loungePanel.className} ${styles.loungeStage}`}>
            {tab === 'lounge' ? <LiveLounge actions={actions} /> : null}
            {tab === 'directory' ? <Directory actions={actions} /> : null}
            {tab === 'rooms' ? <PrivateRooms actions={actions} /> : null}
            {tab === 'canvas' ? <ProfileCanvas actions={actions} viewing={canvasFor} onView={setCanvasFor} /> : null}
            {tab === 'blocked' ? <BlockList actions={actions} /> : null}
          </div>
        </div>
        {barOpen ? (
          <button type="button" className={styles.barBackdrop} aria-label="Close at the bar" onClick={() => setBarOpen(false)} />
        ) : null}
        <LoungeSidebar actions={actions} onClose={() => setBarOpen(false)} />
      </div>

      <PlayerSheet playerId={sheetId} onClose={() => setSheetId(null)} actions={actions} />
      {peekId ? <FlashPeek playerId={peekId} onDone={() => setPeekId(null)} /> : null}
      {drinkId ? (
        <DrinkDialog
          playerId={drinkId}
          onClose={() => setDrinkId(null)}
          onSent={() => {
            setTab('rooms');
            setService({ playerId: drinkId, direction: 'out' });
          }}
        />
      ) : null}
      {service ? <DrinkService request={service} onDone={() => setService(null)} /> : null}
      <ConfirmDialog
        open={Boolean(blockTarget)}
        eyebrow="Block list"
        title={`Block ${blockTarget?.username ?? 'this player'}?`}
        confirmLabel="Block player"
        danger
        onClose={() => setBlockId(null)}
        onConfirm={() => {
          if (blockId) blockPlayer(blockId);
          toast.show({ tone: 'success', title: `${blockTarget?.username} is blocked`, message: 'You will no longer see each other anywhere in the Territories.' });
          setBlockId(null);
        }}
      >
        <p>
          You and {blockTarget?.username} disappear from each other in the lounge, the directory, private invites, duels and the leaderboard. You can
          unblock them from the Block List at any time.
        </p>
      </ConfirmDialog>
    </>
  );
}

export function LoungeScreen() {
  return (
    <LoungeProvider>
      <LoungeInner />
    </LoungeProvider>
  );
}
