// The app is MIT and goes out as one package, so what it is built from must allow that. A
// copyleft licence such as the AGPL would put its terms on the whole app.
import { expect, it } from 'vitest'
import lock from '../../package-lock.json'

const allowed = /^(MIT|MIT-0|ISC|0BSD|BSD-[23]-Clause|Apache-2\.0|MPL-2\.0)$/

it('every package the app is built from has a licence that fits MIT', () => {
  const others = Object.entries(lock.packages as Record<string, { dev?: boolean; license?: string }>)
    .filter(([path, { dev }]) => path && !dev)
    .filter(([, { license = '' }]) => !license.replace(/[()]/g, '').split(' OR ').some((one) => allowed.test(one)))
    .map(([path, { license }]) => `${path}: ${license}`)
  expect(others).toEqual([])
})
