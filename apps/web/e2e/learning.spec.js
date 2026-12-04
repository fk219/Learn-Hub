import { expect, test } from '@playwright/test'

test('demo learner enrolls in a course and completes the next lesson', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('/signin')
  await page.getByRole('button', { name: /enter as demo learner/i }).click()
  await expect(page).toHaveURL(/\/my-courses$/)
  await expect(page.getByText('Product Design Foundations').first()).toBeVisible()

  await page.goto('/courses')
  await page.getByPlaceholder('Title, topic, or category').fill('Accessible')
  await page.getByRole('link', { name: 'Accessible Front-End', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Accessible Front-End' })).toBeVisible()

  await page.getByRole('button', { name: /preview enrollment/i }).click()
  await expect(page.getByRole('button', { name: /continue the route/i })).toBeVisible()

  await page.getByRole('button', { name: /mark this lesson complete/i }).click()
  await expect(page.getByText('Lesson marked complete.')).toBeVisible()

  await page.reload()
  await expect(page.getByText(/1 of \d+ complete/)).toBeVisible()
  await page.getByRole('button', { name: /buttons are not links/i }).click()
  await expect(
    page.getByRole('button', { name: /completed — mark open/i })
  ).toBeVisible()

  await page.goto('/my-courses')
  const row = page.locator('article', { hasText: 'Accessible Front-End' }).first()
  await expect(row).toBeVisible()
  await expect(row.getByText(/1 of \d+|1 \/ \d+/).first()).toBeVisible()

  expect(pageErrors).toEqual([])
})

test('a learner can sign in with the form and see the seeded route position', async ({ page }) => {
  await page.goto('/signin')
  await page.getByLabel('Email').fill('demo@learnhub.example')
  await page.getByLabel('Password', { exact: true }).fill('LearnHubDemo123!')
  await page.getByRole('button', { name: /^sign in$/i }).click()

  await expect(page).toHaveURL(/\/my-courses$/)
  await expect(page.getByText('Product Design Foundations').first()).toBeVisible()
  await expect(page.getByRole('link', { name: /continue/i }).first()).toBeVisible()
})

test('a learner buys a paid course through the mock checkout', async ({ page }) => {
  const pageErrors = []
  page.on('pageerror', (error) => pageErrors.push(error.message))

  await page.goto('/signin')
  await page.getByRole('button', { name: /enter as demo learner/i }).click()
  await expect(page).toHaveURL(/\/my-courses$/)

  await page.goto('/courses')
  await page.getByRole('link', { name: 'Brand Systems in Practice', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Brand Systems in Practice' })).toBeVisible()

  await page.getByRole('button', { name: /buy this course/i }).click()
  await expect(page).toHaveURL(/\/mock-checkout\//)
  await page.getByRole('button', { name: /complete test payment/i }).click()

  await expect(page).toHaveURL(/\/my-courses\?success=1/)
  await expect(page.getByText('Brand Systems in Practice').first()).toBeVisible()
  expect(pageErrors).toEqual([])
})
