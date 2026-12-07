import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CreditCard,
  Users
} from 'lucide-react'
import { apiFetch } from '../lib/apiClient'

function formatMoney(cents) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format((cents || 0) / 100)
}

const partOfDay = () => {
  const hour = new Date().getHours()
  if (hour < 12) return 'morning'
  if (hour < 18) return 'afternoon'
  return 'evening'
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [courses, setCourses] = useState([])
  const [enrollments, setEnrollments] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [statsResult, coursesResult, enrollmentsResult] = await Promise.all([
        apiFetch('/api/admin/stats'),
        apiFetch('/api/admin/courses'),
        apiFetch('/api/admin/enrollments')
      ])
      setStats(statsResult)
      setCourses(coursesResult.items || [])
      setEnrollments(enrollmentsResult.items || [])
    } catch {
      setError('The ledger could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const enrollmentCounts = enrollments.reduce((counts, enrollment) => {
    const title = enrollment.courseId?.title || 'Unknown course'
    counts[title] = (counts[title] || 0) + 1
    return counts
  }, {})

  const draftCourses = courses.filter((course) => !course.published).length
  const unpaidOrders = Math.max(0, (stats?.orders || 0) - (stats?.paidOrders || 0))
  const enrolledLearnerIds = new Set(
    enrollments.map((enrollment) => enrollment.userId?._id || enrollment.userId).filter(Boolean)
  )
  const learnersNotEnrolled = Math.max(0, (stats?.users || 0) - enrolledLearnerIds.size)
  const lessonsCompleted = enrollments.reduce(
    (sum, enrollment) => sum + (enrollment.completedLessons || []).length,
    0
  )

  if (loading) {
    return (
      <div className="admin-page">
        <div className="h-9 w-64 animate-pulse rounded-xl bg-clay/70 motion-reduce:animate-none" />
        <div className="mt-3 h-4 w-80 max-w-full animate-pulse rounded-md bg-clay/70 motion-reduce:animate-none" />
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-[68px] animate-pulse rounded-2xl border border-line bg-clay/50 motion-reduce:animate-none"
            />
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-[92px] animate-pulse rounded-2xl border border-line bg-clay/50 motion-reduce:animate-none"
            />
          ))}
        </div>
        <div className="mt-6 h-72 animate-pulse rounded-2xl border border-line bg-clay/50 motion-reduce:animate-none" />
        <p className="mt-4 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
          Opening the course ledger…
        </p>
      </div>
    )
  }

  const context = `${courses.length} ${courses.length === 1 ? 'course' : 'courses'}, ${stats?.users || 0} ${
    stats?.users === 1 ? 'learner' : 'learners'
  }, and ${stats?.enrollments || 0} active ${
    stats?.enrollments === 1 ? 'enrollment' : 'enrollments'
  } from the same API the learner site uses.`

  return (
    <div className="admin-page">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="admin-title text-balance">Good {partOfDay()}.</h1>
          <p className="mt-2 max-w-xl text-[13px] leading-relaxed text-[var(--muted)]">{context}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/courses" className="btn-primary">
            <BookOpen className="h-4 w-4" aria-hidden="true" />
            Manage courses
          </Link>
          <Link to="/learners" className="btn-outline">
            View learners
          </Link>
        </div>
      </header>

      {error && (
        <div className="learnhub-panel mt-6 p-6">
          <p className="font-serif text-2xl text-[var(--ink)]">The ledger is unavailable.</p>
          <p className="mt-2 text-sm text-[var(--muted)]">{error}</p>
          <button type="button" onClick={() => void load()} className="btn-outline mt-5">
            Try again
          </button>
        </div>
      )}

      {!error && (
        <>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
            <Link to="/courses" className="attention-tile">
              <span className="attention-tile__icon tone-cobalt">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                    {draftCourses}
                  </span>
                  <span className="truncate text-[13px] text-[var(--ink)]">drafts</span>
                </span>
                <span className="mt-1.5 block truncate text-[11.5px] text-[var(--muted)]">
                  not published yet
                </span>
              </span>
              <ArrowRight className="attention-tile__chevron h-4 w-4" aria-hidden="true" />
            </Link>

            <Link to="/orders" className="attention-tile">
              <span className="attention-tile__icon tone-clay">
                <CreditCard className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                    {unpaidOrders}
                  </span>
                  <span className="truncate text-[13px] text-[var(--ink)]">unpaid orders</span>
                </span>
                <span className="mt-1.5 block truncate text-[11.5px] text-[var(--muted)]">
                  payment not recorded
                </span>
              </span>
              <ArrowRight className="attention-tile__chevron h-4 w-4" aria-hidden="true" />
            </Link>

            <Link to="/learners" className="attention-tile">
              <span className="attention-tile__icon tone-clay">
                <Users className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                    {learnersNotEnrolled}
                  </span>
                  <span className="truncate text-[13px] text-[var(--ink)]">not enrolled</span>
                </span>
                <span className="mt-1.5 block truncate text-[11.5px] text-[var(--muted)]">
                  learners with no active route
                </span>
              </span>
              <ArrowRight className="attention-tile__chevron h-4 w-4" aria-hidden="true" />
            </Link>

            <div className="attention-tile">
              <span className="attention-tile__icon tone-acid">
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="text-[22px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[var(--ink)]">
                    {lessonsCompleted}
                  </span>
                  <span className="truncate text-[13px] text-[var(--ink)]">lessons done</span>
                </span>
                <span className="mt-1.5 block truncate text-[11.5px] text-[var(--muted)]">
                  recorded across enrollments
                </span>
              </span>
            </div>
          </div>

          <dl className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4" aria-label="Course ledger totals">
            {[
              { label: 'Courses', value: stats?.courses || 0, note: `${stats?.publishedCourses || 0} published` },
              { label: 'Learners', value: stats?.users || 0, note: 'all accounts' },
              { label: 'Enrollments', value: stats?.enrollments || 0, note: 'active routes' },
              { label: 'Revenue', value: formatMoney(stats?.revenueCents), note: `${stats?.paidOrders || 0} paid orders` }
            ].map((stat) => (
              <div key={stat.label} className="learnhub-figure">
                <dt className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                  {stat.label}
                </dt>
                <dd className="mt-2 text-[28px] leading-none tracking-[-0.02em] tabular-nums text-[var(--ink)]">
                  {stat.value}
                </dd>
                <span className="mt-2 block text-[11.5px] text-[var(--muted)]">{stat.note}</span>
              </div>
            ))}
          </dl>

          <div className="mt-6 grid gap-4 xl:grid-cols-12">
            <section className="learnhub-panel xl:col-span-8" aria-labelledby="catalogue-title">
              <div className="learnhub-panel__head">
                <h2 id="catalogue-title" className="text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                  Catalogue
                </h2>
                <Link to="/courses" className="learnhub-panel__link">
                  All courses
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              {courses.length === 0 ? (
                <div className="px-5 py-12">
                  <p className="font-serif text-2xl text-[var(--ink)]">No courses yet.</p>
                  <p className="mt-2 text-sm text-[var(--muted)]">Publish a course to fill the catalogue.</p>
                </div>
              ) : (
                <div className="px-5">
                  {courses.slice(0, 6).map((course) => {
                    const enrollmentCount = enrollmentCounts[course.title] || 0
                    const lessonCount = (course.modules || []).reduce(
                      (sum, module) => sum + (module.lessons?.length || 0),
                      0
                    )
                    return (
                      <div
                        key={course._id}
                        className="grid gap-3 border-b border-[var(--line)] py-4 last:border-b-0 sm:grid-cols-[1fr_auto] sm:items-center"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={course.published ? 'badge-acid' : 'badge'}>
                              {course.published ? 'Published' : 'Draft'}
                            </span>
                            <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">
                              {course.category}
                            </span>
                          </div>
                          <p className="mt-1.5 truncate font-serif text-xl leading-tight text-[var(--ink)]">
                            {course.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--muted)]">
                            {lessonCount} lessons · {enrollmentCount} enrolled
                          </p>
                        </div>
                        <Link
                          to="/courses"
                          className="text-[12px] font-semibold text-[var(--cobalt)] transition-colors hover:text-[var(--ink)]"
                        >
                          Manage
                        </Link>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            <aside className="space-y-4 xl:col-span-4">
              <div className="learnhub-panel">
                <div className="learnhub-panel__head">
                  <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-[-0.01em] text-[var(--ink)]">
                    <Users className="h-4 w-4 text-[var(--cobalt)]" aria-hidden="true" />
                    Recent enrollments
                  </h2>
                </div>
                {enrollments.length === 0 ? (
                  <p className="px-5 py-6 text-sm leading-relaxed text-[var(--muted)]">
                    No enrollment records yet.
                  </p>
                ) : (
                  <div className="px-5">
                    {enrollments.slice(0, 6).map((enrollment) => (
                      <div key={enrollment._id} className="border-b border-[var(--line)] py-4 last:border-b-0">
                        <p className="text-sm text-[var(--ink)]">
                          {enrollment.userId?.name || enrollment.userId?.email || 'Learner'}
                        </p>
                        <p className="mt-0.5 truncate text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">
                          {enrollment.courseId?.title || 'Course'} ·{' '}
                          {(enrollment.completedLessons || []).length} done
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="learnhub-panel">
                <div className="p-5">
                  <p className="label">Orders</p>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
                    {stats?.orders
                      ? `${stats.orders} order records, ${stats.paidOrders || 0} paid.`
                      : 'No orders. Learner enrollment is a demo action and does not create a payment.'}
                  </p>
                  <Link to="/orders" className="learnhub-panel__link mt-3">
                    Order records
                    <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </aside>
          </div>
        </>
      )}
    </div>
  )
}
