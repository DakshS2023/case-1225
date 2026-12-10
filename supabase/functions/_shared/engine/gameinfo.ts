import type { GameKey } from './types.ts';

/** The games shown to players in v2, in play order. Wire and Exchange remain in the engine but are retired from the app. */
export const ACTIVE_GAMES: GameKey[] = ['blackout', 'deadmans', 'facedown', 'auction', 'presents', 'witness', 'lockdown', 'verdict'];

/** Public, non-secret metadata about each game. */
export const GAME_INFO: Record<GameKey, { number: number; title: string; operation: string; type: string; brief: string; story: string; howTo: string[] }> = {
  blackout: {
    number: 1,
    title: 'Christmas Blackout',
    operation: 'CHRISTMAS BLACKOUT',
    type: 'Memory',
    brief: 'Study the table of Christmas objects. When the lights come back, spot what changed.',
    story: 'The lights went out at Wintergate Hall for four minutes. Something on the table was moved in the dark.',
    howTo: ['Look closely at the objects on the table.', 'The host hides the table and changes a few things.', 'Tap every object you think was moved, swapped or taken.'],
  },
  deadmans: {
    number: 2,
    title: "Dead Man's Switch",
    operation: "DEAD MAN'S SWITCH",
    type: 'Cipher',
    brief: 'Namrata hid a secret message in code. Crack it to find the password.',
    story: 'Namrata left a coded note behind — just in case.',
    howTo: ['Use the decoder wheel to shift the letters.', 'Find the password hidden in the message.', 'Type it in to unlock the surprise.'],
  },
  facedown: {
    number: 3,
    title: 'Face Down',
    operation: 'FACE DOWN',
    type: 'Card game',
    brief: 'A card game at the table. Keep the total at 50 or under to beat the murderer.',
    story: 'The murderer is playing too. Keep the total low.',
    howTo: ['Even cards ADD their value.', 'Odd cards TAKE AWAY their value.', 'J, Q and K count as zero.', 'Over 50: the murderer wins. 50 or under: everyone else wins.'],
  },
  auction: {
    number: 4,
    title: 'Poison Auction',
    operation: 'POISON AUCTION',
    type: 'Auction',
    brief: 'Bid your credits on sealed envelopes. Some hold prizes, some hold poison.',
    story: "Envelopes from Wintergate Hall's study are going up for auction.",
    howTo: ['One envelope goes up at a time.', 'Tap to bid before the timer runs out.', 'Only the winner sees what is inside.'],
  },
  presents: {
    number: 5,
    title: 'Booby-Trapped Present',
    operation: 'BOOBY-TRAPPED PRESENT',
    type: 'Lucky pick',
    brief: 'Choose a numbered present from under the tree. Is it a treat or a trap?',
    story: 'Someone left extra presents under the tree. Not all of them are kind.',
    howTo: ['Pick up a real present and look at its number.', 'Tap that number in the app.', 'See what you won — or what you set off.'],
  },
  witness: {
    number: 6,
    title: 'The Memory of a Witness',
    operation: 'THE MEMORY OF A WITNESS',
    type: 'Listening',
    brief: 'The housekeeper will tell you what she heard — once. Then answer her questions.',
    story: 'The housekeeper was at the bar when the lights went out.',
    howTo: ['Listen carefully. You only hear it once.', 'Answer the questions from memory.', 'Every right answer earns points.'],
  },
  lockdown: {
    number: 7,
    title: 'Final Lockdown',
    operation: 'FINAL LOCKDOWN',
    type: 'Puzzle trail',
    brief: 'Four locks: a pattern, a cipher, a riddle and a clue. Open them all to open the vault.',
    story: 'The answer to the whole mystery is in the vault.',
    howTo: ['Solve each lock to collect a piece of the password.', 'Put the pieces together.', 'The first to open the vault wins a bonus.'],
  },
  verdict: {
    number: 8,
    title: 'Final Verdict',
    operation: 'THE FINAL VERDICT',
    type: 'Finale',
    brief: 'Who killed Namrata? Make your guess before the big reveal.',
    story: 'Before midnight, everyone gets one guess.',
    howTo: ['Choose who you think did it.', 'Add a one-line hunch if you like.', 'Guess right for a bonus.'],
  },
  wire: { number: 98, title: 'Christmas Wire', operation: 'CHRISTMAS WIRE', type: 'Communication', brief: 'Retired in v2.', story: '', howTo: [] },
  exchange: { number: 99, title: 'Evidence Exchange', operation: 'EVIDENCE EXCHANGE', type: 'Negotiation', brief: 'Retired in v2.', story: '', howTo: [] },
};
