import { ListPageSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return <ListPageSkeleton label="stock history" fields={3} columns={7} />;
}
