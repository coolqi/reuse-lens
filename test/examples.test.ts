// @vitest-environment jsdom
import { createElement } from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { CustomerSearch as PublicSearch } from "../examples/public-library/CustomerSearch";
import {
  CustomerSearch,
  AppendAmount,
  ReplaceAmount,
  SoloPicker,
} from "../examples/custom-library";

afterEach(cleanup);

for (const Search of [CustomerSearch, PublicSearch]) {
  it(`${Search === PublicSearch ? "public" : "custom"}: keeps selected customers across separate result sets`, async () => {
    render(createElement(Search));
    const input = screen.getByRole("combobox", { name: "Customers" });
    fireEvent.mouseDown(input);
    fireEvent.change(input, { target: { value: "Ada" } });
    fireEvent.click(await screen.findByRole("option", { name: "Ada" }));
    fireEvent.change(input, { target: { value: "Lin" } });
    expect(screen.queryByRole("option", { name: "Ada" })).toBeNull();
    fireEvent.click(await screen.findByRole("option", { name: "Lin" }));
    expect(screen.getByLabelText("Selected customers").textContent).toBe(
      "Ada, Lin",
    );
  });
}

it("SoloPicker replaces the selection rather than composing a multi-select", () => {
  render(createElement(SoloPicker, { items: ["Ada", "Lin"] }));
  const select = screen.getByRole("combobox") as HTMLSelectElement;
  fireEvent.change(select, { target: { value: "Lin" } });
  expect([...select.selectedOptions].map((item) => item.value)).toEqual([
    "Lin",
  ]);
});

for (const [Input, first, second] of [
  [ReplaceAmount, "5", "55"],
  [AppendAmount, "1005", "10055"],
] as const) {
  it(`${Input.name}: 100 becomes ${first} on the first digit, then ${second}`, () => {
    render(createElement(Input, { initial: "100" }));
    const digit = screen.getByRole("button", { name: "5" });
    const amount = screen.getByLabelText("Amount");
    fireEvent.click(digit);
    expect(amount.textContent).toBe(first);
    fireEvent.click(digit);
    expect(amount.textContent).toBe(second);
  });
}
