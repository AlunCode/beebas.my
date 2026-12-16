import Image from 'next/image'

/**
 * The Beebas bee logo mark — replaces the 🐝 emoji across the UI.
 * Sizes via `className` (parent controls the box); object-contain keeps the
 * bee's aspect ratio inside square-ish boxes.
 */
export function BeeMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <Image
      src="/bee.png"
      alt="Beebas"
      width={1661}
      height={1597}
      className={`object-contain ${className}`}
    />
  )
}