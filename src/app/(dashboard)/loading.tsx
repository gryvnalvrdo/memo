export default function DashboardLoading() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className="h-6 w-48 rounded-md bg-[#e9e9e3]" />
          <div className="h-4 w-72 rounded-md bg-[#efefec]" />
        </div>
        <div className="h-9 w-36 rounded-lg bg-[#e9e9e3]" />
      </div>

      <div className="h-20 rounded-lg border border-[#e5e5e0] bg-white" />
      <div className="h-72 rounded-lg border border-[#e5e5e0] bg-white" />
    </div>
  );
}
