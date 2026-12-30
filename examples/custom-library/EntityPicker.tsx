import { useId, useState } from "react";

export type EntityPickerProps = {
  matches: string[];
  chosen: string[];
  onPick: (next: string[]) => void;
};

/** Search and select multiple customers. Filtering does not discard earlier picks. */
export function EntityPicker({ matches, chosen, onPick }: EntityPickerProps) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const visible = matches.filter((name) =>
    name.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <>
      <input
        role="combobox"
        aria-label="Customers"
        aria-expanded="true"
        aria-controls={listId}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div role="listbox" aria-multiselectable="true" id={listId}>
        {visible.map((name) => {
          const selected = chosen.includes(name);
          return (
            <button
              key={name}
              role="option"
              aria-selected={selected}
              onClick={() =>
                onPick(
                  selected
                    ? chosen.filter((n) => n !== name)
                    : [...chosen, name],
                )
              }
            >
              {name}
            </button>
          );
        })}
      </div>
    </>
  );
}
