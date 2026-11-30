import { AdmissionForm } from '@/components/hts/admission-form'
export default async function Page({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const { estado } = await searchParams
  return <AdmissionForm role="student" status={estado} />
}
