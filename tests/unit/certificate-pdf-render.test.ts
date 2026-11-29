import { describe, expect, it } from 'vitest'
import { resolveCertificateDesign } from '@/lib/certificates/default-design'
import { deriveBrandOutputs } from '@/lib/themes/brand-outputs'
import { generateCertificatePDF } from '@/lib/certificates/pdf-generator'

describe('certificate PDF', () => {
  it('embeds the verification QR when requested', async () => {
    const data = {
      studentName: 'Estudiante de prueba',
      courseTitle: 'Curso de prueba',
      completionDate: new Date('2026-11-28T12:00:00Z'),
      issuedDate: new Date('2026-11-29T12:00:00Z'),
      verificationCode: 'PRUEBA-HTS',
      verificationUrl: 'https://example.test/verify/PRUEBA-HTS',
      issuerName: 'HTS Academy',
      design: resolveCertificateDesign(null, deriveBrandOutputs(null)),
    }

    const withQr = await generateCertificatePDF({ ...data, showQrCode: true })
    const withoutQr = await generateCertificatePDF({ ...data, showQrCode: false })

    expect(withQr.subarray(0, 5).toString('ascii')).toBe('%PDF-')
    expect(withQr.includes('/Subtype /Image')).toBe(true)
    expect(withoutQr.includes('/Subtype /Image')).toBe(false)
  })
})
