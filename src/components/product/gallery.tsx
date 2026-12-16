"use client";

import Image from "next/image";
import { useMemo, useRef, useState } from "react";

import { ImagePlaceholder } from "../image-placeholder";
import { useSelection } from "./selection";

export type GalleryImage = { url: string; variantId: string | null; optimize: boolean };

/**
 * Swipeable photos. Choosing a colour shows that colour's photos; otherwise the product's
 * own photos come first, then the colour photos.
 */
export function Gallery({ images, name }: { images: GalleryImage[]; name: string }) {
  const { variantId } = useSelection();
  const shown = useMemo(() => {
    const ofVariant = variantId ? images.filter((i) => i.variantId === variantId) : [];
    return ofVariant.length ? ofVariant : images;
  }, [images, variantId]);
  if (shown.length === 0) {
    return (
      <div className="relative aspect-[3/4] overflow-hidden bg-cream md:rounded-sm">
        <ImagePlaceholder label="Produk ini belum berfoto" />
      </div>
    );
  }

  // A new key per colour starts the slides again at the first photo.
  return <Slides key={variantId ?? "all"} images={shown} name={name} />;
}

function Slides({ images: shown, name }: { images: GalleryImage[]; name: string }) {
  const [index, setIndex] = useState(0);
  const track = useRef<HTMLUListElement>(null);

  const onScroll = () => {
    const el = track.current;
    if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  };
  const go = (i: number) => {
    const el = track.current;
    el?.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  };

  return (
    <div className="relative">
      <ul
        ref={track}
        onScroll={onScroll}
        aria-label={`Foto ${name}`}
        className="scrollbar-none flex aspect-[3/4] snap-x snap-mandatory overflow-x-auto bg-cream md:rounded-sm"
      >
        {shown.map((img, i) => (
          <li key={img.url} className="relative h-full w-full shrink-0 snap-center">
            <Image
              src={img.url}
              alt={shown.length > 1 ? `${name}, foto ${i + 1} dari ${shown.length}` : name}
              fill
              sizes="(min-width: 768px) 50vw, 100vw"
              preload={i === 0}
              unoptimized={!img.optimize}
              className="object-cover"
            />
          </li>
        ))}
      </ul>
      {shown.length > 1 && (
        <div className="absolute inset-x-0 bottom-3 flex justify-center gap-1.5">
          {shown.map((img, i) => (
            <button
              key={img.url}
              type="button"
              onClick={() => go(i)}
              aria-label={`Lihat foto ${i + 1}`}
              aria-current={i === index ? "true" : undefined}
              className={`h-1.5 rounded-full transition-all ${
                i === index ? "w-5 bg-ink/80" : "w-1.5 bg-ink/25"
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
