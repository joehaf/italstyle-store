'use client';

/** Header checkbox: (un)selects every row checkbox of the given form. */
export function SelectAll({ form, name = 'ids' }: { form: string; name?: string }) {
  return (
    <input
      type="checkbox"
      aria-label="Seleccionar todos"
      className="h-4 w-4 accent-ink"
      onChange={e => {
        const f = document.getElementById(form) as HTMLFormElement | null;
        f?.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`).forEach(i => { i.checked = e.currentTarget.checked; });
      }}
    />
  );
}
