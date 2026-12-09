import React, { useCallback, useEffect, useMemo, useState } from 'react';
import useEmblaCarousel from 'embla-carousel-react';
import { findExerciseArt } from '@shared/exerciseArt';

/**
 * Swipeable 2–4 frame illustration of a movement (start → middle → end),
 * drawn with Lawrence's avatar in the PT sprite style. Frames come from the
 * exercise-keyed art library (shared/exerciseArt.ts), so every session that
 * prescribes the same movement reuses them. No art, or a frame that fails to
 * load, renders nothing at all.
 */
export const ExerciseSlideshow: React.FC<{ exerciseName: string }> = ({ exerciseName }) => {
  const art = useMemo(() => findExerciseArt(exerciseName), [exerciseName]);
  const [failed, setFailed] = useState(false);
  const [selected, setSelected] = useState(0);
  const [emblaRef, emblaApi] = useEmblaCarousel({ loop: false });

  const onSelect = useCallback(() => {
    if (emblaApi) setSelected(emblaApi.selectedScrollSnap());
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    onSelect();
    emblaApi.on('select', onSelect);
    emblaApi.on('reInit', onSelect);
    return () => {
      emblaApi.off('select', onSelect);
      emblaApi.off('reInit', onSelect);
    };
  }, [emblaApi, onSelect]);

  if (!art || failed) return null;

  return (
    <div className="mb-3" data-testid="exercise-slideshow" data-art-key={art.key}>
      <div
        className="overflow-hidden rounded-xl bg-[#FFF8EB] touch-pan-y"
        ref={emblaRef}
        role="region"
        aria-roledescription="carousel"
        aria-label={`${art.label} form`}
      >
        <div className="flex">
          {art.frames.map((f, i) => (
            <div
              key={f.src}
              className="min-w-0 shrink-0 grow-0 basis-full"
              role="group"
              aria-roledescription="slide"
              aria-label={`${f.caption}, ${i + 1} of ${art.frames.length}`}
            >
              <img
                src={f.src}
                alt={`${art.label}: ${f.caption.toLowerCase()} position`}
                loading="lazy"
                draggable={false}
                onError={() => setFailed(true)}
                className="mx-auto block h-52 w-auto max-w-full select-none object-contain [image-rendering:pixelated]"
              />
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex items-center justify-center gap-1.5">
        {art.frames.map((f, i) => (
          <button
            key={f.src}
            type="button"
            aria-label={`Show ${f.caption.toLowerCase()} position`}
            aria-current={i === selected}
            onClick={() => emblaApi?.scrollTo(i)}
            className={`h-1.5 rounded-full transition-all ${i === selected ? 'w-4 bg-gray-500' : 'w-1.5 bg-gray-300'}`}
          />
        ))}
        <span className="ml-1.5 text-xs text-gray-500">{art.frames[selected]?.caption}</span>
      </div>
    </div>
  );
};
