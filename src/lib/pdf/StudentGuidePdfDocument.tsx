import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { PDF_BRAND } from '@/lib/pdf/pdfBrandTheme'

/** Feedback 12/12 (8): machete del alumno en una hoja, para mandarlo por WhatsApp. */
export type StudentGuidePdfProps = {
  routineName: string
  studentName?: string | null
  proName?: string | null
  guide: string
  brandLogoSrc?: string
}

const s = StyleSheet.create({
  page: { paddingTop: 36, paddingHorizontal: 40, paddingBottom: 40, fontFamily: 'Helvetica', fontSize: 11, color: '#0F172A', backgroundColor: '#FFFFFF' },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, marginBottom: 18, borderBottomWidth: 2, borderBottomColor: PDF_BRAND.primary },
  kicker: { fontSize: 9, fontFamily: 'Helvetica-Bold', color: PDF_BRAND.primary, letterSpacing: 1 },
  title: { marginTop: 4, fontSize: 18, fontFamily: 'Helvetica-Bold' },
  sub: { marginTop: 3, fontSize: 10, color: '#52525B' },
  logo: { width: 46, height: 46, objectFit: 'contain' },
  para: { marginBottom: 8, lineHeight: 1.5 },
  bullet: { flexDirection: 'row', marginBottom: 6 },
  dot: { width: 12, color: PDF_BRAND.primary, fontFamily: 'Helvetica-Bold' },
  bulletText: { flex: 1, lineHeight: 1.5 },
  foot: { position: 'absolute', bottom: 20, left: 40, right: 40, fontSize: 8, color: '#A1A1AA', textAlign: 'center' },
})

export function StudentGuidePdfDocument({ routineName, studentName, proName, guide, brandLogoSrc }: StudentGuidePdfProps) {
  const lines = guide.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
  return (
    <Document title={`Machete · ${routineName}`}>
      <Page size="A4" style={s.page}>
        <View style={s.head}>
          <View>
            <Text style={s.kicker}>MACHETE DEL ALUMNO</Text>
            <Text style={s.title}>{routineName}</Text>
            <Text style={s.sub}>{[studentName, proName ? `de ${proName}` : null].filter(Boolean).join(' · ')}</Text>
          </View>
          {brandLogoSrc ? <Image src={brandLogoSrc} style={s.logo} /> : null}
        </View>
        {lines.map((l, i) =>
          /^[-•*·]\s*/.test(l) ? (
            <View key={i} style={s.bullet}>
              <Text style={s.dot}>•</Text>
              <Text style={s.bulletText}>{l.replace(/^[-•*·]\s*/, '')}</Text>
            </View>
          ) : (
            <Text key={i} style={s.para}>{l}</Text>
          ),
        )}
        <Text style={s.foot} fixed>Haciéndolo Hábito · también lo tenés en tu link de la rutina, en «Machete»</Text>
      </Page>
    </Document>
  )
}
