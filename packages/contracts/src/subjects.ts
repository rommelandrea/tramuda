/**
 * NATS subject naming. Every subject is versioned so that old and new
 * services can coexist during a rolling upgrade.
 *
 *   commands (request/reply): tramuda.<service>.<action>.v<major>
 *   events (JetStream):       tramuda.evt.<aggregate>.<event>.v<major>
 */

const TOKEN = /^[a-z][a-z0-9_]*$/

function assertToken(kind: string, value: string): void {
  if (!TOKEN.test(value)) {
    throw new TypeError(`invalid ${kind} "${value}": use lowercase letters, digits and _`)
  }
}

function assertMajor(major: number): void {
  if (!Number.isSafeInteger(major) || major < 1) {
    throw new TypeError(`invalid major version ${major}`)
  }
}

export function commandSubject(service: string, action: string, major = 1): string {
  assertToken('service', service)
  assertToken('action', action)
  assertMajor(major)
  return `tramuda.${service}.${action}.v${major}`
}

export function eventSubject(aggregate: string, event: string, major = 1): string {
  assertToken('aggregate', aggregate)
  assertToken('event', event)
  assertMajor(major)
  return `tramuda.evt.${aggregate}.${event}.v${major}`
}

/** JetStream stream that stores every domain event. */
export const EVENTS_STREAM = 'TRAMUDA_EVENTS'
export const EVENTS_SUBJECT_WILDCARD = 'tramuda.evt.>'
