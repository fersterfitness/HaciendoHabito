import { generateRoutinePdf } from '@/lib/pdf/generateRoutinePdf'
import { recoverStaleRoutinePdfs } from '@/lib/pdf/routinePdfRecovery'
import { supabase } from '@/lib/supabase'

/** Genera el PDF de una rutina con lo último guardado (reusa su registro si ya tenía uno) y lo abre en otra pestaña. */
export async function openRoutinePdf({ ownerId, routineId, studentId }: { ownerId: string; routineId: string; studentId: string | null }): Promise<void> {
  await recoverStaleRoutinePdfs(ownerId)
  const { data: existing } = await supabase
    .from('routine_pdfs')
    .select('id')
    .eq('routine_id', routineId)
    .in('status', ['pendiente', 'error', 'generado', 'en_proceso'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  let pdfId = existing?.id
  if (!pdfId) {
    const { data: created, error } = await supabase
      .from('routine_pdfs')
      .insert({ owner_id: ownerId, routine_id: routineId, student_id: studentId, status: 'pendiente' })
      .select('id')
      .single()
    if (error || !created) throw new Error(error?.message ?? 'No se pudo crear la solicitud')
    pdfId = created.id
  }

  await generateRoutinePdf(routineId, pdfId)

  const { data: record } = await supabase.from('routine_pdfs').select('file_path').eq('id', pdfId).single()
  if (!record?.file_path) return
  const { data: signed } = await supabase.storage.from('routine-pdfs').createSignedUrl(record.file_path, 120)
  if (signed?.signedUrl) window.open(signed.signedUrl, '_blank')
}
