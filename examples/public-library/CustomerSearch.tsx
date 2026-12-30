import { Select } from "antd";
import { useState } from "react";

export function CustomerSearch() {
  const [chosen, setChosen] = useState<string[]>([]);
  return (
    <>
      <Select<string[]>
        aria-label="Customers"
        mode="multiple"
        showSearch
        virtual={false}
        value={chosen}
        onChange={setChosen}
        options={[{ value: "Ada" }, { value: "Lin" }]}
      />
      <output aria-label="Selected customers">{chosen.join(", ")}</output>
    </>
  );
}
