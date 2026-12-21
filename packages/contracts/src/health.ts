import { type Static, Type } from 'typebox'

export const HealthCheckStatus = Type.Union([Type.Literal('up'), Type.Literal('down')])
export type HealthCheckStatus = Static<typeof HealthCheckStatus>

/** Body of GET /health/ready. Only dependency names and states, never connection details. */
export const ReadinessReport = Type.Object(
  {
    status: HealthCheckStatus,
    checks: Type.Record(Type.String(), HealthCheckStatus),
  },
  { $id: 'ReadinessReport', additionalProperties: false },
)
export type ReadinessReport = Static<typeof ReadinessReport>

export const LivenessReport = Type.Object(
  { status: Type.Literal('up') },
  { $id: 'LivenessReport', additionalProperties: false },
)
export type LivenessReport = Static<typeof LivenessReport>
