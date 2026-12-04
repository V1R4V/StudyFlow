// A small rendered desk object for an empty state. The art is light-only, so dark mode hides it (CSS)
// and the text beside it carries the message alone.
export default function DeskScene({ name }) {
  return <img className="sf-desk-scene" src={`/desk/empty-${name}.webp`} alt="" width="240" height="180" loading="lazy" decoding="async" />;
}
