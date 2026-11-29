/** Shown only while the catalog is empty, so a setup problem is visible on the page itself. */
export function SetupNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div className="gutter py-10">
      <div className="mx-auto max-w-[720px] border border-line bg-off px-6 py-5 text-[13px] leading-relaxed">
        <span className="eyebrow mb-2 block">Configuración pendiente</span>
        {message}
      </div>
    </div>
  );
}
