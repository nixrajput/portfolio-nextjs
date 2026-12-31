/** The values of a form as one text, to see if something changed. */
export function serialize(form: HTMLFormElement): string {
  const parts: string[] = [];
  for (const [key, value] of new FormData(form)) {
    parts.push(`${key}=${typeof value === "string" ? value : `${value.name}:${value.size}`}`);
  }
  return parts.join("&");
}

/** Only the fields that differ, so that a save leaves alone what another tab wrote. */
export const onlyChanged = <T extends object>(now: T, old: T): Partial<T> =>
  Object.fromEntries(
    Object.entries(now).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(old[key as keyof T]),
    ),
  ) as Partial<T>;
