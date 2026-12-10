import { frontierStyles as f } from '@/components/frontier/ui';
import { BOUNTY, DUEL_TIMING, REMATCH_COOLDOWN_MS } from '@/lib/frontier/config';

export function AntiRiggingRules() {
  return (
    <section data-lit className={f.panel} aria-labelledby="rigging-title">
      <h2 id="rigging-title" className={f.panelSubtitle}>
        Anti-rigging rules
      </h2>
      <ul className={f.ruleList}>
        <li>
          <span>
            <strong>{DUEL_TIMING.roundTimeoutMs / 1000}-second round timeout.</strong> Nobody waits forever at high noon.
          </span>
        </li>
        <li>
          <span>
            <strong>Disconnect or stall = automatic forfeit</strong> of the whole series and the stake.
          </span>
        </li>
        <li>
          <span>
            <strong>{REMATCH_COOLDOWN_MS / 60_000}-minute rematch cooldown</strong> between the same two players after a series.
          </span>
        </li>
        <li>
          <span>Both players must hold the stake before the first round starts.</span>
        </li>
      </ul>
      <p className={f.prototype}>Prototype timing runs in the browser. The production server picks the draw moment and declares the winner.</p>
    </section>
  );
}

export function BountyRules() {
  return (
    <section data-lit className={f.panel} aria-labelledby="bounty-rules-title">
      <h2 id="bounty-rules-title" className={f.panelSubtitle}>
        Bounty law
      </h2>
      <ul className={f.ruleList}>
        <li>
          <span>
            <strong>One claim or defense per player per day.</strong> Resets at midnight Eastern Time with a fresh board.
          </span>
        </li>
        <li>
          <span>
            <strong>Same-faction hunting is blocked.</strong> No shooting your own posse.
          </span>
        </li>
        <li>
          <span>
            Default stake is the <strong>Saloon Table</strong>. Hunters must hold {BOUNTY.hunterMinimum.toLocaleString('en-US')} BC; targets can stake up to their
            available balance.
          </span>
        </li>
        <li>
          <span>
            <strong>Stand Your Ground:</strong> a target who wins keeps the bounty and earns a {BOUNTY.standYourGroundBonus * 100}% bonus.
          </span>
        </li>
        <li>
          <span>
            <strong>Instant Revenge:</strong> a target who loses gets one “Call Out for Revenge” against the hunter, valid 24 hours, skipping the 90-minute
            cooldown.
          </span>
        </li>
      </ul>
    </section>
  );
}

export function CowardTaxRules() {
  return (
    <section data-lit className={`${f.panel}`} aria-labelledby="coward-title">
      <h2 id="coward-title" className={f.panelSubtitle}>
        Coward Tax
      </h2>
      <p className={f.muted}>If the hunter declines a revenge call-out, lets it expire, or disconnects:</p>
      <ul className={f.ruleList}>
        <li>
          <span>
            Fine of <strong>max({BOUNTY.cowardMinimum} BC, {BOUNTY.cowardRate * 100}% of the stolen bounty)</strong>, moved from the hunter to the challenger.
          </span>
        </li>
        <li>
          <span>
            A <strong>Yellow-Belly</strong> mark sits beside the hunter&apos;s name for 24 hours.
          </span>
        </li>
        <li>
          <span>The hunter earns {BOUNTY.yellowBellyRenownPenalty * 100}% less daily Renown while marked.</span>
        </li>
        <li>
          <span>The Blood Debt is closed.</span>
        </li>
      </ul>
    </section>
  );
}
