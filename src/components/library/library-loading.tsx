import { ListLoading } from "@/components/ui/list-loading";

export function LibraryLoading({ label }: { label: string }) {
  return <ListLoading label={label} compact />;
}
