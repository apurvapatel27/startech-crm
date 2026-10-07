"use client"

// Client wrappers around the Tremor charts so Server Components can render them with plain
// data (formatters are functions and can't cross the server/client boundary).

import { BarChart } from "@/components/charts/tremor/BarChart"
import { BarList } from "@/components/charts/tremor/BarList"
import type { AvailableChartColorsKeys } from "@/components/charts/tremor/chartColors"
import { DonutChart } from "@/components/charts/tremor/DonutChart"

const count = (v: number) => v.toLocaleString("en-US")
const usd = (v: number) => v.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 })

export function TrendChart({
  data,
  index,
  categories,
  colors = ["coral", "teal", "navy", "gold"],
  type = "default",
  format = "count",
  className = "h-64",
  legend = true,
}: {
  data: Record<string, string | number>[]
  index: string
  categories: string[]
  colors?: AvailableChartColorsKeys[]
  type?: "default" | "stacked"
  format?: "count" | "usd"
  className?: string
  legend?: boolean
}) {
  return (
    <BarChart
      className={className}
      data={data}
      index={index}
      categories={categories}
      colors={colors}
      type={type}
      barSize={10}
      yAxisWidth={40}
      allowDecimals={false}
      showLegend={legend}
      legendPosition="right"
      valueFormatter={format === "usd" ? usd : count}
    />
  )
}

export function CountList({ data, sort = false }: { data: { name: string; value: number; href?: string }[]; sort?: boolean }) {
  return <BarList data={data} valueFormatter={count} sortOrder={sort ? "descending" : "none"} />
}

export function ShareDonut({
  data,
  category,
  value,
  label,
  colors = ["coral", "teal", "navy", "gold", "violet", "green"],
  className = "h-44",
}: {
  data: Record<string, string | number>[]
  category: string
  value: string
  label?: string
  colors?: AvailableChartColorsKeys[]
  className?: string
}) {
  return <DonutChart className={className} data={data} category={category} value={value} colors={colors} showLabel={label !== undefined} label={label} valueFormatter={count} />
}
