import { AuthenticatedAppShell } from "@/components/layout/authenticated-app-shell";

export default function ListsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <AuthenticatedAppShell>{children}</AuthenticatedAppShell>;
}
