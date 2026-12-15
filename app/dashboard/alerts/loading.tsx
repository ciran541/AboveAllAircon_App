export default function Loading() {
  return (
    <div className="flex flex-col gap-6 px-7 py-6">
      <div className="skel skel-text-xl" style={{ width: 160 }} />
      <div className="skel skel-card" style={{ height: 160 }} />
      <div className="skel skel-card" style={{ height: 320 }} />
    </div>
  );
}
