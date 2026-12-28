import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";

// Adapted from the React example in the @kontent-ai/stylekit README (MIT).

export type DropdownOption = { readonly value: string; readonly label: string };

type Props = {
  readonly label: string;
  readonly options: ReadonlyArray<DropdownOption>;
  readonly value: string;
  readonly onChange: (value: string) => void;
};

export const Dropdown = ({ label, options, value, onChange }: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selectRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const listId = useId();
  const labelId = useId();
  const valueId = useId();
  const selectedIndex = options.findIndex((option) => option.value === value);

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    optionRefs.current[Math.max(selectedIndex, 0)]?.focus();
    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("pointerdown", closeOnOutsidePointer, true);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer, true);
  }, [isOpen, selectedIndex]);

  const close = () => {
    setIsOpen(false);
    selectRef.current?.focus();
  };

  const choose = (option: DropdownOption) => {
    onChange(option.value);
    close();
  };

  const onSelectKeyDown = (event: KeyboardEvent) => {
    if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      setIsOpen(true);
    }
  };

  const onOptionKeyDown = (event: KeyboardEvent, index: number, option: DropdownOption) => {
    const focusAt = (position: number) =>
      optionRefs.current[Math.min(Math.max(position, 0), options.length - 1)]?.focus();
    const actions: Readonly<Record<string, () => void>> = {
      ArrowDown: () => focusAt(index + 1),
      ArrowUp: () => focusAt(index - 1),
      Home: () => focusAt(0),
      End: () => focusAt(options.length - 1),
      Enter: () => choose(option),
      " ": () => choose(option),
      Escape: close,
    };
    if (event.key === "Tab") {
      setIsOpen(false);
      return;
    }
    const action = actions[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  };

  return (
    <div ref={rootRef} className="ie-dropdown">
      <span className="ie-dropdown-label" id={labelId}>
        {label}
      </span>
      <div className="ie-dropdown-control">
        <div
          ref={selectRef}
          className={isOpen ? "select open" : "select"}
          role="combobox"
          tabIndex={0}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listId}
          aria-labelledby={`${labelId} ${valueId}`}
          onClick={() => (isOpen ? close() : setIsOpen(true))}
          onKeyDown={onSelectKeyDown}
        >
          <span id={valueId}>{options[selectedIndex]?.label}</span>
        </div>
        <div
          id={listId}
          className="options"
          role="listbox"
          aria-labelledby={labelId}
          hidden={!isOpen}
        >
          {options.map((option, index) => (
            <div
              key={option.value}
              ref={(element) => {
                optionRefs.current[index] = element;
              }}
              className={option.value === value ? "option selected" : "option"}
              role="option"
              aria-selected={option.value === value}
              tabIndex={-1}
              onClick={() => choose(option)}
              onKeyDown={(event) => onOptionKeyDown(event, index, option)}
            >
              {option.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
