import { ListPageSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return <ListPageSkeleton label="labels" fields={0} columns={4} />;
}
