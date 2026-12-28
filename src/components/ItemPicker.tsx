import { useMemo, useState } from "react";
import { findRepeatedNames, humanize } from "../lib/format.ts";
import { countDirectUsers, type ProjectIndex } from "../lib/impact.ts";

const MAX_SHOWN = 100;

type Props = {
  readonly index: ProjectIndex;
  readonly selected: string | null;
  readonly onSelect: (codename: string) => void;
};

export const ItemPicker = ({ index, selected, onSelect }: Props) => {
  const [search, setSearch] = useState("");
  // Only the narrow layout, such as the Kontent.ai dialog, hides the list while it is closed.
  const [isOpen, setIsOpen] = useState(false);

  const ranked = useMemo(
    () =>
      [...index.itemsByCodename.values()]
        .map((item) => ({ item, users: countDirectUsers(index, item.codename) }))
        .sort((a, b) => b.users - a.users || a.item.name.localeCompare(b.item.name)),
    [index],
  );
  const repeatedNames = useMemo(() => findRepeatedNames(index.itemsByCodename.values()), [index]);
  const term = search.trim().toLowerCase();
  const matches = ranked.filter(
    ({ item }) =>
      item.name.toLowerCase().includes(term) ||
      item.codename.includes(term) ||
      humanize(item.type).toLowerCase().includes(term),
  );

  return (
    <nav
      className={`ie-picker ${isOpen || selected === null ? "" : "closed"}`}
      aria-label="Choose an item"
    >
      <label className="input-label" htmlFor="item-search">
        Which item might change?
      </label>
      <input
        id="item-search"
        className="input"
        type="text"
        placeholder="Search by name or type"
        value={search}
        onFocus={() => setIsOpen(true)}
        onClick={() => setIsOpen(true)}
        onChange={(event) => {
          setSearch(event.target.value);
          setIsOpen(true);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setIsOpen(false);
          }
        }}
      />
      <p className="ie-hint ie-picker-status">
        {term ? `${matches.length} found` : "Most used first"}
      </p>
      <ul className="ie-picker-list">
        {matches.slice(0, MAX_SHOWN).map(({ item, users }) => (
          <li key={item.codename}>
            <button
              type="button"
              className="ie-picker-item"
              aria-current={item.codename === selected}
              onClick={() => {
                setIsOpen(false);
                onSelect(item.codename);
              }}
            >
              <span className="ie-picker-text">
                <span className="ie-picker-name">{item.name}</span>
                <span className="ie-hint">
                  {humanize(item.type)}
                  {repeatedNames.has(item.name) ? ` · ${item.codename}` : ""}
                </span>
              </span>
              <span className="ie-count" title={`Used directly by ${users}`}>
                {users}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {matches.length > MAX_SHOWN && (
        <p className="ie-hint">Showing the first {MAX_SHOWN}. Search to narrow the list.</p>
      )}
    </nav>
  );
};
