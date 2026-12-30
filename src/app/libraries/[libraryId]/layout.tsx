import { auth } from "@/lib/auth";
import { getOwnedLibrary, listOwnerLibraries } from "@/lib/libraries";
import { AuthenticatedAppShell } from "@/components/layout/authenticated-app-shell";
import { redirect } from "next/navigation";

export default async function LibraryDetailLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ libraryId: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.user.mustChangePassword) redirect("/set-password");

  const { libraryId } = await params;
  const [library, libraries] = await Promise.all([
    getOwnedLibrary(session.user.id, libraryId),
    listOwnerLibraries(session.user.id),
  ]);

  if (!library) return children;
  if (library.IsDefault) redirect("/");

  return (
    <AuthenticatedAppShell
      activeLibraryID={library.LibraryID}
      libraries={libraries}
    >
      {children}
    </AuthenticatedAppShell>
  );
}
