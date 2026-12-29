import { supabase } from '../lib/supabase'

export async function getYearlyGoal(year: number): Promise<number | null> {
    const { data, error } = await supabase
        .from('user_goals')
        .select('target_count')
        .eq('year', year)
        .maybeSingle()

    if (error) return null
    return data?.target_count ?? null
}

export async function saveYearlyGoal(year: number, targetCount: number | null): Promise<number | null> {
    if (targetCount === null) {
        const { error } = await supabase.from('user_goals').delete().eq('year', year)
        if (error) throw new Error('Не удалось удалить цель.')
        return null
    }
    const { data, error } = await supabase
        .from('user_goals')
        .upsert({ year, target_count: targetCount }, { onConflict: 'owner_id,year' })
        .select('target_count')
        .single()
    if (error) throw new Error('Не удалось сохранить цель.')
    return data.target_count
}
