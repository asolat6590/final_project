"use client";

import dynamic from "next/dynamic";

/** Заглушка, пока грузится three.js и строится зал. */
export function StoreFallback({ text = "Открываем зал…" }) {
  return (
    <div className="flex h-full w-full items-center justify-center bg-cream-200 paper-grain">
      <div className="flex flex-col items-center gap-4 text-cocoa-600">
        <span className="relative flex h-14 w-14 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-sage-300/50" />
          <span className="relative h-10 w-10 rounded-[14px] bg-sage-700" />
        </span>
        <p className="font-display text-lg italic">{text}</p>
      </div>
    </div>
  );
}

// three.js обращается к window при импорте — грузим зал только в браузере.
const StoreExperience = dynamic(() => import("./StoreExperience"), {
  ssr: false,
  loading: () => <StoreFallback />,
});

export default function StoreLoader(props) {
  return <StoreExperience {...props} />;
}
