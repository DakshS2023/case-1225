/**
 * FACE DOWN — the host's original card game. Rules implemented EXACTLY as specified:
 *   - Odd-numbered cards SUBTRACT their numerical value.
 *   - Even-numbered cards ADD their numerical value.
 *   - J, Q and K are neutral (0).
 *   - Final total OVER the threshold (50) => THE MURDERER WINS.
 *   - Final total AT OR BELOW the threshold  => THE INVESTIGATORS WIN.
 * Aces are deliberately configurable because their value has not been finalised:
 *   'one'     -> Ace counts as 1  (odd)  => -1
 *   'eleven'  -> Ace counts as 11 (odd)  => -11
 *   'neutral' -> 0
 *   'custom'  -> the signed number configured by the host
 *   'unset'   -> 0, and the admin console warns that Aces are not configured.
 * No other card rules are added.
 */
import type { AceMode, CardRank } from './types.ts';

export interface AceConfig {
  aceMode: AceMode;
  aceCustom: number;
}

export function cardValue(rank: CardRank, ace: AceConfig): number {
  if (rank === 'J' || rank === 'Q' || rank === 'K') return 0;
  if (rank === 'A') {
    switch (ace.aceMode) {
      case 'one':
        return -1;
      case 'eleven':
        return -11;
      case 'custom':
        return Number(ace.aceCustom) || 0;
      default:
        return 0;
    }
  }
  const n = Number(rank);
  return n % 2 === 0 ? n : -n;
}

export function faceDownTotal(ranks: CardRank[], ace: AceConfig, startingTotal = 0): number {
  return ranks.reduce((sum, r) => sum + cardValue(r, ace), startingTotal);
}

export function faceDownOutcome(total: number, threshold = 50): 'murderer' | 'investigators' {
  return total > threshold ? 'murderer' : 'investigators';
}
