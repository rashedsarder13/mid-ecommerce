import { ListPageSkeleton } from "@/components/admin/AdminSkeletons";

export default function Loading() {
  return <ListPageSkeleton label="products" action fields={3} columns={8} thumbColumn={1} />;
}
