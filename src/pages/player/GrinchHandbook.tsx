import { Collapsible } from '../../components/ui';

/**
 * The Grinch's handbook — shown ONLY on the Grinch's private page (the page itself only renders
 * when the server sends the Grinch's private data, which it sends to nobody else).
 */
const H = ({ children }: { children: React.ReactNode }) => <div className="mb-1 mt-3 font-semibold text-paper first:mt-0">{children}</div>;
const L = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="list-disc space-y-1.5 pl-5">
    {items.map((x, i) => <li key={i}>{x}</li>)}
  </ul>
);

export default function GrinchHandbook({ threshold, perMission }: { threshold: number; perMission: number }) {
  return (
    <div className="space-y-2">
      <div className="paper p-5">
        <div className="label">Your handbook · read this first</div>
        <h2 className="mt-1 font-display text-2xl font-semibold">You are the Grinch.</h2>
        <p className="mt-2 text-[15px] leading-relaxed text-pine/85">
          Out of twelve guests, only you — and the host — know this. Everyone else is an investigator trying to work out who has been quietly spoiling Christmas all evening. Your job is to spoil it just enough, without ever getting caught.
        </p>
        <div className="mt-3 rounded-xl bg-[#efe2c4] px-3 py-2.5 text-sm text-pine">
          <b>How you win:</b> at the end everyone votes in secret for who they think the Grinch is. If <b>fewer than {threshold}</b> of the 12 name you, <b>you win the Grinch prize</b>. Along the way you also earn <b>{perMission} secret Grinch points</b> for every mission you pull off — revealed to everyone at the very end.
        </div>
      </div>

      <Collapsible defaultOpen title={<span className="font-display text-base">The short version (30 seconds)</span>}>
        <L
          items={[
            <>Play every game <b>normally</b> and try to help your team — most of the time. Nobody should be able to point at you and say “they played badly”.</>,
            <>In each of the five games you get <b>one secret mission</b>. It appears on this page when the host switches it on — a red dot on the key icon at the top tells you something new is here.</>,
            <>You also get <b>one special power per game</b>. When the host offers it, a <b>Use</b> button appears. Tapping it only <i>asks</i> — the host approves it at the right moment, and you get a private note when it has happened.</>,
            <>Keep this page private. Open it when nobody is looking over your shoulder, then tap <b>Hide</b>.</>,
            <>At the final vote, <b>vote for someone else</b> — you can’t vote for yourself anyway.</>,
          ]}
        />
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">How missions work</span>}>
        <H>What a mission is</H>
        <p>A small, specific act of sabotage for one game — e.g. talk your team into a slower plan, or nudge the group into taking a risk. It is always something you do by talking, suggesting or “helping” — never by cheating.</p>
        <H>When it appears</H>
        <p>The host switches each mission on during that game (sometimes just before it starts). It shows here as <b>Mission active</b> with the exact task, and you get a private note.</p>
        <H>How it’s judged</H>
        <p>The host watches and decides whether you succeeded. If yes, the mission turns <b>Accomplished</b> and you earn {perMission} Grinch points. If not, it’s marked <b>Failed</b> — no penalty, just no points.</p>
        <H>Your five missions (the host may change the wording)</H>
        <L
          items={[
            <><b>Christmas Chaos</b> — persuade your team to use an inefficient strategy, or make sure they forget an object.</>,
            <><b>Face Down</b> — persuade the whole group to take unnecessary risks so the total ends up over 50.</>,
            <><b>The Christmas Heist</b> — lead your team towards a wrong answer for at least one stage.</>,
            <><b>The Christmas Auction</b> — win an envelope with a genuine clue about the Grinch, and keep it quiet.</>,
            <><b>The Final Mission</b> — slow the group down enough that the mission fails.</>,
          ]}
        />
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">Your five special powers</span>}>
        <p className="mb-2">Each power can be used <b>once</b>, only in its own game, and only after the host offers it and then approves your request. Nobody else ever sees these names.</p>
        <H>1 · Christmas Mix-Up (Christmas Chaos)</H>
        <p>You may slip <b>one misleading instruction card</b> into your team’s challenge. Tap Use, optionally write what your card says, and wait for the host’s OK before placing it. The app doesn’t change anything — it’s a physical trick the host has approved.</p>
        <H>2 · Double Trouble (Face Down)</H>
        <p>Once approved, the <b>next card turned over counts double</b> (a 10 becomes +20, a 7 becomes −14). Request it when you think a big even card is coming — but you can’t see the deck, so it’s a gamble. The card shows “×2”, which nobody can trace back to you.</p>
        <H>3 · False Trail (The Christmas Heist)</H>
        <p>Write <b>one misleading clue</b>. When the host approves it, it arrives on your whole team’s phones looking like a normal Heist clue. Keep it believable — a clue that is obviously wrong gets ignored.</p>
        <H>4 · Santa’s Secret (The Christmas Auction)</H>
        <p>Choose <b>one envelope</b>; once approved, its minimum bid is secretly raised. Great for making a dangerous envelope (a real clue about you) too expensive for others — or for draining credits.</p>
        <H>5 · Last Christmas (The Final Mission)</H>
        <p>Triggers a <b>60-second interruption</b> on the TV and every phone — an extra rule like “nobody may speak”, or a mini-puzzle. You can suggest the text, or leave it blank for the host’s version. Best used when the group is close to cracking a stage.</p>
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">Step by step: using a power</span>}>
        <L
          items={[
            <>Watch for the red dot on the 🔑 key icon at the top of your screen.</>,
            <>Open this page → find the game → the power shows <b>Use</b> when it’s been offered.</>,
            <>Tap <b>Use</b>, fill in anything it asks for (an envelope, a clue, an interruption), then tap <b>Ask the host to approve</b>.</>,
            <>It shows <b>Waiting for the host…</b>. The host approves (or holds it back) — timing is the host’s call, so it doesn’t look suspicious.</>,
            <>You’ll get a private note saying it’s done. Then tap <b>Hide</b> and carry on as normal.</>,
          ]}
        />
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">How to stay hidden</span>}>
        <L
          items={[
            <><b>Be helpful most of the time.</b> The best Grinches win some games honestly. Sabotage once per game, not constantly.</>,
            <><b>Sabotage with suggestions, not actions.</b> “Let’s build wide first” or “I think it’s the blue one” is deniable; dropping the tower is not.</>,
            <><b>Pick your moment.</b> Use powers when lots is happening and attention is elsewhere.</>,
            <><b>Phone discipline.</b> Don’t check your phone more than anyone else. Open this page in a quiet moment, then Hide.</>,
            <><b>Have a cover story.</b> If someone says “you suggested that!”, agree cheerfully — “yes, and I was wrong, sorry!”.</>,
            <><b>Join the hunt.</b> Ask “who do you think it is?” and gently share suspicions about others. Never push too hard on one person.</>,
            <><b>Auction:</b> buying a real clue about the Grinch and “sharing” a vague version can look very innocent.</>,
            <><b>Vote</b> for someone others already suspect, and give a believable reason.</>,
          ]}
        />
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">The rules — playing fair</span>}>
        <L
          items={[
            <>Never tell anyone you are the Grinch, and never show this page.</>,
            <>Don’t refuse to play, and don’t break or hide the real game materials unless a power the host approved says so.</>,
            <>You can’t change anyone else’s answers or scores — and you don’t need to.</>,
            <>Your team points count for your team like everyone else’s. Your Grinch points are separate and secret.</>,
            <>If you’re unsure whether something is allowed, quietly ask the host.</>,
          ]}
        />
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">The ending</span>}>
        <p>After the Final Mission everyone votes. The Grand Reveal on the TV shows the vote count, then unmasks you, then lists every mission you attempted and whether it worked, your Grinch points, the team results and the winners. If fewer than {threshold} people named you — <b>you win</b>. Enjoy the moment.</p>
      </Collapsible>
    </div>
  );
}
