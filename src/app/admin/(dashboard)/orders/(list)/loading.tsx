import { ListPageSkeleton, StatusCardsSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return (
    <ListPageSkeleton
      label="orders"
      fields={3}
      columns={9}
      thumbColumn={5}
      aboveTable={
        <div className="surface rounded-2xl p-4">
          <StatusCardsSkeleton compact />
        </div>
      }
    />
  );
}
