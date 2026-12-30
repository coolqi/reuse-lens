import { useState } from "react";

type AmountProps = { initial: string };

function DigitPad({ initial, replace }: AmountProps & { replace: boolean }) {
  const [digits, setDigits] = useState<string>();
  return (
    <>
      <output aria-label="Amount">{digits ?? initial}</output>
      {Array.from("1234567890", (digit) => (
        <button
          key={digit}
          onClick={() =>
            setDigits((prev) => (prev ?? (replace ? "" : initial)) + digit)
          }
        >
          {digit}
        </button>
      ))}
    </>
  );
}

/** First key replaces the initial amount; subsequent digits append. */
export function ReplaceAmount({ initial }: AmountProps) {
  return <DigitPad initial={initial} replace={true} />;
}

/** Each digit appends to the existing amount. */
export function AppendAmount({ initial }: AmountProps) {
  return <DigitPad initial={initial} replace={false} />;
}
