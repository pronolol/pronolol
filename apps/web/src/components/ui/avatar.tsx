import { useState } from "react"
import { cn } from "@/lib/utils"

interface AvatarProps {
  src?: string | null
  name?: string | null
  size?: "sm" | "md" | "lg"
  className?: string
}

const getInitial = (name?: string | null): string =>
  Array.from(name?.trim() ?? "")[0]?.toUpperCase() ?? "?"

const sizeClasses = {
  sm: "h-7 w-7 text-xs",
  md: "h-9 w-9 text-sm",
  lg: "h-11 w-11 text-base",
}

export const Avatar = ({ src, name, size = "md", className }: AvatarProps) => {
  const sizeClass = sizeClasses[size]
  const [failedSrc, setFailedSrc] = useState<string | null>(null)

  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt={name || "Avatar"}
        className={cn(
          "rounded-full object-cover flex-shrink-0 bg-background-secondary",
          sizeClass,
          className
        )}
        onError={() => setFailedSrc(src)}
      />
    )
  }

  return (
    <div
      className={cn(
        "rounded-full bg-border-dark text-text-primary flex items-center justify-center font-medium flex-shrink-0",
        sizeClass,
        className
      )}
    >
      {getInitial(name)}
    </div>
  )
}
