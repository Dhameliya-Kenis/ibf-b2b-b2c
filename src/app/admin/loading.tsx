export default function AdminLoading() {
  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <div className="h-16 border-b border-[#E2E0D8] bg-white" />
      <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 lg:px-8 space-y-6 animate-pulse">
        <div className="h-8 w-56 rounded-sm bg-[#E2E0D8]" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 rounded-sm bg-[#E2E0D8]" />
          ))}
        </div>
        <div className="h-80 rounded-sm bg-[#E2E0D8]" />
      </div>
    </div>
  );
}
