import { Collapsible } from '../../components/ui';

/** The Grinch's handbook — shown ONLY on the Grinch's private page. */
const H = ({ children }: { children: React.ReactNode }) => <div className="mb-1 mt-3 font-semibold text-paper first:mt-0">{children}</div>;
const L = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="list-disc space-y-1.5 pl-5">
    {items.map((x, i) => <li key={i}>{x}</li>)}
  </ul>
);

export default function GrinchHandbook({ threshold }: { threshold: number }) {
  return (
    <div className="space-y-2">
      <div className="paper p-5">
        <div className="label">Your handbook</div>
        <h2 className="mt-1 font-display text-2xl font-semibold">How the Grinch wins</h2>
        <L
          items={[
            <><b>Every game the group loses</b> gives you <b>+10 Grinch points</b> (everyone sees the score, nobody knows it’s you).</>,
            <><b>Every secret mission</b> you pull off gives you bonus points — kept secret until the very end.</>,
            <>At the end everyone votes. If <b>fewer than {threshold}</b> people name you, <b>you get away with it</b>.</>,
          ]}
        />
      </div>

      <Collapsible defaultOpen title={<span className="font-display text-base">The short version</span>}>
        <L
          items={[
            <>Join in with every game and <b>look like you’re trying</b>. Then quietly nudge things the wrong way.</>,
            <>Sabotage with <b>small, deniable mistakes</b> — never anything obvious.</>,
            <>Work on your <b>four missions</b> whenever there’s a natural moment. The host watches and marks them.</>,
            <>Open this page only when nobody can see your screen, then tap <b>Hide</b>.</>,
          ]}
        />
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">Sabotage ideas for each game</span>}>
        <H>1 · Silent Santa</H>
        <p>When you’re saying a phrase, mouth it a little too fast, turn your head slightly, or cover your mouth “by accident”. When you’re the listener, guess confidently — and wrong.</p>
        <H>2 · 1–25</H>
        <p>The easiest one to sabotage. Jump in on a number at the same moment as someone else — but not every time. A nervous laugh afterwards sells it.</p>
        <H>3 · Taboo</H>
        <p>As the describer, give long, vague clues, or “accidentally” say a forbidden word and tap <b>Oops</b>. As a guesser, shout confident wrong answers to drown out the right ones.</p>
        <H>4 · The Memory Test</H>
        <p>Point the group at ornaments that didn’t change. “I’m <i>sure</i> the gold star was on the left!” Doubt in the right place costs them points.</p>
        <H>5 · Face Down</H>
        <p>Encourage risks that push the total over 50: “Let’s keep going, we’ve got loads of room!”</p>
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">Your missions — tips</span>}>
        <L
          items={[
            <>Your real missions are listed at the top of this page — read them a couple of times so you don’t need to check your phone again.</>,
            <><b>Wait for natural moments.</b> A mission that looks forced is a giveaway.</>,
            <><b>Spread them out</b> across the evening — don’t try to do them all in one game.</>,
            <>If you need other people to do something, <b>suggest, don’t order</b> — make it sound like their idea.</>,
            <>The host watches and marks each one. You’ll get a private note (a red dot on your key) when they do.</>,
          ]}
        />
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">How to stay hidden</span>}>
        <L
          items={[
            <><b>Let the group win sometimes.</b> A Grinch who sabotages every game gets caught.</>,
            <><b>Have a cover story.</b> If someone calls out a mistake, laugh and own it: “Oops, my bad!”</>,
            <><b>Join the hunt.</b> Ask “who do you think it is?” and gently suspect others — don’t push too hard on one person.</>,
            <><b>Phone discipline.</b> Don’t check your phone more than anyone else.</>,
            <><b>Vote</b> for someone others already suspect, with a believable reason.</>,
          ]}
        />
      </Collapsible>

      <Collapsible title={<span className="font-display text-base">The rules — playing fair</span>}>
        <L
          items={[
            <>Never tell anyone you’re the Grinch, and never show this page.</>,
            <>Take part in every game — don’t refuse to play or break the materials.</>,
            <>You can’t change anyone else’s answers or the scores — and you don’t need to.</>,
            <>Not sure if something is allowed? Quietly ask the host.</>,
          ]}
        />
      </Collapsible>
    </div>
  );
}
