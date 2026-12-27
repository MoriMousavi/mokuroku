export function LibraryLoading({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      style={{ padding: "24px 0", opacity: 0.7 }}
    >
      {label}
    </div>
  );
}
