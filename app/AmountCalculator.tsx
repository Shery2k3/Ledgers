import { useState } from "react";
import { Delete } from "lucide-react";
import { calculate } from "./calculator";

export function Calculator({
  initial,
  apply,
  cancel,
}: {
  initial: string;
  apply: (value: string) => void;
  cancel: () => void;
}) {
  const [text, setText] = useState(initial);
  let result = "",
    error = "";
  try {
    result = calculate(text);
  } catch (e) {
    if (text && e instanceof Error) error = e.message;
  }
  return (
    <aside className="calc stack">
      <label>
        Calculation
        <input
          autoFocus
          value={text}
          maxLength={100}
          inputMode="decimal"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              if (result) apply(result);
            }
            if (e.key === "Escape") {
              e.preventDefault();
              cancel();
            }
          }}
        />
      </label>
      <div className="calcKeys">
        {[
          "7",
          "8",
          "9",
          "÷",
          "4",
          "5",
          "6",
          "×",
          "1",
          "2",
          "3",
          "−",
          ".",
          "0",
          "Backspace",
          "+",
        ].map((key) => (
          <button
            key={key}
            type="button"
            aria-label={key}
            onClick={() =>
              setText(
                key === "Backspace"
                  ? text.slice(0, -1)
                  : (text + key).slice(0, 100),
              )
            }
          >
            {key === "Backspace" ? <Delete /> : key}
          </button>
        ))}
      </div>
      {error && !/[+*/×÷−-]$/.test(text) && <small role="alert">{error}</small>}
      <div className="row">
        <button type="button" onClick={() => setText("")}>
          Clear
        </button>
        <button type="button" onClick={cancel}>
          Cancel
        </button>
        <button
          type="button"
          className="primary"
          disabled={!result}
          onClick={() => apply(result)}
        >
          Use {result && "Rs " + result}
        </button>
      </div>
    </aside>
  );
}
