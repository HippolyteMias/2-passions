import { createClient } from '@supabase/supabase-js'

// La clé publishable est destinée au navigateur. Les droits de lecture publique
// restent limités par les politiques RLS de Supabase.
// Ne jamais utiliser ici une clé secret ou service_role.
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || 'https://pveodrhzvstvoywaytul.supabase.co'
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || 'sb_publishable_gVS57hqkMhk_ytf56KM-bA_j3BI2k0e'

export const isSupabaseConfigured = Boolean(url && anon)
export const supabase = isSupabaseConfigured ? createClient(url, anon) : null
