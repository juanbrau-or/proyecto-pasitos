import { cn } from "@/lib/utils";

export function Skeleton({
  className,
  style,
}: Readonly<{
  className?: string;
  style?: React.CSSProperties;
}>) {
  return <div className={cn("animate-pulse rounded-md bg-stone-200", className)} style={style} />;
}
