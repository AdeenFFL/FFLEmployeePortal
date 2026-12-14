import { Placeholder } from "./_components/hse-ui";

// Shown while any HSE page loads: grey blocks in the shape of a page (no animation).
export default function HseLoading() {
  return (
    <div className="py-6" aria-busy="true" aria-label="Loading">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Placeholder className="h-5 w-40" />
        <Placeholder className="h-9 w-28 rounded-full" />
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2 sm:max-w-md">
        <Placeholder className="h-16 rounded-xl" />
        <Placeholder className="h-16 rounded-xl" />
        <Placeholder className="h-16 rounded-xl" />
      </div>
      <div className="flex flex-col gap-2">
        <Placeholder className="h-16 rounded-xl" />
        <Placeholder className="h-16 rounded-xl" />
        <Placeholder className="h-16 rounded-xl" />
        <Placeholder className="h-16 rounded-xl" />
      </div>
    </div>
  );
}
