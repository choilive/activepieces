import { FastifyInstance } from 'fastify'

export type OssEeFeature = {
    name: string
    register: (params: { app: FastifyInstance }) => Promise<void>
}
