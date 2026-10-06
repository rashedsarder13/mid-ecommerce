import { ListPageSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return <ListPageSkeleton label="customers" fields={0} columns={8} />;
}
