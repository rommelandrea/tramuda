import { type Static, Type } from 'typebox'

/** Body of GET /api/v1/meta: public limits the web app needs before uploading. */
export const InstanceMeta = Type.Object(
  {
    name: Type.Literal('tramuda'),
    version: Type.String(),
    limits: Type.Object(
      {
        maxRequestBodyBytes: Type.Integer({ minimum: 1 }),
      },
      { additionalProperties: false },
    ),
  },
  { $id: 'InstanceMeta', additionalProperties: false },
)
export type InstanceMeta = Static<typeof InstanceMeta>
