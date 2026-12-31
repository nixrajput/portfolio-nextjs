import { X } from "lucide-react";
import { flushSync } from "react-dom";
import { idOf, LINKS, TextInput, type LinkName, type Values } from "./Fields";

/** Links, one button for each. The field comes when it is wanted. */
export function LinkFields({
  open,
  values,
  errors,
  onOpen,
  onClose,
}: {
  open: LinkName[];
  values: Values;
  errors: Values;
  onOpen(name: LinkName): void;
  onClose(name: LinkName): void;
}) {
  const closed = LINKS.filter(([name]) => !open.includes(name));
  const focus = (id: string) => document.getElementById(id)?.focus();

  return (
    <div className="links">
      {LINKS.filter(([name]) => open.includes(name)).map(([name, label, , , placeholder]) => (
        <TextInput
          key={name}
          name={name}
          error={errors[name]}
          defaultValue={values[name]}
          placeholder={placeholder}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          after={
            <button
              type="button"
              className="x wet"
              aria-label={`Remove ${label}`}
              onClick={() => {
                flushSync(() => onClose(name));
                focus(`${idOf(name)}-add`);
              }}
            >
              <X className="i" aria-hidden />
            </button>
          }
        />
      ))}
      {closed.length > 0 && (
        <div className="add" role="group" aria-label="Add a link">
          <span aria-hidden>Add a link:</span>
          {closed.map(([name, label, , Icon]) => (
            <button
              key={name}
              type="button"
              id={`${idOf(name)}-add`}
              className="btn sm wet secondary"
              onClick={() => {
                flushSync(() => onOpen(name));
                focus(idOf(name));
              }}
            >
              <Icon className="i" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
