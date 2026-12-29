import { ListLoading } from "@/components/ui/list-loading";
import { t } from "@/lib/i18n";

export default function Loading() {
  return <ListLoading label={t("fa").bookDetailLoading} />;
}
