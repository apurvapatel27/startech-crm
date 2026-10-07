// Public Supabase settings (safe in the browser). The secret key is read only on the server.

function required(name: string, value: string | undefined) {
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local and fill it in.`)
  return value
}

export const env = {
  get url() {
    return required("NEXT_PUBLIC_SUPABASE_URL", process.env.NEXT_PUBLIC_SUPABASE_URL)
  },
  get publishableKey() {
    return required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)
  },
}

export const secretKey = () => required("SUPABASE_SECRET_KEY", process.env.SUPABASE_SECRET_KEY)
