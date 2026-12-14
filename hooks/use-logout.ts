"use client"

import { rememberDevice } from "@/lib/hts/session-policy"
import { useCallback } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

export function useLogout() {
    const router = useRouter()

    const logout = useCallback(async () => {
        const supabase = createClient()
        if (process.env.HTS_PRIVATE_PREVIEW === 'true') {
            const { error } = await supabase.auth.signOut({ scope: 'local' })
            if (error) {
                const { toast } = await import('sonner')
                toast.error('No se pudo cerrar la sesión. Comprueba tu conexión y vuelve a intentarlo.')
                return
            }
            rememberDevice(false)
            window.location.replace('/es/auth/login')
            return
        }
        await supabase.auth.signOut()
        router.push("/auth/login")
        router.refresh()
    }, [router])

    return logout
}
