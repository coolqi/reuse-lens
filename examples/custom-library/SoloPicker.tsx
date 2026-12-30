/** Single selection only. */
export function SoloPicker({ items }: { items: string[] }) {
  return (
    <select aria-label="Customer">
      {items.map((item) => (
        <option key={item}>{item}</option>
      ))}
    </select>
  );
}
