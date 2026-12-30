import { Select } from "antd";

export function Page() {
  return (
    <Select
      mode="multiple"
      showSearch
      options={[{ value: "Ada" }, { value: "Lin" }]}
    />
  );
}
