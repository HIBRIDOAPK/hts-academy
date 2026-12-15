import {withoutChallenges} from '../../challenges/nav'
import type {InstitutionFeatureFlags} from '../features'
type Sub={title:string;href:string;tourId?:string;badgeKey?:'community'}
type Item=Sub & {icon:string;items?:Sub[]}

// A single route definition for the existing sidebar and the static entry.
export function dashboardNavigation(userRole:'student'|'teacher'|'admin',locale:string,t:(key:string)=>string,
  features:InstitutionFeatureFlags, privatePreview:boolean, challengesEnabled:boolean){
  const items: Record<string, Item[]> = {
      admin: [
          { title: t('dashboard'), href: "/dashboard/admin", icon: 'IconDashboard' },
          {
              title: t('courses'), href: "/dashboard/admin/courses", icon: 'IconBook',
              items: [
                  { title: t('createCourse'), href: "/dashboard/admin/courses/new" },
                  { title: t('myCourses'), href: "/dashboard/teacher/courses", tourId: 'sidebar-courses' },
                  { title: t('enrollments'), href: "/dashboard/admin/enrollments" },
                  { title: t('categories'), href: "/dashboard/admin/categories" },
                  ...(features.challenges ? [{ title: t('challenges'), href: "/dashboard/teacher/challenges" }] : []),
              ],
          },
          {
              title: t('people'), href: "/dashboard/admin/users", icon: 'IconUsers',
              items: [
                  ...(features.community ? [{ title: t('community'), href: "/dashboard/admin/community", badgeKey: 'community' as const }] : []),
              ],
          },
          {
              title: t('monetization'), href: "/dashboard/admin/monetization", icon: 'IconCurrencyDollar',
              items: [
                  { title: t('products'), href: "/dashboard/admin/products" },
                  { title: t('plans'), href: "/dashboard/admin/plans" },
                  { title: t('subscriptions'), href: "/dashboard/admin/subscriptions" },
                  { title: t('transactions'), href: "/dashboard/admin/transactions" },
                  { title: t('paymentRequests'), href: "/dashboard/admin/payment-requests" },
                  { title: t('earnings'), href: "/dashboard/admin/earnings" },
                  { title: t('revenue'), href: "/dashboard/admin/revenue" },
                  { title: t('payouts'), href: "/dashboard/admin/payouts" },
                  { title: t('invoices'), href: "/dashboard/admin/invoices" },
              ],
          },
          { title: privatePreview ? (locale === 'es' ? 'Indicadores' : 'Indicators') : t('analytics'), href: privatePreview ? "/dashboard/admin/indicadores" : "/dashboard/admin/analytics", icon: 'IconChartBar' },
          {
              title: t('website'), href: "/dashboard/admin/landing-page", icon: 'IconLayout',
              items: [
                  { title: t('appearance'), href: "/dashboard/admin/appearance" },
                  { title: t('assets'), href: "/dashboard/admin/assets" },
              ],
          },
          {
              title: t('settings'), href: "/dashboard/admin/settings", icon: 'IconSettings', tourId: 'sidebar-settings',
              items: [
                  { title: t('billing'), href: "/dashboard/admin/billing" },
                  { title: t('apiTokens'), href: "/dashboard/admin/api-tokens" },
                  ...(!privatePreview ? [
                      { title: t('aiSettings'), href: "/dashboard/admin/settings/ai" },
                      { title: t('aiUsage'), href: "/dashboard/admin/ai-usage" },
                  ] : []),
                  { title: t('webhooks'), href: "/dashboard/admin/settings/webhooks" },
              ],
          },
      ],
      teacher: [
          { title: t('dashboard'), href: "/dashboard/teacher", icon: 'IconDashboard' },
          { title: t('myCourses'), href: "/dashboard/teacher/courses", icon: 'IconBook', tourId: 'sidebar-courses' },
          ...(features.challenges ? [{ title: t('challenges'), href: "/dashboard/teacher/challenges", icon: 'IconTrophy' }] : []),
          ...(features.community ? [{ title: t('community'), href: "/dashboard/teacher/community", icon: 'IconMessages', badgeKey: 'community' as const }] : []),
          ...(features.teacherRevenue ? [{ title: t('revenue'), href: "/dashboard/teacher/revenue", icon: 'IconCurrencyDollar' }] : []),
          ...(features.teacherApiTokens ? [{ title: t('apiTokens'), href: "/dashboard/teacher/api-tokens", icon: 'IconKey' }] : []),
      ],
      student: [
          { title: t('dashboard'), href: "/dashboard/student", icon: 'IconDashboard' },
          {
              title: t('myCourses'), href: "/dashboard/student/courses", icon: 'IconBookmark',
              items: [
                  { title: t('completed'), href: "/dashboard/student/courses?status=completed" },
                  { title: t('myCertificates'), href: "/dashboard/student/certificates" },
                  { title: t('progressReport'), href: "/dashboard/student/progress", tourId: 'sidebar-progress' },
                  { title: t('flashcardReviews'), href: "/dashboard/student/reviews" },
              ],
          },
          {
              title: t('browseCourses'), href: "/dashboard/student/browse", icon: 'IconSearch', tourId: 'sidebar-browse',
              items: [
                  { title: t('courseCatalog'), href: "/courses" },
              ],
          },
          ...(features.community ? [{ title: t('community'), href: "/dashboard/student/community", icon: 'IconMessages', badgeKey: 'community' as const }] : []),
          ...(features.challenges ? [{ title: t('challenges'), href: "/dashboard/student/challenges", icon: 'IconTrophy' }] : []),
          ...(features.groups ? [{ title: t('groups'), href: "/dashboard/student/groups", icon: 'IconUsersGroup' }] : []),
          ...(features.ai ? [{ title: t('aiAssistant'), href: "/dashboard/student/ai-assistant", icon: 'IconSparkles' }] : []),
          {
              title: t('myBilling'), href: "/dashboard/student/billing", icon: 'IconReceipt',
              items: [
                  { title: t('myPayments'), href: "/dashboard/student/payments" },
              ],
          },
          ...(features.advancedGamification ? [{ title: t('pointStore'), href: "/dashboard/student/store", icon: 'IconCoins' }] : []),
      ],
  }

  return withoutChallenges(items[userRole] || [], challengesEnabled)

}
