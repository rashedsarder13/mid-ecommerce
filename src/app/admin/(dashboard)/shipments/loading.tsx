import { ListPageSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return <ListPageSkeleton label="shipments" fields={3} columns={7} />;
}
