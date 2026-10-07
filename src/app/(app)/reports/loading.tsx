import { PageSkeleton } from "@/components/patterns/page-skeleton"

export default function Loading() {
  return <PageSkeleton title="Reports" kpis rows={6} />
}
