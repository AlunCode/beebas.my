import Link from 'next/link'
import { BeeMark } from '@/components/bee-mark'
import { redirect } from 'next/navigation'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { createClient } from '@/lib/supabase/server'
import { updatePassword } from '@/lib/auth/actions'
import { PASSWORD_MIN_LENGTH } from '@/lib/auth/password'
import { SubmitButton } from '../_components/submit-button'

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; message?: string }>
}) {
  // Requires a recovery (or any authenticated) session — without one the
  // visitor is sent back to the request form (plan R-25 access rule).
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/forgot-password')

  const params = await searchParams
  return (
    <div className="min-h-screen flex">
      {/* Left panel — brand (same as login) */}
      <div className="hidden lg:flex flex-col justify-between w-105 bg-[#1C1C1C] p-12 shrink-0">
        <Link href="/" className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-full bg-[#FFD000] flex items-center justify-center text-xl"><BeeMark className="h-5 w-5" /></div>
          <span className="text-[#FFD000] font-bold text-xl tracking-tight">Beebas</span>
        </Link>
        <div>
          <p className="text-4xl font-extrabold text-white leading-tight tracking-tight mb-4">
            New password,<br />
            <span className="text-[#FFD000]">fresh start.</span>
          </p>
          <p className="text-white/40 text-sm leading-relaxed">
            Your other sessions will be signed out once this is saved.
          </p>
        </div>
        <p className="text-white/20 text-xs">© 2026 Beebas</p>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex items-center justify-center bg-white px-6 py-12">
        <div className="w-full max-w-sm">
          <Link href="/" className="flex items-center gap-2 mb-8 lg:hidden">
            <div className="w-8 h-8 rounded-full bg-[#FFD000] flex items-center justify-center text-base"><BeeMark className="h-4 w-4" /></div>
            <span className="font-bold text-lg tracking-tight">Beebas</span>
          </Link>

          <h1 className="text-2xl font-extrabold tracking-tight text-[#1C1C1C] mb-1">
            Set a new password
          </h1>
          <p className="text-sm text-muted-foreground mb-8">
            Choose a strong password (at least {PASSWORD_MIN_LENGTH} characters).
          </p>

          {params.error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700 mb-5">
              {params.error}
            </div>
          )}
          {params.message && (
            <div className="rounded-xl bg-[#FFF8DC] border border-[#FFD000]/40 p-3 text-sm text-[#8B6000] mb-5">
              {params.message}
            </div>
          )}

          <form action={updatePassword} className="space-y-5">
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-sm font-semibold text-[#1C1C1C]">
                New password
              </Label>
              <Input
                id="password"
                name="password"
                type="password"
                placeholder="••••••••"
                minLength={PASSWORD_MIN_LENGTH}
                required
                autoComplete="new-password"
                className="h-11 rounded-xl border-gray-200 focus:border-[#FFD000] focus:ring-[#FFD000]/30"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm" className="text-sm font-semibold text-[#1C1C1C]">
                Confirm new password
              </Label>
              <Input
                id="confirm"
                name="confirm"
                type="password"
                placeholder="••••••••"
                minLength={PASSWORD_MIN_LENGTH}
                required
                autoComplete="new-password"
                className="h-11 rounded-xl border-gray-200 focus:border-[#FFD000] focus:ring-[#FFD000]/30"
              />
            </div>
            <SubmitButton className="w-full h-11 rounded-xl bg-[#FFD000] hover:bg-[#f0c400] text-[#1C1C1C] font-bold text-base shadow-none border-0">
              Update password
            </SubmitButton>
          </form>

          <p className="text-sm text-center text-muted-foreground mt-6">
            Link expired?{' '}
            <Link href="/forgot-password" className="font-semibold text-[#1C1C1C] underline underline-offset-2">
              Request a new link
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}