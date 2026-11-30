import { getProgressIlaspp } from "@/lib/monitoring/sql/progress-ilaspp";

import ProgressIlaspp from "../_components/progress-ilaspp";

export default async function Page() {
  const data = await getProgressIlaspp();

  return (
    <main className="w-full min-w-0 max-w-full overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-[1700px]">
        <ProgressIlaspp data={data} />
      </div>
    </main>
  );
}
