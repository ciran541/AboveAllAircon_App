/** Shown straight away while the month is fetched; same shape as the page. */
export default function SalaryLoading() {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true" aria-label="Loading salary">
      <div className="flex items-end justify-between border-b border-line bg-surface px-7 pt-5 pb-4">
        <div className="flex flex-col gap-2">
          <div className="skel h-6 w-28" />
          <div className="skel h-4 w-64" />
        </div>
        <div className="skel h-8 w-56" />
      </div>
      <div className="flex flex-col gap-4 px-7 py-6">
        <div className="skel h-28 w-full rounded-[14px]" />
        <div className="skel h-96 w-full rounded-[14px]" />
      </div>
    </div>
  )
}
