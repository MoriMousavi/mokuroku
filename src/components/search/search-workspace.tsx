"use client";

import { useState } from "react";
import { KeywordManager } from "@/components/search/keyword-manager";
import { LibrarySearch } from "@/components/search/library-search";

export function SearchWorkspace({
  activeLibraryID,
  initialQuery,
  labels,
}: {
  activeLibraryID?: string;
  initialQuery: string;
  labels: React.ComponentProps<typeof LibrarySearch>["labels"];
}) {
  const [picked, setPicked] = useState(initialQuery);
  return (
    <>
      <section className="tool-panel">
        <LibrarySearch
          key={picked}
          activeLibraryID={activeLibraryID}
          autoFocus
          initialQuery={picked}
          labels={labels}
        />
      </section>
      <KeywordManager
        onPick={(k) => {
          setPicked(k);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </>
  );
}