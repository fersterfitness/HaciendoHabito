import { createElement } from 'react'
import { pdf } from '@react-pdf/renderer'
import { colorBrandLogoSrc } from '@/lib/pdf/defaultBrandLogoSrc'
import { StudentGuidePdfDocument, type StudentGuidePdfProps } from '@/lib/pdf/StudentGuidePdfDocument'

function sanitizeFilename(base: string): string {
  return base.replace(/[^\w\s\-_.áéíóúÁÉÍÓÚñÑ]/g, '').trim().slice(0, 80) || 'machete'
}

/** Feedback 12/12 (8): baja el machete del alumno en PDF. */
export async function downloadStudentGuidePdf(props: Omit<StudentGuidePdfProps, 'brandLogoSrc'>): Promise<void> {
  const doc = createElement(StudentGuidePdfDocument, { ...props, brandLogoSrc: colorBrandLogoSrc() }) as NonNullable<Parameters<typeof pdf>[0]>
  const blob = await pdf(doc).toBlob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `machete-${sanitizeFilename(props.studentName?.trim() || props.routineName)}.pdf`
  a.click()
  URL.revokeObjectURL(url)
}
