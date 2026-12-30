import { useState } from "react";
import { EntityPicker } from "./EntityPicker";

/** Composes a multi-select with a persistent selection summary. */
export function CustomerSearch() {
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <>
      <EntityPicker
        matches={["Ada", "Lin"]}
        chosen={chosen}
        onPick={setChosen}
      />
      <output aria-label="Selected customers">{chosen.join(", ")}</output>
    </>
  );
}
