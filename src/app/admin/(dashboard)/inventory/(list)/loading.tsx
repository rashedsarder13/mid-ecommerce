import { ListPageSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return <ListPageSkeleton label="inventory" fields={3} columns={8} thumbColumn={2} />;
}
