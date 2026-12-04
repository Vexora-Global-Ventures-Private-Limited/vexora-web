"use client"

import { useState } from "react"
import Image, { type ImageProps } from "next/image"
import { ImageOff } from "lucide-react"
import { canOptimizeImage } from "@/lib/image-hosts"

type ListingImageProps = Omit<ImageProps, "src" | "unoptimized" | "onError"> & { src: string }

/**
 * next/image for listing photos, with a plain placeholder when the photo
 * fails to load (e.g. a deleted Cloudinary asset) instead of the browser's
 * broken-image icon and alt text. Unknown hosts render unoptimised.
 */
export function ListingImage({ src, alt, className, ...rest }: ListingImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (!src || failedSrc === src) {
    return (
      <div
        role="img"
        aria-label={typeof alt === "string" && alt ? `${alt} (photo unavailable)` : "Photo unavailable"}
        className="absolute inset-0 grid place-items-center bg-brand-tertiary text-brand-secondary/40"
      >
        <ImageOff className="h-8 w-8" aria-hidden />
      </div>
    )
  }
  return (
    <Image
      {...rest}
      src={src}
      alt={alt}
      className={className}
      unoptimized={!canOptimizeImage(src)}
      onError={() => setFailedSrc(src)}
    />
  )
}
