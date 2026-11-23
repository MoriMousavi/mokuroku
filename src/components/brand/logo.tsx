import Image from "next/image";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

export function BrandLogo({
  size = 56,
  className,
  priority = false,
}: {
  size?: number;
  className?: string;
  priority?: boolean;
}) {
  return (
    <Image
      src={brand.APP_LOGO}
      alt={brand.APP_NAME_EN}
      width={size}
      height={size}
      priority={priority}
      unoptimized
      className={cn("auth-brand__logo", className)}
    />
  );
}
