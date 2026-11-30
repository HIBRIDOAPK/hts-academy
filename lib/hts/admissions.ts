export type AdmissionRole = 'student' | 'teacher'
export type AdmissionDecision = 'approved' | 'rejected'

export function admissionsEnabled() {
  return process.env.HTS_PRIVATE_PREVIEW === 'true' &&
    process.env.HTS_ADMISSIONS_ENABLED === 'true'
}

export function parseAdmission(form: FormData, role: AdmissionRole) {
  const read = (key: string) => {
    const value = form.get(key)
    return typeof value === 'string' ? value.trim() : ''
  }
  const name = read('name')
  const email = read('email').toLowerCase()
  const phone = read('phone')
  const location = read('location')
  const interest = read('interest')
  const experience = read('experience')
  if (role !== 'student' && role !== 'teacher') return null
  if (read('website') || read('consent') !== 'yes') return null
  if (name.length < 2 || name.length > 120 ||
      email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      phone.length > 40 || location.length > 120 ||
      interest.length < 2 || interest.length > 200 || experience.length > 2000) return null
  return { name, email, phone, location, interest, experience, role }
}

export function parseDecision(form: FormData) {
  const id = form.get('id')
  const decision = form.get('decision')
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return null
  if (decision !== 'approved' && decision !== 'rejected') return null
  return { id, decision }
}
