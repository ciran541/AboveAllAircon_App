'use client'

import { useState } from 'react'
import { useToast } from '@/components/ui/Toast'

export type Saved = { error: string } | { success: true }
/** Runs a change and reloads the month. Resolves to what went wrong, or null. */
export type Save = (change: () => Promise<Saved>, message?: string) => Promise<string | null>

export function useSave(reload: () => Promise<void>): { save: Save; saving: boolean } {
  const toast = useToast()
  const [saving, setSaving] = useState(false)
  const save: Save = async (change, message) => {
    setSaving(true)
    try {
      const result = await change()
      if ('error' in result) return result.error
      await reload()
      if (message) toast.success(message)
      return null
    } catch (err) {
      console.error('[salary] not saved:', err)
      return 'That didn’t go through. Check your connection and try again.'
    } finally {
      setSaving(false)
    }
  }
  return { save, saving }
}
