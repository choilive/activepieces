import { FastifyBaseLogger } from 'fastify'
import { workerGroupHooks } from '../worker-group-hooks'

export const platformWorkerGroupService = (log: FastifyBaseLogger) => workerGroupHooks.get(log)
