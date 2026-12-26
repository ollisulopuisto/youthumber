/** Test versions: builds of each change to the app, before it is in a release. Only the
 *  packaged Mac app can update itself; anywhere else there is nothing to choose. */
const api = () => (typeof window !== 'undefined' ? window.pywebview?.api : null)

/** Whether this app takes test versions too, or null where it has no updater. */
export async function testVersions() {
  return (await api()?.test_versions?.()) ?? null
}

/** Returns the choice as the app now has it. */
export async function setTestVersions(on) {
  return (await api()?.set_test_versions?.(on)) ?? null
}
