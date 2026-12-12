import { supabase } from '@/lib/supabase'
import { weekDatesFromStart } from '@/lib/routine/routineBlueprint'

/** Copia semanas, días y ejercicios de una rutina (p. ej. la de biblioteca de una preestablecida) a otra. */
export async function copyStructureFromTemplate(sourceRoutineId: string, targetRoutineId: string, startDate?: string) {
  const { data: templateBlocks, error: blocksError } = await supabase
    .from('routine_blocks')
    .select('*, days:routine_days(*, exercises:routine_exercises(*))')
    .eq('routine_id', sourceRoutineId)
    .order('sort_order')
  if (blocksError) throw new Error(blocksError.message)
  // Feedback 12/12 (8): el machete de la preestablecida pasa a la rutina del alumno (sin la migración, nada).
  const { data: src } = await supabase.from('routines').select('student_guide').eq('id', sourceRoutineId).maybeSingle()
  const guide = (src as { student_guide?: string | null } | null)?.student_guide
  if (guide?.trim()) await supabase.from('routines').update({ student_guide: guide }).eq('id', targetRoutineId)

  for (const block of (templateBlocks ?? []) as Array<{
    name: string
    sort_order: number
    notes: string | null
    start_date: string | null
    end_date: string | null
    phase_type?: string | null
    days?: Array<{
      day_name: string
      day_of_week: number | null
      muscle_focus: string | null
      warmup_notes: string | null
      sort_order: number
      exercises?: Array<{
        exercise_id: string
        sort_order: number
        sets: number | null
        reps_min: number | null
        reps_max: number | null
        reps_scheme: string | null
        weight_kg: number | null
        rir: number | null
        rpe: number | null
        rest_seconds: number | null
        tempo: string | null
        video_url: string | null
        technical_notes: string | null
        is_superset: boolean
        superset_group: number | null
      }>
    }>
  }>) {
    const index = (templateBlocks ?? []).indexOf(block)
    const dates = startDate ? weekDatesFromStart(startDate, index) : { start_date: block.start_date, end_date: block.end_date }
    const { data: createdBlock, error: blockError } = await supabase
      .from('routine_blocks')
      .insert({
        routine_id: targetRoutineId,
        name: block.name,
        sort_order: block.sort_order,
        notes: block.notes,
        ...dates,
        phase_type: block.phase_type ?? null,
      })
      .select('id')
      .single()
    if (blockError || !createdBlock) throw new Error(blockError?.message ?? 'No se pudo copiar bloque')

    for (const day of block.days ?? []) {
      const { data: createdDay, error: dayError } = await supabase
        .from('routine_days')
        .insert({
          block_id: createdBlock.id,
          day_name: day.day_name,
          day_of_week: day.day_of_week,
          muscle_focus: day.muscle_focus,
          warmup_notes: day.warmup_notes,
          sort_order: day.sort_order,
        })
        .select('id')
        .single()
      if (dayError || !createdDay) throw new Error(dayError?.message ?? 'No se pudo copiar día')

      for (const ex of day.exercises ?? []) {
        const { error: exerciseError } = await supabase.from('routine_exercises').insert({
          day_id: createdDay.id,
          exercise_id: ex.exercise_id,
          sort_order: ex.sort_order,
          sets: ex.sets,
          reps_min: ex.reps_min,
          reps_max: ex.reps_max,
          reps_scheme: ex.reps_scheme,
          weight_kg: ex.weight_kg,
          rir: ex.rir,
          rpe: ex.rpe,
          rest_seconds: ex.rest_seconds,
          tempo: ex.tempo,
          video_url: ex.video_url,
          technical_notes: ex.technical_notes,
          is_superset: ex.is_superset,
          superset_group: ex.superset_group,
        })
        if (exerciseError) throw new Error(exerciseError.message)
      }
    }
  }
}
