import { PageSkeleton } from "@/components/patterns/page-skeleton"

export default function Loading() {
  return <PageSkeleton title="Today's calls" kpis rows={6} />
}
