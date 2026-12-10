/**
 * SERVER-SIDE SEED — contains the solution of the case.
 *
 * Imported ONLY by the Supabase Edge Function and by the development-mode backend.
 * The production frontend bundle never includes this file (see src/lib/backend.ts).
 *
 * All story content is FICTIONAL and editable from the admin console. It deliberately
 * avoids real personal information, real secrets or real accusations about any guest:
 * suspects are given neutral whereabouts only; the murderer's motive concerns a fictional
 * antique ornament.
 */
import { ensureAuth } from './engine/auth.ts';

/**
 * THE ONLY PINS. Fixed by the host and not changeable from the app.
 * Server-only file: never part of the production website bundle.
 */
export const FIXED_PINS: Record<string, string> = {
  daksh: '2701', // host
  yashmin: '9352',
  geri: '2052',
  jackie: '3058',
  raj: '3450',
  julie: '1249',
  karen: '4198',
  xinhao: '0341',
  jeremy: '5843',
  sujo: '8988',
  serena: '3759',
  sagana: '1105',
  vikas: '1804',
};

/** Force the fixed PINs onto a case document (called on every load). */
export function applyFixedPins(doc: CaseState): CaseState {
  if (!doc.auth) doc.auth = { pins: {}, versions: {}, fails: {} };
  doc.auth.pins = { ...FIXED_PINS };
  return doc;
}
import type { CaseState, EnvelopeKind, EvidenceItem, PartyState, Stage, SuspectProfile } from './engine/types.ts';

const PLAYERS: [string, string][] = [
  ['yashmin', 'Yashmin'],
  ['geri', 'Geri'],
  ['jackie', 'Jackie'],
  ['raj', 'Raj'],
  ['julie', 'Julie'],
  ['karen', 'Karen'],
  ['xinhao', 'Xinhao'],
  ['jeremy', 'Jeremy'],
  ['sujo', 'Sujo'],
  ['serena', 'Serena'],
  ['sagana', 'Sagana'],
  ['vikas', 'Vikas'],
];

const SUSPECTS: Record<string, Omit<SuspectProfile, 'playerId' | 'photoAssetId' | 'status'>> = {
  yashmin: { relationship: 'Long-time friend of the victim', bio: 'Arrived early to help hang the garlands. Organised the carol sheets.', whereabouts: 'Carol circle beside the piano during the blackout.', timeline: '21:00 arrived · 22:30 carol circle · 22:55 carol circle (blackout) · 23:30 hallway' },
  geri: { relationship: 'Friend of the victim', bio: 'In charge of the playlist and the crackers. Pulled the first cracker of the night.', whereabouts: 'Carol circle beside the piano during the blackout.', timeline: '21:05 arrived · 22:15 cracker pulling · 22:55 carol circle (blackout) · 23:20 dessert table' },
  jackie: { relationship: 'Neighbour of the victim', bio: 'Brought a hamper of homemade mince pies. Spent much of the evening near the kitchen.', whereabouts: 'In the pantry searching for candles with Karen during the blackout.', timeline: '21:10 arrived · 22:40 kitchen · 22:55 pantry (blackout) · 23:25 kitchen' },
  raj: { relationship: 'Friend of the victim', bio: 'Played piano for most of the night. Won a jingle-bell bracelet from a cracker.', whereabouts: 'At the piano — playing without pause through the blackout.', timeline: '21:00 arrived · 22:15 cracker pulling · 22:30–23:10 piano · 23:30 lounge' },
  julie: { relationship: 'Friend of the victim; donor to the charity auction', bio: 'Donated the antique Star of Wintergate ornament to the charity auction. Won a jingle-bell bracelet from a cracker.', whereabouts: 'Claims to have been photographing the conservatory decorations during the blackout.', timeline: '20:50 arrived · 22:15 cracker pulling · 22:45 conservatory (claimed) · 23:20 lounge' },
  karen: { relationship: 'Colleague of the victim', bio: 'Helped Jackie in the kitchen with the mulled wine and desserts.', whereabouts: 'In the pantry searching for candles with Jackie during the blackout.', timeline: '21:15 arrived · 22:40 kitchen · 22:55 pantry (blackout) · 23:25 kitchen' },
  xinhao: { relationship: 'Friend of the victim', bio: 'Took charge of the coats and the coat-check tickets at the door.', whereabouts: 'Reports being in the entrance hall hanging coats. Nobody else was there.', timeline: '21:00 arrived · 22:00 coat check · 22:55 entrance hall (blackout) · 23:30 hallway' },
  jeremy: { relationship: 'Former colleague of the victim', bio: 'Brought a wrapped present for Namrata. Was seen leaving the library at 23:15.', whereabouts: 'Upstairs during the blackout. Delivered a present to the library at 23:15.', timeline: '21:20 arrived · 22:55 upstairs (blackout) · 23:15 library · 23:20 lounge' },
  sujo: { relationship: 'Friend of the victim', bio: 'Ran the card table in the games room all evening.', whereabouts: 'Games room, playing cards with Sagana during the blackout.', timeline: '21:00 arrived · 22:20 games room · 22:55 games room (blackout) · 23:30 games room' },
  serena: { relationship: 'Friend of the victim', bio: 'Brought sparklers for the terrace. Won a jingle-bell bracelet from a cracker.', whereabouts: 'On the terrace lighting sparklers with Vikas during the blackout.', timeline: '21:10 arrived · 22:15 cracker pulling · 22:50 terrace · 23:10 lounge' },
  sagana: { relationship: 'Friend of the victim', bio: 'Partnered Sujo at cards and kept the score sheet.', whereabouts: 'Games room, playing cards with Sujo during the blackout.', timeline: '21:05 arrived · 22:20 games room · 22:55 games room (blackout) · 23:30 games room' },
  vikas: { relationship: 'Friend of the victim', bio: 'Took the group photographs on the terrace.', whereabouts: 'On the terrace with Serena during the blackout.', timeline: '21:00 arrived · 22:50 terrace · 23:10 lounge · 23:30 hallway' },
};

function ev(code: string, title: string, rest: Partial<EvidenceItem>): EvidenceItem {
  return {
    id: code.toLowerCase(),
    code,
    title,
    type: 'report',
    classification: 'CONFIDENTIAL',
    description: '',
    body: '',
    discoveredAt: '',
    status: 'locked',
    releasedAt: null,
    suspectIds: [],
    stageId: null,
    gameKey: null,
    access: 'all',
    grantedTo: [],
    imageAssetId: null,
    audioUrl: null,
    ...rest,
  };
}

const EVIDENCE: EvidenceItem[] = [
  ev('EV-001', 'Incident Report — Wintergate Hall', {
    type: 'report', classification: 'SECRET', stageId: 'stg-03', discoveredAt: '24 Dec · 23:41',
    description: 'First responder summary of the scene in the library.',
    body: 'At 23:35 on Christmas Eve, Namrata was found collapsed in the library armchair beside the Christmas tree at Wintergate Hall. A snowflake-patterned mug of mulled wine lay on the side table, two-thirds empty. There were no signs of a struggle. The library has one door, opening onto the main hallway.\n\nEarlier that evening Namrata had told the host about "an important announcement at the midnight toast."\n\nAll twelve guests remained on the premises. Nobody has been allowed to leave.',
  }),
  ev('EV-002', 'Floor Plan & Room Register', {
    type: 'document', classification: 'RESTRICTED', stageId: 'stg-03', discoveredAt: '24 Dec · 23:50',
    description: 'Layout of the ground floor of Wintergate Hall.',
    body: 'GROUND FLOOR\n· Entrance hall (coat check) → main hallway\n· Lounge with piano and the drinks bar\n· Library (one door, off the main hallway, next to the bar)\n· Kitchen and pantry (rear)\n· Games room (east wing)\n· Conservatory (glass doors off the lounge, beside the bar)\n· Terrace (outside, reached through the conservatory)\n\nNote: the conservatory is the only room with direct access to the bar without passing through the hallway.',
  }),
  ev('EV-003', 'Preliminary Toxicology', {
    type: 'report', classification: 'SECRET', stageId: 'stg-04', discoveredAt: '25 Dec · 00:20', suspectIds: [],
    description: 'Residue in the library mug identified.',
    body: 'Residue recovered from the snowflake mug in the library contains NOCTILINE, a fictional fast-acting compound sold as a garden pest treatment. Onset within 20–40 minutes.\n\nNo noctiline was found in the mulled wine pan, the ladle or any other mug at the bar. The substance was added to ONE mug only.',
  }),
  ev('EV-004', "Namrata's Failsafe — Notebook Page", {
    type: 'coded', classification: 'TOP SECRET', access: 'granted', gameKey: 'deadmans', discoveredAt: '24 Dec · 19:02',
    description: 'Recovered via the Dead Man\'s Switch password.',
    body: '"If anything happens to me before the toast — I compared the certificate for the Star of Wintergate with the auction house records. The certificate is dated 2019. The real Star was destroyed in 2016. The ornament on the auction table is a copy.\n\nThe donor knows I know. I will say it at midnight, in front of everyone.\n\nRemember: the donor wore the bracelet tonight." — N.',
  }),
  ev('EV-005', 'Housekeeper\'s Bar Log', {
    type: 'statement', classification: 'CONFIDENTIAL', stageId: 'stg-06', discoveredAt: '24 Dec · 23:58',
    description: 'Drinks service record kept at the bar.',
    body: '22:40 — Filled Namrata\'s mug (white, with the red "N" sticker). Placed it on the RIGHT side of the tray as usual.\n22:55 — Power cut. Four minutes in total darkness.\n22:59 — Lights back. Tray had been turned around. A snowflake mug I did not recognise was on the tray.\n23:10 — Namrata took the "N" mug to the library.',
  }),
  ev('EV-006', 'The Mug in the Kitchen Sink', {
    type: 'photo', classification: 'CONFIDENTIAL', stageId: 'stg-08', discoveredAt: '25 Dec · 00:05', suspectIds: ['jackie', 'karen'],
    description: 'A rinsed mug with a red "N" sticker, found in the sink.',
    body: 'A white mug bearing Namrata\'s red "N" sticker was found rinsed and upside down in the kitchen sink. No trace of noctiline.\n\nThe kitchen was EMPTY during the blackout — Jackie and Karen were in the pantry looking for candles (confirmed by each other and by the candle box found open). The kitchen is reached directly from the conservatory corridor.\n\nAnalyst note: Namrata\'s ORIGINAL mug was removed from the bar and dumped here. The mug Namrata drank from was a substitute.',
  }),
  ev('EV-007', 'The Library Mug', {
    type: 'photo', classification: 'SECRET', stageId: 'stg-08', discoveredAt: '24 Dec · 23:41',
    description: 'The snowflake mug recovered beside the victim.',
    body: 'A blue-and-white SNOWFLAKE-pattern mug. A letter "N" has been written on it in black marker — not the red sticker Namrata used all evening.\n\nThis design does not match the house mugs. It appears to come from a boxed gift set.',
  }),
  ev('EV-008', 'Gift Table Inventory', {
    type: 'document', classification: 'CONFIDENTIAL', access: 'granted', gameKey: 'auction', discoveredAt: '24 Dec · 21:30', suspectIds: ['julie', 'jackie', 'jeremy'],
    description: 'Who brought what to the gift table.',
    body: 'Yashmin — carol songbooks\nGeri — box of crackers\nJackie — mince-pie hamper\nRaj — sheet music\nJulie — snowflake mug set (box of 2) · the Star of Wintergate (for the charity auction)\nKaren — mulled wine spices\nXinhao — chocolates\nJeremy — wrapped present for Namrata\nSujo — playing cards\nSerena — sparklers\nSagana — board game\nVikas — photo frames\n\nFound at 23:50: the snowflake mug set box under the tree contains only ONE mug.',
  }),
  ev('EV-009', "Namrata's Last Message", {
    type: 'message', classification: 'CONFIDENTIAL', access: 'granted', gameKey: 'presents', discoveredAt: '24 Dec · 23:20', suspectIds: ['jeremy'],
    description: 'Text sent from the victim\'s phone at 23:20.',
    body: 'Sent 23:20 to the host: "Thank you for the present from Jeremy, so sweet! Feeling a bit dizzy — resting 10 mins. Will be down for the toast. Big news! ✨"\n\nAnalyst note: Namrata was alive and lucid at 23:20, AFTER Jeremy left the library (23:15). Dizziness at 23:20 is consistent with noctiline taken around 22:59–23:10.',
  }),
  ev('EV-010', 'Gift Tag in the Library', {
    type: 'photo', classification: 'RESTRICTED', access: 'granted', gameKey: 'auction', discoveredAt: '24 Dec · 23:45', suspectIds: ['jeremy'],
    description: 'A gift tag reading "Merry Christmas — from Jeremy".',
    body: 'An unopened present on the library side table, tagged "Merry Christmas, Namrata — from Jeremy". Wrapping intact. Nothing hidden inside but a scarf.\n\nAssessment: places Jeremy in the library at 23:15. Does not explain the mug.',
  }),
  ev('EV-011', 'Terrace Photograph 22:56', {
    type: 'photo', classification: 'RESTRICTED', access: 'granted', gameKey: 'presents', discoveredAt: '24 Dec · 22:56', suspectIds: ['serena', 'vikas'],
    description: 'Sparkler photo taken during the blackout.',
    body: 'Phone photograph, timestamp 22:56:41. Serena and Vikas on the terrace writing "1225" in the air with sparklers. The house behind them is completely dark.\n\nAssessment: both were outside throughout the blackout.',
  }),
  ev('EV-012', 'Cracker Prize Register', {
    type: 'document', classification: 'CONFIDENTIAL', access: 'granted', gameKey: 'presents', discoveredAt: '24 Dec · 22:15', suspectIds: ['raj', 'julie', 'serena'],
    description: 'Who won what in the 22:15 cracker pulling.',
    body: 'Paper crowns — everyone\nJingle-bell bracelets (3) — Raj, Julie, Serena\nMini screwdriver — Sagana\nFortune fish — Geri, Xinhao\nRing puzzle — Karen\n\nAll three bracelet winners were still wearing them at midnight.',
  }),
  ev('EV-013', 'Conservatory Camera Roll', {
    type: 'timeline', classification: 'SECRET', stageId: 'stg-12', discoveredAt: '25 Dec · 00:30', suspectIds: ['julie'],
    description: 'Timestamps from the shared party photo album — conservatory set.',
    body: 'Uploaded to the shared party album from the phone that photographed the conservatory decorations:\n\n22:41 · 22:47 · 22:51 · — · 23:04 · 23:12\n\nNo photographs between 22:51 and 23:04 — the exact window of the blackout (22:55–22:59) and the minutes either side.',
  }),
  ev('EV-014', 'Vial Recovered from Planter', {
    type: 'photo', classification: 'TOP SECRET', stageId: 'stg-12', discoveredAt: '25 Dec · 00:40',
    description: 'Empty vial found buried in a planter.',
    body: 'An empty glass vial labelled "NOCTILINE — garden pest treatment" was found pushed into the soil of the large poinsettia planter in the CONSERVATORY.\n\nNo fingerprints recovered (the vial was wiped).',
  }),
  ev('EV-015', 'Charity Auction Catalogue', {
    type: 'document', classification: 'CONFIDENTIAL', access: 'granted', gameKey: 'auction', discoveredAt: '24 Dec · 20:00',
    description: 'Lot list for the Christmas charity auction.',
    body: 'LOT 1 — Hand-knitted stocking set\nLOT 2 — Dinner for two\nLOT 3 — THE STAR OF WINTERGATE. Antique glass tree-topper, c.1890. Certificate of authenticity enclosed. Reserve: very high. Donated by a guest of the house.\n\nPencil note in the margin, in Namrata\'s handwriting: "certificate date wrong?!"',
  }),
  ev('EV-016', 'Witness Statement — Mrs Holloway', {
    type: 'statement', classification: 'CONFIDENTIAL', stageId: 'stg-15', discoveredAt: '25 Dec · 00:10', suspectIds: ['raj'],
    description: 'Transcript of the housekeeper\'s statement.',
    body: 'Transcript of the statement played during "The Memory of a Witness". (Released after the operation.)\n\n"…I could hear the piano — not one missed note, Silent Night, the whole way through. Then I heard bells. Little jingling bells, right beside the drinks tray, and a soft clink, like two mugs touching…"\n\nAssessment: the pianist was playing throughout and could not have been at the tray. The person at the tray wore a jingle-bell bracelet.',
  }),
];

// ---- Evidence Exchange fragments: one private fragment per player ----
const FRAGMENTS: [string, string, string][] = [
  ['yashmin', 'Recollection: the carol circle', 'From the carol circle I could see the piano lamp. Raj kept playing in the dark — I could hear the music the whole time. Nobody from our circle moved.'],
  ['geri', 'Recollection: cracker pulling', 'At the cracker pulling, the three bracelet winners laughed that they "jingled like reindeer" every time they moved.'],
  ['jackie', 'Recollection: the pantry', 'Karen and I were in the pantry the whole four minutes looking for candles. We heard someone hurry past the kitchen door — towards the sink, then back towards the conservatory corridor.'],
  ['raj', 'Recollection: the piano', 'I played Silent Night through the whole blackout — muscle memory. Over the music I heard jingling near the bar, then the conservatory doors creak.'],
  ['julie', 'Recollection: the conservatory', 'I was photographing the conservatory. It was very dark; I stayed put and waited for the lights.'],
  ['karen', 'Recollection: the mulled wine', 'I filled the mulled wine pan myself and tasted it at 22:45 — it was fine. Whatever happened, it happened to one mug, not the pan.'],
  ['xinhao', 'Recollection: the coat check', 'From the coat check I saw no one come down the main hallway during the blackout. Whoever reached the bar did not come from the hallway.'],
  ['jeremy', 'Recollection: the library', 'When I left my present at 23:15, Namrata was awake and said thank you — and said the mulled wine "tasted of almonds — must be a new recipe".'],
  ['sujo', 'Recollection: the games room', 'Sagana and I never left the card table. The games room door was shut; we only realised there had been a blackout when the lamp flickered.'],
  ['serena', 'Recollection: the terrace', 'Vikas and I were on the terrace. Through the conservatory glass I saw the flash of a phone screen near the bar, then it went dark again.'],
  ['sagana', 'Recollection: the score sheet', 'Our score sheet shows hands dealt at 22:50, 22:54, 22:58 and 23:02 — we never stopped playing.'],
  ['vikas', 'Recollection: the photographs', 'The shared album syncs every photo instantly. If someone says they were photographing a room during the blackout, the timestamps will say otherwise.'],
];

const FRAGMENT_EVIDENCE: EvidenceItem[] = FRAGMENTS.map(([pid, title, body], i) =>
  ev(`FX-${String(i + 1).padStart(2, '0')}`, title, {
    id: `fx-${pid}`,
    type: 'statement',
    classification: 'SECRET',
    access: 'granted',
    gameKey: 'exchange',
    discoveredAt: '24 Dec',
    description: 'Private intelligence fragment (Evidence Exchange).',
    body,
  }),
);

const STAGES: Stage[] = (
  [
    ['Christmas Reception', 'social', null, '19:00', 30, 'WELCOME TO WINTERGATE HALL', 'Find your name on the place cards. Log in with your PIN.', 'Have a drink, say hello and log in. Check Home to see your team.'],
    ['The Briefing', 'briefing', null, '19:30', 10, 'THERE IS A GRINCH AMONG US', 'One of the twelve guests is secretly working against everyone.', 'Listen to the briefing. Watch everyone closely tonight.'],
    ['Operation: Christmas Chaos', 'game', 'chaos', '19:40', 35, 'OPERATION: CHRISTMAS CHAOS', 'Three teams. Three challenges.', 'Play Christmas Chaos with your team.'],
    ['Christmas Banquet', 'break', null, '20:15', 45, 'THE CHRISTMAS BANQUET', 'Enjoy dinner. Keep your eyes open.', 'Eat, drink — and notice who is acting strangely.'],
    ['Face Down', 'game', 'facedown', '21:00', 20, 'FACE DOWN', 'Everyone to the card table. Keep the total at 50 or below.', 'Play Face Down together. Over 50 and the Grinch wins.'],
    ['The Christmas Heist', 'game', 'heist', '21:20', 30, 'THE CHRISTMAS HEIST', 'Each team has a locked box. Break in first.', 'Crack the four stages of the Heist with your team.'],
    ['Christmas Intermission', 'break', null, '21:50', 25, 'CHRISTMAS INTERMISSION', 'Dessert is served.', 'Relax. Compare notes. Who would you trust?'],
    ['The Christmas Auction', 'game', 'auction', '22:15', 25, 'THE CHRISTMAS AUCTION', 'Sealed envelopes. Secret bids.', 'Bid your credits on mystery envelopes. Credits never affect team points.'],
    ['The Final Mission', 'game', 'final', '22:40', 20, 'THE FINAL MISSION', 'All twelve of you. Fifteen minutes.', 'Work together to complete the Final Mission.'],
    ['The Final Vote', 'finale', null, '23:00', 15, 'WHO IS THE GRINCH?', 'Cast your secret vote.', 'Vote for the person you believe is the Grinch.'],
    ['The Grand Reveal', 'finale', null, '23:15', 25, 'THE GRAND REVEAL', 'The truth is about to come out.', 'Watch the big screen.'],
  ] as const
).map(([title, kind, party, plannedStart, durationMin, tvHeadline, tvSub, mission], i) => ({
  id: `stg-${String(i + 1).padStart(2, '0')}`,
  title,
  kind,
  gameKey: null,
  party: party as Stage['party'],
  plannedStart,
  durationMin,
  tvHeadline,
  tvSub,
  mission,
}));

const TODO = '[Host: add the details in Host → Games before the party.]';

export function seedParty(): PartyState {
  const pb = { status: 'upcoming' as const, startedAt: null, endsAt: null, pausedRemainingMs: null, awarded: false };
  const teams = [
    { id: 'holly', name: 'Team Holly', color: '#C8505E', members: ['yashmin', 'raj', 'karen', 'sujo'] },
    { id: 'ivy', name: 'Team Ivy', color: '#5FA77E', members: ['geri', 'julie', 'xinhao', 'serena'] },
    { id: 'mistletoe', name: 'Team Mistletoe', color: '#DDBF7E', members: ['jackie', 'jeremy', 'sagana', 'vikas'] },
  ];
  const placings = Object.fromEntries(teams.map((t) => [t.id, null]));
  const envelope = (label: string, kind: EnvelopeKind) => ({ id: `env-${label.slice(-1).toLowerCase()}`, label, description: 'A sealed envelope. ' + TODO, contents: 'Contents not written yet. ' + TODO, kind, startingBid: 10, minIncrement: 5, boost: 0, status: 'sealed' as const, bids: {}, winnerId: null, price: 0, shared: false, endsAt: null, pausedRemainingMs: null });
  return {
    current: null,
    teams,
    games: {
      chaos: {
        ...pb,
        placings: { ...placings },
        timerSec: 0,
        instructions: 'Three physical challenges, one after another. Every team plays at the same time. The host times each challenge and records the results.',
        current: null,
        challenges: [
          { id: 'tower', name: 'Present Tower', instructions: 'Build the tallest freestanding tower using only the materials supplied. It must stand on its own when time is up. ' + TODO, timerSec: 300, status: 'ready', endsAt: null, pausedRemainingMs: null, results: {} },
          { id: 'delivery', name: "Santa's Delivery", instructions: 'Move the objects across the room following the restrictions on your card. ' + TODO, timerSec: 300, status: 'ready', endsAt: null, pausedRemainingMs: null, results: {} },
          { id: 'memory', name: 'Christmas Memory', instructions: 'Study the tray. When it is covered, work out what has changed. ' + TODO, timerSec: 240, status: 'ready', endsAt: null, pausedRemainingMs: null, results: {} },
        ],
      },
      facedown: { ...pb, placings: {}, timerSec: 0, instructions: 'Everyone plays together with a real deck. Cards are drawn and placed face down, then turned over one by one.\nEven cards ADD their value. Odd cards SUBTRACT their value. J, Q and K count as zero.\nOver 50 at the end: the Grinch wins. 50 or below: the investigators win.', aceMode: 'unset', aceCustom: 1, startingTotal: 0, threshold: 50, cards: [], doubleNext: false, outcome: null },
      heist: {
        ...pb,
        placings: { ...placings },
        timerSec: 1800,
        instructions: 'Each team has a locked box, sealed envelopes and cipher sheets. Open envelope 1 to begin. Finish each stage before opening the next envelope. Hints cost points.',
        hintCost: 3,
        progress: {},
        stages: [
          { id: 'h1', title: 'Stage 1 — The Christmas Riddle', instructions: 'Open envelope 1. ' + TODO, answer: '', hints: [] },
          { id: 'h2', title: 'Stage 2 — The Cipher', instructions: 'Open envelope 2. ' + TODO, answer: '', hints: [] },
          { id: 'h3', title: 'Stage 3 — The Missing Object', instructions: 'Open envelope 3. ' + TODO, answer: '', hints: [] },
          { id: 'h4', title: 'Stage 4 — Unlock the Box', instructions: 'Combine your answers to open the box. ' + TODO, answer: '', hints: [] },
        ],
      },
      auction: {
        ...pb,
        placings: {},
        timerSec: 60,
        instructions: 'The host reveals one sealed envelope at a time. Submit a secret bid with your credits. The highest bid wins and only the winner sees what is inside — then decides whether to share it. Credits never change your team’s points.',
        tieBreak: 'earliest',
        santaBoost: 10,
        envelopes: [envelope('Envelope A', 'mole_clue'), envelope('Envelope B', 'incident'), envelope('Envelope C', 'red_herring'), envelope('Envelope D', 'advantage'), envelope('Envelope E', 'bonus'), envelope('Envelope F', 'joke')],
      },
      final: {
        ...pb,
        placings: {},
        timerSec: 900,
        instructions: 'All twelve of you, fifteen minutes, three stages: Memory, Logic, and the Final Code that opens the lock.',
        memory: [],
        logic: { text: '', answer: '' },
        code: { text: '', answer: '' },
        stages: { memory: { done: false, submissions: [] }, logic: { done: false, submissions: [] }, code: { done: false, submissions: [] } },
        outcome: null,
        interruptionText: 'For the next 60 seconds, nobody may speak — gestures only!',
        interruption: null,
      },
    },
    scoring: { first: 20, second: 12, third: 6, allChallengesBonus: 5, facedownWin: 20, finalWin: 20 },
    credits: { starting: 50, first: 20, second: 15, third: 10, facedownWin: 10, finalWin: 0 },
    teamPoints: [],
    creditLog: [],
    mole: {
      pointsPerMission: 20,
      adjustment: 0,
      missions: {
        chaos: { text: 'Talk your team into an inefficient strategy — or make sure they forget one object.', status: 'hidden' },
        facedown: { text: 'Persuade the group to take unnecessary risks, so the total ends up over 50.', status: 'hidden' },
        heist: { text: 'Lead your team towards a wrong answer for at least one stage.', status: 'hidden' },
        auction: { text: 'Win an envelope containing a genuine clue about the Grinch — and keep it quiet.', status: 'hidden' },
        final: { text: 'Delay the group long enough that the Final Mission fails.', status: 'hidden' },
      },
      powers: {
        chaos: { name: 'Christmas Mix-Up', description: 'Slip one misleading instruction card into your team’s challenge (host-approved).', state: 'off', request: null, usedAt: null },
        facedown: { name: 'Double Trouble', description: 'Secretly double the value of the next card turned over. Once per game.', state: 'off', request: null, usedAt: null },
        heist: { name: 'False Trail', description: 'Plant one misleading clue that reaches your team as if it were real. Once per game.', state: 'off', request: null, usedAt: null },
        auction: { name: "Santa's Secret", description: 'Secretly raise the minimum bid on one envelope. Once per auction.', state: 'off', request: null, usedAt: null },
        final: { name: 'Last Christmas', description: 'Trigger a 60-second interruption — an extra puzzle or a temporary rule. Once per game.', state: 'off', request: null, usedAt: null },
      },
    },
    vote: { status: 'closed', ballots: {}, threshold: 7 },
  };
}

/** Upgrade older saved data (v1/v2) to the v3 Grinch party format, keeping players, PINs and messages. */
export function upgradeDoc(doc: CaseState): CaseState {
  if (doc.party) return doc;
  const seed = createSeedState();
  doc.party = seed.party;
  doc.stages = seed.stages;
  doc.event = { ...doc.event, stageIndex: 0 };
  doc.story = { ...doc.story, briefing: seed.story.briefing, murdererBrief: seed.story.murdererBrief, revealed: false, revealedAt: null };
  doc.display = seed.display;
  if (doc.ar) doc.ar.enabled = false;
  return doc;
}

const base = { status: 'locked' as const, startedAt: null, endsAt: null, pausedRemainingMs: null, resultsPublished: false };

export function createSeedState(): CaseState {
  return applyFixedPins(ensureAuth({
    schema: 1,
    players: PLAYERS.map(([id, name], i) => ({ id, name, detectiveId: `DET-1225-${String(i + 1).padStart(2, '0')}` })),
    suspects: PLAYERS.map(([id]) => ({ playerId: id, ...SUSPECTS[id], status: 'Under review', photoAssetId: null })),
    story: {
      caseTitle: 'The Christmas Incident',
      victim: 'Namrata',
      murdererId: 'julie',
      motive: 'Namrata discovered that the "Star of Wintergate" ornament Julie donated to the charity auction was a forgery, and planned to expose it at the midnight toast.',
      method: 'During the 22:55 blackout, Julie slipped from the conservatory to the bar, swapped Namrata\'s mug for a snowflake mug from Julie\'s own gift set laced with noctiline, dumped the original mug in the kitchen sink, and hid the empty vial in the conservatory planter.',
      solution:
        'Julie brought the snowflake mug set (one mug missing). Julie wore a jingle-bell bracelet, and the witness heard bells at the tray while Raj played on. Julie\'s conservatory photos stop exactly during the blackout, and the conservatory is the only room with direct access to the bar. The noctiline vial was hidden in the conservatory planter. Namrata\'s notebook names the motive: the forged Star.',
      keyEvidenceIds: ['ev-004', 'ev-008', 'ev-012', 'ev-013', 'ev-014', 'ev-016'],
      briefing:
        'Christmas Eve at Wintergate Hall. Namrata has been found in the library — and one of the twelve guests is the Grinch, quietly working against everyone all evening. Compete for your team in five games, watch closely, and vote for the Grinch at the end. If at least 7 of you name the Grinch correctly, the investigators win.',
      murdererBrief:
        'You are the Grinch. Nobody else knows. Play every game normally — no acting needed. In each game you get one secret mission and one special power; the host decides when powers can be used. Each successful mission earns you 20 secret Grinch points. If fewer than 7 people guess it was you, you win.',
      revealed: false,
      revealedAt: null,
    },
    stages: STAGES,
    event: { status: 'standby', stageIndex: 0, stageStartedAt: null, startedAt: null, pausedAt: null },
    timer: { label: '', endsAt: null, pausedRemainingMs: null },
    display: { scene: 'auto', announcement: null, evidenceId: null, resultsGame: null, revealStep: 0, cue: null },
    evidence: [...EVIDENCE, ...FRAGMENT_EVIDENCE],
    evidenceViews: {},
    messages: [],
    readMessageIds: {},
    notes: {},
    scores: [],
    settings: { leaderboardVisible: false },
    games: {
      blackout: {
        ...base,
        timeLimitSec: 120,
        config: {
          objects: ['Brass bell', 'Red bauble', 'Candy cane', 'Snow globe', 'Pine cone', 'Gingerbread man', 'Silver star', 'Wooden reindeer', 'Christmas cracker', 'Toy soldier', 'Holly sprig', 'Gold ribbon', 'Tea light', 'Mini stocking', 'Nutcracker', 'Angel figurine', 'Mince pie', 'Snowflake mug', 'Jingle-bell bracelet', 'Gift tag'],
          changes: [
            { object: 'Snowflake mug', change: 'removed', note: 'Taken from the table entirely.' },
            { object: 'Silver star', change: 'replaced', note: 'Swapped for a gold star.' },
            { object: 'Toy soldier', change: 'moved', note: 'Moved to the opposite corner.' },
            { object: 'Gift tag', change: 'removed', note: 'Taken from the table entirely.' },
            { object: 'Red bauble', change: 'replaced', note: 'Swapped for a blue bauble.' },
          ],
          memorizeSec: 60,
          showObjectsOnPhones: false,
          pointsPerCorrect: 10,
          wrongPenalty: 0,
        },
        phase: 'memorize',
        submissions: {},
      },
      deadmans: {
        ...base,
        timeLimitSec: 600,
        config: {
          cipher: 'caesar',
          shift: 7,
          perPlayerShift: true,
          plaintext: 'NAMRATA LEFT A FAILSAFE. THE PASSWORD IS NUTCRACKER',
          password: 'NUTCRACKER',
          hints: [
            'Every letter has been shifted the same number of places along the alphabet.',
            "The first word is the victim's name. Work out the shift from it.",
            'The password is the last word — a Christmas decoration that cracks things.',
          ],
          hintCost: 10,
          basePoints: 60,
          speedBonusMax: 40,
          maxAttempts: 0,
          unlockEvidenceId: 'ev-004',
        },
        players: {},
      },
      facedown: {
        ...base,
        timeLimitSec: 0,
        config: { aceMode: 'unset', aceCustom: 1, startingTotal: 0, threshold: 50, investigatorWinPoints: 30, murdererWinPoints: 0 },
        cards: [],
        outcome: null,
      },
      auction: {
        ...base,
        timeLimitSec: 0,
        config: {
          startingCredits: 100,
          minIncrement: 5,
          lotSec: 60,
          envelopes: [
            { id: 'env-a', label: 'Envelope A', teaser: 'Thick. Smells faintly of pine.', reward: { type: 'evidence', evidenceId: 'ev-008', points: 0, text: 'Inside: the Gift Table Inventory.' } },
            { id: 'env-b', label: 'Envelope B', teaser: 'A single sheet. Embossed.', reward: { type: 'evidence', evidenceId: 'ev-015', points: 0, text: 'Inside: the Charity Auction Catalogue.' } },
            { id: 'env-c', label: 'Envelope C', teaser: 'Something small rattles inside.', reward: { type: 'evidence', evidenceId: 'ev-010', points: 0, text: 'Inside: a gift tag from the library. Is it what it seems?' } },
            { id: 'env-d', label: 'Envelope D', teaser: 'Heavier than it should be.', reward: { type: 'bonus', evidenceId: null, points: 40, text: 'A commendation from the Chief Investigator. +40 points.' } },
            { id: 'env-e', label: 'Envelope E', teaser: 'Sealed with red wax.', reward: { type: 'penalty', evidenceId: null, points: 20, text: 'POISONED. The envelope was a trap. −20 points.' } },
            { id: 'env-f', label: 'Envelope F', teaser: 'Addressed to "whoever is foolish enough".', reward: { type: 'red_herring', evidenceId: null, points: 0, text: 'A note: "The butler did it." Wintergate Hall has no butler.' } },
          ],
        },
        lot: null,
        bids: [],
        sold: {},
      },
      wire: {
        ...base,
        timeLimitSec: 600,
        config: {
          rules: 'Find your contact and convey your message face to face. Do not say or spell any restricted word, do not write anything down, and never show your screen. Mime, gesture and describe — quietly.',
          messages: [
            ['THE STAR IS A FAKE', ['STAR', 'FAKE', 'FORGERY']],
            ['CHECK THE PLANTER', ['PLANTER', 'PLANT', 'POT']],
            ['THE MUGS WERE SWAPPED', ['MUG', 'SWAP', 'CUP']],
            ['FOLLOW THE BELLS', ['BELL', 'JINGLE']],
            ['THE PIANO NEVER STOPPED', ['PIANO', 'MUSIC']],
            ['MEET ME BY THE TREE', ['TREE', 'CHRISTMAS']],
            ['THE LIGHTS WENT OUT AT ELEVEN', ['LIGHT', 'ELEVEN', 'DARK']],
            ['NOTHING IN THE KITCHEN', ['KITCHEN', 'COOK']],
            ['WATCH THE CONSERVATORY', ['CONSERVATORY', 'GLASS', 'GREENHOUSE']],
            ['THE TOAST WAS THE DEADLINE', ['TOAST', 'MIDNIGHT']],
            ['THE BOX HAD ONE MISSING', ['BOX', 'MISSING']],
            ['TRUST THE HOUSEKEEPER', ['HOUSEKEEPER', 'MAID', 'CLEANER']],
          ].map(([text, restricted], i) => ({ id: `wire-${i + 1}`, text: text as string, restricted: restricted as string[], accepted: [] })),
          senderPoints: 15,
          receiverPoints: 15,
        },
        pairs: [],
        answers: {},
      },
      presents: {
        ...base,
        timeLimitSec: 0,
        config: {
          picksPerPlayer: 1,
          showOutcomeTypeOnTv: false,
          presents: [
            { number: 1, unique: true, reward: { type: 'evidence', evidenceId: 'ev-012', points: 0, text: 'A crumpled list from the cracker pulling.' } },
            { number: 2, unique: true, reward: { type: 'bonus', evidenceId: null, points: 30, text: 'A gold envelope. +30 points.' } },
            { number: 3, unique: true, reward: { type: 'penalty', evidenceId: null, points: 10, text: 'Booby-trapped! A spring-loaded snake. −10 points.' } },
            { number: 4, unique: true, reward: { type: 'evidence', evidenceId: 'ev-009', points: 0, text: "A phone, still unlocked. Namrata's last message." } },
            { number: 5, unique: true, reward: { type: 'nothing', evidenceId: null, points: 0, text: 'Empty. Just tissue paper and disappointment.' } },
            { number: 6, unique: true, reward: { type: 'red_herring', evidenceId: null, points: 0, text: 'A note: "Check the games room." (Nobody can confirm who wrote it.)' } },
            { number: 7, unique: true, reward: { type: 'bonus', evidenceId: null, points: 20, text: 'A silver coin. +20 points.' } },
            { number: 8, unique: true, reward: { type: 'evidence', evidenceId: 'ev-011', points: 0, text: 'A printed photograph from the terrace.' } },
            { number: 9, unique: true, reward: { type: 'penalty', evidenceId: null, points: 15, text: 'Glitter bomb. −15 points (and glitter forever).' } },
            { number: 10, unique: true, reward: { type: 'bonus', evidenceId: null, points: 20, text: 'A chocolate medal. +20 points.' } },
            { number: 11, unique: true, reward: { type: 'nothing', evidenceId: null, points: 0, text: 'A single sock. No further comment.' } },
            { number: 12, unique: true, reward: { type: 'red_herring', evidenceId: null, points: 0, text: 'A torn receipt for "almond extract" — from a shop that closed in 2015.' } },
          ],
        },
        picks: [],
      },
      exchange: {
        ...base,
        timeLimitSec: 0,
        config: { fragments: Object.fromEntries(PLAYERS.map(([id]) => [id, `fx-${id}`])), tradePoints: 5, maxScoredTrades: 3 },
        offers: [],
      },
      witness: {
        ...base,
        timeLimitSec: 0,
        config: {
          witnessName: 'Mrs Holloway, housekeeper',
          statement:
            "It was just before eleven when the lights went out. I was by the bar, polishing glasses. I couldn't see a thing, but I could hear the piano — not one missed note, Silent Night, the whole way through. Then I heard bells. Little jingling bells, right beside the drinks tray, and a soft clink, like two mugs touching. Four minutes, it lasted. When the lights came back on, there was nobody at the bar, but the tray had been turned around. Namrata's mug was on the left side. I'm certain it had been on the right.",
          audioUrl: null,
          playback: 'tv',
          maxPlays: 1,
          voiceRate: 0.92,
          questions: [
            { id: 'q1', kind: 'mc', prompt: 'What was the piano playing?', options: ['Jingle Bells', 'Silent Night', 'O Holy Night', 'Deck the Halls'], answer: 'Silent Night', accepted: [], points: 10 },
            { id: 'q2', kind: 'mc', prompt: 'How long did the blackout last?', options: ['Two minutes', 'Four minutes', 'Six minutes', 'Ten minutes'], answer: 'Four minutes', accepted: [], points: 10 },
            { id: 'q3', kind: 'mc', prompt: 'What did the witness hear beside the drinks tray?', options: ['Footsteps', 'Jingling bells', 'A door slam', 'Laughter'], answer: 'Jingling bells', accepted: [], points: 10 },
            { id: 'q4', kind: 'short', prompt: 'What was the witness doing at the bar?', options: [], answer: 'Polishing glasses', accepted: ['polishing', 'polishing glasses', 'cleaning glasses'], points: 10 },
            { id: 'q5', kind: 'mc', prompt: "Where was Namrata's mug when the lights came back?", options: ['Left side of the tray', 'Right side of the tray', 'On the floor', 'Missing'], answer: 'Left side of the tray', accepted: [], points: 10 },
          ],
        },
        plays: {},
        tvPlayedAt: null,
        questionsOpen: false,
        answers: {},
      },
      lockdown: {
        ...base,
        timeLimitSec: 900,
        config: {
          stages: [
            { id: 'l1', kind: 'sequence', title: 'Lock I — The Sequence', prompt: 'Complete the sequence:\n3 · 6 · 11 · 18 · 27 · ?', answer: '38', accepted: [], fragment: 'SIL' },
            { id: 'l2', kind: 'cipher', title: 'Lock II — The Cipher', prompt: 'Shift each letter BACK by three places:\nVQRZ IDOOV', answer: 'SNOW FALLS', accepted: ['SNOWFALLS'], fragment: 'ENT' },
            { id: 'l3', kind: 'logic', title: 'Lock III — The Four Mugs', prompt: 'Four mugs stand in a row, left to right: red, green, gold, white.\nThe poisoned mug is not at either end.\nIt stands to the RIGHT of the green mug.\nWhich colour is the poisoned mug?', answer: 'GOLD', accepted: [], fragment: 'NI' },
            { id: 'l4', kind: 'deduction', title: 'Lock IV — The Deduction', prompt: 'According to the recovered evidence, in which room was the empty vial found? (one word)', answer: 'CONSERVATORY', accepted: [], fragment: 'GHT' },
          ],
          finalPassword: 'SILENTNIGHT',
          stagePoints: 10,
          completionPoints: 20,
          firstBonus: 40,
        },
        progress: {},
        firstSolverId: null,
        bonusMultiplier: 1,
      },
      verdict: { ...base, timeLimitSec: 0, config: { deductionBonus: 50 }, submissions: {}, locked: false },
    },
    sabotage: {
      tokens: 3,
      window: { open: false, note: '', openedAt: null },
      log: [],
      actions: [
        {
          id: 'sab-tip',
          title: 'Anonymous Tip',
          instructions: 'Send one pre-approved misleading tip to every investigator, signed "Anonymous Source". Use it when attention is elsewhere.',
          effect: 'anon_tip',
          gameKey: null,
          limit: 2,
          enabled: true,
          tips: [
            'A source insists the kitchen sink mug was hidden deliberately — ask who was in the pantry.',
            'Someone saw Jeremy leave the library in a hurry at 23:15. Why the rush?',
            'Rumour: the poison came from the games room supply cupboard.',
          ],
        },
        {
          id: 'sab-card',
          title: 'Shadow Card',
          instructions: 'During Face Down only: you may swap ONE face-down card for the top card of the deck before it is revealed. Once. If you cannot do it unseen, do not do it.',
          effect: 'none',
          gameKey: 'facedown',
          limit: 1,
          enabled: true,
          tips: [],
        },
        {
          id: 'sab-move',
          title: 'Extra Rearrangement',
          instructions: 'During Christmas Blackout (while objects are hidden): you may move ONE extra object a short distance. Write which object in the note so the Chief Investigator can update the answer key.',
          effect: 'none',
          gameKey: 'blackout',
          limit: 1,
          enabled: true,
          tips: [],
        },
        {
          id: 'sab-jam',
          title: 'Jam the Vault',
          instructions: 'Halves the first-solver bonus in Final Lockdown. Takes effect immediately and silently.',
          effect: 'lockdown_bonus_cut',
          gameKey: 'lockdown',
          limit: 1,
          enabled: true,
          tips: [],
        },
      ],
    },
    ar: {
      enabled: false, // v3: AR Discover is optional — the host can switch it on
      huntBonus: 30,
      finds: {},
      markers: [
        { id: 'ar-practice', code: 'PRACTICE', title: 'Practice marker', hint: 'Shown on the TV and in the tutorial', kind: 'practice', active: true, speaker: '', points: 0, evidenceId: null, message: 'Perfect — that is all there is to it. Point, hold steady, and the surprise appears on the marker.' },
        ...[
          ['Ornament I', 'On the Christmas tree', 'A gold ornament, engraved: “22:55 — the lights went out.”'],
          ['Ornament II', 'Near the fireplace or mantelpiece', 'Tucked behind the stockings: a jingle-bell bracelet’s bell. Someone was wearing bells tonight.'],
          ['Ornament III', 'Among the books or shelves', 'A bookmark in “A Christmas Carol”: “The real Star was lost in 2016.”'],
          ['Ornament IV', 'By a window', 'Frost on the glass. Through it, the terrace — and two people with sparklers at 22:56.'],
          ['Ornament V', 'Near the drinks', 'A white mug with a red “N” sticker. Rinsed clean. Who took it from the tray?'],
          ['Ornament VI', 'Somewhere near the music', 'A carol sheet: “Silent Night — played all the way through the blackout.”'],
        ].map(([title, hint, message], i) => ({ id: `ar-orn-${i + 1}`, code: `ORN${i + 1}`, title, hint, kind: 'hidden' as const, active: true, speaker: '', points: 10, evidenceId: null, message })),
        { id: 'ar-present', code: 'GIFT', title: 'The Gold-Ribboned Present', hint: 'The biggest present under the tree', kind: 'present', active: true, speaker: '', points: 20, evidenceId: 'ev-012', message: 'Inside: a list from the cracker pulling. Three guests won jingle-bell bracelets.' },
        { id: 'ar-holloway', code: 'NOTE', title: "The Housekeeper's Note", hint: 'Pinned somewhere near the kitchen', kind: 'character', active: false, speaker: 'Mrs Holloway, housekeeper', points: 15, evidenceId: null, message: 'I didn’t tell the police everything. When the lights came back, the conservatory doors were swinging. Someone had just come through them.' },
        { id: 'ar-finale', code: 'FINALE', title: 'The Final Surprise', hint: 'Revealed after the Grand Reveal', kind: 'finale', active: false, speaker: '', points: 25, evidenceId: null, message: 'Case closed. Thank you for solving CASE 1225 — and a very merry Christmas from Wintergate Hall.' },
      ],
    },
    party: seedParty(),
    auth: { pins: {}, versions: {}, fails: {} }, // random guest PINs; host starts at DEFAULT_ADMIN_PIN — change it
    audit: [],
  }));
}
