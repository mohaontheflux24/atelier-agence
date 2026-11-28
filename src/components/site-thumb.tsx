/** Vignette d'aperçu réel d'un site (iframe réduite, non interactive). */
export function SiteThumb({ src, className = "" }: { src: string; className?: string }) {
  return (
    <div className={`relative aspect-[16/10] overflow-hidden bg-canvas ${className}`}>
      <iframe src={src} loading="lazy" tabIndex={-1} aria-hidden title="Aperçu" className="pointer-events-none absolute left-0 top-0 h-[400%] w-[400%] origin-top-left scale-25 border-0" />
    </div>
  );
}
