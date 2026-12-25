export default function StorefrontLoading() {
  return (
    <div className="min-h-screen bg-[#FAF9F6]">
      <div className="h-24 border-b border-[#E2E0D8] bg-white/80" />
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 space-y-8 animate-pulse">
        <div className="h-10 w-64 rounded-sm bg-[#E2E0D8]" />
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="space-y-3">
              <div className="aspect-[4/5] rounded-sm bg-[#E2E0D8]" />
              <div className="h-4 w-3/4 rounded-sm bg-[#E2E0D8]" />
              <div className="h-3 w-1/2 rounded-sm bg-[#E2E0D8]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
