import type { InventoryLocation } from "../../../shared/inventory/manifest.ts";
import { wrap } from "./styles";

export type SourceLabel = (rootId: string) => string;

export function InventoryLocations({ locations, sourceLabel }: {
  locations: readonly Readonly<InventoryLocation>[];
  sourceLabel: SourceLabel;
}) {
  return (
    <ul className={"space-y-1 text-xs " + wrap}>
      {locations.map(({ rootId, relativePath }) => (
        <li key={rootId + "/" + relativePath} data-inventory-location
          className="flex min-w-0 flex-col gap-y-0.5 @sm:flex-row @sm:flex-wrap @sm:gap-x-2 @sm:gap-y-0">
          <span className="text-muted-foreground">{sourceLabel(rootId)}</span>
          <code className="min-w-0" dir="ltr"><bdi>{relativePath}</bdi></code>
        </li>
      ))}
    </ul>
  );
}
