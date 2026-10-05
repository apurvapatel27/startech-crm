import { redirect } from "next/navigation"

// Until the CRM screens exist the root opens the styleguide; it will point to /calls.
export default function Home() {
  redirect("/styleguide")
}
