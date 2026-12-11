import { FlaskConical } from "lucide-react";
import { Badge } from "@/components/ui/badge";

/**
 * Displays an explicit indicator whenever synthetic demo data is shown
 * instead of live backend API responses.
 */
export function SyntheticDataBadge({ label = "Synthetic Demo Data" }: { label?: string }) {
  return (
    <Badge variant="warning" className="gap-1.5">
      <FlaskConical className="h-3 w-3" />
      <span>{label}</span>
    </Badge>
  );
}
