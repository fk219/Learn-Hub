import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  FaArrowRight,
  FaCircleCheck,
  FaCode,
  FaPenNib,
  FaRoute
} from 'react-icons/fa6'
import { apiFetch } from '../lib/apiClient'
import { flattenLessons, formatPrice } from '../lib/course'

const principles = [
  {
    number: '01',
    title: 'See the route',
    body: 'Every course opens as a map of modules and lessons, not an endless video list. You can see where the work is going.'
  },
  {
    number: '02',
    title: 'Do the lesson',
    body: 'Lessons, labs, critiques, and projects are different kinds of work. Each one names the thing you should be able to do afterwards.'
  },
  {
    number: '03',
    title: 'Keep the proof',
    body: 'Mark a lesson complete and your route remembers. Progress is stored with your account, not in a browser tab.'
  }
]

const workLegend = [
  { key: 'lesson', icon: FaCode, label: 'Lesson', body: 'A focused explanation and a small thing to notice.' },
  { key: 'lab', icon: FaPenNib, label: 'Lab', body: 'Make something with the idea while it is still fresh.' },
  { key: 'critique', icon: FaCircleCheck, label: 'Critique', body: 'Look at the work against a clear decision.' },
  { key: 'project', icon: FaRoute, label: 'Project', body: 'Put the whole route together in one finished slice.' }
]

const tilts = ['-1.6deg', '1.1deg', '-0.7deg']

export default function Home() {
  const [courses, setCourses] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    apiFetch('/api/courses')
      .then((result) => {
        if (active) setCourses(result.items || [])
      })
      .catch(() => {
        if (active) setError('The course catalogue could not be loaded.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const featured = courses.slice(0, 3)
  const routeCourse = courses.find((course) => (course.modules || []).length >= 3) || courses[0]
  const routeLessons = routeCourse ? flattenLessons(routeCourse) : []
  const routeModules = routeCourse?.modules || []
  const workTypes = courses.reduce(
    (counts, course) => {
      for (const lesson of flattenLessons(course)) {
        counts[lesson.kind] = (counts[lesson.kind] || 0) + 1
      }
      return counts
    },
    {}
  )

  return (
    <div className="studio-home bg-chalk">
      <section className="studio-hero" aria-labelledby="home-title">
        <div className="container-studio studio-hero-grid">
          <div className="studio-hero-copy">
            <p className="eyebrow">A studio, not a content library</p>
            <h1 id="home-title" className="studio-title">
              Learn by <span className="studio-mark">making</span> the thing.
            </h1>
            <p className="studio-lede">
              Short, specific courses in design, code, data, and writing. Each one is a route:
              modules, lessons, and real work you can finish and mark off.
            </p>

            <div className="studio-actions">
              <Link to="/courses" className="btn-primary">
                Browse the routes
                <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <a href="#route" className="btn-outline">
                How the route works
              </a>
            </div>

            <div className="studio-facts">
              <span>
                <FaRoute className="h-3 w-3 text-cobalt" aria-hidden="true" />
                A real curriculum map
              </span>
              <span>
                <FaCircleCheck className="h-3 w-3 text-cobalt" aria-hidden="true" />
                Saved lesson progress
              </span>
            </div>
          </div>

          <div className="studio-wall" aria-label="Current studio wall">
            <span className="studio-wall-caption">Studio wall / route 01</span>
            <span className="studio-wall-grid" aria-hidden="true" />

            <article className="wall-sheet">
              <span className="wall-tape" aria-hidden="true" />
              <div className="wall-sheet-head">
                <span className="wall-sheet-label">Route preview</span>
                <span className="badge-acid">{routeCourse?.level || 'Studio'}</span>
              </div>

              {loading ? (
                <div className="wall-sheet-loading" aria-label="Loading the current route">
                  <span />
                  <span />
                  <span />
                </div>
              ) : routeCourse ? (
                <>
                  <h2>{routeCourse.title}</h2>
                  <p className="wall-sheet-meta">
                    {routeModules.length} modules / {routeLessons.length} lessons
                  </p>
                  <ol className="wall-sheet-route">
                    {routeModules.slice(0, 4).map((module, index) => (
                      <li key={module.title}>
                        <span className={index === 0 ? 'is-current' : ''}>
                          {String(index + 1).padStart(2, '0')}
                        </span>
                        <div>
                          <strong>{module.title}</strong>
                          <em>{(module.lessons || []).length} lessons</em>
                        </div>
                      </li>
                    ))}
                  </ol>
                  <Link to={`/course/${routeCourse._id}`} className="wall-sheet-link">
                    Open this route <FaArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </>
              ) : (
                <div className="wall-sheet-empty">
                  <p>The catalogue is between sessions.</p>
                  <Link to="/courses">Visit the catalogue</Link>
                </div>
              )}
            </article>

            <article className="wall-note wall-note-a">
              <span className="wall-pin" aria-hidden="true" />
              <span className="wall-note-label">Today on the desk</span>
              <p>{routeLessons[0]?.title || 'A small exercise, then a decision.'}</p>
              <span className="wall-note-foot">01 / start here</span>
            </article>

            <article className="wall-note wall-note-b">
              <span className="wall-pin" aria-hidden="true" />
              <span className="wall-note-label">Critique note</span>
              <p>Make the work. Then say what it decides.</p>
              <span className="wall-note-foot">studio rule</span>
            </article>

            <span className="wall-sticker" aria-hidden="true">
              MAKE
              <br />
              THINGS
            </span>
          </div>
        </div>
      </section>

      <div className="studio-tape-strip" aria-hidden="true">
        <div className="studio-tape-track">
          {Array.from({ length: 2 }).map((_, group) => (
            <span key={group}>
              See the route <i>✳</i> Do the lesson <i>✳</i> Keep the proof <i>✳</i> Show the work <i>✳</i>
            </span>
          ))}
        </div>
      </div>

      <section id="route" className="route-map-section scroll-mt-24" aria-labelledby="route-title">
        <div className="container-studio">
          <div className="route-map-head">
            <div>
              <p className="eyebrow">The signature route</p>
              <h2 id="route-title" className="studio-h2">
                A course that
                <em>shows its work.</em>
              </h2>
            </div>
            <p>
              The route is the product. Modules give the sequence, lessons give the next action, and
              your progress stays attached to the account.
            </p>
          </div>

          {routeCourse && routeModules.length > 0 ? (
            <div className="route-map">
              <span className="route-map-line" aria-hidden="true" />
              {routeModules.slice(0, 4).map((module, index) => (
                <article className="route-stop" key={module.title}>
                  <span className="route-stop-dot" aria-hidden="true">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="route-stop-label">Module {String(index + 1).padStart(2, '0')}</span>
                  <h3>{module.title}</h3>
                  <p>{(module.lessons || []).length} lessons</p>
                  {index === 0 && <span className="route-stop-flag">Start here</span>}
                </article>
              ))}
            </div>
          ) : (
            <div className="route-map-fallback">
              <p>{loading ? 'Drawing the current route…' : 'The route map appears when the catalogue loads.'}</p>
            </div>
          )}

          <ol className="route-principles">
            {principles.map((principle) => (
              <li key={principle.number}>
                <span>{principle.number}</span>
                <div>
                  <h3>{principle.title}</h3>
                  <p>{principle.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="studio-catalogue" aria-labelledby="catalogue-title">
        <div className="container-studio">
          <div className="studio-catalogue-head">
            <div>
              <p className="eyebrow">Open routes</p>
              <h2 id="catalogue-title" className="studio-h2">
                Choose your
                <em>next room.</em>
              </h2>
            </div>
            <Link to="/courses" className="link-line font-mono text-[10px] uppercase tracking-[0.14em] text-cobalt">
              View the catalogue
            </Link>
          </div>

          {error ? (
            <div className="studio-catalogue-error">
              <p className="font-display text-2xl text-ink">The catalogue is unavailable.</p>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-muted">
                The course request failed. This is a server problem, not an empty catalogue.
              </p>
              <button type="button" onClick={() => setReloadKey((key) => key + 1)} className="btn-outline mt-5">
                Try again
              </button>
            </div>
          ) : loading ? (
            <div className="studio-pinboard" aria-label="Loading courses">
              {Array.from({ length: 3 }).map((_, index) => (
                <div key={index} className="pin-course pin-course-skeleton">
                  <span className="pin-course-pin" />
                  <div className="pin-course-cover" />
                  <div className="pin-course-body">
                    <span />
                    <span />
                    <span />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="studio-pinboard">
              {featured.map((course, index) => {
                const lessonCount = flattenLessons(course).length
                return (
                  <article
                    key={course._id}
                    className="pin-course"
                    style={{ '--tilt': tilts[index % tilts.length] }}
                  >
                    <span className="pin-course-pin" aria-hidden="true" />
                    <Link to={`/course/${course._id}`} className="pin-course-cover">
                      <img
                        src={course.imageUrl}
                        alt={`Cover for ${course.title}`}
                        loading={index === 0 ? 'eager' : 'lazy'}
                      />
                      <span className="pin-course-price">{formatPrice(course.priceCents, course.currency)}</span>
                    </Link>
                    <div className="pin-course-body">
                      <div className="pin-course-meta">
                        {course.category} / {course.level}
                      </div>
                      <h3>
                        <Link to={`/course/${course._id}`}>{course.title}</Link>
                      </h3>
                      <p>{course.description}</p>
                      <div className="pin-course-foot">
                        <span>
                          {lessonCount} lessons / {course.durationWeeks || 4} weeks
                        </span>
                        <Link to={`/course/${course._id}`}>
                          View route <FaArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>

      <section className="studio-bench" aria-labelledby="work-title">
        <div className="container-studio studio-bench-grid">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-chalk/40">The work in the room</p>
            <h2 id="work-title" className="studio-h2">
              Lessons, labs,
              <em>critiques, projects.</em>
            </h2>
            <p className="studio-bench-lede">
              Not every lesson should be a video. The route names the kind of work so you know what
              you are sitting down to do.
            </p>
          </div>

          <div className="studio-drawers">
            {workLegend.map(({ key, icon: Icon, label, body }, index) => (
              <article key={key} className="studio-drawer">
                <span className="studio-drawer-index">{String(index + 1).padStart(2, '0')}</span>
                <Icon className="studio-drawer-icon" aria-hidden="true" />
                <div>
                  <div className="studio-drawer-head">
                    <h3>{label}</h3>
                    <span>{workTypes[key] || 0} in catalogue</span>
                  </div>
                  <p>{body}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="studio-cta" aria-labelledby="cta-title">
        <div className="container-studio studio-cta-grid">
          <div>
            <p className="eyebrow">Start with one route</p>
            <h2 id="cta-title" className="studio-h2">
              Pick a room.
              <em>Do the next lesson.</em>
            </h2>
            <p>
              Create a learner account to keep progress, or browse the full catalogue first. The demo
              catalogue and lesson data are seeded; your progress is real.
            </p>
          </div>
          <div className="studio-cta-actions">
            <Link to="/courses" className="btn-primary">
              Browse courses <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            <Link to="/signup" className="btn-outline">
              Create an account
            </Link>
            <span className="studio-cta-note">No card. No streak. Just the next piece of work.</span>
          </div>
        </div>
      </section>
    </div>
  )
}
