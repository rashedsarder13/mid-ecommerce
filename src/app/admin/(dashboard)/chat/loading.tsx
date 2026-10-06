import { SkeletonPage } from "@/components/admin/AdminSkeletons";

/** Mirrors the inbox: heading, then the conversation list beside an empty thread. */
export default function Loading() {
  return (
    <SkeletonPage label="live chat">
      <div className="flex items-center justify-between gap-3">
        <div className="h-8 w-36 rounded-lg skeleton" />
        <div className="h-8 w-44 rounded-full skeleton" />
      </div>
      <div className="surface flex h-[calc(100dvh-11rem)] min-h-[28rem] overflow-hidden rounded-2xl lg:h-[calc(100dvh-10rem)]">
        <div className="flex w-full flex-col border-sand lg:w-[340px] lg:shrink-0 lg:border-r">
          <div className="flex flex-col gap-3 border-b border-sand p-3">
            <div className="h-9 rounded-full skeleton" />
            <div className="h-9 rounded-xl skeleton" />
          </div>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-start gap-3 border-b border-sand/60 px-3 py-3">
              <div className="size-10 shrink-0 rounded-full skeleton" />
              <div className="flex flex-1 flex-col gap-2 pt-0.5">
                <div className="h-3.5 w-2/5 rounded skeleton" />
                <div className="h-3 w-4/5 rounded skeleton" />
              </div>
            </div>
          ))}
        </div>
        <div className="hidden flex-1 flex-col lg:flex">
          <div className="flex items-center gap-3 border-b border-sand px-4 py-3">
            <div className="size-10 rounded-full skeleton" />
            <div className="flex flex-col gap-2">
              <div className="h-4 w-36 rounded skeleton" />
              <div className="h-3 w-28 rounded skeleton" />
            </div>
          </div>
          <div className="flex flex-1 flex-col gap-3 p-4">
            <div className="h-10 w-2/3 rounded-2xl skeleton" />
            <div className="ml-auto h-10 w-1/2 rounded-2xl skeleton" />
            <div className="h-10 w-3/5 rounded-2xl skeleton" />
          </div>
        </div>
      </div>
    </SkeletonPage>
  );
}
